# =============================================================================
#  Cabeceras de seguridad del documento y de los estáticos.
#
#  En un archivo aparte porque Nginx NO hereda los add_header del nivel server
#  en cuanto un location declara uno propio (Cache-Control, por ejemplo). Antes
#  estaban solo en el server, y el index.html —servido desde un location con su
#  propio add_header— salía sin CSP. Todo location que declare un add_header
#  incluye este archivo.
#
#  Lo verifica scripts/check-csp.mjs: la política no puede contener 'unsafe-*'.
# =============================================================================

# CSP estricta. Nota por directiva:
#
#   script-src 'self'
#       Sin 'unsafe-inline' ni 'unsafe-eval': un XSS reflejado no puede ejecutar
#       nada.
#
#   style-src 'self' 'nonce-$request_id'
#       Angular inyecta los estilos de componente en etiquetas <style> y les
#       pone el nonce que lee de <app-root ngCspNonce>. Nginx sustituye el
#       marcador de index.html por $request_id —aleatorio, distinto en cada
#       respuesta— con sub_filter (ver nginx.conf). Así no hace falta
#       'unsafe-inline' y un estilo inyectado sin el nonce no se aplica.
#
#   img-src 'self' https://server.arcgisonline.com
#       'self' para los íconos y las teselas WMS del propio origen; el dominio
#       externo es el del mapa base satelital (ADR-02), la única dependencia de
#       internet en ejecución. Debe coincidir con
#       contextos/geovisor/infrastructure/mapa-base.config.ts.
#
#   connect-src 'self'
#       La API y el proxy de GeoServer comparten origen con la SPA: ninguna
#       petición XHR o fetch puede salir a otro destino.
#
#   frame-ancestors 'none'  -> nadie puede embeber el visor (clickjacking)
#   form-action 'self'      -> ningún formulario puede enviarse fuera
#   base-uri 'self'         -> impide reescribir el <base> y con él las rutas
#   object-src 'none'       -> sin plugins
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'nonce-$request_id'; img-src 'self' https://server.arcgisonline.com; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; media-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" always;

add_header X-Content-Type-Options    "nosniff" always;
add_header X-Frame-Options           "DENY" always;
add_header Referrer-Policy           "strict-origin-when-cross-origin" always;
add_header Permissions-Policy        "geolocation=(), camera=(), microphone=(), payment=(), usb=()" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
# Aísla el origen de ventanas abiertas por él y de recursos de terceros.
add_header Cross-Origin-Opener-Policy   "same-origin" always;
add_header Cross-Origin-Resource-Policy "same-origin" always;
