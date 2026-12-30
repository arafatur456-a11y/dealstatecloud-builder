<?php
/**
 * A design's package for the One Click Demo Import plugin (see demo-import.php): content.xml, customizer.dat,
 * media.json and demo.json, written from the design's demo.
 *
 *   php wordpress/dealstate-theme/tests/demo-package.php <design> <folder> [--check]
 *
 * The posts, meta and terms come from the theme's own code (Content\Store, Site\Pages, Editor\Document,
 * Site\Importer) run against a small in-memory WordPress below, so the package holds what an import saves. The
 * output does not change from run to run; --check compares the folder with it. Needs the built theme, not WordPress.
 *
 * @package DealState
 */

// phpcs:disable -- a command-line tool with stand-ins for WordPress functions.

define( 'DEALSTATE_CLI', true );
define( 'ABSPATH', __DIR__ . '/' );
define( 'DEALSTATE_DIR', dirname( __DIR__ ) );
define( 'DEALSTATE_DIST', DEALSTATE_DIR . '/dist' );
const DSB_SITE = 'https://your-site.example';

/** The in-memory WordPress. */
final class Memory {
	public static $posts = array();
	public static $meta  = array();
	public static $terms = array();
	public static $of    = array();
	public static $mods  = array();
	public static $opts  = array();
}
class WP_Term {
	public $term_id;
	public $slug;
	public $name;
	public $taxonomy;
	public $meta = array();
}
class WP_Error {}

function wp_slash( $v ) { return $v; }
function wp_json_encode( $v, $f = 0 ) { return json_encode( $v, $f ); }
function is_wp_error( $v ) { return $v instanceof WP_Error; }
function sanitize_title( $t ) { return trim( (string) preg_replace( '/[^a-z0-9]+/', '-', strtolower( (string) $t ) ), '-' ); }
function get_user_locale() { return 'en_US'; }
function get_theme_file_uri( $p = '' ) { return DSB_SITE . '/wp-content/themes/dealstate-theme/' . ltrim( $p, '/' ); }
function get_theme_mod( $k, $d = false ) { return Memory::$mods[ $k ] ?? $d; }
function set_theme_mod( $k, $v ) { Memory::$mods[ $k ] = $v; }
function update_option( $k, $v ) { Memory::$opts[ $k ] = $v; }
function wp_insert_post( $post ) {
	$id                    = count( Memory::$posts ) + 1;
	Memory::$posts[ $id ] = array( 'ID' => $id ) + $post;
	return $id;
}
function get_post_field( $f, $id ) { return Memory::$posts[ $id ][ $f ] ?? ''; }
function update_post_meta( $id, $k, $v ) { Memory::$meta[ $id ][ $k ] = $v; }
function delete_post_meta( $id, $k ) { unset( Memory::$meta[ $id ][ $k ] ); }
function get_post_meta( $id, $k ) { return Memory::$meta[ $id ][ $k ] ?? ''; }
function delete_post_thumbnail() {}
function get_posts() { return array(); }
function get_term_by( $field, $slug, $tax ) { return Memory::$terms[ $tax ][ $slug ] ?? false; }
function wp_insert_term( $name, $tax, $args ) {
	$term           = new WP_Term();
	$term->term_id  = 1 + array_sum( array_map( 'count', Memory::$terms ) );
	$term->slug     = $args['slug'];
	$term->name     = $name;
	$term->taxonomy = $tax;

	Memory::$terms[ $tax ][ $term->slug ] = $term;
	return array( 'term_id' => $term->term_id );
}
function get_term( $id ) {
	foreach ( Memory::$terms as $terms ) {
		foreach ( $terms as $term ) {
			if ( $term->term_id === $id ) {
				return $term;
			}
		}
	}
	return null;
}
function update_term_meta( $id, $k, $v ) { get_term( $id )->meta[ $k ] = $v; }
function wp_set_object_terms( $id, $terms, $tax ) { Memory::$of[ $id ][ $tax ] = $terms; }

