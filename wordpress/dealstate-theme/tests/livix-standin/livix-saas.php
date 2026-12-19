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
 * Leads (W5): the contacts and deals tables ({prefix}livix_contacts, {prefix}livix_deals, the plugin's columns that
 * website leads fill), livix_saas_contact_input() with the plugin's checks (name of 3+ characters, individual or
 * company, known categories with buyer alone, email required unless partial, Saudi mobile phone), livix_saas_now(),
 * livix_saas_pipeline_stages() and livix_saas_audit(), which queues a contact or deal for the push; a flush sends
 * them as {id, name, contact_type, categories, email, phone, internal_notes, tags, source, created_at, ...} and
 * {id, title, stage, contact_id, client_name, client_phone, property_title, request_brief, created_at, ...}.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

const LIVIX_ERP_PUSH_QUEUE  = 'livix_saas_erp_push_queue';
const LIVIX_ERP_PUSH_STATUS = 'livix_saas_erp_push_status';
const LIVIX_CONTACT_CATEGORIES = array( 'employee', 'buyer', 'agency', 'agent', 'marketer', 'developer', 'development', 'owner' );

/**
 * A table of the plugin.
 *
 * @param string $name Name.
 * @return string
 */
function livix_saas_table( string $name ): string {
	global $wpdb;
	return $wpdb->prefix . 'livix_' . $name;
}

/**
 * MySQL UTC time.
 *
 * @return string
 */
function livix_saas_now(): string {
	return gmdate( 'Y-m-d H:i:s' );
}

/**
 * MySQL UTC time → ISO 8601.
 *
 * @param string|null $mysql Time.
 * @return string|null
 */
function livix_saas_iso( ?string $mysql ): ?string {
	return $mysql ? gmdate( 'Y-m-d\TH:i:s\Z', strtotime( $mysql . ' UTC' ) ) : null;
}

/**
 * The pipeline's stages.
 *
 * @return array
 */
function livix_saas_pipeline_stages(): array {
	return array_fill_keys( array( 'new', 'interested', 'qualified', 'hot', 'urgent', 'cold', 'closed_rejected', 'property_booked', 'completed_deal', 'custom_field' ), '' );
}

/** Creates the contacts and deals tables once. */
function livix_saas_standin_tables(): void {
	global $wpdb;
	if ( '2' === get_option( 'livix_saas_standin_db' ) ) {
		return;
	}
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';
	$charset = $wpdb->get_charset_collate();
	dbDelta(
		'CREATE TABLE ' . livix_saas_table( 'contacts' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  name varchar(190) NOT NULL,
  contact_type varchar(20) NOT NULL DEFAULT 'individual',
  categories text NULL,
  email varchar(254) NOT NULL DEFAULT '',
  phone varchar(40) NOT NULL DEFAULT '',
  internal_notes text NULL,
  address text NULL,
  tags varchar(500) NOT NULL DEFAULT '',
  source varchar(30) NOT NULL DEFAULT 'erp',
  owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
  created_at datetime NOT NULL,
  updated_at datetime NOT NULL,
  PRIMARY KEY  (id)
) $charset;"
	);
	dbDelta(
		'CREATE TABLE ' . livix_saas_table( 'deals' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  title varchar(255) NOT NULL,
  stage varchar(64) NOT NULL DEFAULT 'new',
  budget_sar decimal(18,2) NOT NULL DEFAULT 0,
  property_title varchar(255) NOT NULL DEFAULT '',
  contact_id bigint(20) unsigned NULL,
  client_name varchar(190) NOT NULL DEFAULT '',
  client_phone varchar(40) NOT NULL DEFAULT '',
  request_brief text NULL,
  owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
  created_at datetime NOT NULL,
  updated_at datetime NOT NULL,
  PRIMARY KEY  (id)
) $charset;"
	);
	update_option( 'livix_saas_standin_db', '2' );
}
add_action( 'plugins_loaded', 'livix_saas_standin_tables' );

/**
 * Checks and cleans contact input, as the plugin does.
 *
 * @param array $body    Input.
 * @param bool  $partial Only the fields present are checked; email may be empty.
 * @return array|WP_Error
 */
