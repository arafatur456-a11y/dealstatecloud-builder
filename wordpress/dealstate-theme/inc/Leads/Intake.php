<?php
/**
 * The site's lead forms post here (POST /wp-json/dealstate/v1/lead), with the same rules as a static site's ERP
 * bridge (packages/bridge-php/php/index.php): same-site origin only, rate limits per visitor and for the whole
 * site, a 32 KB body, bots (honeypot filled or sent too fast) answered like people but not stored, and the form
 * checks of Lead::validate(). Accepted leads go to the livix-saas plugin (Plugin::store()), which sends them to
 * the ERP.
 *
 * @package DealState
 */

namespace DealState\Leads;

use DealState\Content\Store;
use DealState\Site\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * The lead route.
 */
final class Intake {
	const NAMESPACE = 'dealstate/v1';
	const ROUTE     = '/lead';

	/** Requests per visitor (address) in ten minutes, and for the whole site in an hour, as the bridge allows. */
	const PER_VISITOR = array( 8, 600 );
	const PER_SITE    = array( 300, 3600 );

	/** A person needs at least this long to fill a form (milliseconds). */
	const MIN_ELAPSED = 1500;

	const MAX_BODY = 32768;

	/** Bots caught, for the site owner: option {count, at}. */
	const SPAM_OPTION = 'dealstate_lead_spam';

	/** The plugin's name check (at least three characters) as a form error, not a failed lead. */
	const MIN_NAME = 3;

	/**
	 * Registers the route.
	 */
	public static function boot(): void {
		add_action( 'rest_api_init', array( self::class, 'register' ) );
	}

