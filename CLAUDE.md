# Frontend - Geoportal de Aguajales (INICTEL-UNI)

Documentación oficial del frontend. Para la API, ver `../backend/CLAUDE.md`.

## 1. Propósito

Aplicación web del geoportal, con dos partes:

- **Pública:** portada y visor de mapas de los proyectos publicados. Muestra
  el inventario de palmeras de Telepalma (KML), el reporte de cada vuelo y
  un chat sobre ese reporte. Cada proyecto tiene una sola capa KML y un solo
  reporte `datos_vuelo.json` (no se acepta ningún otro formato); en su ficha se
  eliminan y se suben de nuevo.
- **Privada:** los publicadores crean y publican sus proyectos (KML y JSON); el
  administrador gestiona todos los proyectos y las cuentas.

## 2. Tecnología

| Área | Herramientas |
|---|---|
| Framework | Angular 21: componentes standalone, signals, `ChangeDetectionStrategy.OnPush` |
| Mapas | OpenLayers 10 |
| Idiomas | ngx-translate, `public/i18n/es.json` y `en.json` |
| Pruebas | Vitest (`ng test`) |
| Producción | Nginx en Docker, sin Node en la imagen final |

No se usa ninguna librería de componentes de interfaz: botones, campos, diálogos y
avisos son propios.

## 3. Arquitectura

Cada contexto vive en `src/app/<contexto>/` y se divide en capas:
`domain → application → infrastructure → presentation`.

| Contexto | Responsabilidad |
|---|---|
| `shared` | Encabezado, pie, diálogo de confirmación, modal, avisos, íconos, idioma, interceptores HTTP |
| `identity` | Ingreso, cuenta, usuarios (administrador), sesión y guards de rutas |
| `home` | Portada |
| `projects` | Lista de proyectos, formulario de publicación, página del proyecto, vista previa del reporte, inventario de palmeras, capas KML |
| `reports` | Vuelos, estado del reporte y chat |
| `map-viewer` | El visor: mapa, capas, medición, coordenadas y acceso al chat |

Reglas:

- OpenLayers se usa solo en `map-viewer/infrastructure` y en las fábricas de capas
  (`*-layer.factory.ts`). Ninguna vista ni componente lo importa; `application/` solo usa
  su tipo `Coordinate`.
- `domain/` contiene funciones puras, sin Angular ni OpenLayers (por ejemplo,
  `projects/domain/model/palm-inventory.ts`).
- Cada llamada a la API pasa por un cliente de `infrastructure/` (`*-api.ts`).
- Una regla se escribe una sola vez:

| Regla | Archivo |
|---|---|
| Formatos y tamaños que se aceptan (deben coincidir con el backend) | `projects/domain/model/upload-file.ts` |
| Especies, colores y niveles de confianza | `projects/domain/model/palm-inventory.ts` |
| Búsqueda sin acentos ni mayúsculas | `shared/domain/model/search-text.ts` |
| Qué errores HTTP muestra cada pantalla | `shared/infrastructure/http-errors.ts` |

### El visor

La vista `map-viewer.ts` solo coordina; cada pieza tiene una responsabilidad:

| Pieza | Responsabilidad |
|---|---|
| `application/project-layers.store.ts` | Capas KML visibles, leyenda por especie y palmera seleccionada |
| `application/project-flights.store.ts` | Vuelos, avance de la indexación, fotos en el mapa y foto seleccionada |
| `application/project-upload.store.ts` | Subida del KML; vista previa y confirmación del reporte |
| `infrastructure/map.service.ts` | Único dueño del mapa de OpenLayers |
| `infrastructure/anchored-panel.ts` | Panel anclado a un punto del mapa |
| `infrastructure/panel-preference.ts` | Recuerda si el usuario ocultó el panel lateral |
| `presentation/components/` | Barra de herramientas, pestañas, robot del chat y coordenadas |

Los almacenes se crean y se destruyen con el visor (`providers` del componente).

## 4. Rutas

| Ruta | Acceso |
|---|---|
| `/home` | Público |
| `/viewer` | Público |
| `/sign-in` | Solo visitantes |
| `/account` | Usuario con sesión |
| `/projects`, `/projects/new`, `/projects/:id` | Publicador y administrador |
| `/users` | Administrador |

Las restricciones están en `identity/application/guards.ts`; el backend las vuelve a
comprobar en cada petición.

`/viewer?project=7` abre ese proyecto y `/viewer?project=7&chat=1` abre también su chat. Los
parámetros se aplican una vez y se quitan de la dirección.

Mientras un reporte se indexa, el visor y la ficha del proyecto consultan su avance cada
1,5 s, hasta 10 minutos, y muestran el porcentaje.

## 5. Diseño de interfaz

El objetivo es evitar el «estrés visual»: pocas acciones visibles, textos cortos y
nada que no aporte.

- **Tipografía:** solo Inter, incluida en `src/fonts` (sin CDN). Escala de tamaños en
  `src/styles.scss`: `--texto-xs` 12 px, `--texto-sm` 13, `--texto-base` 15,
  `--texto-lg` 17, `--texto-xl` 20, `--texto-2xl` 26, `--texto-cifra` 36. No usar
  tamaños sueltos.
- **Controles:** alto `--alto-control` (36 px) y `--alto-control-sm` (30 px). Botones
  con la clase global `.btn` y sus variantes.
- **Campos:** contorno con etiqueta flotante (`.input-field`, `.text-field`), con
  `placeholder=" "` para que la etiqueta suba al escribir. Contraseñas con `.secret` y
  el botón de ojo `.secret__eye`.
- **Confirmaciones:** `app-confirmation-dialog`, nunca `window.confirm`.
- **Avisos** (`app-toast-stack`): barra de color sólido con texto blanco y botón «Cerrar»,
  arriba y centrada. Sin íconos, para que se lean aunque el servidor no responda.