require DEALSTATE_DIR . '/vendor/autoload.php';
require DEALSTATE_DIR . '/inc/autoload.php';
require DEALSTATE_DIR . '/inc/Theme.php';
require DEALSTATE_DIR . '/inc/Site/Settings.php';
require DEALSTATE_DIR . '/inc/Site/Pages.php';
require DEALSTATE_DIR . '/inc/Site/Importer.php';
require DEALSTATE_DIR . '/inc/Editor/Document.php';

use DealState\Content\Model;
use DealState\Content\Store;
use DealState\Site\Importer;
use DealState\Site\Pages;
use DealState\Site\Settings;

$design = (string) ( $argv[1] ?? '' );
$folder = rtrim( (string) ( $argv[2] ?? '' ), '/' );
$check  = '--check' === ( $argv[3] ?? '' );
$source = DEALSTATE_DIST . '/designs/' . $design;
if ( '' === $folder || ! preg_match( '/^[a-z0-9-]+$/', $design ) || ! is_file( $source . '/manifest.json' ) ) {
	fwrite( STDERR, "usage: demo-package.php <design> <folder> [--check]\n" );
	exit( 2 );
}
$manifest = Settings::manifest( $design );
$demo     = Settings::demo( $design );
$config   = $demo['config'];
$content  = $demo['content'];

// Settings first: titles and media then follow the demo's language and design, as after an import.
$settings = new ReflectionMethod( Importer::class, 'settings' );
$settings->setAccessible( true );
$settings->invoke( null, $design, array() );

// 1. The posts.
$items = array();
$mark  = static function ( int $id, string $type, string $slug ) use ( $design ): void {
	update_post_meta( $id, Importer::META_DEMO, $design );
	update_post_meta( $id, Importer::META_ITEM, "$design:$type:$slug" );
};
foreach ( $content['agents'] ?? array() as $i => $agent ) {
	$mark( Store::save_agent( $agent + array( '_order' => $i ) ), Model::AGENT, $agent['slug'] );
}
foreach ( $content['projects'] as $i => $project ) {
	$id = Store::save_project( $project + array( '_order' => $i ) );
	$mark( $id, Model::PROJECT, $project['slug'] );
	foreach ( Memory::$posts as $unit => $post ) {
		if ( get_post_meta( $unit, Model::UNIT_OF ) === $id ) {
			$mark( $unit, Model::PROPERTY, $project['slug'] . '/' . get_post_meta( $unit, Model::META_UNIT_ID ) );
		}
	}
}
foreach ( $content['properties'] as $i => $property ) {
	$mark( Store::save_property( $property + array( '_order' => $i ) ), Model::PROPERTY, $property['slug'] );
}
foreach ( $content['countries'] ?? array() as $i => $country ) {
	$mark( Store::save_country( $country + array( '_order' => $i ) ), Model::COUNTRY, $country['slug'] );
}
foreach ( Model::ENTRIES as $type => $spec ) {
	foreach ( $content[ $spec['collection'] ] ?? array() as $i => $entry ) {
		$mark( Store::save_entry( $type, $entry + array( '_order' => $i ) ), $type, $entry['slug'] );
	}
}
foreach ( array_keys( $config['pages'] ) as $key ) {
	Pages::create( $design, (string) $key );
}

// 2. content.xml.
$cdata = static function ( string $text ): string {
	return '<![CDATA[' . str_replace( ']]>', ']]]]><![CDATA[>', $text ) . ']]>';
};
$brand = $config['brand'];
$xml   = '<?xml version="1.0" encoding="UTF-8" ?>' . "\n"
	. "<!-- Demo content of the DealState design $design. Written by tests/demo-package.php; do not edit. -->\n"
	. '<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wfw="http://wellformedweb.org/CommentAPI/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">' . "\n<channel>\n"
	. '<title>' . htmlspecialchars( $brand['name']['en'], ENT_XML1 ) . "</title>\n<link>" . DSB_SITE . "</link>\n<description></description>\n<language>ar</language>\n"
	. "<wp:wxr_version>1.2</wp:wxr_version>\n<wp:base_site_url>" . DSB_SITE . "</wp:base_site_url>\n<wp:base_blog_url>" . DSB_SITE . "</wp:base_blog_url>\n";
