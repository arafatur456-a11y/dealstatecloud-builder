<?php
/**
 * An Elementor widget for one section type.
 *
 * @package DealState
 */

namespace DealState\Editor;

use DealState\Theme;
use Elementor\Controls_Manager;
use Elementor\Repeater;
use Elementor\Widget_Base;

defined( 'ABSPATH' ) || exit;

/**
 * One class for every section type: the type comes with the widget's arguments (as Elementor's own widget for
 * WordPress widgets does), so the widgets follow the design's manifest and need no code per section.
 */
class Widget extends Widget_Base {
	/** @var string The section type. */
	private $dsb_type = '';

	/**
	 * Elementor asks for the widget's name inside its constructor, before it keeps the arguments: the type is set
	 * first.
	 *
	 * @param array      $data Element data.
	 * @param array|null $args Arguments: dsb_type.
	 */
	public function __construct( $data = array(), $args = null ) {
		$this->dsb_type = (string) ( $args['dsb_type'] ?? '' );
		parent::__construct( $data, $args );
	}

	/**
	 * The section type.
	 *
	 * @return string
	 */
	private function type(): string {
		return $this->dsb_type;
	}

	/**
	 * The section's definition in the active design.
	 *
	 * @return array
	 */
	private function definition(): array {
		return Document::definitions( Theme::design() )[ $this->type() ] ?? array(
			'type'     => $this->type(),
			'label'    => $this->type(),
			'pages'    => array(),
			'fields'   => array(),
			'defaults' => array(),
		);
	}

	/** @return string */
	public function get_name() {
		return Document::PREFIX . $this->type();
	}

	/** @return string */
	public function get_title() {
		return Fields::label( $this->definition()['label'], Elementor::ui() );
	}

	/** @return string */
	public function get_icon() {
		return 'eicon-site-identity';
	}

	/** @return string[] */
	public function get_categories() {
		return array( Elementor::CATEGORY );
	}

	/** @return string[] */
	public function get_keywords() {
		return array( 'dealstate', $this->type() );
	}

	/**
	 * Only the sections a page can have are offered for it.
	 *
	 * @return bool
	 */
	public function show_in_panel() {
		$page = Elementor::current();
		return ! $page || in_array( $page['key'], (array) $this->definition()['pages'], true );
	}

	/** Controls from the manifest's fields. */
	protected function register_controls() {
		$def      = $this->definition();
		$ui       = Elementor::ui();
		$ar       = 'ar' === $ui;
		$defaults = Fields::settings( $def['fields'], array(), array( Document::class, 'image_out' ), (array) $def['defaults'] );
		$this->start_controls_section(
			'dsb_content',
			array(
				'label' => $ar ? 'المحتوى' : 'Content',
				'tab'   => Controls_Manager::TAB_CONTENT,
			)
		);
		if ( ! empty( $def['description'] ) ) {
			$this->add_control(
				'dsb_about',
				array(
					'type' => Controls_Manager::RAW_HTML,
					'raw'  => esc_html( Fields::label( $def['description'], $ui ) ),
				)
			);
		}
		foreach ( Fields::controls( $def['fields'], $defaults, $ui, Document::choices( $ui ) ) as $control ) {
			$this->control( $this, $control );
		}
		$this->end_controls_section();

		$this->start_controls_section(
			'dsb_section',
			array(
				'label' => $ar ? 'القسم' : 'Section',
				'tab'   => Controls_Manager::TAB_CONTENT,
			)
		);
		$this->add_control(
			'dsb_enabled',
			array(
				'type'         => Controls_Manager::SWITCHER,
				'label'        => $ar ? 'ظاهر في الموقع' : 'Shown on the site',
				'return_value' => 'yes',
				'default'      => 'yes',
			)
		);
		$this->add_control(
			'dsb_uid',
			array(
				'type'        => Controls_Manager::TEXT,
				'label'       => $ar ? 'معرّف القسم (للروابط #)' : 'Section id (for # links)',
				'description' => $ar ? 'أحرف إنجليزية صغيرة وأرقام وشرطات، مثل register. يُنشأ تلقائياً إن تُرك فارغاً.' : 'Lower-case letters, digits and hyphens, such as "register". Made from the section type when empty.',
				'default'     => '',
				'classes'     => 'dsb-ltr',
			)
		);
		$this->end_controls_section();
	}