- **Sin franjas laterales de color** en avisos, tarjetas ni filas seleccionadas: la
  selección se marca con el fondo.
- **Robot del chat:** saluda con «¡Pregúntame!» 6 segundos, una vez por proyecto y solo si
  el chat está disponible.
- **Animaciones:** pocas y breves; todas respetan `prefers-reduced-motion`.
- **Íconos:** SVG en `src/assets/icons`, usados con `<app-icon name="…">`. Para uno
  nuevo, agregar el SVG y su regla `.mi-<nombre>` en `src/fonts/fonts.css`.
- **Colores de especies:** los mismos que el informe de Telepalma (Huasaí morado,
  Ungurahui azul, Aguaje dorado), definidos en `palm-inventory.ts`.
- **Responsive:** cada pantalla funciona desde móvil hasta escritorio.
- **Comentarios:** breves, solo cuando explican el porqué; sin separadores decorativos.
- **Presupuesto:** cada componente tiene como máximo 8 kB de estilos (aviso del build).

## 6. Idiomas

- Todo texto visible va en `es.json` **y** `en.json`, con las mismas claves. Español
  es el idioma principal.
- Los textos se usan con la tubería `translate` o con `TranslateService`.
- Un texto que deja de usarse se elimina de los dos archivos.

## 7. Configuración

La aplicación solo usa rutas relativas (`src/environments/environment.ts`): la misma
compilación sirve en cualquier entorno.

### Local

`.env.example` → copiar a `.env`. Lo lee `proxy.conf.mjs`, que reenvía las peticiones
del servidor de desarrollo:

| Variable | Valor por defecto |
|---|---|
| `GEOPORTAL_API_TARGET` | `http://localhost:8000` (backend) |

### Producción

`.env.production` → copiar a `.env` en el servidor. Lo usa el contenedor
Nginx; los valores por defecto están en el `Dockerfile`.

| Variable | Uso | Por defecto |
|---|---|---|
| `GEOPORTAL_SERVER_NAME` | Nombre público del sitio | `_` (cualquiera) |
| `GEOPORTAL_BACKEND_URL` | Backend en la red interna | `http://backend:8000` |
| `GEOPORTAL_UPLOAD_MAX_BODY` | Tamaño máximo de una subida (KML y reporte juntos) | `32m` |
| `GEOPORTAL_REPORT_MAX_BODY` | Tamaño máximo de un reporte | `6m` |

El primero debe quedar un poco por encima de `APP_VECTOR_MAX_SIZE_MB` +
`APP_REPORTS_MAX_SIZE_MB` del backend; el segundo, de `APP_REPORTS_MAX_SIZE_MB`.

## 8. Desarrollo local

```powershell
cd C:\PROJECTS\pao\frontend
npm ci
copy .env.example .env
npm start                      # http://localhost:4200
```

Requiere el backend en el puerto 8000 (ver `../backend/CLAUDE.md`). El proxy
reproduce la topología de producción: un solo origen para la aplicación y la API.

## 9. Producción

```bash
docker build -t geoportal-frontend .
docker run -d --env-file .env -p 80:80 geoportal-frontend
```

- La imagen compila con Node y publica solo los archivos estáticos con un Nginx sin
  privilegios de root.
- Nginx es la única entrada pública: reenvía `/api` al backend.
- Aplica cuotas por IP (10 peticiones por segundo a la API y 6 subidas por minuto), límites
  de tamaño y cabeceras de seguridad.
- El HTTPS se termina delante de este contenedor.

Archivos en `deploy/`:

| Archivo | Contenido |
|---|---|
| `templates/geoportal.conf.template` | Rutas, cuotas y límites (con las variables `GEOPORTAL_*`) |
| `security-headers.inc` | CSP y demás cabeceras de seguridad |
| `proxy-common.inc` | Cabeceras de reenvío hacia los servicios internos |

## 10. Seguridad

- **CSP estricta:** sin `unsafe-inline` ni `unsafe-eval`. Los estilos de los
  componentes llevan un nonce distinto en cada respuesta, que Nginx escribe en
  `index.html`. `npm run check:csp` hace fallar el build si algo la rompe.
- **Único origen externo:** el mapa base satelital (`server.arcgisonline.com`),
  declarado en la CSP y en `map-viewer/infrastructure/base-map.config.ts`.
- **Datos de usuario como texto:** nombres, descripciones y atributos de los KML se
  muestran siempre como texto. No se usa `innerHTML` ni se omite el saneado de Angular.
- **Sesión:** cookie `HttpOnly` que pone el backend; la aplicación no guarda tokens.
- **Dependencias:** `npm audit --omit=dev` debe dar 0 vulnerabilidades antes de cada
  versión.

## 11. Pruebas y calidad

```powershell
npx ng test --watch=false      # pruebas (Vitest)
npm run build:prod             # build de producción + verificación de CSP
npm audit --omit=dev           # vulnerabilidades
```

Las pruebas están junto al código (`*.spec.ts`). Una pieza nueva con lógica (almacén,
función de dominio o componente con estados) lleva la suya.

## 12. Antes de entregar un cambio

1. Pasan las pruebas, el build de producción y `check:csp`.
2. Los textos nuevos están en `es.json` y `en.json`; los que ya no se usan, eliminados.
3. Solo tipografía Inter y tamaños de la escala; ningún estilo en línea que viole la CSP.
4. Sin librerías de interfaz nuevas; OpenLayers solo donde indica la sección 3.
5. La pantalla se revisó en móvil y escritorio.
6. Las variables nuevas están en `proxy.conf.mjs` o en la plantilla de Nginx, y en las
   dos plantillas `.env`.
