#!/bin/sh
set -eu
PORT=$1; CONF=${2:-}
[ -n "${JWT_SECRET:-}" ] || { echo "JWT_SECRET is not set" >&2; exit 2; }
N=/etc/euro-office/documentserver/nginx
cp -f "$N/ds.conf.tmpl" "$N/ds.conf"
sed -i "s/listen 0.0.0.0:80;/listen 0.0.0.0:$PORT;/; s/listen \[::\]:80 /listen [::]:$PORT /" "$N/ds.conf"
[ -n "$CONF" ] && [ -f "$CONF" ] && cp -f "$CONF" /etc/euro-office/documentserver/local-production-linux.json
exec /usr/bin/env -i \
  PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin HOME=/root LANG=C.UTF-8 \
  EO_ROOT=/var/www/euro-office/documentserver EO_LOG=/var/log/euro-office/documentserver \
  EO_CONF=/etc/euro-office/documentserver COMPANY_NAME_LOW=euro-office PRODUCT_NAME_LOW=documentserver \
  JWT_ENABLED=true JWT_SECRET="$JWT_SECRET" ALLOW_PRIVATE_IP_ADDRESS=true \
  GENERATE_FONTS="${GENERATE_FONTS:-true}" PLUGINS_ENABLED=false \
  /entrypoint.sh
