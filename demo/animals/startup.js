/* global document, window */

(function () {
  var loading = document.getElementById('hp-loading');
  loading.textContent = 'Preparing the test map…';

  function report(message) {
    if (document.body.dataset.ready === 'true' || document.body.dataset.ready === 'fallback')
      return;
    document.body.dataset.ready = 'error';
    loading.hidden = false;
    loading.textContent = 'The demo could not start: ' + message;
  }

  window.addEventListener('error', function (event) {
    if (event.message) report(event.message);
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    report(reason && reason.message ? reason.message : String(reason));
  });
  window.setTimeout(function () {
    if (!document.body.dataset.ready)
      report('Startup did not finish. Download the file and open it in Chrome or Firefox.');
  }, 10000);
})();
