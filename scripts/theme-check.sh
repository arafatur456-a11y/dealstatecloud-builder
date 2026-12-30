#!/usr/bin/env bash
# Theme Check (the WordPress.org review plugin) on the release ZIP, unpacked into its own theme folder of the
# test WordPress (scripts/wordpress-test.sh). Fails on any REQUIRED result except the ones this theme accepts
# on purpose (see docs/RELEASE-CHECKLIST.md, "WordPress theme"):
#   - register_post_type / register_taxonomy / add_role: the theme owns the listing model and the agent and
#     developer roles (it is set up by DealState, not offered in the WordPress.org directory);
#   - ini_set: Html::json() sets serialize_precision for one json_encode call and restores it, so numbers
#     print exactly as the JavaScript runtime prints them;
#   - unsplash.com: agent-copper's demo photos are from Unsplash, under the Unsplash License (not GPL), and
#     credited in its demo/media/unsplash-credits.json; readme.txt says so, and a site replaces them.
#   - content.xml and customizer.dat: the demo packages for the One Click Demo Import plugin (demo-import.php), which
#     must be in the theme to appear in its panel. Accepted only in dist/designs/<design>/demo-import/.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
wp="$root/.tmp/wordpress/wp --path=$root/.tmp/wordpress/core"
zip="$root/out/theme/dealstate-theme.zip"
themes="$root/.tmp/wordpress/core/wp-content/themes"
test -f "$zip" || { echo "Build the ZIP first: npm run build:theme -- --zip" >&2; exit 1; }

$wp plugin is-installed theme-check 2>/dev/null || $wp plugin install https://downloads.wordpress.org/plugin/theme-check.zip --quiet
$wp plugin activate theme-check --quiet

tmp="$(mktemp -d)"
unzip -q "$zip" -d "$tmp"
rm -rf "$themes/dealstate-release"
mv "$tmp/dealstate-theme" "$themes/dealstate-release"
rm -rf "$tmp"

# Theme Check names these files without their folder, so their place is checked here.
packages='content\.xml XML file found|customizer\.dat Customizer import file found'
stray="$(cd "$themes/dealstate-release" && find . -type f \( -iname '*.xml' -o -iname '*.dat' \) |
  grep -Ev '^\./dist/designs/[a-z0-9-]+/demo-import/(content\.xml|customizer\.dat)$' || true)"

report="$($wp theme-check run dealstate-release 2>&1 | sed 's/<[^>]*>//g' || true)"
rm -rf "$themes/dealstate-release"
$wp plugin deactivate theme-check --quiet

echo "$report" | grep -E '^(REQUIRED|WARNING)' | cut -c1-240 || true
accepted='register_post_type\(\)|register_taxonomy\(\)|add_role\(\)|Found ini_set in the file inc/Render/Html\.php|Found a reference to unsplash\.com'
[ -n "$stray" ] || accepted="$accepted|$packages"
left="$(echo "$report" | grep '^REQUIRED' | grep -Ev "$accepted" || true)"
[ -z "$stray" ] || printf '\nXML or DAT files outside the demo packages:\n%s\n' "$stray"
if [ -n "$left" ]; then
  echo; echo "Theme Check: REQUIRED results to fix:"; echo "$left" | cut -c1-400
  exit 1
fi
echo; echo "Theme Check: no REQUIRED result beyond the accepted ones."
