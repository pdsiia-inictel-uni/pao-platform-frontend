# =============================================================================
#  Security headers of the document and of the static files.
#
#  In a separate file because Nginx does NOT inherit the add_header of the
#  server level as soon as a location declares its own (Cache-Control, for
#  example). They used to be only in the server block, and index.html —served
#  from a location with its own add_header— went out without a CSP. Every
#  location declaring an add_header includes this file.
#
#  Checked by scripts/check-csp.mjs: the policy cannot contain 'unsafe-*'.
# =============================================================================

# Strict CSP. Notes per directive:
#
#   script-src 'self'
#       Without 'unsafe-inline' or 'unsafe-eval': a reflected XSS cannot run
#       anything.
#
#   style-src 'self' 'nonce-$request_id'
#       Angular injects the component styles in <style> tags and gives them the
#       nonce it reads from <app-root ngCspNonce>. Nginx replaces the placeholder
#       of index.html with $request_id —random, different in every response—
#       with sub_filter (see nginx.conf). So 'unsafe-inline' is not needed and
#       a style injected without the nonce is not applied.
#
#   img-src 'self' https://server.arcgisonline.com
#       'self' for the icons and the WMS tiles of the same origin; the external
#       domain is the one of the satellite base map (ADR-02), the only internet
#       dependency at run time. It must match
#       src/app/map-viewer/infrastructure/base-map.config.ts.
#
#   connect-src 'self'
#       The API and the GeoServer proxy share the origin of the SPA: no XHR or
#       fetch request can go anywhere else.
#
#   frame-ancestors 'none'  -> nobody can embed the viewer (clickjacking)
#   form-action 'self'      -> no form can be submitted elsewhere
#   base-uri 'self'         -> prevents rewriting <base> and with it the routes
#   object-src 'none'       -> no plugins
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'nonce-$request_id'; img-src 'self' https://server.arcgisonline.com; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; media-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" always;

add_header X-Content-Type-Options    "nosniff" always;
add_header X-Frame-Options           "DENY" always;
add_header Referrer-Policy           "strict-origin-when-cross-origin" always;
add_header Permissions-Policy        "geolocation=(), camera=(), microphone=(), payment=(), usb=()" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
# Isolates the origin from windows it opens and from third party resources.
add_header Cross-Origin-Opener-Policy   "same-origin" always;
add_header Cross-Origin-Resource-Policy "same-origin" always;
