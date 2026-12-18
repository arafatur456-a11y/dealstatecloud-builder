<?php
/**
 * The design's footer and the runtime's strings.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

$dealstate_demo = DealState\Theme::demo();
?>
</main>
<?php
if ( $dealstate_demo ) {
	// Rendered by mustache.php from the design's templates, which escape every value they print.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo DealState\Theme::templates()->partial( 'footer', $dealstate_demo->layout );
	// Built by the renderer's inlineJson(): "<", ">" and "&" are escaped, so it cannot end the script element.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo '<script type="application/json" id="dsb-i18n">' . $dealstate_demo->layout->runtimeStringsJson . '</script>';
}
wp_footer();
?>
</body>
</html>
