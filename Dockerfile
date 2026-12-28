# Build with Node, serve with an unprivileged Nginx.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The public URL of the backend is read from .env.production (the only .env file copied);
# --build-arg GEOPORTAL_PUBLIC_BACKEND_URL=... overrides it.
ARG GEOPORTAL_PUBLIC_BACKEND_URL
# Also checks the CSP.
RUN npm run build:prod

FROM nginx:stable-alpine

ENV GEOPORTAL_DOMAIN=_ \
    GEOPORTAL_BASE_PATH=/geoportal-didt \
    GEOPORTAL_API_BASE_PATH=/api/geoportal-didt \
    GEOPORTAL_UPSTREAM_URL=http://backend:8000 \
    GEOPORTAL_TRUSTED_PROXY=127.0.0.1 \
    GEOPORTAL_UPLOAD_MAX_BODY=32m \
    GEOPORTAL_REPORT_MAX_BODY=6m \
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
    CMD wget --quiet --tries=1 --spider http://127.0.0.1/index.html || exit 1

CMD ["nginx", "-g", "daemon off;"]
