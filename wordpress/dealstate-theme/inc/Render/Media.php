<?php
/**
 * Media references → URLs, matching packages/renderer/src/media.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * A site's media are "media/…" library paths or https URLs. The static sites serve library files from
 * /media/…; the theme passes a resolver that points them at WordPress (the demo's files, or attachments).
 */
final class Media {
	/** @var callable|null */
	private $resolve;

	/**
	 * @param callable|null $resolve Library path ("media/x.webp") → URL; by default "/media/x.webp".
	 */
	public function __construct( ?callable $resolve = null ) {
		$this->resolve = $resolve;
	}

	/**
	 * The URL of a media reference; "" for none.
	 *
	 * @param mixed $ref Reference.
	 * @return string
	 */
	public function url( $ref ): string {
		if ( ! is_string( $ref ) || '' === $ref ) {
			return '';
		}
		if ( preg_match( '#^https://#i', $ref ) ) {
			return $ref;
		}
		return $this->resolve ? (string) ( $this->resolve )( $ref ) : '/' . $ref;
	}
}
