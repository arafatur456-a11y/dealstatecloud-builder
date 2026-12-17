#!/usr/bin/env bash
# Serves an Apache-style export with real web servers in Docker and runs scripts/qa-hosts.mjs against each:
#   apache         php:7.4-apache, .htaccess honoured (a generic cPanel account)
#   nginx          nginx + php:7.4-fpm with the export's generated server block (<export>.nginx.conf)
#   openlitespeed  OpenLiteSpeed with lsphp 7.4 (reads only the rewrite rules of .htaccess files)
# Hostinger's shared and cloud plans run LiteSpeed Enterprise, which reads .htaccess like Apache: the apache run
# is the reference for it until the live check on a Hostinger account (docs/RELEASE-CHECKLIST.md).
#
#   scripts/cross-host.sh [apache] [nginx] [openlitespeed]      (default: all three)
# Needs Docker, Node with Playwright's Chromium, and the mock ERP on DSB_ERP_URL (default http://127.0.0.1:4180).
# Containers use the host network, so the bridge reaches the mock ERP on 127.0.0.1.
set -euo pipefail

cd "$(dirname "$0")/.."
ERP_URL="${DSB_ERP_URL:-http://127.0.0.1:4180}"
WORK="${DSB_HOSTS_DIR:-/tmp/dsb-hosts}"
SHOTS="${DSB_HOSTS_SHOTS:-}"
APACHE_IMAGE="${DSB_APACHE_IMAGE:-php:7.4-apache}"
FPM_IMAGE="${DSB_FPM_IMAGE:-php:7.4-fpm}"
NGINX_IMAGE="${DSB_NGINX_IMAGE:-nginx:1.27-alpine}"
OLS_IMAGE="${DSB_OLS_IMAGE:-litespeedtech/openlitespeed:1.7.19-lsphp74}"
servers=("$@")
[ ${#servers[@]} -eq 0 ] && servers=(apache nginx openlitespeed)

port_of() { case "$1" in apache) echo 8081 ;; nginx) echo 8082 ;; openlitespeed) echo 8088 ;; esac; }

cleanup() { docker rm -f dsb-apache dsb-fpm dsb-nginx dsb-ols >/dev/null 2>&1 || true; }
trap cleanup EXIT

# One export per server, each its own ERP site, answering on its own port.
export_for() {
  local server="$1" port="$2" root="$WORK/$1"
  npm run --silent export -- dev-skyline --host apache --domain https://aurum.example \
    --site-id "dsb-$server" --site-url "http://127.0.0.1:$port" --erp "$ERP_URL" \
    --nginx-root /var/www/site --php-fpm 127.0.0.1:9000 >/dev/null
  rm -rf "$root" && mkdir -p "$WORK" && cp -r "out/export/dsb-$server-apache" "$root"
  # The web server's PHP user keeps the lead queue there.
  chmod -R a+rwX "$root/erp-bridge/storage"
  chmod -R a+rX "$root"
}

wait_for() {
  for _ in $(seq 1 60); do
    curl -sf -o /dev/null "$1" && return 0
    sleep 1
  done
  echo "✗ $1 did not answer" >&2
  return 1
}

failed=()
for server in "${servers[@]}"; do
  port="$(port_of "$server")"
  [ -n "$port" ] || { echo "unknown server: $server" >&2; exit 2; }
  echo "=== $server on port $port"
  export_for "$server" "$port"
  root="$WORK/$server"
  mode=full
  case "$server" in
    apache)
      docker run -d --name dsb-apache --network host -e SITE_ROOT=/var/www/site -e SITE_PORT="$port" \
        -v "$root:/var/www/site" -v "$PWD/scripts/hosts/apache.conf:/etc/apache2/sites-enabled/dsb.conf:ro" \
        "$APACHE_IMAGE" sh -c "a2enmod -q rewrite headers deflate && sed -i 's/^Listen 80$/# Listen 80/' /etc/apache2/ports.conf && exec apache2-foreground" >/dev/null
      ;;
    nginx)
      sed "s/listen 80;/listen $port;/" "out/export/dsb-nginx-apache.nginx.conf" > "$WORK/nginx.conf"
      docker run -d --name dsb-fpm --network host -v "$root:/var/www/site" "$FPM_IMAGE" >/dev/null
      docker run -d --name dsb-nginx --network host -v "$root:/var/www/site:ro" \
        -v "$WORK/nginx.conf:/etc/nginx/conf.d/default.conf:ro" "$NGINX_IMAGE" >/dev/null
      ;;
    openlitespeed)
      mode=rewrite
      docker run -d --name dsb-ols --network host -v "$root:/usr/local/lsws/Example/html" \
        -v "$PWD/scripts/hosts/openlitespeed-vhconf.conf:/usr/local/lsws/conf/vhosts/Example/vhconf.conf:ro" \
        "$OLS_IMAGE" >/dev/null
      ;;
  esac
  if wait_for "http://127.0.0.1:$port/en/" &&
    node scripts/qa-hosts.mjs --url "http://127.0.0.1:$port" --dir "$root" --erp "$ERP_URL" --name "$server" \
      --htaccess "$mode" ${SHOTS:+--shots "$SHOTS"}; then
    :
  else
    failed+=("$server")
    docker logs "dsb-${server/openlitespeed/ols}" 2>&1 | tail -20 || true
  fi
  cleanup
done

if [ ${#failed[@]} -gt 0 ]; then
  echo "✗ cross-host checks failed on: ${failed[*]}" >&2
  exit 1
fi
echo "✓ cross-host checks passed on: ${servers[*]}"
