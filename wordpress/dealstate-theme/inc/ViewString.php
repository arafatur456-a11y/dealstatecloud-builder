<?php
/**
 * The string "0" in a view.
 *
 * @package DealState
 */

namespace DealState;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * "0" is a true value in JavaScript and a false one in PHP, so `{{#price}}` would differ between the two
 * renderers. Wrapped in an object it is true, and prints as "0".
 */
final class ViewString {
	/** @var string */
	private $value;

	/**
	 * @param string $value The string.
	 */
	public function __construct( string $value ) {
		$this->value = $value;
	}

	/**
	 * @return string
	 */
	public function __toString(): string {
		return $this->value;
	}
}
