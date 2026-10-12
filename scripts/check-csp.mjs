#!/usr/bin/env node
/**
 * Verifica que el bundle de producción y las políticas declaradas cumplan la
 * CSP estricta del geoportal:
 *
 *   script-src 'self'                sin 'unsafe-inline' ni 'unsafe-eval'
 *   style-src  'self' 'nonce-...'    sin 'unsafe-inline'
 *
 * Se ejecuta después de `ng build --configuration production` y convierte en
 * error de build lo que de otro modo solo se detectaría en la consola del
 * navegador (típicamente: app sin CSS o app en blanco).
 *
 * Es la garantía mecánica del requisito de CSP: sin esto, la conformidad
 * dependería de que nadie escriba un onclick, un style="" o un 'unsafe-inline'
 * por descuido.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist/frontend/browser';
const errores = [];
const avisos = [];

if (!existsSync(DIST)) {
  console.error(`[check-csp] No existe ${DIST}. Ejecuta primero: ng build --configuration production`);
  process.exit(1);
}

// ---- 1) index.html: sin scripts inline ni atributos de evento ----
//
// Los comentarios HTML se descartan ANTES de analizar: un comentario no lo
// ejecuta el navegador y no puede violar la CSP.
const indexCrudo = readFileSync(join(DIST, 'index.html'), 'utf8');
const index = indexCrudo.replace(/<!--[\s\S]*?-->/g, '');

for (const [, attrs] of index.matchAll(/<script\b([^>]*)>/gi)) {
  if (!/\bsrc\s*=/i.test(attrs)) {
    errores.push("index.html contiene un <script> inline (bloqueado por script-src 'self').");
  }
}

const onAttr = index.match(/\son[a-z]+\s*=\s*["']/i);
if (onAttr) {
  errores.push(
    `index.html contiene el atributo de evento inline "${onAttr[0].trim()}" ` +
    "(bloqueado por script-src 'self'). " +
    'Causa habitual: optimization.styles.inlineCritical quedó en true en angular.json, ' +
    'lo que reescribe el <link> de estilos como media="print" onload="this.media=\'all\'" ' +
    'y deja la app sin CSS en producción.'
  );
}

if (/\sstyle\s*=\s*["']/i.test(index)) {
  errores.push("index.html contiene un atributo style=\"\" (bloqueado por style-src sin 'unsafe-inline').");
}

if (/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(index)) {
  errores.push("index.html referencia un origen externo; la CSP solo permite 'self'.");
}

if (/javascript:/i.test(index)) {
  errores.push('index.html contiene una URL javascript: (bloqueada por la CSP).');
}

// Sin el nonce, Angular inyecta los estilos de componente en <style> sin él y
// la CSP los bloquea: la aplicación se vería sin estilos de componente.
if (!/<app-root\b[^>]*\bngCspNonce\s*=\s*["'][^"']+["']/i.test(index)) {
  errores.push('index.html no declara ngCspNonce en <app-root>: style-src bloquearía los estilos de componente.');
}

// ---- 2) bundles: sin evaluación dinámica de código ----
const bundles = readdirSync(DIST).filter((f) => f.endsWith('.js'));
for (const f of bundles) {
  const js = readFileSync(join(DIST, f), 'utf8');
  if (/\beval\s*\(/.test(js)) {
    errores.push(`${f} usa eval() -> requeriría script-src 'unsafe-eval'.`);
  }
  if (/\bnew\s+Function\s*\(/.test(js)) {
    errores.push(`${f} usa new Function() -> requeriría script-src 'unsafe-eval'. ` +
      'Causa habitual: el compilador JIT de Angular entró al bundle (compilación no-AOT).');
  }
}

// ---- 3) hojas de estilo: orígenes remotos ----
// Los íconos y las fuentes deben servirse del propio origen. Una url() remota
// en el CSS pasaría inadvertida con red y fallaría en una red aislada.
const hojas = readdirSync(DIST).filter((f) => f.endsWith('.css'));
for (const f of hojas) {
  const css = readFileSync(join(DIST, f), 'utf8');
  for (const [, url] of css.matchAll(/url\(\s*['"]?(https?:\/\/[^)'"]+)/gi)) {
    errores.push(`${f} referencia el recurso remoto ${url} -> debe servirse localmente.`);
  }
}

// ---- 4) políticas declaradas: ninguna relaja la CSP ----
// Son dos: la del servidor de desarrollo (angular.json) y la de Nginx. Si una
// de las dos admitiera 'unsafe-*', la garantía de este script sería de papel.
// Se analiza el VALOR de la cabecera, no el archivo entero: los comentarios que
// explican por qué no hay 'unsafe-inline' no deben hacer saltar la alarma.
const angular = JSON.parse(readFileSync('angular.json', 'utf8'));
const nginx = readFileSync('deploy/cabeceras-seguridad.inc', 'utf8')
  .match(/^\s*add_header\s+Content-Security-Policy\s+"([^"]+)"/m);
const politicas = [
  ['angular.json (ng serve)',
    angular.projects.frontend.architect.serve.options.headers?.['Content-Security-Policy'] ?? ''],
  ['deploy/cabeceras-seguridad.inc', nginx?.[1] ?? ''],
];
for (const [origen, politica] of politicas) {
  if (!/default-src/.test(politica)) {
    errores.push(`${origen} no declara una Content-Security-Policy.`);
  } else if (/'unsafe-(?:inline|eval|hashes)'/.test(politica)) {
    errores.push(`${origen} relaja la CSP con 'unsafe-*'.`);
  }
}

// ---- 5) assets locales presentes ----
const rutaIconos = join(DIST, 'assets', 'icons');
if (!existsSync(rutaIconos)) {
  errores.push('No se copiaron los íconos a assets/icons: la interfaz quedaría sin símbolos.');
} else {
  const iconos = readdirSync(rutaIconos).filter((f) => f.endsWith('.svg'));
  if (iconos.length === 0) {
    errores.push('assets/icons está vacío.');
  } else {
    avisos.push(`${iconos.length} íconos SVG servidos localmente.`);
  }
}

// ---- Resultado ----
if (errores.length) {
  console.error('\n[check-csp] Build INCOMPATIBLE con la CSP estricta:\n');
  for (const e of errores) console.error(`  x ${e}`);
  console.error('');
  process.exit(1);
}

for (const a of avisos) console.log(`[check-csp] ${a}`);
console.log(
  `[check-csp] OK - index.html, ${bundles.length} bundles, ${hojas.length} hojas de estilo ` +
  "y las dos políticas declaradas son compatibles con la CSP estricta."
);
