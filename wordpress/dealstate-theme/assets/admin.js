/* DealState listing and project editors: media pickers and repeater rows. */
/* global jQuery, wp, window, document */
(function ($) {
  'use strict';

  function refsOf(box) {
    var input = box.find('> input[type=hidden]');
    if (box.data('multiple') !== 1) return input.val() ? [input.val()] : [];
    try {
      var list = JSON.parse(input.val() || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function store(box, refs) {
    var input = box.find('> input[type=hidden]');
    input.val(box.data('multiple') === 1 ? JSON.stringify(refs) : refs[0] || '').trigger('change');
  }

  function thumb(ref, url) {
    var span = $('<span class="dsb-thumb"></span>').attr({ 'data-ref': ref, title: ref });
    span.append($('<img alt="">').attr('src', url || ''));
    span.append($('<button type="button" class="dsb-thumb-remove">×</button>').attr('aria-label', 'Remove'));
    return span;
  }

  $(document).on('click', '.dsb-media-pick', function (event) {
    event.preventDefault();
    var box = $(this).closest('.dsb-media');
    var multiple = box.data('multiple') === 1;
    var frame = wp.media({
      title: window.dsbAdmin ? window.dsbAdmin.choose : 'Choose',
      button: { text: window.dsbAdmin ? window.dsbAdmin.use : 'Use' },
      library: box.data('kind') === 'image' ? { type: 'image' } : {},
      multiple: multiple ? 'add' : false,
    });
    frame.on('select', function () {
      var chosen = frame.state().get('selection').toJSON();
      var refs = multiple ? refsOf(box) : [];
      var thumbs = box.find('.dsb-thumbs');
      if (!multiple) thumbs.empty();
      chosen.forEach(function (item) {
        var ref = 'wp:' + item.id;
        if (refs.indexOf(ref) !== -1) return;
        refs.push(ref);
        var url = item.sizes && item.sizes.thumbnail ? item.sizes.thumbnail.url : item.icon || item.url;
        thumbs.append(thumb(ref, url));
      });
      store(box, refs);
    });
    frame.open();
  });

  $(document).on('click', '.dsb-media-clear', function (event) {
    event.preventDefault();
    var box = $(this).closest('.dsb-media');
    box.find('.dsb-thumbs').empty();
    store(box, []);
  });

  $(document).on('click', '.dsb-thumb-remove', function (event) {
    event.preventDefault();
    var item = $(this).closest('.dsb-thumb');
    var box = item.closest('.dsb-media');
    var ref = item.data('ref');
    item.remove();
    store(
      box,
      refsOf(box).filter(function (r) {
        return r !== ref;
      }),
    );
  });

  $(document).on('click', '.dsb-row-add', function (event) {
    event.preventDefault();
    var repeater = $(this).closest('.dsb-repeater');
    var index = parseInt(repeater.attr('data-next'), 10) || 0;
    repeater.attr('data-next', index + 1);
    var html = repeater
      .children('template')
      .html()
      .replace(/__i__/g, 'n' + index);
    var row = $(html);
    repeater.find('> table > tbody').append(row);
    row.find('input, select, textarea').first().trigger('focus');
  });

  $(document).on('click', '.dsb-row-remove', function (event) {
    event.preventDefault();
    $(this).closest('tr').remove();
  });
})(jQuery);
