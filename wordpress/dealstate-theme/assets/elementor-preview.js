/* global jQuery, window */
/**
 * Elementor preview: a section the editor draws again starts its scripts (calculators, masterplans, listings).
 */
(function ($) {
  'use strict';
  $(window).on('elementor/frontend/init', function () {
    window.elementorFrontend.hooks.addAction('frontend/element_ready/widget', function ($scope) {
      if (window.dsb && $scope[0] && /\belementor-widget-dsb-/.test($scope[0].className)) window.dsb.refresh($scope[0]);
    });
  });
})(jQuery);