foreach ( Memory::$terms as $taxonomy => $terms ) {
	foreach ( $terms as $term ) {
		$xml .= "<wp:term><wp:term_id>{$term->term_id}</wp:term_id><wp:term_taxonomy>" . $cdata( $taxonomy ) . '</wp:term_taxonomy><wp:term_slug>' . $cdata( $term->slug ) . '</wp:term_slug><wp:term_parent></wp:term_parent><wp:term_name>' . $cdata( $term->name ) . '</wp:term_name>';
		foreach ( $term->meta as $key => $value ) {
			$xml .= '<wp:termmeta><wp:meta_key>' . $cdata( $key ) . '</wp:meta_key><wp:meta_value>' . $cdata( $value ) . '</wp:meta_value></wp:termmeta>';
		}
		$xml .= "</wp:term>\n";
	}
}
foreach ( Memory::$posts as $id => $post ) {
	// A minute apart: the WordPress Importer takes a post with the same title and date for the same post.
	$date  = gmdate( 'Y-m-d H:i:s', gmmktime( 9, 0, 0, 1, 1, 2026 ) + 60 * $id );
	$text  = (string) ( Memory::$meta[ $id ][ Importer::META_ITEM ] ?? '' );
	$guid  = DSB_SITE . '/demo/' . ( '' !== $text ? str_replace( ':', '/', $text ) : $post['post_name'] );
	$xml  .= "<item>\n<title>" . $cdata( $post['post_title'] ) . "</title>\n<link></link>\n<pubDate></pubDate>\n<dc:creator>" . $cdata( 'admin' ) . "</dc:creator>\n<guid isPermaLink=\"false\">$guid</guid>\n<description></description>\n<content:encoded><![CDATA[]]></content:encoded>\n<excerpt:encoded><![CDATA[]]></excerpt:encoded>\n"
		. "<wp:post_id>$id</wp:post_id>\n<wp:post_date>" . $cdata( $date ) . "</wp:post_date>\n<wp:post_date_gmt>" . $cdata( $date ) . "</wp:post_date_gmt>\n<wp:comment_status>closed</wp:comment_status>\n<wp:ping_status>closed</wp:ping_status>\n"
		. '<wp:post_name>' . $cdata( $post['post_name'] ) . "</wp:post_name>\n<wp:status>publish</wp:status>\n<wp:post_parent>0</wp:post_parent>\n<wp:menu_order>" . (int) ( $post['menu_order'] ?? 0 ) . "</wp:menu_order>\n<wp:post_type>" . $cdata( $post['post_type'] ) . "</wp:post_type>\n<wp:post_password></wp:post_password>\n<wp:is_sticky>0</wp:is_sticky>\n";
	foreach ( Memory::$of[ $id ] ?? array() as $taxonomy => $ids ) {
		foreach ( $ids as $term_id ) {
			$term = get_term( $term_id );
			$xml .= '<category domain="' . $taxonomy . '" nicename="' . $term->slug . '">' . $cdata( $term->name ) . "</category>\n";
		}
	}
	foreach ( Memory::$meta[ $id ] as $key => $value ) {
		$xml .= '<wp:postmeta><wp:meta_key>' . $cdata( $key ) . '</wp:meta_key><wp:meta_value>' . $cdata( is_array( $value ) ? serialize( $value ) : (string) $value ) . "</wp:meta_value></wp:postmeta>\n";
	}
	$xml .= "</item>\n";
}
$xml .= "</channel>\n</rss>\n";

// 3. customizer.dat, without the pictures: they get their library ids at the end of the import.
$customizer = serialize(
	array(
		'template' => 'dealstate-theme',
		'mods'     => Memory::$mods,
		'options'  => array(),
	)
);

