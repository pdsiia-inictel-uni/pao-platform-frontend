# Geoportal de Aguajales — Frontend

Interfaz web del geoportal de aguajales: visor de mapas público con capas KML,
inventario de palmeras, reporte y chat por vuelo, y área privada para publicar
proyectos y administrar usuarios.

## Tecnología

- Angular 21 (componentes standalone, signals)
- OpenLayers 10
- ngx-translate (español e inglés)
- Vitest
- Nginx (producción) con CSP estricta

## Inicio rápido

```powershell
npm ci
npm start            # http://localhost:4200
```

En desarrollo no hace falta un `.env`: el proxy usa `http://localhost:8000`. Para otro backend,
crear `.env` con `GEOPORTAL_API_TARGET=<url>`.

## Pruebas

```powershell
npx ng test --watch=false
npm run build:prod             # compila y verifica la CSP
npm audit --omit=dev
```

## Producción

Con el backend ya levantado (crea la red `geoportal`):

```bash
cp .env.production.example .env.production   # ajustar los valores
docker compose --env-file .env.production up -d --build
```

Toda la configuración está en `.env.production`: la compilación toma de ahí la URL pública del
backend y el contenedor el resto (`env_file`). `--env-file` solo hace falta para `GEOPORTAL_PORT`.

- `GEOPORTAL_PUBLIC_BACKEND_URL`: URL pública del backend, p. ej.
  `https://proyectos-didt.inictel-uni.edu.pe/api/geoportal-didt`. Queda fija en la compilación:
  tras cambiarla, volver a construir (`--build`).
- `GEOPORTAL_DOMAIN`: el mismo que en el backend.
- `GEOPORTAL_PORT`: puerto del servidor; cambiarlo si el proxy HTTPS ya usa el 80.
- `GEOPORTAL_TRUSTED_PROXY`: IP o rango del proxy HTTPS. Sin él, todos los visitantes comparten
  las cuotas y el bloqueo de ingreso.
- Los límites de subida (`GEOPORTAL_UPLOAD_MAX_BODY`, `GEOPORTAL_REPORT_MAX_BODY`) están en el
  `Dockerfile` y deben superar un poco los del backend.

---

Desarrollado por el equipo de **INICTEL-UNI**.
