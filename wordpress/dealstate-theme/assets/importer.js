/* Appearance → Import a demo: runs the import in short steps (admin-ajax) and shows its progress. */
/* global window, document */
(function () {
  'use strict';
  var cfg = window.dsbImport;
  var status = document.querySelector('.dsb-import__status');
  if (!cfg || !status) return;
  var bar = status.querySelector('progress');
  var text = status.querySelector('span');
  var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-import]'));

  function send(data) {
    var body = new FormData();
    body.append('action', 'dsb_import');
    body.append('_ajax_nonce', cfg.nonce);
    Object.keys(data).forEach(function (key) {
      body.append(key, data[key]);
    });
    return fetch(cfg.ajax, { method: 'POST', body: body, credentials: 'same-origin' }).then(function (response) {
      return response.json().then(function (json) {
        if (!json || !json.success)
          throw new Error((json && json.data && json.data.message) || String(response.status));
        return json.data;
      });
    });
  }

  function show(progress) {
    bar.value = progress.percent;
    var message = cfg.steps[progress.step] || '';
    if (progress.step === 'media' && progress.media) message += ' ' + progress.media[0] + ' / ' + progress.media[1];
    text.textContent = message;
  }

  function next(progress) {
    show(progress);
    if (progress.done) {
      var link = document.createElement('a');
      link.href = progress.view;
      link.textContent = progress.view;
      link.className = 'dsb-import__view';
      text.append(' ', link);
      buttons.forEach(function (b) {
        b.disabled = false;
      });
      return;
    }
    return send({ do: 'step' }).then(next);
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      if (!window.confirm(cfg.confirm)) return;
      buttons.forEach(function (b) {
        b.disabled = true;
      });
      status.hidden = false;
      status.removeAttribute('data-state');
      send({ do: 'start', design: button.getAttribute('data-import') })
        .then(next)
        .catch(function (error) {
          status.setAttribute('data-state', 'error');
          text.textContent = cfg.failed + ' ' + error.message;
          buttons.forEach(function (b) {
            b.disabled = false;
          });
        });
    });
  });
})();
