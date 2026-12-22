# Geoportal de Aguajales — Frontend

Interfaz web del geoportal de aguajales: visor de mapas público con capas raster,
inventario de palmeras, reporte PDF y chat por vuelo, y área privada para publicar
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

La documentación completa está en [CLAUDE.md](CLAUDE.md).

---

Desarrollado por el equipo de **INICTEL-UNI**.
