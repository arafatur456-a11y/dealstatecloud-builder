#!/usr/bin/env bash
# The release ZIP as a site would install it: unpacked into a theme folder of its own on the test WordPress
# (scripts/wordpress-test.sh; never into the dealstate-theme folder, which links to the source), activated with
# no settings of its own, given a demo with its WP-CLI importer, then its pages, stylesheet, fonts and runtime
# fetched. The source theme is active again afterwards.
#   scripts/wp-zip-test.sh [port]
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
url="http://127.0.0.1:${1:-8090}"
wp="$root/.tmp/wordpress/wp --path=$root/.tmp/wordpress/core"
zip="$root/out/theme/dealstate-theme.zip"
themes="$root/.tmp/wordpress/core/wp-content/themes"
slug=dealstate-release
test -f "$zip" || { echo "Build the ZIP first: npm run build:theme -- --zip" >&2; exit 1; }

tmp="$(mktemp -d)"
unzip -q "$zip" -d "$tmp"
for must in style.css readme.txt screenshot.jpg functions.php vendor/autoload.php dist/designs.json; do
  test -f "$tmp/dealstate-theme/$must" || { echo "✗ the ZIP has no $must" >&2; exit 1; }
done
for never in tests README.md composer.json; do
  test ! -e "$tmp/dealstate-theme/$never" || { echo "✗ the ZIP ships $never" >&2; exit 1; }
done
rm -rf "${themes:?}/$slug"
mv "$tmp/dealstate-theme" "$themes/$slug"
rm -rf "$tmp"

restore() {
  $wp theme activate dealstate-theme --quiet || true
  rm -rf "${themes:?}/$slug"
}
trap restore EXIT

$wp theme activate "$slug" --quiet
$wp option delete "theme_mods_$slug" --quiet >/dev/null 2>&1 || true
version="$($wp theme get "$slug" --field=version)"
$wp dealstate import agent-coast >/dev/null
$wp rewrite flush --quiet

fail=0
body="$(mktemp)"
fetch() { curl -s --noproxy '*' -o "$body" -w '%{http_code} %{content_type}' "$url$1"; }
for path in /en/ /ar/ /en/properties/ /ar/about/ /en/no-such-page/; do
  want=200; [ "$path" = /en/no-such-page/ ] && want=404
  got="$(fetch "$path")"
  css="$(grep -o "/wp-content/themes/$slug/dist/designs/agent-coast/site.css[^\"']*" "$body" | head -1 || true)"
  if [ "${got%% *}" != "$want" ] || [ -z "$css" ] || grep -qE '(Warning|Notice|Deprecated|Fatal error):' "$body"; then
    echo "✗ $path: $got, stylesheet ${css:-missing}"; fail=1
  else
    echo "✓ $path: $want, served from the $slug folder"
  fi
done
for asset in "$css" "$(grep -o "/wp-content/themes/$slug/dist/js/[^\"']*\.js[^\"']*" "$body" | head -1)" \
             "$(grep -o "/wp-content/themes/$slug/dist/fonts\.css[^\"']*" "$body" | head -1)"; do
  [ -n "$asset" ] || { echo "✗ an asset link is missing"; fail=1; continue; }
  code="$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "$url$asset")"
  [ "$code" = 200 ] && echo "✓ $asset" || { echo "✗ $asset: $code"; fail=1; }
done
rm -f "$body"
[ "$fail" = 0 ] && echo "The release ZIP (version $version) installs and serves its pages." || exit 1
