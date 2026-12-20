<?php
/**
 * Appearance → Site pages: make the design's pages editable and open them in Elementor.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Editor\Elementor;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Lists the active design's pages. A page shows the demo's sections until it is made editable: that makes its
 * site page post from the demo, which Elementor then edits. "Back to the demo" moves the post to the trash.
 */
final class PagesAdmin {
	const SLUG = 'dealstate-pages';

	/** Hooks. */
	public static function boot(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ) );
		add_action( 'admin_post_dsb_page_create', array( self::class, 'create' ) );
		add_action( 'admin_post_dsb_page_reset', array( self::class, 'reset' ) );
	}

	/**
	 * Labels in the admin's language.
	 *
	 * @param string $en English.
	 * @param string $ar Arabic.
	 * @return string
	 */
	private static function t( string $en, string $ar ): string {
		return 0 === strpos( get_user_locale(), 'ar' ) ? $ar : $en;
	}

	/** The menu entry. */
	public static function menu(): void {
		add_theme_page( self::t( 'Site pages', 'صفحات الموقع' ), self::t( 'Site pages', 'صفحات الموقع' ), 'edit_pages', self::SLUG, array( self::class, 'screen' ) );
	}

	/** The screen. */
	public static function screen(): void {
		if ( ! current_user_can( 'edit_pages' ) ) {
			return;
		}
		$design  = Theme::design();
		$name    = Settings::manifest( $design )['name'][ str_starts_with( get_user_locale(), 'ar' ) ? 'ar' : 'en' ] ?? $design;
		$names   = Pages::page_names();
		$lang    = 0 === strpos( get_user_locale(), 'ar' ) ? 'ar' : 'en';
		$pages   = Pages::active();
		$missing = in_array( 0, $pages, true );
		echo '<div class="wrap"><h1>' . esc_html( self::t( 'Site pages', 'صفحات الموقع' ) ) . '</h1>';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- a notice after our own redirect.
		$done = sanitize_key( wp_unslash( $_GET['dsb'] ?? '' ) );
		if ( 'created' === $done || 'reset' === $done ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html( 'created' === $done ? self::t( 'The page can now be edited.', 'يمكن الآن تحرير الصفحة.' ) : self::t( 'The page shows the demo again.', 'تعرض الصفحة محتوى العرض التجريبي مجدداً.' ) ) . '</p></div>';
		}
		echo '<p>' . esc_html(
			sprintf(
				/* translators: %s: design name */
				self::t( 'The pages of the %s design. Each section of a page is an Elementor widget with its English and Arabic texts; the site shows what you save.', 'صفحات تصميم %s. كل قسم في الصفحة عنصر في Elementor بنصّيه الإنجليزي والعربي، ويعرض الموقع ما تحفظه.' ),
				$name
			)
		) . '</p>';
		if ( ! Elementor::active() ) {
			echo '<div class="notice notice-info inline"><p>' . esc_html( self::t( 'Install and activate the free Elementor plugin to edit these pages. The site shows them either way.', 'ثبّت إضافة Elementor المجانية وفعّلها لتحرير هذه الصفحات. يعرضها الموقع في الحالتين.' ) ) . '</p></div>';
		}
		echo '<table class="widefat striped" style="max-width:900px"><thead><tr><th>' . esc_html( self::t( 'Page', 'الصفحة' ) ) . '</th><th>' . esc_html( self::t( 'Content', 'المحتوى' ) ) . '</th><th>' . esc_html( self::t( 'Actions', 'الإجراءات' ) ) . '</th></tr></thead><tbody>';
		foreach ( $pages as $key => $id ) {
			$sample = Elementor::sample_page( $key );
			$view   = Router::url( Settings::main_lang(), $sample['path'] );
			echo '<tr data-page="' . esc_attr( $key ) . '"><td><strong>' . esc_html( $names[ $key ][ $lang ] ?? $key ) . '</strong><br><a href="' . esc_url( $view ) . '" target="_blank" rel="noopener">' . esc_html( wp_parse_url( $view, PHP_URL_PATH ) ) . '</a></td><td>';
			echo esc_html( $id ? self::t( 'Edited in WordPress', 'محرَّرة في ووردبريس' ) : self::t( 'The demo', 'العرض التجريبي' ) );
			echo '</td><td>';
			if ( $id ) {
				if ( Elementor::active() ) {
					echo '<a class="button button-primary" href="' . esc_url( admin_url( 'post.php?post=' . $id . '&action=elementor' ) ) . '">' . esc_html( self::t( 'Edit with Elementor', 'تحرير بـ Elementor' ) ) . '</a> ';
				}
				self::button( 'dsb_page_reset', $key, self::t( 'Back to the demo', 'العودة للعرض التجريبي' ), 'button', self::t( 'Your changes to this page will be moved to the trash. Continue?', 'ستُنقل تعديلاتك على هذه الصفحة إلى سلة المهملات. متابعة؟' ) );
			} else {
				self::button( 'dsb_page_create', $key, self::t( 'Make editable', 'اجعلها قابلة للتحرير' ), 'button button-primary' );
			}
			echo '</td></tr>';
		}
		echo '</tbody></table>';
		if ( $missing ) {
			echo '<p>';
			self::button( 'dsb_page_create', 'all', self::t( 'Make every page editable', 'اجعل كل الصفحات قابلة للتحرير' ), 'button' );
			echo '</p>';
		}
		echo '</div>';
	}

	/**
	 * A form button posting an action for a page.
	 *
	 * @param string $action  Action.
	 * @param string $key     Page key.
	 * @param string $label   Label.
	 * @param string $classes Classes.
	 * @param string $confirm Question before sending.
	 */
	private static function button( string $action, string $key, string $label, string $classes, string $confirm = '' ): void {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" style="display:inline"' . ( '' !== $confirm ? ' onsubmit="return confirm(' . esc_attr( (string) wp_json_encode( $confirm ) ) . ')"' : '' ) . '>';
		echo '<input type="hidden" name="action" value="' . esc_attr( $action ) . '"><input type="hidden" name="page_key" value="' . esc_attr( $key ) . '">';
		wp_nonce_field( $action . ':' . $key );
		echo '<button type="submit" class="' . esc_attr( $classes ) . '">' . esc_html( $label ) . '</button></form>';
	}

	/**
	 * The page key a form posted, after its nonce and the user's rights are checked.
	 *
	 * @param string $action Action.
	 * @return string
	 */
	private static function posted( string $action ): string {
		$key = sanitize_key( wp_unslash( $_POST['page_key'] ?? '' ) ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- checked next.
		check_admin_referer( $action . ':' . $key );
		if ( ! current_user_can( 'edit_pages' ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to do that.', 'dealstate' ), 403 );
		}
		return $key;
	}

	/** Makes a page (or every page) editable. */
	public static function create(): void {
		$key    = self::posted( 'dsb_page_create' );
		$design = Theme::design();
		foreach ( 'all' === $key ? array_keys( Pages::active() ) : array( $key ) as $one ) {
			if ( array_key_exists( $one, Pages::active() ) ) {
				Pages::create( $design, $one );
			}
		}
		wp_safe_redirect( admin_url( 'themes.php?page=' . self::SLUG . '&dsb=created' ) );
		exit;
	}

	/** Puts a page back to the demo (its post goes to the trash). */
	public static function reset(): void {
		$key = self::posted( 'dsb_page_reset' );
		$id  = Pages::find( Theme::design(), $key );
		if ( $id && current_user_can( 'delete_post', $id ) ) {
			wp_trash_post( $id );
		}
		wp_safe_redirect( admin_url( 'themes.php?page=' . self::SLUG . '&dsb=reset' ) );
		exit;
	}
}
