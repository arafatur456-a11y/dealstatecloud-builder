<?php
/**
 * Website leads into the livix-saas plugin: a contact (source "website") and, when the form names a pipeline
 * stage, a deal, written through the plugin's own functions. The plugin's audit marks both for its ERP push, so
 * the ERP receives them as it receives contacts and deals entered in WordPress (ARCHITECTURE §7.1). The theme
 * never sends anything to the ERP itself and never sees the ERP's key.
 *
 * @package DealState
 */

namespace DealState\Leads;

defined( 'ABSPATH' ) || exit;

/**
 * Writes validated leads into the plugin's contacts and deals.
 */
final class Plugin {
	/** The plugin functions the theme calls; without any of them, leads are refused rather than lost silently. */
	const FUNCTIONS = array( 'livix_saas_table', 'livix_saas_contact_input', 'livix_saas_audit', 'livix_saas_now' );

	/** The phone numbers the plugin's contacts accept (Saudi mobiles); others go into the notes. */
	const PLUGIN_PHONE = '/^\+9665\d{8}$/';

	/**
	 * Whether the plugin is active with what the theme needs.
	 *
	 * @return bool
	 */
	public static function available(): bool {
		foreach ( self::FUNCTIONS as $function ) {
			if ( ! function_exists( $function ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Stores a lead: a contact, and a deal when the form has an ERP stage.
	 *
	 * @param array $lead Lead::validate()'s lead.
	 * @param array $spec Lead::spec().
	 * @return array{contact: int, deal: int|null}|\WP_Error
	 */
	public static function store( array $lead, array $spec ) {
		global $wpdb;
		$lang   = Lead::notes_lang( $spec );
		$notes  = Lead::notes( $lead, $spec );
		$phone  = (string) $lead['contact']['phone'];
		$mobile = preg_match( self::PLUGIN_PHONE, $phone ) ? $phone : '';
		if ( '' !== $phone && '' === $mobile ) {
			$notes = Lead::LABELS[ $lang ]['phone'] . ': ' . $phone . "\n" . $notes;
		}
		$erp = (array) $lead['erp'];

		// The plugin's own checks and cleaning; "partial" so that email may be empty (the forms make it optional).
		$data = \livix_saas_contact_input(
			array(
				'name'           => (string) $lead['contact']['name'],
				'contact_type'   => 'individual',
				'categories'     => array( (string) ( $erp['category'] ?? 'buyer' ) ),
				'email'          => (string) $lead['contact']['email'],
				'phone'          => $mobile,
				'internal_notes' => $notes,
				'tags'           => Lead::tags( $lead ),
			),
			true
		);
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$now   = \livix_saas_now();
		$owner = function_exists( 'livix_saas_setting' ) ? (int) \livix_saas_setting( 'registration_owner' ) : 0;
		$row   = $data + array(
			'source'     => 'website',
			'address'    => '{}',
			'owner_id'   => $owner,
			'created_at' => $now,
			'updated_at' => $now,
		);
		if ( ! $wpdb->insert( \livix_saas_table( 'contacts' ), $row ) ) { // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery -- writes a row into the livix-saas CRM table, the same way the plugin does; nothing to cache.
			return new \WP_Error( 'db', 'The contact could not be saved.' );
		}
		$contact = (int) $wpdb->insert_id;
		\livix_saas_audit( 'contact', $contact, 'create' );

		$stage = (string) ( $erp['stage'] ?? '' );
		if ( '' === $stage ) {
			return array(
				'contact' => $contact,
				'deal'    => null,
			);
		}
		if ( function_exists( 'livix_saas_pipeline_stages' ) && ! array_key_exists( $stage, (array) \livix_saas_pipeline_stages() ) ) {
			$stage = 'new';
		}
		$inserted = $wpdb->insert( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery -- writes a row into the livix-saas CRM table, the same way the plugin does; nothing to cache.
			\livix_saas_table( 'deals' ),
			array(
				'title'          => Lead::cut( sanitize_text_field( Lead::deal_title( $lead, $spec ) ), 255 ),
				'stage'          => $stage,
				'property_title' => Lead::cut( sanitize_text_field( Lead::subject( $lead, $spec ) ), 255 ),
				'contact_id'     => $contact,
				'client_name'    => $row['name'],
				'client_phone'   => $row['phone'],
				'request_brief'  => Lead::cut( sanitize_textarea_field( $notes ), 2000 ),
				'owner_id'       => $owner,
				'created_at'     => $now,
				'updated_at'     => $now,
			)
		);
		if ( ! $inserted ) {
			return new \WP_Error( 'db', 'The deal could not be saved.' );
		}
		$deal = (int) $wpdb->insert_id;
		\livix_saas_audit( 'deal', $deal, 'create' );
		return array(
			'contact' => $contact,
			'deal'    => $deal,
		);
	}
}
