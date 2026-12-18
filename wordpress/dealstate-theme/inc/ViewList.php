<?php
/**
 * A non-empty list in a view.
 *
 * @package DealState
 */

namespace DealState;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * The templates are written for mustache.js, where a list has a length (`{{#data.badges.length}}`). In
 * mustache.php a PHP array has none, so non-empty lists become this iterable with a public $length. Empty
 * lists stay empty arrays: an object is never "empty" in PHP, and `{{^list}}` must render for them.
 */
final class ViewList extends \ArrayIterator {
	/** @var int */
	public $length;

	/**
	 * @param array $items The list's items.
	 */
	public function __construct( array $items ) {
		parent::__construct( $items );
		$this->length = count( $items );
	}
}
