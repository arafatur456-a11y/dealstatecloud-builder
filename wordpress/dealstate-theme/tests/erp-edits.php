<?php
/**
 * Edits for the ERP push test (scripts/wp-erp-test.ts), as an editor would make them:
 *
 *   wp eval-file tests/erp-edits.php
 *
 * In the first project: the first unit is sold, the last unit is removed, the project is renamed (every unit's
 * title changes). The first listing, if any, is trashed and the second gets a new price.
 *
 * @package DealState
 */

use DealState\Content\Model;
use DealState\Content\Store;

defined( 'ABSPATH' ) || exit;

$projects = get_posts( array( 'post_type' => Model::PROJECT, 'posts_per_page' => 1, 'orderby' => 'menu_order', 'order' => 'ASC' ) );
if ( $projects ) {
	$project                     = Store::project( $projects[0] );
	$project['units'][0]['status'] = 'sold';
	array_pop( $project['units'] );
	$project['name']['en'] .= ' II';
	$project['name']['ar'] .= ' ٢';
	Store::save_project( $project, $projects[0]->ID );
}
$listings = Store::site_content()['properties'];
if ( isset( $listings[0] ) ) {
	wp_trash_post( $listings[0]['property_id'] );
}
if ( isset( $listings[1] ) ) {
	$listing              = $listings[1];
	$listing['price_sar'] = $listing['price_sar'] + 12345;
	Store::save_property( $listing, $listing['property_id'] );
}
WP_CLI::success( 'edited' );
