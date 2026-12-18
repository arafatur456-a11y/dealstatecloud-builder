<?php
/**
 * Renders every view the Node renderer recorded (out/theme-fixtures, from `npm run build:theme`) again with
 * mustache.php and requires the same HTML, so the theme and the static sites cannot drift apart.
 *
 *   php wordpress/dealstate-theme/tests/parity.php [fixtures folder]
 *
 * @package DealState
 */

define( 'DEALSTATE_CLI', true );

$theme = dirname( __DIR__ );
require $theme . '/vendor/autoload.php';
require $theme . '/inc/ViewList.php';
require $theme . '/inc/ViewString.php';
require $theme . '/inc/Templates.php';

use DealState\Templates;

$fixtures = $argv[1] ?? dirname( $theme, 2 ) . '/out/theme-fixtures';
$files    = glob( $fixtures . '/*.json' );
if ( ! $files ) {
	fwrite( STDERR, "No fixtures in {$fixtures}: run npm run build:theme first\n" );
	exit( 1 );
}

$failed = 0;
$total  = 0;
foreach ( $files as $file ) {
	$design    = basename( $file, '.json' );
	$templates = Templates::design( $design, $theme . '/dist' );
	$entries   = json_decode( (string) file_get_contents( $file ), false, 512, JSON_THROW_ON_ERROR );
	$bad       = 0;
	foreach ( $entries as $entry ) {
		++$total;
		$view = Templates::view( $entry->view );
		$html = 'layout' === $entry->template
			? $templates->partial( 'layout', $view )
			: $templates->section( $entry->template, $view );
		if ( $html === $entry->html ) {
			continue;
		}
		++$bad;
		if ( $bad <= 3 ) {
			$at = strspn( $html ^ $entry->html, "\0" );
			$from = max( 0, $at - 80 );
			printf(
				"✗ %s %s /%s %s differs at %d\n    js:  %s\n    php: %s\n",
				$design,
				$entry->lang,
				$entry->path,
				$entry->template,
				$at,
				json_encode( substr( $entry->html, $from, 200 ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE ),
				json_encode( substr( $html, $from, 200 ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE )
			);
		}
	}
	$failed += $bad;
	printf( "%s %s: %d/%d views identical\n", $bad ? '✗' : '✓', $design, count( $entries ) - $bad, count( $entries ) );
}
printf( "%d of %d views identical to mustache.js\n", $total - $failed, $total );
exit( $failed ? 1 : 0 );
