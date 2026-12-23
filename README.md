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
copy .env.example .env
npm start            # http://localhost:4200
```

## Pruebas

```powershell
npx ng test --watch=false
npm run build:prod             # compila y verifica la CSP
npm audit --omit=dev
```

## Producción

Copiar `.env.production.example` a `.env` en el servidor y ajustar sus valores:

```bash
docker build -t geoportal-frontend .
docker run -d --env-file .env -p 80:80 geoportal-frontend
```

- Con un proxy HTTPS delante, `GEOPORTAL_TRUSTED_PROXY` debe ser su IP o rango: sin él, todos
  los visitantes comparten las cuotas y el bloqueo de ingreso.
- `GEOPORTAL_UPLOAD_MAX_BODY` debe superar un poco `APP_VECTOR_MAX_SIZE_MB` +
  `APP_REPORTS_MAX_SIZE_MB` del backend; `GEOPORTAL_REPORT_MAX_BODY`, `APP_REPORTS_MAX_SIZE_MB`.

---

Desarrollado por el equipo de **INICTEL-UNI**.
