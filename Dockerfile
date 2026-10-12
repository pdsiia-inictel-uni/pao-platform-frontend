# =============================================================================
#  Frontend — build multi-etapa.
#
#  La etapa de compilación no llega a la imagen final: lo que se publica son
#  archivos estáticos y un Nginx, sin Node ni node_modules. Reduce la imagen de
#  cientos de megabytes a unas decenas y, sobre todo, elimina de producción todo
#  el árbol de dependencias de desarrollo.
# =============================================================================

# ---- Etapa 1: compilación ---------------------------------------------------
FROM node:22-alpine AS construccion

WORKDIR /app

# Se copian primero los manifiestos: mientras no cambien, Docker reutiliza la
# capa de `npm ci`, que es la parte lenta.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# `build:prod` encadena la compilación AOT con check:csp, así que un bundle
# incompatible con la CSP estricta rompe la construcción de la imagen en lugar
# de descubrirse como una pantalla en blanco en producción.
RUN npm run build:prod

# ---- Etapa 2: publicación ---------------------------------------------------
FROM nginx:1.27-alpine

# Configuración propia en lugar de la de ejemplo.
RUN rm -f /etc/nginx/conf.d/default.conf

COPY deploy/nginx.conf               /etc/nginx/conf.d/geoportal.conf
COPY deploy/proxy-comun.inc          /etc/nginx/conf.d/proxy-comun.inc
COPY deploy/cabeceras-seguridad.inc  /etc/nginx/conf.d/cabeceras-seguridad.inc
COPY --from=construccion /app/dist/frontend/browser /usr/share/nginx/html

# Nginx necesita escribir sus temporales y su PID; se le dan solo esos permisos.
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid

# Sin root: si alguien lograra ejecutar algo dentro del contenedor, lo haría con
# una cuenta sin privilegios.
USER nginx

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost/index.html || exit 1

CMD ["nginx", "-g", "daemon off;"]
