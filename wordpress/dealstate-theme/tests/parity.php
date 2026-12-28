<?php
/**
 * Checks the theme's PHP renderer against the Node renderer, with the fixtures `npm run build:theme` writes to
 * out/theme-fixtures, so the theme and the static sites cannot drift apart:
 *
 * 1. templates: every view the Node renderer gave mustache.js, rendered again with mustache.php;
 * 2. pages: every page of every demo site (both languages, 404s included), built from the site's config and
 *    content by the PHP view models and rendered with mustache.php.
 *
 * Both must give the same HTML, byte for byte.
 *
 *   php wordpress/dealstate-theme/tests/parity.php [fixtures folder]
 *
 * @package DealState
 */

define( 'DEALSTATE_CLI', true );

$theme = dirname( __DIR__ );
require $theme . '/vendor/autoload.php';
require $theme . '/inc/autoload.php';

use DealState\Render\Site;
use DealState\Templates;

/**
 * Prints where two HTML strings first differ.
 *
 * @param string $label    What was compared.
 * @param string $expected Node's HTML.
 * @param string $actual   PHP's HTML.
 */
function dealstate_report( string $label, string $expected, string $actual ): void {
	$at   = strspn( $actual ^ $expected, "\0" );
	$from = max( 0, $at - 80 );
	$show = static function ( string $html ) use ( $from ): string {
		return json_encode( substr( $html, $from, 200 ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE );
	};
	printf( "✗ %s differs at %d\n    js:  %s\n    php: %s\n", $label, $at, $show( $expected ), $show( $actual ) );
}

$fixtures = $argv[1] ?? dirname( $theme, 2 ) . '/out/theme-fixtures';
$files    = array_filter(
	glob( $fixtures . '/*.json' ),
	static function ( $file ) {
		return '.pages.json' !== substr( $file, -11 ) && 'formats.json' !== basename( $file );
	}
);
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
			dealstate_report( "{$design} {$entry->lang} /{$entry->path} {$entry->template}", $entry->html, $html );
		}
	}
	$failed += $bad;
	printf( "%s %s: %d/%d views identical\n", $bad ? '✗' : '✓', $design, count( $entries ) - $bad, count( $entries ) );
}
printf( "templates: %d of %d views identical to mustache.js\n\n", $total - $failed, $total );

$dist          = $theme . '/dist';
$runtime       = json_decode( (string) file_get_contents( $dist . '/runtime-strings.json' ), true, 512, JSON_THROW_ON_ERROR );
$page_failed   = 0;
$page_total    = 0;
foreach ( glob( $fixtures . '/*.pages.json' ) as $file ) {
	$fixture = json_decode( (string) file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
	$design  = $fixture['design'];
	$name    = basename( $file, '.pages.json' );
	$site    = new Site(
		$fixture['site']['config'],
		$fixture['site']['content'],
		json_decode( (string) file_get_contents( "{$dist}/designs/{$design}/manifest.json" ), true, 512, JSON_THROW_ON_ERROR ),
		json_decode( (string) file_get_contents( "{$dist}/designs/{$design}/strings.json" ), true, 512, JSON_THROW_ON_ERROR ),
		$runtime,
		Templates::design( $design, $dist ),
		array(
			'year'    => $fixture['year'],
			'assets'  => $fixture['assets'],
			'preload' => $fixture['preload'],
		)
	);
	$bad = 0;
	foreach ( $fixture['pages'] as $path => $expected ) {
		++$page_total;
		preg_match( '#^(en|ar)/(?:(.*)/)?(index|404)\.html$#', $path, $m );
		$lang = $m[1];
		if ( '404' === $m[3] ) {
			$html = $site->render_page( $lang, Site::not_found(), true );
		} else {
			$page = $site->page( $m[2] ?? '' );
			$html = $page ? $site->render_page( $lang, $page ) : '(no such page)';
		}
		if ( $html === $expected ) {
			continue;
		}
		++$bad;
		if ( $bad <= 3 ) {
			dealstate_report( "{$name} {$path}", $expected, $html );
		}
	}
	$page_failed += $bad;
	printf( "%s %s: %d/%d pages identical\n", $bad ? '✗' : '✓', $name, count( $fixture['pages'] ) - $bad, count( $fixture['pages'] ) );
}
printf( "pages: %d of %d pages identical to the Node renderer\n\n", $page_total - $page_failed, $page_total );

// 3. formatting: numbers, prices, dates and plurals beyond what the demos use.
$format_failed = 0;
$format_total  = 0;
$strings       = json_decode( (string) file_get_contents( "{$dist}/designs/dev-skyline/strings.json" ), true, 512, JSON_THROW_ON_ERROR );
foreach ( json_decode( (string) file_get_contents( $fixtures . '/formats.json' ), true, 512, JSON_THROW_ON_ERROR ) as $set ) {
	$locale = new DealState\Render\Locale( $set['lang'], $set['digits'], $strings[ $set['lang'] ] );
	$checks = array(
		'number'  => static function ( $v ) use ( $locale ) {
			return $locale->number( $v );
		},
		'number2' => static function ( $v ) use ( $locale ) {
			return $locale->number( $v, 2 );
		},
		'price'   => static function ( $v ) use ( $locale ) {
			return $locale->price( $v );
		},
		'period'  => static function ( $v ) use ( $locale ) {
			return $locale->period( $v );
		},
		'date'    => static function ( $v ) use ( $locale ) {
			return $locale->date( $v );
		},
		'plural'  => static function ( $v ) use ( $locale ) {
			return $locale->plural( 'bedrooms', $v );
		},
	);
	foreach ( $checks as $kind => $format ) {
		foreach ( $set[ $kind ] as list( $input, $expected ) ) {
			++$format_total;
			$actual = $format( $input );
			if ( $actual !== $expected ) {
				++$format_failed;
				printf( "✗ %s-%s %s(%s): js %s, php %s\n", $set['lang'], $set['digits'], $kind, json_encode( $input ), json_encode( $expected, JSON_UNESCAPED_UNICODE ), json_encode( $actual, JSON_UNESCAPED_UNICODE ) );
			}
		}
	}
}
printf( "formats: %d of %d values formatted as Node's Intl does\n", $format_total - $format_failed, $format_total );
exit( $failed || $page_failed || $format_failed || ! $page_total ? 1 : 0 );
