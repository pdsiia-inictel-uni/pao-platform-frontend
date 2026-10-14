#!/usr/bin/env node
/**
 * Checks that the production bundle and the declared policies comply with the
 * strict CSP of the geoportal:
 *
 *   script-src 'self'                without 'unsafe-inline' or 'unsafe-eval'
 *   style-src  'self' 'nonce-...'    without 'unsafe-inline'
 *
 * It runs after `ng build --configuration production` and turns into a build
 * error what would otherwise only be detected in the browser console
 * (typically: an app without CSS or a blank app).
 *
 * It is the mechanical guarantee of the CSP requirement: without it, compliance
 * would depend on nobody writing an onclick, a style="" or an 'unsafe-inline'
 * by mistake.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist/frontend/browser';
const errors = [];
const notes = [];

if (!existsSync(DIST)) {
  console.error(`[check-csp] ${DIST} does not exist. Run first: ng build --configuration production`);
  process.exit(1);
}

// ---- 1) index.html: no inline scripts or event attributes ----
//
// HTML comments are discarded BEFORE analysing: the browser does not run a
// comment and it cannot violate the CSP.
const rawIndex = readFileSync(join(DIST, 'index.html'), 'utf8');
const index = rawIndex.replace(/<!--[\s\S]*?-->/g, '');

for (const [, attrs] of index.matchAll(/<script\b([^>]*)>/gi)) {
  if (!/\bsrc\s*=/i.test(attrs)) {
    errors.push("index.html contains an inline <script> (blocked by script-src 'self').");
  }
}

const onAttr = index.match(/\son[a-z]+\s*=\s*["']/i);
if (onAttr) {
  errors.push(
    `index.html contains the inline event attribute "${onAttr[0].trim()}" ` +
    "(blocked by script-src 'self'). " +
    'Usual cause: optimization.styles.inlineCritical was left true in angular.json, ' +
    'which rewrites the styles <link> as media="print" onload="this.media=\'all\'" ' +
    'and leaves the app without CSS in production.'
  );
}

if (/\sstyle\s*=\s*["']/i.test(index)) {
  errors.push("index.html contains a style=\"\" attribute (blocked by style-src without 'unsafe-inline').");
}

if (/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(index)) {
  errors.push("index.html references an external origin; the CSP only allows 'self'.");
}

if (/javascript:/i.test(index)) {
  errors.push('index.html contains a javascript: URL (blocked by the CSP).');
}

// Without the nonce, Angular injects the component styles in <style> without it
// and the CSP blocks them: the application would show no component styles.
if (!/<app-root\b[^>]*\bngCspNonce\s*=\s*["'][^"']+["']/i.test(index)) {
  errors.push('index.html does not declare ngCspNonce on <app-root>: style-src would block the component styles.');
}

// ---- 2) bundles: no dynamic code evaluation ----
const bundles = readdirSync(DIST).filter((f) => f.endsWith('.js'));
for (const f of bundles) {
  const js = readFileSync(join(DIST, f), 'utf8');
  if (/\beval\s*\(/.test(js)) {
    errors.push(`${f} uses eval() -> it would require script-src 'unsafe-eval'.`);
  }
  if (/\bnew\s+Function\s*\(/.test(js)) {
    errors.push(`${f} uses new Function() -> it would require script-src 'unsafe-eval'. ` +
      'Usual cause: the Angular JIT compiler got into the bundle (non-AOT build).');
  }
}

// ---- 3) stylesheets: remote origins ----
// Icons and fonts must be served from the same origin. A remote url() in the
// CSS would go unnoticed with network access and fail on an isolated network.
const stylesheets = readdirSync(DIST).filter((f) => f.endsWith('.css'));
for (const f of stylesheets) {
  const css = readFileSync(join(DIST, f), 'utf8');
  for (const [, url] of css.matchAll(/url\(\s*['"]?(https?:\/\/[^)'"]+)/gi)) {
    errors.push(`${f} references the remote resource ${url} -> it must be served locally.`);
  }
}

// ---- 4) declared policies: none relaxes the CSP ----
// There are two: the development server one (angular.json) and the Nginx one.
// If either allowed 'unsafe-*', the guarantee of this script would be on paper
// only. The header VALUE is analysed, not the whole file: the comments that
// explain why there is no 'unsafe-inline' must not raise the alarm.
const angular = JSON.parse(readFileSync('angular.json', 'utf8'));
const nginx = readFileSync('deploy/security-headers.inc', 'utf8')
  .match(/^\s*add_header\s+Content-Security-Policy\s+"([^"]+)"/m);
const policies = [
  ['angular.json (ng serve)',
    angular.projects.frontend.architect.serve.options.headers?.['Content-Security-Policy'] ?? ''],
  ['deploy/security-headers.inc', nginx?.[1] ?? ''],
];
for (const [source, policy] of policies) {
  if (!/default-src/.test(policy)) {
    errors.push(`${source} does not declare a Content-Security-Policy.`);
  } else if (/'unsafe-(?:inline|eval|hashes)'/.test(policy)) {
    errors.push(`${source} relaxes the CSP with 'unsafe-*'.`);
  }
}

// ---- 5) local assets present ----
const iconsPath = join(DIST, 'assets', 'icons');
if (!existsSync(iconsPath)) {
  errors.push('The icons were not copied to assets/icons: the interface would have no symbols.');
} else {
  const icons = readdirSync(iconsPath).filter((f) => f.endsWith('.svg'));
  if (icons.length === 0) {
    errors.push('assets/icons is empty.');
  } else {
    notes.push(`${icons.length} SVG icons served locally.`);
  }
}

// The translation catalogs are fetched at start-up: without them every text
// would show its key.
for (const language of ['en', 'es']) {
  if (!existsSync(join(DIST, 'i18n', `${language}.json`))) {
    errors.push(`i18n/${language}.json was not copied: the interface would show translation keys.`);
  }
}

// ---- Result ----
if (errors.length) {
  console.error('\n[check-csp] Build INCOMPATIBLE with the strict CSP:\n');
  for (const e of errors) console.error(`  x ${e}`);
  console.error('');
  process.exit(1);
}

for (const n of notes) console.log(`[check-csp] ${n}`);
console.log(
  `[check-csp] OK - index.html, ${bundles.length} bundles, ${stylesheets.length} stylesheets ` +
  'and both declared policies are compatible with the strict CSP.'
);
