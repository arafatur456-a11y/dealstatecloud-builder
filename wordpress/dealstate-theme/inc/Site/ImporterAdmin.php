<?php
/**
 * Appearance → Import a demo: the eighteen designs, each imported with one click (Importer, in short steps over
 * admin-ajax so that no request runs long), and removing the demo's listings and projects before going live.
 * Also the WP-CLI command `wp dealstate import <design>`.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * The import screen.
 */
final class ImporterAdmin {
	const SLUG = 'dealstate-import';
	const CAP  = 'edit_theme_options';

	/** Hooks. */
	public static function boot(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ) );
		add_action( 'wp_ajax_dsb_import', array( self::class, 'ajax' ) );
		add_action( 'admin_post_dsb_demo_remove', array( self::class, 'remove' ) );
		if ( defined( 'WP_CLI' ) && WP_CLI ) {
			\WP_CLI::add_command( 'dealstate import', array( self::class, 'cli' ) );
		}
	}

	/**
	 * English or Arabic, as the user's admin language.
	 *
	 * @param string $en English.
	 * @param string $ar Arabic.
	 * @return string
	 */
	private static function t( string $en, string $ar ): string {
		return 0 === strpos( get_user_locale(), 'ar' ) ? $ar : $en;
	}

	/** Whether the user may import (settings, pages, media and listings all change). */
	private static function allowed(): bool {
		return current_user_can( self::CAP ) && current_user_can( 'publish_pages' ) && current_user_can( 'upload_files' );
	}

	/** The menu entry. */
	public static function menu(): void {
		$hook = add_theme_page( self::t( 'Import a demo', 'استيراد عرض تجريبي' ), self::t( 'Import a demo', 'استيراد عرض تجريبي' ), self::CAP, self::SLUG, array( self::class, 'screen' ) );
		add_action(
			'admin_print_scripts-' . $hook,
			static function () {
				wp_enqueue_script( 'dealstate-importer', get_theme_file_uri( 'assets/importer.js' ), array(), DEALSTATE_VERSION, true );
				wp_localize_script(
					'dealstate-importer',
					'dsbImport',
					array(
						'ajax'    => admin_url( 'admin-ajax.php' ),
						'nonce'   => wp_create_nonce( 'dsb_import' ),
						'confirm' => self::t( 'Importing replaces the design, the brand settings and this design\'s pages, and the listings and projects of an earlier import. Your own listings and projects are kept. Continue?', 'يستبدل الاستيراد التصميم وإعدادات الهوية وصفحات هذا التصميم وعقارات ومشاريع أي استيراد سابق، وتبقى عقاراتك ومشاريعك الخاصة. متابعة؟' ),
						'steps'   => array(
							'media'    => self::t( 'Adding images and files to the media library…', 'إضافة الصور والملفات إلى مكتبة الوسائط…' ),
							'content'  => self::t( 'Adding projects and listings…', 'إضافة المشاريع والعقارات…' ),
							'pages'    => self::t( 'Adding the pages…', 'إضافة الصفحات…' ),
							'settings' => self::t( 'Applying the design and brand settings…', 'تطبيق التصميم وإعدادات الهوية…' ),
							'done'     => self::t( 'Done. The site now shows the demo.', 'تم. يعرض الموقع الآن العرض التجريبي.' ),
						),
						'failed'  => self::t( 'The import stopped:', 'توقف الاستيراد:' ),
					)
				);
			}
		);
	}

	/** The screen. */
	public static function screen(): void {
		if ( ! self::allowed() ) {
			echo '<div class="wrap"><p>' . esc_html( self::t( 'You need to be able to change the theme, publish pages and upload files to import a demo.', 'يلزم أن تملك صلاحية تغيير القالب ونشر الصفحات ورفع الملفات لاستيراد عرض تجريبي.' ) ) . '</p></div>';
			return;
		}
		$lang    = 0 === strpos( get_user_locale(), 'ar' ) ? 'ar' : 'en';
		$current = Theme::design();
		echo '<div class="wrap dsb-import"><h1>' . esc_html( self::t( 'Import a demo', 'استيراد عرض تجريبي' ) ) . '</h1>';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- a notice after our own redirect.
		$removed = isset( $_GET['removed'] ) ? absint( $_GET['removed'] ) : null;
		if ( null !== $removed ) {
			/* translators: %d: number of posts */
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html( sprintf( self::t( '%d demo listings and projects were removed.', 'حُذف %d من عقارات ومشاريع العرض التجريبي.' ), $removed ) ) . '</p></div>';
		}
		echo '<p style="max-width:760px">' . esc_html( self::t( 'Choose a design to make this site its demo: its pages (editable in Elementor), projects, listings, images and brand settings, in English and Arabic. Then replace the demo\'s texts, images and listings with your own.', 'اختر تصميماً ليصبح الموقع عرضه التجريبي: صفحاته (قابلة للتحرير في Elementor) ومشاريعه وعقاراته وصوره وإعدادات هويته، بالإنجليزية والعربية. ثم استبدل نصوص العرض وصوره وعقاراته بما يخصك.' ) ) . '</p>';
		if ( defined( 'LIVIX_SAAS_VERSION' ) ) {
			echo '<div class="notice notice-warning inline" style="max-width:760px"><p>' . esc_html( self::t( 'When this site is linked to the ERP, the livix-saas plugin sends listings to it, the demo\'s too. Import before linking the site, and remove the demo listings before going live.', 'عند ربط الموقع بنظام ERP ترسل إضافة livix-saas العقارات إليه، ومنها عقارات العرض التجريبي. استورد قبل ربط الموقع، واحذف عقارات العرض قبل الإطلاق.' ) ) . '</p></div>';
		}
		echo '<div class="dsb-import__status" role="status" aria-live="polite" hidden><progress max="100" value="0"></progress> <span></span></div>';
		echo '<ul class="dsb-import__designs" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px;list-style:none;padding:0;max-width:1100px">';
		foreach ( Theme::designs() as $design ) {
			$manifest = Settings::manifest( $design );
			$colors   = array_slice( array_values( (array) $manifest['tokens']['colors'] ), 0, 5 );
			$category = 'developer' === ( $manifest['category'] ?? '' ) ? self::t( 'Developer', 'مطوّر' ) : self::t( 'Agent', 'وسيط' );
			echo '<li class="card" data-design="' . esc_attr( $design ) . '" style="margin:0;padding:16px;max-width:none">';
			$preview = 'dist/designs/' . $design . '/preview.jpg';
			if ( is_file( DEALSTATE_DIR . '/' . $preview ) ) {
				echo '<img src="' . esc_url( get_theme_file_uri( $preview ) ) . '" alt="" width="720" height="450" loading="lazy" style="display:block;width:100%;height:auto;border-radius:4px;margin-bottom:8px">';
			}
			echo '<div aria-hidden="true" style="display:flex;height:28px;border-radius:4px;overflow:hidden;margin-bottom:12px">';
			foreach ( $colors as $color ) {
				echo '<span style="flex:1;background:' . esc_attr( (string) $color ) . '"></span>';
			}
			echo '</div><h2 style="margin:0 0 4px">' . esc_html( $manifest['name'][ $lang ] ?? $design ) . '</h2>';
			echo '<p style="margin:0 0 8px;color:#646970">' . esc_html( $category ) . ( $design === $current ? ' · ' . esc_html( self::t( 'in use', 'مستخدم حالياً' ) ) : '' ) . '</p>';
			echo '<p style="min-height:3.2em">' . esc_html( $manifest['description'][ $lang ] ?? '' ) . '</p>';
			echo '<button type="button" class="button button-primary" data-import="' . esc_attr( $design ) . '">' . esc_html( self::t( 'Import', 'استيراد' ) ) . '</button></li>';
		}
		echo '</ul>';
		echo '<noscript><p>' . esc_html( self::t( 'The import needs JavaScript. You can also run: wp dealstate import <design>', 'يحتاج الاستيراد إلى JavaScript. ويمكنك أيضاً تشغيل: wp dealstate import <design>' ) ) . '</p></noscript>';
		$count = Importer::demo_posts();
		if ( $count ) {
			echo '<h2>' . esc_html( self::t( 'Before going live', 'قبل الإطلاق' ) ) . '</h2>';
			/* translators: %d: number of posts */
			echo '<p>' . esc_html( sprintf( self::t( 'The site has %d listings and projects from a demo.', 'في الموقع %d من عقارات ومشاريع العرض التجريبي.' ), $count ) ) . '</p>';
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" onsubmit="return confirm(' . esc_attr( (string) wp_json_encode( self::t( 'Delete the demo\'s listings and projects? Your own are kept.', 'حذف عقارات ومشاريع العرض التجريبي؟ تبقى عقاراتك ومشاريعك.' ) ) ) . ')">';
			echo '<input type="hidden" name="action" value="dsb_demo_remove">';
			wp_nonce_field( 'dsb_demo_remove' );
			echo '<button type="submit" class="button">' . esc_html( self::t( 'Remove the demo listings and projects', 'حذف عقارات ومشاريع العرض التجريبي' ) ) . '</button></form>';
		}
		echo '</div>';
	}

	/** One import step over admin-ajax: {do: start, design} or {do: step}. */
	public static function ajax(): void {
		check_ajax_referer( 'dsb_import' );
		if ( ! self::allowed() ) {
			wp_send_json_error( array( 'message' => self::t( 'Not allowed.', 'غير مسموح.' ) ), 403 );
		}
		$do = sanitize_key( wp_unslash( $_POST['do'] ?? '' ) );
		try {
			if ( 'start' === $do ) {
				$progress = Importer::start( sanitize_key( wp_unslash( $_POST['design'] ?? '' ) ) );
			} elseif ( 'step' === $do ) {
				$progress = Importer::step();
			} else {
				throw new \InvalidArgumentException( 'Unknown request.' );
			}
		} catch ( \Throwable $error ) {
			wp_send_json_error( array( 'message' => $error->getMessage() ), 400 );
		}
		if ( $progress['done'] ) {
			$progress['view'] = home_url( '/' );
		}
		wp_send_json_success( $progress );
	}

	/** Removes the demo's listings and projects. */
	public static function remove(): void {
		check_admin_referer( 'dsb_demo_remove' );
		if ( ! self::allowed() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to do that.', 'dealstate' ), 403 );
		}
		$count = Importer::remove_demo_content();
		wp_safe_redirect( admin_url( 'themes.php?page=' . self::SLUG . '&removed=' . $count ) );
		exit;
	}

	/**
	 * Imports a design's demo.
	 *
	 * ## OPTIONS
	 *
	 * <design>
	 * : The design's id, e.g. dev-skyline or agent-noir.
	 *
	 * [--map=<file>]
	 * : Writes the demo's media references and their attachment ids to this JSON file.
	 *
	 * @param array $args       Arguments.
	 * @param array $assoc_args Options.
	 */
	public static function cli( array $args, array $assoc_args ): void {
		$design = (string) ( $args[0] ?? '' );
		try {
			$map = Importer::run( $design );
		} catch ( \Throwable $error ) {
			\WP_CLI::error( $error->getMessage() );
			return;
		}
		if ( ! empty( $assoc_args['map'] ) ) {
			$urls = array();
			foreach ( $map as $ref => $id ) {
				$urls[ $ref ] = array(
					'id'  => (int) $id,
					'url' => (string) wp_get_attachment_url( (int) $id ),
				);
			}
			file_put_contents( (string) $assoc_args['map'], (string) wp_json_encode( $urls, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		}
		\WP_CLI::success( sprintf( 'Imported %s (%d media files).', $design, count( $map ) ) );
	}
}
