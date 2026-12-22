# Frontend: build with Node, serve static files with an unprivileged Nginx.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# build:prod also runs check:csp: an incompatible bundle breaks the image build.
RUN npm run build:prod

FROM nginx:1.27-alpine

# Runtime settings (override with `docker run --env-file .env`).
ENV GEOPORTAL_SERVER_NAME=_ \
    GEOPORTAL_BACKEND_URL=http://backend:8000 \
    GEOPORTAL_GEOSERVER_URL=http://geoserver:8080 \
    GEOPORTAL_UPLOAD_MAX_BODY=205m \
    GEOPORTAL_REPORT_MAX_BODY=26m \
    NGINX_ENVSUBST_FILTER=^GEOPORTAL_

RUN rm -f /etc/nginx/conf.d/default.conf
COPY deploy/templates/                /etc/nginx/templates/
COPY deploy/proxy-common.inc          /etc/nginx/conf.d/proxy-common.inc
COPY deploy/security-headers.inc      /etc/nginx/conf.d/security-headers.inc
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /etc/nginx/conf.d \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid

USER nginx
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost/index.html || exit 1

CMD ["nginx", "-g", "daemon off;"]