// 4. media.json.
$credits = is_file( $source . '/demo/media/unsplash-credits.json' ) ? json_decode( (string) file_get_contents( $source . '/demo/media/unsplash-credits.json' ), true ) : array();
$media   = array();
foreach ( Importer::refs( $demo ) as $ref ) {
	$file = $source . '/demo/' . $ref;
	if ( ! is_file( $file ) ) {
		continue;
	}
	$name = substr( $ref, 6 );
	$row  = array(
		'file'     => $ref,
		'type'     => array(
			'svg' => 'image/svg+xml',
			'jpg' => 'image/jpeg',
			'png' => 'image/png',
			'pdf' => 'application/pdf',
		)[ pathinfo( $file, PATHINFO_EXTENSION ) ] ?? '',
		'filesize' => filesize( $file ),
	);
	$size = getimagesize( $file );
	if ( $size ) {
		$row['width']  = $size[0];
		$row['height'] = $size[1];
	} elseif ( preg_match( '/viewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)"/', (string) file_get_contents( $file ), $m ) ) {
		$row['width']  = (int) round( (float) $m[1] );
		$row['height'] = (int) round( (float) $m[2] );
	}
	$used = $credits['files'][ $name ] ?? null;
	if ( $used ) {
		$photo         = $credits['photos'][ $used['id'] ];
		$row['alt']    = $used['alt'] ?? null;
		$row['credit'] = array(
			'photographer' => $photo['author']['name'],
			'source'       => 'Unsplash',
			'id'           => $used['id'],
		);
	}
	$media[] = $row;
}

// 5. demo.json.
$pages = array();
foreach ( $config['pages'] as $key => $page ) {
	$pages[] = array(
		'key'     => $key,
		'title'   => Pages::page_names()[ $key ] ?? $key,
		'widgets' => array_map(
			static function ( $section ) {
				return 'dsb-' . $section['type'];
			},
			$page['sections']
		),
	);
}
$forms = array();
foreach ( $config['forms'] as $key => $form ) {
	$forms[] = array(
		'key'     => $key,
		'purpose' => $form['purpose'],
		'title'   => $form['title'],
		'fields'  => array_column( $form['fields'], 'name' ),
	);
}
$about = array(
	'design'      => $design,
	'version'     => $manifest['version'],
	'name'        => $manifest['name'],
	'description' => $manifest['description'],
	'files'       => array(
		'content'    => 'content.xml',
		'customizer' => 'customizer.dat',
		'media'      => 'media.json',
		'elementor'  => '../elementor',
	),
	'counts'      => array_count_values( array_column( Memory::$posts, 'post_type' ) ),
	'pages'       => $pages,
	'forms'       => $forms,
);

$json  = static function ( array $value ): string {
	return json_encode( $value, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) . "\n";
};
$files = array(
	'content.xml'    => $xml,
	'customizer.dat' => $customizer,
	'media.json'     => $json( $media ),
	'demo.json'      => $json( $about ),
);
$document = new DOMDocument();
if ( ! $document->loadXML( $xml ) ) {
	exit( 1 );
}
$failures = 0;
if ( ! $check && ! is_dir( $folder ) ) {
	mkdir( $folder, 0755, true );
}
foreach ( $files as $name => $text ) {
	$file = $folder . '/' . $name;
	if ( ! $check ) {
		file_put_contents( $file, $text );
		continue;
	}
	$is   = is_file( $file ) ? (string) file_get_contents( $file ) : '';
	$same = '.json' === substr( $name, -5 ) ? json_decode( $is, true ) === json_decode( $text, true ) : $is === $text;
	if ( ! $same ) {
		++$failures;
		printf( "✗ %s is out of date: run this script without --check\n", $file );
	}
}
printf( "%s %s: %d posts, %d pictures, %d widgets %s\n", $failures ? '✗' : '✓', $design, count( Memory::$posts ), count( $media ), array_sum( array_map( 'count', array_column( $pages, 'widgets' ) ) ), $check ? 'up to date' : 'written to ' . $folder );
exit( $failures ? 1 : 0 );