	/**
	 * One control (Fields::controls()) as an Elementor control.
	 *
	 * @param Widget_Base|Repeater $target  Where it goes.
	 * @param array                $control Control.
	 */
	private function control( $target, array $control ): void {
		$args = array(
			'label'       => $control['label'],
			'label_block' => true,
			'dynamic'     => array( 'active' => false ),
			// Texts are the site owner's own, in two languages; no generated text.
			'ai'          => array( 'active' => false ),
		);
		if ( '' !== ( $control['help'] ?? '' ) ) {
			$args['description'] = $control['help'];
		}
		if ( isset( $control['lang'] ) ) {
			$args['classes'] = 'ar' === $control['lang'] ? 'dsb-rtl' : 'dsb-ltr';
		}
		// Short texts say how long they may be (longer text is cut when the page is saved).
		if ( isset( $control['max'] ) && in_array( $control['kind'], array( 'text', 'textarea' ), true ) ) {
			$args['dsb_max'] = (int) $control['max'];
			if ( $control['max'] <= 40 && ! isset( $args['description'] ) ) {
				$args['description'] = sprintf( 'ar' === Elementor::ui() ? 'حتى %d حرفاً.' : 'Up to %d characters.', (int) $control['max'] );
			}
		}
		if ( isset( $control['placeholder'] ) ) {
			$args['placeholder'] = $control['placeholder'];
		}
		switch ( $control['kind'] ) {
			case 'text':
				$args['type'] = Controls_Manager::TEXT;
				break;
			case 'textarea':
				$args['type'] = Controls_Manager::TEXTAREA;
				$args['rows'] = 5;
				break;
			case 'media':
				$args['type'] = Controls_Manager::MEDIA;
				break;
			case 'gallery':
				$args['type'] = Controls_Manager::GALLERY;
				break;
			case 'number':
				$args['type']        = Controls_Manager::NUMBER;
				$args['label_block'] = false;
				$args               += array_intersect_key( $control, array_flip( array( 'min', 'max', 'step' ) ) );
				break;
			case 'select':
				$args['type']    = Controls_Manager::SELECT;
				$args['options'] = $control['options'];
				break;
			case 'select2':
				$args['type']     = Controls_Manager::SELECT2;
				$args['multiple'] = true;
				$args['options']  = $control['options'];
				break;
			case 'switcher':
				$args['type']         = Controls_Manager::SWITCHER;
				$args['return_value'] = 'yes';
				$args['label_block']  = false;
				break;
			case 'color':
				$args['type']        = Controls_Manager::COLOR;
				$args['alpha']       = false;
				$args['global']      = array( 'active' => false );
				$args['label_block'] = false;
				break;
			case 'list':
				$repeater = new Repeater();
				foreach ( $control['fields'] as $inner ) {
					$this->control( $repeater, $inner );
				}
				$args['type']   = Controls_Manager::REPEATER;
				$args['fields'] = $repeater->get_controls();
				if ( '' !== $control['title'] ) {
					$args['title_field'] = '{{{ ' . $control['title'] . ' }}}';
				}
				break;
			default:
				return;
		}
		if ( array_key_exists( 'default', $control ) ) {
			$args['default'] = $control['default'];
		}
		$target->add_control( $control['name'], $args );
	}

	/** The section, rendered by the theme as the site shows it, in the preview's language. */
	protected function render() {
		$site = Theme::site();
		if ( ! $site ) {
			return;
		}
		$page    = Elementor::current();
		$section = Document::section( $this->definition(), (array) $this->get_settings() );
		if ( '' === $section['uid'] ) {
			$section['uid'] = $this->type();
		}
		$html = $site->section_html( Elementor::edit_lang(), Elementor::sample_page( $page['key'] ?? 'home' ), $section );
		if ( empty( $section['enabled'] ) ) {
			$ar = 'ar' === Elementor::ui();
			echo '<div class="dsb-hidden-section"><p class="dsb-hidden-section__note">' . esc_html( $ar ? 'هذا القسم مخفي في الموقع.' : 'This section is hidden on the site.' ) . '</p>';
		}
		// The theme's renderer escapes every value (Render\Html, mustache.php), as the static sites do.
		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		if ( empty( $section['enabled'] ) ) {
			echo '</div>';
		}
	}
}
