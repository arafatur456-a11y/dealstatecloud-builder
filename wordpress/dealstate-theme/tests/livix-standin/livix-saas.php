<?php
/**
 * Plugin Name: livix-saas contract stand-in (DealState theme CI)
 * Description: Test only. The part of livix-saas's ERP push contract the theme relies on, written from its
 *              documented behaviour for CI, where the real plugin is not available (ARCHITECTURE §7.4, P3). The
 *              real plugin is what sites run, and the theme is tested against it locally and in the live test.
 * Version:     0.0.0-test
 *
 * Contract: settings in the option livix_saas_settings (frontend_url, internal_secret, erp_site_id, erp_push);
 * saving, trashing or deleting a `property` post queues it in livix_saas_erp_push_queue; a flush sends
 * {plugin_version, site_uid, events: [{type, id, action, change, actor, record}]} to {frontend_url}/api/sync/wordpress
 * signed with X-Livix-Site, X-Livix-Timestamp and X-Livix-Signature (sha256 HMAC of "timestamp.body"); only
 * published posts without a password are upserts, others deletes; records pass the filter
 * livix_saas_erp_property_record ($record, $post).
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

const LIVIX_ERP_PUSH_QUEUE  = 'livix_saas_erp_push_queue';
const LIVIX_ERP_PUSH_STATUS = 'livix_saas_erp_push_status';

/**
 * A setting.
 *
 * @param string $key Key.
 * @return string
 */
function livix_saas_setting( string $key ): string {
	$settings = (array) get_option( 'livix_saas_settings', array() ) + array( 'property_post_type' => 'property' );
	return (string) ( $settings[ $key ] ?? '' );
}

/**
 * The plain record before the theme's filter: title, price and the place terms.
 *
 * @param WP_Post $post Property.
 * @return array
 */
function livix_saas_erp_property_record( WP_Post $post ): array {
	$term   = static function ( string $taxonomy ) use ( $post ): string {
		$terms = get_the_terms( $post, $taxonomy );
		return $terms && ! is_wp_error( $terms ) ? $terms[0]->name : '';
	};
	$record = array(
		'property_id'    => $post->ID,
		'property_title' => get_the_title( $post ),
		'price_sar'      => (float) get_post_meta( $post->ID, 'fave_property_price', true ),
		'city'           => $term( 'property_city' ),
		'district'       => $term( 'property_area' ),
		'url'            => (string) get_permalink( $post ),
	);
	return apply_filters( 'livix_saas_erp_property_record', $record, $post );
}

/**
 * Queues a changed property.
 *
 * @param int $post_id Post.
 */
function livix_saas_standin_mark( $post_id ): void {
	$post = get_post( (int) $post_id );
	if ( ! $post || livix_saas_setting( 'property_post_type' ) !== $post->post_type || wp_is_post_revision( $post ) ) {
		return;
	}
	$GLOBALS['livix_saas_standin_marks'][ (int) $post_id ] = true;
}
add_action( 'save_post', 'livix_saas_standin_mark', 99 );
add_action( 'trashed_post', 'livix_saas_standin_mark' );
add_action( 'before_delete_post', 'livix_saas_standin_mark' );
add_action(
	'updated_post_meta',
	static function ( $meta_id, $post_id ) {
		livix_saas_standin_mark( $post_id );
	},
	10,
	2
);
add_action(
	'shutdown',
	static function () {
		$marks = $GLOBALS['livix_saas_standin_marks'] ?? array();
		if ( ! $marks ) {
			return;
		}
		$queue = (array) get_option( LIVIX_ERP_PUSH_QUEUE, array() );
		foreach ( array_keys( $marks ) as $id ) {
			$queue[ "property:$id" ] = array(
				'type' => 'property',
				'id'   => $id,
			);
		}
		update_option( LIVIX_ERP_PUSH_QUEUE, $queue, false );
	}
);

/** Sends the queue (up to 100 at a time) to the ERP. */
function livix_saas_erp_push_flush(): void {
	$queue = (array) get_option( LIVIX_ERP_PUSH_QUEUE, array() );
	$base  = untrailingslashit( livix_saas_setting( 'frontend_url' ) );
	if ( ! $queue || '' === livix_saas_setting( 'internal_secret' ) || ! wp_http_validate_url( $base ) ) {
		return;
	}
	$batch  = array_slice( $queue, 0, 100, true );
	$events = array();
	foreach ( $batch as $item ) {
		$post   = get_post( (int) $item['id'] );
		$public = $post && 'publish' === $post->post_status && '' === $post->post_password && livix_saas_setting( 'property_post_type' ) === $post->post_type;
		$event  = array(
			'type'   => 'property',
			'id'     => (int) $item['id'],
			'action' => $public ? 'upsert' : 'delete',
			'change' => $public ? 'update' : 'delete',
			'actor'  => '',
		);
		if ( $public ) {
			$event['record'] = livix_saas_erp_property_record( $post );
		}
		$events[] = $event;
	}
	$body      = (string) wp_json_encode(
		array(
			'plugin_version' => '0.0.0-test',
			'site_uid'       => md5( home_url() ),
			'events'         => $events,
		)
	);
	$timestamp = (string) time();
	$response  = wp_remote_post(
		$base . '/api/sync/wordpress',
		array(
			'timeout'     => 15,
			'redirection' => 0,
			'headers'     => array(
				'Content-Type'      => 'application/json',
				'X-Livix-Site'      => livix_saas_setting( 'erp_site_id' ),
				'X-Livix-Timestamp' => $timestamp,
				'X-Livix-Signature' => 'sha256=' . hash_hmac( 'sha256', $timestamp . '.' . $body, livix_saas_setting( 'internal_secret' ) ),
			),
			'body'        => $body,
		)
	);
	$status = is_wp_error( $response ) ? 0 : (int) wp_remote_retrieve_response_code( $response );
	$ok     = ( $status >= 200 && $status < 300 ) || 409 === $status;
	if ( $ok ) {
		$queue = array_diff_key( $queue, $batch );
		update_option( LIVIX_ERP_PUSH_QUEUE, $queue, false );
	}
	update_option(
		LIVIX_ERP_PUSH_STATUS,
		array(
			'ok'      => $ok,
			'http'    => $status,
			'message' => is_wp_error( $response ) ? $response->get_error_message() : substr( (string) wp_remote_retrieve_body( $response ), 0, 300 ),
		),
		false
	);
}
