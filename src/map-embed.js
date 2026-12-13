import { TIMES_OF_DAY } from './application/time-of-day.js';

export function initializeMapEmbed(
  scene,
  { namespace, initialSelection = null, description, shadowSize },
) {
  const host = document.querySelector('[data-embed-map]');
  const select = document.querySelector('[data-embed-select]');
  const output = document.querySelector('[data-embed-selection]');
  const labels = new Map(scene.hexes.map((hex) => [hex.key, hex.label]));
  const listeners = new AbortController();
  let renderer;
  let ready = false;
  const parameters = new URL(location.href).searchParams;
  const initialTime = parameters.get('time');
  let lighting = TIMES_OF_DAY.includes(initialTime) ? initialTime : 'dawn';
  let selectedKey = null;
  let parentOrigin = null;
  let background = /^#[a-f\d]{6}$/i.test(parameters.get('background') ?? '')
    ? parameters.get('background')
    : '#f1e8db';
  const frameInsets = {
    left: Math.max(0, Number(parameters.get('left')) || 0),
    right: Math.max(0, Number(parameters.get('right')) || 0),
  };
  document.documentElement.style.setProperty('--hero-background', background);

  try {
    if (window.parent !== window)
      parentOrigin = new URL(document.referrer || parameters.get('parent')).origin;
  } catch {
    // No valid parent origin: keep the embed usable without cross-window messages.
  }

  const parentPicker = parentOrigin && parameters.get('picker') === 'parent';
  const restored = parameters.get('selection');
  let visible = !parentOrigin;
  let desiredTime = lighting;
  let desiredBackground = background;
  let desiredInsets = frameInsets;

  function applyAppearance() {
    if (!visible || !renderer) return;
    if (desiredTime !== lighting) lighting = renderer.setTimeOfDay(desiredTime);
    if (desiredBackground !== background) {
      background = desiredBackground;
      document.documentElement.style.setProperty('--hero-background', background);
      renderer.setBackground(background);
    }
    if (frameInsets.left !== desiredInsets.left || frameInsets.right !== desiredInsets.right) {
      Object.assign(frameInsets, desiredInsets);
      renderer.setFrameInsets(frameInsets);
    }
  }

  function notify(type, values = {}) {
    if (parentOrigin)
      window.parent.postMessage({ type: `${namespace}:${type}`, ...values }, parentOrigin);
  }

  function announceSelection(key) {
    const label = labels.get(key);
    if (!label) return;
    selectedKey = key;
    select.value = key;
    if (!parentPicker) output.textContent = label;
    notify('selection', { key, label });
  }

  if (parentPicker) {
    select.closest('label').hidden = true;
    select.disabled = true;
    output.hidden = true;
  }
  for (const [index, hex] of scene.hexes.entries()) {
    const option = document.createElement('option');
    option.value = hex.key;
    option.textContent =
      namespace === 'twa-footer'
        ? `${index + 1} of ${scene.hexes.length} · ${hex.label}`
        : hex.label;
    select.append(option);
  }
  select.selectedIndex = -1;
  select.addEventListener('change', () => renderer?.select(select.value), {
    signal: listeners.signal,
  });

  window.addEventListener(
    'message',
    (event) => {
      if (event.source !== window.parent || event.origin !== parentOrigin || !ready) return;
      const message = event.data;
      if (!message || typeof message !== 'object') return;
      if (message.type === `${namespace}:time` && TIMES_OF_DAY.includes(message.value)) {
        desiredTime = message.value;
        applyAppearance();
        notify('time', { value: desiredTime });
      } else if (message.type === `${namespace}:appearance`) {
        if (TIMES_OF_DAY.includes(message.time)) desiredTime = message.time;
        if (/^#[a-f\d]{6}$/i.test(message.background ?? '')) desiredBackground = message.background;
        if (Number.isFinite(message.left) && Number.isFinite(message.right))
          desiredInsets = { left: Math.max(0, message.left), right: Math.max(0, message.right) };
        applyAppearance();
      } else if (message.type === `${namespace}:select` && labels.has(message.key)) {
        renderer.select(message.key);
      } else if (
        message.type === `${namespace}:visibility` &&
        typeof message.visible === 'boolean' &&
        visible !== message.visible
      ) {
        visible = message.visible;
        applyAppearance();
        renderer.setMotion(visible);
      } else if (message.type === `${namespace}:hello`) {
        notify('ready', { parentPicker, timeOfDay: lighting, selectedKey, hexes: scene.hexes });
      }
    },
    { signal: listeners.signal },
  );

  let frame;
  function dispose() {
    ready = false;
    listeners.abort();
    cancelAnimationFrame(frame);
    renderer?.dispose();
    renderer = null;
  }

  function fail() {
    if (listeners.signal.aborted) return;
    dispose();
    document.body.dataset.ready = 'error';
    output.textContent = 'Live map unavailable.';
    notify('error');
  }

  async function initialize() {
    try {
      const { createMapRenderer } = await import('./ui/map-view.js');
      if (listeners.signal.aborted) return;
      renderer = createMapRenderer(host, {
        motion: visible,
        shadowSize,
        foliageKeys: scene.foliageKeys,
        background,
        navigation: false,
        artStyle: 'pixelart',
        onSelect: announceSelection,
      });
      if (!renderer) throw new Error('WebGL is unavailable.');
      const canvas = host.querySelector('canvas');
      canvas.tabIndex = -1;
      canvas.setAttribute('aria-label', description);
      canvas.addEventListener('webglcontextlost', fail, {
        signal: listeners.signal,
      });
      renderer.setPalette(scene.palette);
      renderer.setTimeOfDay(lighting);
      renderer.setMap(scene.layout, { resetView: true, fitContent: true, artStyle: 'pixelart' });
      renderer.setFrameInsets(frameInsets);
      const selection = labels.has(restored) ? restored : initialSelection;
      if (selection) {
        renderer.select(selection, { notify: false });
        selectedKey = selection;
        select.value = selection;
        if (!parentPicker) output.textContent = labels.get(selection);
      }
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (listeners.signal.aborted) return;
          ready = true;
          document.body.dataset.ready = 'true';
          notify('ready', { parentPicker, timeOfDay: lighting, selectedKey, hexes: scene.hexes });
        });
      });
    } catch (error) {
      fail();
      console.warn('Website map could not start.', error);
    }
  }

  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted) return;
      dispose();
    },
    { signal: listeners.signal },
  );

  void initialize();
}
