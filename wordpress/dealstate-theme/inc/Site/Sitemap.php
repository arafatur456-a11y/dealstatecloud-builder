<?php
/**
 * The site's pages in WordPress's sitemap (wp-sitemap.xml).
 *
 * @package DealState
 */

namespace DealState\Site;

defined( 'ABSPATH' ) || exit;

/**
 * Every page in every language: the fixed pages, each project and each listing.
 */
final class Sitemap extends \WP_Sitemaps_Provider {
	/** Name and type. */
	public function __construct() {
		$this->name        = 'dealstate';
		$this->object_type = 'dealstate';
	}

	/**
	 * One page of URLs.
	 *
	 * @param int    $page_num       Page of the sitemap.
	 * @param string $object_subtype Unused.
	 * @return array[]
	 */
	public function get_url_list( $page_num, $object_subtype = '' ) {
		$per  = wp_sitemaps_get_max_urls( $this->object_type );
		$urls = array_slice( Router::all_urls(), ( max( 1, (int) $page_num ) - 1 ) * $per, $per );
		return array_map(
			static function ( $url ) {
				return array( 'loc' => $url );
			},
			$urls
		);
	}

	/**
	 * Number of sitemap pages.
	 *
	 * @param string $object_subtype Unused.
	 * @return int
	 */
	public function get_max_num_pages( $object_subtype = '' ) {
		return (int) ceil( count( Router::all_urls() ) / wp_sitemaps_get_max_urls( $this->object_type ) );
	}
}
