#!/usr/bin/env bash
# A throwaway WordPress with the DealState theme, for the theme's browser tests (scripts/qa-theme.mjs).
#
#   scripts/wordpress-test.sh [port]
#
# Needs php (8.0+, with mysqli), git, and a MariaDB/MySQL server where the user in WP_DB_USER/WP_DB_PASS
# (default dsb/dsb on 127.0.0.1) may create the database WP_DB_NAME (default dsb_wp; emptied first).
# Downloads WordPress (WP_VERSION, from its GitHub mirror) and WP-CLI into .tmp/wordpress, links the theme in,
# activates it and serves the site with PHP's built-in server on 127.0.0.1:<port> (default 8090) until
# stopped. The theme must be built first: composer install in the theme folder and npm run build:theme.
# Choose a design with: .tmp/wordpress/wp theme mod set dealstate_design <id>
# The admin password is WP_ADMIN_PASS (user "admin"), random when unset.
# WP_ELEMENTOR=<version> also installs and activates that version of the free Elementor (from wordpress.org).
set -euo pipefail

port="${1:-8090}"
root="$(cd "$(dirname "$0")/.." && pwd)"
dir="$root/.tmp/wordpress"
version="${WP_VERSION:-6.8.3}"
cli_version="${WP_CLI_VERSION:-2.12.0}"
db_name="${WP_DB_NAME:-dsb_wp}"
db_user="${WP_DB_USER:-dsb}"
db_pass="${WP_DB_PASS:-dsb}"
db_host="${WP_DB_HOST:-127.0.0.1}"
url="http://127.0.0.1:$port"

mkdir -p "$dir"
if [ ! -f "$dir/core/wp-includes/version.php" ] || ! grep -q "'$version'" "$dir/core/wp-includes/version.php"; then
  rm -rf "$dir/core"
  git -c advice.detachedHead=false clone -q --depth 1 --branch "$version" https://github.com/WordPress/WordPress "$dir/core"
fi
if [ ! -f "$dir/wp-cli-$cli_version.phar" ]; then
  curl -sSfL -o "$dir/wp-cli-$cli_version.phar" \
    "https://github.com/wp-cli/wp-cli/releases/download/v$cli_version/wp-cli-$cli_version.phar"
fi
cat > "$dir/wp" <<EOF
#!/usr/bin/env bash
exec php "$dir/wp-cli-$cli_version.phar" --allow-root --path="$dir/core" "\$@"
EOF
chmod +x "$dir/wp"
wp="$dir/wp"

php -r '
  $db = new mysqli($argv[1], $argv[2], $argv[3]);
  $db->query("DROP DATABASE IF EXISTS `" . $argv[4] . "`");
  $db->query("CREATE DATABASE `" . $argv[4] . "` CHARACTER SET utf8mb4");
' "$db_host" "$db_user" "$db_pass" "$db_name"
"$wp" config create --dbname="$db_name" --dbuser="$db_user" --dbpass="$db_pass" --dbhost="$db_host" \
  --skip-check --force --quiet
"$wp" config set WP_DEBUG true --raw --quiet
"$wp" config set WP_DEBUG_DISPLAY true --raw --quiet
"$wp" core install --url="$url" --title="DealState theme test" --admin_user=admin \
  --admin_password="${WP_ADMIN_PASS:-admin-$RANDOM-$RANDOM}" --admin_email=admin@example.test --skip-email --quiet
# Run outside a web server, the installer guesses the address from the folder ("/core"); set it as served.
"$wp" option update siteurl "$url" --quiet
"$wp" option update home "$url" --quiet
# WordPress would ask api.wordpress.org about updates on admin pages; the test needs none of that.
"$wp" config set AUTOMATIC_UPDATER_DISABLED true --raw --quiet
ln -sfn "$root/wordpress/dealstate-theme" "$dir/core/wp-content/themes/dealstate-theme"
"$wp" theme activate dealstate-theme --quiet
if [ -n "${WP_ELEMENTOR:-}" ]; then
  zip="$dir/elementor-$WP_ELEMENTOR.zip"
  if [ ! -f "$zip" ]; then
    curl -sSfL --retry 3 -o "$zip.part" "https://downloads.wordpress.org/plugin/elementor.$WP_ELEMENTOR.zip"
    mv "$zip.part" "$zip"
  fi
  rm -rf "$dir/core/wp-content/plugins/elementor"
  unzip -q "$zip" -d "$dir/core/wp-content/plugins"
  "$wp" plugin activate elementor --quiet
  # No onboarding screen or usage question in the editor.
  "$wp" option update elementor_onboarded 1 --quiet
  "$wp" option update elementor_tracker_notice 1 --quiet
  "$wp" option update elementor_allow_tracking no --quiet
fi
# The theme serves /en/… and /ar/…, which need "pretty" permalinks (it switches a site to them on activation).
"$wp" rewrite structure '/%postname%/' --quiet

echo "WordPress $version at $url (theme dealstate-theme)"
exec php -S "127.0.0.1:$port" -t "$dir/core"
