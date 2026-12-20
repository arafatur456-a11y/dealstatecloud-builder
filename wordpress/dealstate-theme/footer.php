<?php
/**
 * The design's footer and the runtime's strings.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

$dealstate_page = DealState\Theme::page();
?>
</main>
<?php
if ( $dealstate_page ) {
	// Rendered by mustache.php from the design's templates, which escape every value they print.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo DealState\Theme::templates()->partial( 'footer', $dealstate_page['layout'] );
	$dealstate_whatsapp = (string) ( $dealstate_page['model']['site']['contact']['whatsappHref'] ?? '' );
	if ( '' !== $dealstate_whatsapp ) {
		printf(
			"<a class=\"fab-whatsapp\" href=\"%s\" target=\"_blank\" rel=\"noopener\" aria-label=\"%s\"><svg class=\"icon\" aria-hidden=\"true\"><use href=\"#i-whatsapp\"></use></svg></a>\n",
			esc_url( $dealstate_whatsapp ),
			esc_attr( (string) ( $dealstate_page['model']['t']['whatsapp'] ?? '' ) )
		);
	}
	// Built by Html::inline_json(): "<", ">" and "&" are escaped, so it cannot end the script element.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo '<script type="application/json" id="dsb-i18n">' . $dealstate_page['layout']->runtimeStringsJson . "</script>\n";
}
wp_footer();
?>
</body>
</html>
