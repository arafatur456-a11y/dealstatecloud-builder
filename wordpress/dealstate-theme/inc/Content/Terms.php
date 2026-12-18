<?php
/**
 * Taxonomy terms with a name in each language.
 *
 * @package DealState
 */

namespace DealState\Content;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * A term's name is its English name (what livix-saas and other plugins see); the Arabic name, and the
 * English one when only Arabic was given, are term meta.
 */
final class Terms {
	/**
	 * Finds or creates a term by slug, and sets its names.
	 *
	 * @param string $taxonomy Taxonomy.
	 * @param string $slug     Slug.
	 * @param string $en       English name.
	 * @param string $ar       Arabic name.
	 * @return int Term id, or 0.
	 */
	public static function ensure( string $taxonomy, string $slug, string $en, string $ar ): int {
		$term = get_term_by( 'slug', $slug, $taxonomy );
		if ( ! $term ) {
			$created = wp_insert_term( '' !== $en ? $en : $ar, $taxonomy, array( 'slug' => $slug ) );
			if ( is_wp_error( $created ) ) {
				return 0;
			}
			$id = (int) $created['term_id'];
		} else {
			$id = (int) $term->term_id;
		}
		update_term_meta( $id, Model::TERM_EN, $en );
		update_term_meta( $id, Model::TERM_AR, $ar );
		return $id;
	}

	/**
	 * The term for a place name ({en, ar}), found by its English (else Arabic) name; created when new.
	 *
	 * @param string $taxonomy City or district taxonomy.
	 * @param array  $name     {en, ar}.
	 * @return int Term id, or 0 for an empty name.
	 */
	public static function place( string $taxonomy, array $name ): int {
		$en   = trim( (string) ( $name['en'] ?? '' ) );
		$ar   = trim( (string) ( $name['ar'] ?? '' ) );
		$main = '' !== $en ? $en : $ar;
		if ( '' === $main ) {
			return 0;
		}
		$slug = sanitize_title( $main );
		if ( '' === $slug || preg_match( '/^%/', $slug ) ) {
			// Arabic-only names: a stable ASCII slug.
			$slug = 'place-' . substr( md5( $main ), 0, 10 );
		}
		return self::ensure( $taxonomy, $slug, $en, $ar );
	}

	/**
	 * A term's names.
	 *
	 * @param \WP_Term $term Term.
	 * @return array{en: string, ar: string}
	 */
	public static function names( \WP_Term $term ): array {
		$en = get_term_meta( $term->term_id, Model::TERM_EN, true );
		$ar = get_term_meta( $term->term_id, Model::TERM_AR, true );
		return array(
			'en' => is_string( $en ) && metadata_exists( 'term', $term->term_id, Model::TERM_EN ) ? $en : $term->name,
			'ar' => is_string( $ar ) ? $ar : '',
		);
	}

	/**
	 * The first term of a post in a taxonomy.
	 *
	 * @param int    $post_id  Post.
	 * @param string $taxonomy Taxonomy.
	 * @return \WP_Term|null
	 */
	public static function first( int $post_id, string $taxonomy ): ?\WP_Term {
		$terms = get_the_terms( $post_id, $taxonomy );
		return $terms && ! is_wp_error( $terms ) ? $terms[0] : null;
	}

	/**
	 * A post's place ({en, ar}) from its city or district term.
	 *
	 * @param int    $post_id  Post.
	 * @param string $taxonomy Taxonomy.
	 * @return array{en: string, ar: string}
	 */
	public static function place_of( int $post_id, string $taxonomy ): array {
		$term = self::first( $post_id, $taxonomy );
		return $term ? self::names( $term ) : array(
			'en' => '',
			'ar' => '',
		);
	}
}
