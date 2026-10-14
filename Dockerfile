# =============================================================================
#  Frontend — multi-stage build.
#
#  The build stage does not reach the final image: what gets published is
#  static files and an Nginx, without Node or node_modules. It shrinks the image
#  from hundreds of megabytes to a few tens and, above all, removes the whole
#  development dependency tree from production.
# =============================================================================

# ---- Stage 1: build ---------------------------------------------------------
FROM node:22-alpine AS build

WORKDIR /app

# The manifests are copied first: while they do not change, Docker reuses the
# `npm ci` layer, which is the slow part.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# `build:prod` chains the AOT build with check:csp, so a bundle incompatible
# with the strict CSP breaks the image build instead of being discovered as a
# blank screen in production.
RUN npm run build:prod

# ---- Stage 2: publication ---------------------------------------------------
FROM nginx:1.27-alpine

# Own configuration instead of the sample one.
RUN rm -f /etc/nginx/conf.d/default.conf

COPY deploy/nginx.conf            /etc/nginx/conf.d/geoportal.conf
COPY deploy/proxy-common.inc      /etc/nginx/conf.d/proxy-common.inc
COPY deploy/security-headers.inc  /etc/nginx/conf.d/security-headers.inc
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

# Nginx needs to write its temporary files and its PID; only those permissions.
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid

# No root: if someone managed to run something inside the container, it would
# be with an unprivileged account.
USER nginx

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost/index.html || exit 1

CMD ["nginx", "-g", "daemon off;"]
