// Production build. The backend's public URL comes from GEOPORTAL_PUBLIC_BACKEND_URL: the environment
// first (if not empty), then .env.production. Angular fixes it at build time.
// GEOPORTAL_UPSTREAM_URL (Dockerfile) is another thing: where Nginx sends /api inside Docker.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const NAME = 'GEOPORTAL_PUBLIC_BACKEND_URL';

function fromFile(file) {
  if (!existsSync(file)) return undefined;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(new RegExp(`^\\s*${NAME}\\s*=\\s*(.*?)\\s*$`));
    if (match) return match[1].replace(/^(['"])(.*)\1$/, '$2');
  }
  return undefined;
}

const raw = process.env[NAME] || fromFile('.env.production');
const url = (raw ?? '').trim().replace(/\/+$/, '');
if (!/^https?:\/\/[^\s/'"\\]+(\/[^\s'"\\]*)?$/.test(url)) {
  console.error(`[build-prod] Set ${NAME} (e.g. https://proyectos-didt.inictel-uni.edu.pe/api/geoportal-didt)`
    + ` in .env.production (see .env.production.example). Got: ${JSON.stringify(raw ?? '')}`);
  process.exit(1);
}
console.log(`[build-prod] ${NAME} = ${url}`);

const ng = createRequire(import.meta.url).resolve('@angular/cli/bin/ng.js');
execFileSync(process.execPath,
  [ng, 'build', '--configuration', 'production', '--define', `${NAME}=${JSON.stringify(url)}`],
  { stdio: 'inherit' });
