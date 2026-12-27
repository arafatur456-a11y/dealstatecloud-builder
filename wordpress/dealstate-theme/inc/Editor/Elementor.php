<?php
/**
 * Elementor: a widget per section type, the preview, and saving the sections.
 *
 * @package DealState
 */

namespace DealState\Editor;

use DealState\Render\Site;
use DealState\Site\Pages;
use DealState\Site\Settings;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Works with the free Elementor (decision P2) and does nothing without it. Each section type of the active
 * design is a widget ("dsb-<type>", Widget) whose controls come from the manifest (Fields); the widget renders
 * the section with the theme's renderer, so the editor shows the page as the site does. When Elementor saves a
 * site page, its DealState widgets become the page's sections (Pages), which the site renders without Elementor.
 */
final class Elementor {
	/** The language the editor previews (user meta). */
	const LANG_META = 'dsb_edit_lang';

	const CATEGORY = 'dealstate';

	/** Hooks. */
	public static function boot(): void {
		add_action( 'elementor/elements/categories_registered', array( self::class, 'category' ) );
		add_action( 'elementor/widgets/register', array( self::class, 'widgets' ) );
		add_action( 'elementor/document/after_save', array( self::class, 'saved' ), 10, 1 );
		add_action( 'elementor/documents/register_controls', array( self::class, 'document_controls' ) );
		add_action( 'elementor/editor/after_enqueue_scripts', array( self::class, 'editor_assets' ) );
		add_action( 'elementor/preview/enqueue_styles', array( self::class, 'preview_assets' ) );
		add_action( 'wp_ajax_dsb_edit_lang', array( self::class, 'set_lang' ) );
		add_action( 'template_redirect', array( self::class, 'keep_images' ), 5 );
	}

	/**
	 * On the site's pages, Elementor's "optimized image loading" is switched off: it rewrites every <img> of the
	 * page and gives images that already have a loading attribute a second one. The renderer has already set
	 * loading and fetchpriority as the static sites do. Elementor's preview and WordPress's own posts keep it.
	 */
	public static function keep_images(): void {
		$kind = (string) ( \DealState\Site\Router::request()['kind'] ?? '' );
		if ( ! self::active() || '' === $kind || 'wp' === $kind || 'edit' === $kind ) {
			return;
		}
		$module = \Elementor\Plugin::$instance->modules_manager->get_modules( 'image-loading-optimization' );
		if ( ! is_object( $module ) ) {
			return;
		}
		remove_filter( 'wp_template_enhancement_output_buffer', array( $module, 'handle_buffer_content' ) );
		remove_action( 'get_header', array( $module, 'set_buffer' ) );
		remove_filter( 'the_content', array( $module, 'flush_header_buffer' ), 0 );
		remove_action( 'get_footer', array( $module, 'flush_header_buffer' ), 0 );
		remove_action( 'wp_footer', array( $module, 'flush_header_buffer' ), 0 );
		remove_filter( 'wp_content_img_tag', array( $module, 'loading_optimization_image' ) );
	}

	/**
	 * Elementor is installed and active.
	 *
	 * @return bool
	 */
	public static function active(): bool {
		return did_action( 'elementor/loaded' ) > 0 && class_exists( '\Elementor\Plugin' );
	}

	/**
	 * This request is Elementor's preview of the page being edited.
	 *
	 * @return bool
	 */
	public static function is_preview(): bool {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Elementor checks the user may edit the post.
		return isset( $_GET['elementor-preview'] ) && self::active() && \Elementor\Plugin::$instance->preview->is_preview_mode();
	}

	/**
	 * The editor's language (labels): the user's admin language.
	 *
	 * @return string "en" or "ar".
	 */
	public static function ui(): string {
		return 0 === strpos( get_user_locale(), 'ar' ) ? 'ar' : 'en';
	}

	/**
	 * The language the editor previews pages in.
	 *
	 * @return string
	 */
	public static function edit_lang(): string {
		$lang = (string) get_user_meta( get_current_user_id(), self::LANG_META, true );
		return in_array( $lang, Settings::languages(), true ) ? $lang : Settings::main_lang();
	}

	/**
	 * The site page being edited, if any.
	 *
	 * @return array{id: int, design: string, key: string}|null
	 */
	public static function current(): ?array {
		$id = 0;
		if ( self::active() ) {
			$document = \Elementor\Plugin::$instance->documents->get_current();
			$id       = $document ? (int) $document->get_main_id() : 0;
		}
		if ( ! $id ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only reads which post is open.
			$id = absint( $_REQUEST['editor_post_id'] ?? ( $_REQUEST['post'] ?? ( $_GET['elementor-preview'] ?? 0 ) ) );
		}
		$page = $id ? Pages::of( $id ) : null;
		return $page ? array( 'id' => $id ) + $page : null;
	}

