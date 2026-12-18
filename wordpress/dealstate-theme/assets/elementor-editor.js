/* global jQuery, window, elementor, DSB_EDITOR */
/**
 * Elementor editor: the "Preview language" page setting (DealState site pages) saves the user's choice, then the
 * preview reloads in that language.
 */
(function ($) {
  'use strict';
  let watching = false;
  function watch() {
    if (watching || !window.elementor || !elementor.settings || !elementor.settings.page) return;
    watching = true;
    elementor.settings.page.addChangeCallback('dsb_preview_lang', function (lang) {
      $.post(DSB_EDITOR.ajax, { action: 'dsb_edit_lang', lang: lang, _ajax_nonce: DSB_EDITOR.nonce }).always(
        function () {
          elementor.reloadPreview();
        },
      );
    });
  }
  $(window).on('elementor:init', function () {
    elementor.on('preview:loaded', watch);
  });
})(jQuery);
