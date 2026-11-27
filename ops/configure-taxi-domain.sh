#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo bash /var/www/taxi/ops/configure-taxi-domain.sh [email]"
  exit 1
fi

DOMAIN="rvrtaxi.site"
WWW_DOMAIN="www.rvrtaxi.site"
EMAIL="${1:-}"
NGINX_TARGET="/etc/nginx/sites-available/${DOMAIN}"
NGINX_ENABLED="/etc/nginx/sites-enabled/${DOMAIN}"
NGINX_SOURCE="/var/www/taxi/ops/taxi-app.nginx.conf"
ACME_ROOT="/var/www/html"

if [[ ! -f "${NGINX_SOURCE}" ]]; then
  echo "Missing source config: ${NGINX_SOURCE}"
  exit 1
fi

mkdir -p "${ACME_ROOT}/.well-known/acme-challenge"
if [[ -f "${NGINX_TARGET}" ]]; then
  cp "${NGINX_TARGET}" "${NGINX_TARGET}.bak.$(date +%s)"
fi

cat >"${NGINX_TARGET}" <<'EOF'
server {
  listen 80;
  listen [::]:80;
  server_name rvrtaxi.site www.rvrtaxi.site;
  location ^~ /.well-known/acme-challenge/ { root /var/www/html; }
  location / { return 503; }
}
EOF
ln -sfn "${NGINX_TARGET}" "${NGINX_ENABLED}"
nginx -t
systemctl reload nginx

certbot_args=(certonly --webroot -w "${ACME_ROOT}" -d "${DOMAIN}" -d "${WWW_DOMAIN}" --cert-name "${DOMAIN}" --non-interactive --agree-tos)
if [[ -n "${EMAIL}" ]]; then
  certbot_args+=(--email "${EMAIL}")
else
  certbot_args+=(--register-unsafely-without-email)
fi
certbot "${certbot_args[@]}"

install -m 0644 "${NGINX_SOURCE}" "${NGINX_TARGET}"
nginx -t
systemctl reload nginx

echo "HTTPS configured for https://${DOMAIN}; DNS should point to 3.66.232.196."
