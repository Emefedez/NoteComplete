#!/bin/sh
set -eu
PORT=$1; CONF=${2:-}
[ -n "${JWT_SECRET:-}" ] || { echo "JWT_SECRET is not set" >&2; exit 2; }
N=/etc/euro-office/documentserver/nginx
cp -f "$N/ds.conf.tmpl" "$N/ds.conf"
sed -i "s/listen 0.0.0.0:80;/listen 0.0.0.0:$PORT;/; s/listen \[::\]:80 /listen [::]:$PORT /" "$N/ds.conf"
[ -n "$CONF" ] && [ -f "$CONF" ] && cp -f "$CONF" /etc/euro-office/documentserver/local-production-linux.json
ENTRY=/entrypoint.sh
# Only adapt the known 9.3.8 bootstrap. Leave the image intact and use its
# normal startup on other releases. Start the queue alongside PostgreSQL
# after ownership repair, and avoid launching a second Erlang VM to poll it.
if [ "$(sha256sum "$ENTRY" | cut -d' ' -f1)" = 7413a648233873109eb72ed0316cacbbc16609636ff8f9dd61003858e26c5c00 ] && command -v nc >/dev/null; then
  printf '{lookup, [file]}.\n' > /run/nc-rabbit.inetrc
  sed '
    /service postgresql start/i\
      runuser -u rabbitmq -- env ERL_INETRC=/run/nc-rabbit.inetrc rabbitmq-server -detached
    /rabbitmq-server -detached || return 1/d
    s/until runuser -u rabbitmq -- rabbitmqctl -q await_startup --timeout 5 .*; do/until nc -z -w 1 127.0.0.1 5672; do/
  ' "$ENTRY" > /run/nc-office-entry.sh
  ENTRY=/run/nc-office-entry.sh
fi
exec /usr/bin/env -i \
  PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin HOME=/root LANG=C.UTF-8 \
  EO_ROOT=/var/www/euro-office/documentserver EO_LOG=/var/log/euro-office/documentserver \
  EO_CONF=/etc/euro-office/documentserver COMPANY_NAME_LOW=euro-office PRODUCT_NAME_LOW=documentserver \
  JWT_ENABLED=true JWT_SECRET="$JWT_SECRET" ALLOW_PRIVATE_IP_ADDRESS=true \
  GENERATE_FONTS="${GENERATE_FONTS:-true}" PLUGINS_ENABLED=false \
  /bin/sh "$ENTRY"
