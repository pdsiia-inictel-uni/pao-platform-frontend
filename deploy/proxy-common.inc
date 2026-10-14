# =============================================================================
#  Headers common to every proxy_pass.
#
#  In a separate file so that it is impossible to add a new route and forget
#  X-Forwarded-For: the per-IP quota of the backend depends on this header
#  arriving, and on it being written by this proxy and not by the client.
# =============================================================================

proxy_http_version 1.1;

proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;

# $proxy_add_x_forwarded_for APPENDS to the value the client sent. The backend
# keeps the FIRST element, so a client sending a forged X-Forwarded-For would
# dodge its quota. It is overwritten with the real address seen by Nginx, the
# only one that cannot be forged.
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-Host  $host;

# No proxied route serves WebSockets; Upgrade is not forwarded.
proxy_set_header Connection "";

# The response of the internal service must not overwrite the security headers
# this proxy already emitted.
proxy_hide_header X-Powered-By;
proxy_hide_header Server;
