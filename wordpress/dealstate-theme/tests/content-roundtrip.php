<?php
/**
 * Content round trip: a design's demo listings, projects and agents saved through the store and read back must be the
 * same content (ids aside), pass the theme's checks, and give the ERP the platform's records.
 *
 *   wp eval-file tests/content-roundtrip.php <design> [out.json]
 *
 * Run in a throwaway WordPress (scripts/wordpress-test.sh): it deletes every listing and project first. Writes
 * the read-back content to out.json for the schema check (scripts/wp-content-check.mjs).
 *
 * @package DealState
 */

use DealState\Content\ErpRecord;
use DealState\Content\Model;
use DealState\Content\Store;
use DealState\Content\Validate;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.WP.AlternativeFunctions -- a command-line test.
$design = $args[0] ?? 'dev-skyline';
$out    = $args[1] ?? '';
$file   = DEALSTATE_DIST . '/designs/' . $design . '/demo/site.json';
if ( ! is_readable( $file ) ) {
	WP_CLI::error( "No demo for $design" );
}
$demo    = json_decode( (string) file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
$content = $demo['content'];
// The schema's default: a demo without agents has none.
$content['agents']    = $content['agents'] ?? array();
$content['countries'] = $content['countries'] ?? array();
$content['destinations'] = $content['destinations'] ?? array();
$content['insights']     = $content['insights'] ?? array();

foreach ( get_posts( array( 'post_type' => array( Model::PROPERTY, Model::PROJECT, Model::AGENT, Model::COUNTRY, Model::DESTINATION, Model::INSIGHT ), 'post_status' => 'any', 'posts_per_page' => -1, 'fields' => 'ids' ) ) as $id ) {
	wp_delete_post( $id, true );
}

$failures = array();
$fail     = static function ( string $message ) use ( &$failures ) {
	$failures[] = $message;
};

foreach ( $content['projects'] as $i => $project ) {
	$errors = Validate::project( $project );
	if ( $errors ) {
		$fail( "project {$project['slug']}: " . implode( '; ', $errors ) );
	}
	Store::save_project( $project + array( '_order' => $i ) );
}
foreach ( $content['properties'] as $i => $property ) {
	$errors = Validate::property( $property );
	if ( $errors ) {
		$fail( "property {$property['slug']}: " . implode( '; ', $errors ) );
	}
	Store::save_property( $property + array( '_order' => $i ) );
}
foreach ( $content['agents'] as $i => $agent ) {
	$errors = Validate::agent( $agent );
	if ( $errors ) {
		$fail( "agent {$agent['slug']}: " . implode( '; ', $errors ) );
	}
	Store::save_agent( $agent + array( '_order' => $i ) );
}
foreach ( $content['countries'] as $i => $country ) {
	$errors = Validate::country( $country );
	if ( $errors ) {
		$fail( "country {$country['slug']}: " . implode( '; ', $errors ) );
	}
	Store::save_country( $country + array( '_order' => $i ) );
}
foreach ( $content['destinations'] as $i => $destination ) {
	$errors = Validate::destination( $destination );
	if ( $errors ) {
		$fail( "destination {$destination['slug']}: " . implode( '; ', $errors ) );
	}
	Store::save_entry( Model::DESTINATION, $destination + array( '_order' => $i ) );
}
foreach ( $content['insights'] as $i => $insight ) {
	$errors = Validate::insight( $insight );
	if ( $errors ) {
		$fail( "insight {$insight['slug']}: " . implode( '; ', $errors ) );
	}
	Store::save_entry( Model::INSIGHT, $insight + array( '_order' => $i ) );
}

$back = Store::site_content();

/** Recursively sorts object keys, so key order does not matter. */
$canon = static function ( $value ) use ( &$canon ) {
	if ( ! is_array( $value ) ) {
		return $value;
	}
	if ( array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) {
		ksort( $value );
	}
	return array_map( $canon, $value );
};
$strip = static function ( array $c ): array {
	foreach ( $c['properties'] as &$p ) {
		unset( $p['property_id'] );
	}
	unset( $p );
	foreach ( $c['projects'] as &$project ) {
		foreach ( $project['units'] as &$unit ) {
			unset( $unit['property_id'] );
		}
		unset( $unit );
	}
	unset( $project );
	return $c;
};
$want = wp_json_encode( $canon( $strip( $content ) ) );
$got  = wp_json_encode( $canon( $strip( $back ) ) );
if ( $want !== $got ) {
	// The first difference, for the report.
	$at = 0;
	while ( $at < strlen( $want ) && $want[ $at ] === $got[ $at ] ) {
		++$at;
	}
	$fail( 'read back differs at ' . $at . ":\n  want …" . substr( $want, max( 0, $at - 120 ), 240 ) . "\n  got  …" . substr( $got, max( 0, $at - 120 ), 240 ) );
}

// Every listing and unit has an ERP record in the platform's format (compared with the platform's own code
// by scripts/wp-content-check.ts).
$records = 0;
$erp     = array();
foreach ( get_posts( array( 'post_type' => Model::PROPERTY, 'post_status' => 'publish', 'posts_per_page' => -1 ) ) as $post ) {
	$record = ErpRecord::record( $post );
	if ( ! $record ) {
		$fail( "no ERP record for {$post->post_name}" );
		continue;
	}
	++$records;
	$erp[] = $record;
	if ( $record['property_id'] !== $post->ID || false === strpos( $record['status'], ' · ' ) || '' === $record['url'] ) {
		$fail( "bad ERP record for {$post->post_name}: " . wp_json_encode( $record, JSON_UNESCAPED_UNICODE ) );
	}
}
$units = array_sum(
	array_map(
		static function ( $p ) {
			return count( $p['units'] );
		},
		$content['projects']
	)
);
if ( count( $content['properties'] ) + $units !== $records ) {
	$fail( "ERP records: want " . ( count( $content['properties'] ) + $units ) . ", got $records" );
}

if ( $out ) {
	file_put_contents( $out, wp_json_encode( array(
				'design'  => $design,
				'lang'    => Store::main_lang(),
				'content' => $back,
				'erp'     => $erp,
			), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) );
}
if ( $failures ) {
	WP_CLI::error( "$design: " . count( $failures ) . " failure(s)\n" . implode( "\n", $failures ) );
}
WP_CLI::success( sprintf( '%s: %d listings, %d projects, %d units, %d agents, %d countries, %d destinations, %d insights round-trip; %d ERP records', $design, count( $content['properties'] ), count( $content['projects'] ), $units, count( $content['agents'] ), count( $content['countries'] ), count( $content['destinations'] ), count( $content['insights'] ), $records ) );