	/**
	 * The page of the site a page key stands for: detail pages show the first project, property or agent.
	 *
	 * @param string $key Page key.
	 * @return array
	 */
	public static function sample_page( string $key ): array {
		$site = Theme::site();
		foreach ( $site ? $site->pages() : array() as $page ) {
			if ( $page['key'] === $key ) {
				return $page;
			}
		}
		return array(
			'key'      => $key,
			'path'     => Site::PAGE_PATH[ $key ] ?? $key,
			'project'  => null,
			'property' => null,
			'agent'    => null,
		);
	}

	/**
	 * The widgets' category.
	 *
	 * @param \Elementor\Elements_Manager $manager Elements manager.
	 */
	public static function category( $manager ): void {
		$name = Settings::manifest( Theme::design() )['name'][ self::ui() ] ?? Theme::design();
		$manager->add_category(
			self::CATEGORY,
			array(
				'title' => 'DealState · ' . $name,
				'icon'  => 'eicon-site-identity',
			)
		);
	}

	/**
	 * A widget for each section type of the active design.
	 *
	 * @param \Elementor\Widgets_Manager $manager Widgets manager.
	 */
	public static function widgets( $manager ): void {
		require_once __DIR__ . '/Widget.php';
		foreach ( Document::definitions( Theme::design() ) as $type => $def ) {
			$manager->register( new Widget( array(), array( 'dsb_type' => (string) $type ) ) );
		}
	}

	/**
	 * After Elementor saves a site page (not a draft or autosave): its DealState widgets are its sections.
	 *
	 * @param \Elementor\Core\Base\Document $document The document.
	 */
	public static function saved( $document ): void {
		$post = $document->get_post();
		if ( ! $post || Pages::TYPE !== $post->post_type ) {
			return;
		}
		$page = Pages::of( (int) $post->ID );
		if ( $page ) {
			Pages::store( (int) $post->ID, Document::sections( $page['design'], (array) $document->get_elements_data() ) );
		}
	}

	/**
	 * Page settings: the language to preview in.
	 *
	 * @param \Elementor\Core\Base\Document $document The document.
	 */
	public static function document_controls( $document ): void {
		$post = $document->get_main_post();
		if ( ! $post || Pages::TYPE !== $post->post_type ) {
			return;
		}
		$ar = 'ar' === self::ui();
		$document->start_controls_section(
			'dsb_preview',
			array(
				'label' => 'DealState',
				'tab'   => \Elementor\Controls_Manager::TAB_SETTINGS,
			)
		);
		$document->add_control(
			'dsb_preview_lang',
			array(
				'type'        => \Elementor\Controls_Manager::SELECT,
				'label'       => $ar ? 'لغة المعاينة' : 'Preview language',
				'options'     => array(
					'en' => 'English',
					'ar' => 'العربية',
				),
				'default'     => self::edit_lang(),
				'description' => $ar ? 'كل حقل نصي له نسخة إنجليزية وعربية؛ تعرض المعاينة اللغة المختارة.' : 'Every text has an English and an Arabic version; the preview shows the language chosen here.',
			)
		);
		$document->end_controls_section();
	}

	/** Saves the preview language (the editor reloads the preview after it). */
	public static function set_lang(): void {
		check_ajax_referer( 'dsb_edit_lang' );
		if ( ! current_user_can( 'edit_pages' ) ) {
			wp_send_json_error( null, 403 );
		}
		$lang = sanitize_key( wp_unslash( $_POST['lang'] ?? '' ) );
		if ( ! in_array( $lang, array( 'en', 'ar' ), true ) ) {
			wp_send_json_error( null, 400 );
		}
		update_user_meta( get_current_user_id(), self::LANG_META, $lang );
		wp_send_json_success( array( 'lang' => $lang ) );
	}

	/** The editor's script and styles (preview language switch, Arabic fields right to left). */
	public static function editor_assets(): void {
		wp_enqueue_script( 'dealstate-elementor-editor', get_theme_file_uri( 'assets/elementor-editor.js' ), array( 'jquery' ), DEALSTATE_VERSION, true );
		wp_localize_script(
			'dealstate-elementor-editor',
			'DSB_EDITOR',
			array(
				'ajax'  => admin_url( 'admin-ajax.php' ),
				'nonce' => wp_create_nonce( 'dsb_edit_lang' ),
			)
		);
		wp_enqueue_style( 'dealstate-elementor-editor', get_theme_file_uri( 'assets/elementor-editor.css' ), array(), DEALSTATE_VERSION );
	}

	/** In the preview, the sections sit edge to edge as on the site; widgets the editor redraws start their scripts again. */
	public static function preview_assets(): void {
		wp_enqueue_style( 'dealstate-elementor-preview', get_theme_file_uri( 'assets/elementor-preview.css' ), array(), DEALSTATE_VERSION );
		wp_enqueue_script( 'dealstate-elementor-preview', get_theme_file_uri( 'assets/elementor-preview.js' ), array( 'jquery' ), DEALSTATE_VERSION, true );
	}
}
