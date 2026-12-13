/* global document, window, Event */

(function () {
  const root = document.getElementById('wilderness-exploration-inline');
  const host = window.openai;
  if (!host?.setWidgetState) return;
  const get = (id) => root.querySelector(`[id="${id}"]`);
  let restoring = false;
  function restore(state) {
    const saved = state?.privateContent;
    if (!saved) return;
    restoring = true;
    try {
      let newPool = false;
      if (typeof saved.name === 'string' && saved.name !== get('map-name').value) {
        get('map-name').value = saved.name;
        newPool = true;
      }
      if (
        typeof saved.theme === 'string' &&
        saved.theme !== get('monster-theme').value &&
        Array.from(get('monster-theme').options).some((option) => option.value === saved.theme)
      ) {
        get('monster-theme').value = saved.theme;
        newPool = true;
      }
      if (newPool)
        get('pool-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      if (
        typeof saved.hex === 'string' &&
        saved.hex !== get('hex-select').value &&
        Array.from(get('hex-select').options).some((option) => option.value === saved.hex)
      ) {
        get('hex-select').value = saved.hex;
        get('hex-select').dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (
        Number.isFinite(saved.threshold) &&
        saved.threshold >= 0.01 &&
        saved.threshold <= 10 &&
        Number(get('weight-threshold').value) !== saved.threshold
      ) {
        get('weight-threshold').value = String(saved.threshold);
        get('weight-threshold').dispatchEvent(new Event('input', { bubbles: true }));
      }
    } finally {
      restoring = false;
    }
  }
  function save() {
    if (restoring) return;
    const preferences = {
      name: get('map-name').value,
      theme: get('monster-theme').value,
      hex: get('hex-select').value,
      threshold: Number(get('weight-threshold').value),
    };
    host
      .setWidgetState({
        modelContent: {
          mapName: preferences.name,
          monsterTheme: preferences.theme,
          hex: preferences.hex,
        },
        privateContent: preferences,
      })
      .catch(() => {});
  }
  restore(host.widgetState);
  window.addEventListener('openai:set_globals', (event) =>
    restore(event.detail?.globals?.widgetState),
  );
  root.addEventListener('change', save);
  root.addEventListener('submit', save);
  root.addEventListener('click', (event) => {
    if (event.target.closest('#test-targets button, .follow-trail')) save();
  });
})();
