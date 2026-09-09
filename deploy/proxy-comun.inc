# =============================================================================
#  Cabeceras comunes de todo proxy_pass.
#
#  Están en un archivo aparte para que sea imposible añadir una ruta nueva y
#  olvidarse de X-Forwarded-For: la cuota por IP del backend depende de que esta
#  cabecera llegue, y de que la escriba este proxy y no el cliente.
# =============================================================================

proxy_http_version 1.1;

proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;

# $proxy_add_x_forwarded_for CONCATENA el valor que trajera el cliente. El
# backend se queda con el PRIMER elemento, así que un cliente que envíe una
# X-Forwarded-For falsa conseguiría eludir su cuota. Se sobrescribe con la
# dirección real observada por Nginx, que es la única no falsificable.
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-Host  $host;

# Ninguna ruta proxificada sirve WebSockets; no se reenvía Upgrade.
proxy_set_header Connection "";

# Que la respuesta del servicio interno no reescriba las cabeceras de seguridad
# que este proxy ya emitió.
proxy_hide_header X-Powered-By;
proxy_hide_header Server;