	/**
	 * The route.
	 */
	public static function register(): void {
		register_rest_route(
			self::NAMESPACE,
			self::ROUTE,
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'handle' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	/**
	 * Where the forms post: the route's address on this site, without scheme and host.
	 *
	 * @return string
	 */
	public static function endpoint(): string {
		return wp_make_link_relative( rest_url( self::NAMESPACE . self::ROUTE ) );
	}

	/**
	 * An answer in the bridge's shape: {success, ...} or {success: false, code, message, ...}.
	 *
	 * @param int   $status  HTTP status.
	 * @param array $data    Body.
	 * @param array $headers Headers.
	 * @return \WP_REST_Response
	 */
	private static function answer( int $status, array $data, array $headers = array() ): \WP_REST_Response {
		$response = new \WP_REST_Response( $data, $status );
		$response->set_headers( $headers + array( 'Cache-Control' => 'no-store' ) );
		return $response;
	}

	/**
	 * An error answer.
	 *
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @param int    $status  HTTP status.
	 * @param array  $extra   More of the body.
	 * @param array  $headers Headers.
	 * @return \WP_REST_Response
	 */
	private static function error( string $code, string $message, int $status, array $extra = array(), array $headers = array() ): \WP_REST_Response {
		return self::answer(
			$status,
			array(
				'success' => false,
				'code'    => $code,
				'message' => $message,
			) + $extra,
			$headers
		);
	}

	/**
	 * The visitor's address (REMOTE_ADDR; behind a proxy, a site can supply the real one with the
	 * "dealstate_lead_client_ip" filter).
	 *
	 * @return string
	 */
	public static function client_ip(): string {
		$ip = (string) apply_filters( 'dealstate_lead_client_ip', isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '' );
		return filter_var( $ip, FILTER_VALIDATE_IP ) ? $ip : 'unknown';
	}

	/**
	 * Whether the browser posted from this site (browsers send Origin on POST; no Origin is not a browser form).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return bool
	 */
	public static function same_origin( \WP_REST_Request $request ): bool {
		$origin = (string) $request->get_header( 'origin' );
		if ( '' === $origin ) {
			return true;
		}
		$host = strtolower( (string) wp_parse_url( $origin, PHP_URL_HOST ) );
		$port = wp_parse_url( $origin, PHP_URL_PORT );
		$home = wp_parse_url( home_url() );
		$site = strtolower( (string) ( $home['host'] ?? '' ) );
		$ours = array( $site . ( isset( $home['port'] ) ? ':' . $home['port'] : '' ), strtolower( (string) $request->get_header( 'host' ) ) );
		foreach ( (array) apply_filters( 'dealstate_lead_origins', array() ) as $extra ) {
			$ours[] = strtolower( (string) wp_parse_url( (string) $extra, PHP_URL_HOST ) );
		}
		return in_array( $host . ( $port ? ':' . $port : '' ), $ours, true ) || ( ! $port && in_array( $host, $ours, true ) );
	}

	/**
	 * Counts a request in a fixed window; false once the limit is reached.
	 *
	 * @param string $key    What is counted.
	 * @param int    $limit  Requests allowed in the window.
	 * @param int    $window Seconds.
	 * @return bool
	 */
	public static function hit( string $key, int $limit, int $window ): bool {
		$name  = 'dsb_lead_' . md5( $key );
		$now   = time();
		$state = get_transient( $name );
		if ( ! is_array( $state ) || (int) ( $state['until'] ?? 0 ) <= $now ) {
			$state = array(
				'count' => 0,
				'until' => $now + $window,
			);
		}
		if ( (int) $state['count'] >= $limit ) {
			return false;
		}
		++$state['count'];
		set_transient( $name, $state, max( 1, (int) $state['until'] - $now ) );
		return true;
	}

	/**
	 * Handles one submission.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public static function handle( \WP_REST_Request $request ): \WP_REST_Response {
		if ( ! self::same_origin( $request ) ) {
			return self::error( 'origin', 'Forms can only be sent from this website.', 403 );
		}
		$limits = (array) apply_filters(
			'dealstate_lead_limits',
			array(
				'visitor' => self::PER_VISITOR,
				'site'    => self::PER_SITE,
			)
		);
		if ( ! self::hit( 'visitor|' . self::client_ip(), (int) $limits['visitor'][0], (int) $limits['visitor'][1] ) || ! self::hit( 'site', (int) $limits['site'][0], (int) $limits['site'][1] ) ) {
			return self::error( 'rate_limited', 'Too many requests. Please try again in a few minutes.', 429, array(), array( 'Retry-After' => '300' ) );
		}
		$body = (string) $request->get_body();
		if ( strlen( $body ) > self::MAX_BODY ) {
			return self::error( 'too_large', 'The form is too large.', 413 );
		}
		$input = json_decode( $body, true );
		if ( ! is_array( $input ) ) {
			return self::error( 'invalid_json', 'The request is not valid JSON.', 400 );
		}

		// Bots: the hidden "website" field is filled, or the form was sent faster than a person can type. They get
		// the same answer as people, so they learn nothing, but nothing is stored or sent.
		$elapsed = is_numeric( $input['elapsed_ms'] ?? null ) ? (int) $input['elapsed_ms'] : 0;
		if ( ( is_string( $input['hp'] ?? null ) && '' !== trim( $input['hp'] ) ) || $elapsed < self::MIN_ELAPSED ) {
			$spam = (array) get_option( self::SPAM_OPTION, array() );
			update_option(
				self::SPAM_OPTION,
				array(
					'count' => (int) ( $spam['count'] ?? 0 ) + 1,
					'at'    => time(),
				),
				false
			);
			return self::answer( 200, array( 'success' => true ) );
		}

		if ( ! Plugin::available() ) {
			error_log( '[dealstate] a lead was refused: the livix-saas plugin is not active' ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
			return self::error( 'unavailable', 'The form cannot be sent right now.', 503 );
		}

		$spec   = Lead::spec( Settings::config(), Store::site_content() );
		$result = Lead::validate( $input, $spec, home_url(), time() );
		if ( ! isset( $result['errors'] ) ) {
			$lead = $result['lead'];
			$name = $lead['contact']['name'];
			if ( '' === $name ) {
				// A form without a name field: the ERP still needs one.
				$name = ( 'ar' === Lead::notes_lang( $spec ) ? 'زائر الموقع ' : 'Website visitor ' ) . ( $lead['contact']['phone'] ? $lead['contact']['phone'] : $lead['contact']['email'] );
			} elseif ( mb_strlen( $name ) < self::MIN_NAME ) {
				$result = array( 'errors' => array( 'name' => 'invalid' ) );
			}
			$lead['contact']['name'] = $name;
		}
		if ( isset( $result['errors'] ) ) {
			return self::error( 'invalid', 'Some fields need attention.', 422, array( 'errors' => $result['errors'] ) );
		}

		$stored = Plugin::store( $lead, $spec );
		if ( is_wp_error( $stored ) ) {
			error_log( '[dealstate] a lead could not be stored: ' . $stored->get_error_message() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
			return self::error( 'unavailable', 'The form cannot be sent right now.', 503 );
		}
		do_action( 'dealstate_lead_stored', $stored, $lead );
		return self::answer(
			200,
			array(
				'success'  => true,
				'received' => true,
			)
		);
	}
}
