# Headers for every proxy_pass. X-Forwarded-For is overwritten with the real
# client address: the backend's per-IP quota trusts it.
proxy_http_version 1.1;

proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-Host  $host;
proxy_set_header Connection "";

proxy_hide_header X-Powered-By;
proxy_hide_header Server;