function livix_saas_contact_input( array $body, bool $partial ) {
	$data   = array();
	$errors = array();
	if ( ! $partial || array_key_exists( 'name', $body ) ) {
		$data['name'] = mb_substr( sanitize_text_field( (string) ( $body['name'] ?? '' ) ), 0, 150 );
		if ( mb_strlen( $data['name'] ) < 3 ) {
			$errors[] = 'name';
		}
	}
	if ( ! $partial || array_key_exists( 'contact_type', $body ) ) {
		$data['contact_type'] = in_array( $body['contact_type'] ?? '', array( 'individual', 'company' ), true ) ? $body['contact_type'] : 'individual';
	}
	if ( ! $partial || array_key_exists( 'categories', $body ) ) {
		$categories = array_values( array_unique( array_intersect( array_filter( (array) ( $body['categories'] ?? array() ), 'is_string' ), LIVIX_CONTACT_CATEGORIES ) ) );
		if ( ! $categories || ( in_array( 'buyer', $categories, true ) && count( $categories ) > 1 ) ) {
			$errors[] = 'categories';
		}
		$data['categories'] = wp_json_encode( $categories );
	}
	if ( ! $partial || array_key_exists( 'email', $body ) ) {
		$data['email'] = strtolower( sanitize_email( (string) ( $body['email'] ?? '' ) ) );
		if ( '' === $data['email'] && ! $partial ) {
			$errors[] = 'email';
		}
	}
	if ( ! $partial || array_key_exists( 'phone', $body ) ) {
		$data['phone'] = mb_substr( sanitize_text_field( (string) ( $body['phone'] ?? '' ) ), 0, 20 );
		if ( ! preg_match( '/^(?:\+?966|0)?5\d{8}$/', $data['phone'] ) && ( '' !== $data['phone'] || ! $partial ) ) {
			$errors[] = 'phone';
		}
	}
	if ( array_key_exists( 'internal_notes', $body ) ) {
		$data['internal_notes'] = mb_substr( sanitize_textarea_field( (string) $body['internal_notes'] ), 0, 2000 );
	}
	if ( array_key_exists( 'tags', $body ) ) {
		$data['tags'] = mb_substr( sanitize_text_field( (string) $body['tags'] ), 0, 500 );
	}
	return $errors ? new WP_Error( 'invalid_contact', implode( ', ', $errors ), array( 'status' => 422 ) ) : $data;
}

/**
 * Records a change; contacts and deals are queued for the ERP.
 *
 * @param string $target_type contact, deal or property.
 * @param int    $target_id   Id.
 * @param string $action      create, update or delete.
 * @param array  $changes     Changed fields.
 */
function livix_saas_audit( string $target_type, int $target_id, string $action, array $changes = array() ): void {
	if ( in_array( $target_type, array( 'contact', 'deal' ), true ) && $target_id > 0 ) {
		$GLOBALS['livix_saas_standin_marks'][ "$target_type:$target_id" ] = array(
			'type'   => $target_type,
			'id'     => $target_id,
			'change' => $action,
		);
	}
}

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
	$GLOBALS['livix_saas_standin_marks'][ 'property:' . (int) $post_id ] = array(
		'type'   => 'property',
		'id'     => (int) $post_id,
		'change' => 'update',
	);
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
		foreach ( $marks as $key => $mark ) {
			$previous      = $queue[ $key ] ?? null;
			$queue[ $key ] = $previous && 'create' === ( $previous['change'] ?? '' ) ? $previous : $mark;
		}
		update_option( LIVIX_ERP_PUSH_QUEUE, $queue, false );
	}
);

/**
 * The push event of a queued contact or deal: its row in the plugin's record format, or its deletion.
 *
 * @param array $item Queue item {type, id, change}.
 * @return array
 */
function livix_saas_standin_record_event( array $item ): array {
	global $wpdb;
	$id    = (int) $item['id'];
	$table = livix_saas_table( 'contact' === $item['type'] ? 'contacts' : 'deals' );
	$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $table WHERE id = %d", $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$event = array(
		'type'   => $item['type'],
		'id'     => $id,
		'action' => $row ? 'upsert' : 'delete',
		'change' => $row ? (string) $item['change'] : 'delete',
		'actor'  => '',
	);
	if ( ! $row ) {
		return $event;
	}
	$owner = array( 'owner_id' => (int) $row['owner_id'] );
	if ( 'contact' === $item['type'] ) {
		$event['record'] = array(
			'id'             => $id,
			'name'           => $row['name'],
			'contact_type'   => $row['contact_type'],
			'categories'     => array_values( (array) json_decode( (string) $row['categories'], true ) ),
			'email'          => $row['email'],
			'phone'          => $row['phone'],
			'internal_notes' => (string) $row['internal_notes'],
			'address'        => (object) json_decode( (string) $row['address'], true ),
			'tags'           => $row['tags'],
			'source'         => $row['source'],
			'wp_user_id'     => null,
			'created_at'     => livix_saas_iso( $row['created_at'] ),
			'updated_at'     => livix_saas_iso( $row['updated_at'] ),
		) + $owner;
	} else {
		$event['record'] = array(
			'id'             => $id,
			'title'          => $row['title'],
			'stage'          => $row['stage'],
			'budget_sar'     => (float) $row['budget_sar'],
			'property_title' => $row['property_title'],
			'contact_id'     => null !== $row['contact_id'] ? (int) $row['contact_id'] : null,
			'client_name'    => $row['client_name'],
			'client_phone'   => $row['client_phone'],
			'request_brief'  => (string) $row['request_brief'],
			'created_at'     => livix_saas_iso( $row['created_at'] ),
		) + $owner;
	}
	return $event;
}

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
		if ( 'property' !== ( $item['type'] ?? 'property' ) ) {
			$events[] = livix_saas_standin_record_event( $item );
			continue;
		}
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
