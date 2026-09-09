#!/usr/bin/env node
/**
 * Verifica que el bundle de produccion sea compatible con la CSP estricta
 * declarada en deploy/nginx.conf:
 *
 *   script-src 'self'   -> sin 'unsafe-inline' ni 'unsafe-eval'
 *
 * Adaptado del script homonimo del frontend guia. Se ejecuta despues de
 * `ng build --configuration production` y convierte en error de build lo que de
 * otro modo solo se detectaria en la consola del navegador en produccion
 * (tipicamente: app sin CSS o app en blanco).
 *
 * Es la garantia mecanica del requisito de CSP: sin esto, la conformidad
 * dependeria de que nadie escriba un onclick por descuido.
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
// Los comentarios HTML se descartan ANTES de analizar. El script de la guia no
// lo hacia, y por eso un comentario que mencionase <script> o una URL externa
// bastaba para romper el build. Un comentario no lo ejecuta el navegador: no
// puede violar la CSP, y un verificador que se dispara con el no se acaba
// arreglando, se acaba desactivando.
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
    "(bloqueado por script-src 'self'; los atributos on* exigirian 'unsafe-hashes'). " +
    'Causa habitual: optimization.styles.inlineCritical quedo en true en angular.json, ' +
    'lo que reescribe el <link> de estilos como media="print" onload="this.media=\'all\'" ' +
    'y deja la app sin CSS en produccion.'
  );
}

if (/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(index)) {
  errores.push("index.html referencia un origen externo; la CSP solo permite 'self'.");
}

if (/javascript:/i.test(index)) {
  errores.push('index.html contiene una URL javascript: (bloqueada por la CSP).');
}

// ---- 2) bundles: sin evaluacion dinamica de codigo ----
const bundles = readdirSync(DIST).filter((f) => f.endsWith('.js'));
for (const f of bundles) {
  const js = readFileSync(join(DIST, f), 'utf8');
  if (/\beval\s*\(/.test(js)) {
    errores.push(`${f} usa eval() -> requeriria script-src 'unsafe-eval'.`);
  }
  if (/\bnew\s+Function\s*\(/.test(js)) {
    errores.push(`${f} usa new Function() -> requeriria script-src 'unsafe-eval'. ` +
      'Causa habitual: el compilador JIT de Angular entro al bundle (compilacion no-AOT).');
  }
}

// ---- 3) hojas de estilo: origenes remotos ----
// Anadido respecto al script de la guia: los iconos y las fuentes deben servirse
// del propio origen. Una url() remota en el CSS pasaria inadvertida en desarrollo
// (donde hay red) y fallaria en la red aislada de produccion.
const hojas = readdirSync(DIST).filter((f) => f.endsWith('.css'));
for (const f of hojas) {
  const css = readFileSync(join(DIST, f), 'utf8');
  for (const [, url] of css.matchAll(/url\(\s*['"]?(https?:\/\/[^)'"]+)/gi)) {
    errores.push(`${f} referencia el recurso remoto ${url} -> debe servirse localmente.`);
  }
}

// ---- 4) assets locales presentes ----
const rutaIconos = join(DIST, 'assets', 'icons');
if (!existsSync(rutaIconos)) {
  errores.push('No se copiaron los iconos a assets/icons: la interfaz quedaria sin simbolos.');
} else {
  const iconos = readdirSync(rutaIconos).filter((f) => f.endsWith('.svg'));
  if (iconos.length === 0) {
    errores.push('assets/icons esta vacio.');
  } else {
    avisos.push(`${iconos.length} iconos SVG servidos localmente.`);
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
  `[check-csp] OK - index.html, ${bundles.length} bundles y ${hojas.length} hojas de estilo ` +
  "compatibles con script-src 'self' y sin origenes externos."
);
