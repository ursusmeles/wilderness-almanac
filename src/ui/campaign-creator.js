import { afterDialogFade, openDialog } from './dialog-focus.js';
import { afterPaint } from './view-navigation.js';
import { PREFERENCE_NAMES as preferenceNames } from '../generation/world-preferences.js';
import { createCampaign } from '../application/campaign-records.js';

const preferenceLabels = {
  water: ['Much less water', 'Less water', 'Default', 'More water', 'Much more water'],
  elevation: ['Very gentle', 'Gentle', 'Default', 'Rugged', 'Very rugged'],
  forests: ['Very sparse', 'Sparse', 'Default', 'Dense', 'Very dense'],
  settlements: ['Wilderness', 'Mostly wild', 'Default', 'Settled', 'Densely settled'],
};

export function createCampaignCreator({
  library,
  loadMapView,
  freshSeed,
  defaultTimeOfDay,
  defaultMapArtStyle,
  defaultMotion = () => true,
  backgroundFor = () => null,
  onCreate,
}) {
  const dialog = document.getElementById('create-campaign-dialog');
  const discardDialog = document.getElementById('discard-campaign-draft-dialog');
  const el = (name) => dialog.querySelector(`#cc-${name}`);
  const nameInput = el('name');
  const seedInput = el('seed');
  const paletteInput = el('palette');
  const artInput = el('art-style');
  const artStyle = () => artInput.querySelector('input:checked').value;
  const generateButton = el('generate');
  const createButton = el('create');
  const generateLabel = generateButton.querySelector('.cc-feedback-label > span');
  const createLabel = createButton.querySelector('.cc-feedback-label > span');
  const status = el('preview-status');
  const listeners = new AbortController();
  const listen = (target, type, handler) =>
    target.addEventListener(type, handler, { signal: listeners.signal });
  let draft;
  let renderer;
  let revision = 0;
  let statusTimer;
  const previewObserver = new MutationObserver(syncPreviewStatus);

  const preferences = () =>
    Object.fromEntries(preferenceNames.map((name) => [name, Number(el(name).value)]));
  const snapshot = () =>
    JSON.stringify([
      nameInput.value,
      seedInput.value,
      paletteInput.value,
      artStyle(),
      preferences(),
    ]);
  const seedValid = () => Boolean(seedInput.value.trim()) && seedInput.value.length <= 128;

  function feedback(text, error = false) {
    clearTimeout(statusTimer);
    status.hidden = false;
    if (status.textContent !== text) status.textContent = text;
    status.dataset.kind = error ? 'error' : 'status';
  }

  // The button acknowledges a request immediately. Only longer jobs need
  // another message over the preview. Keep the same deadline across stages.
  function progress(text) {
    if (status.dataset.kind !== 'pending') {
      status.dataset.kind = 'pending';
      status.hidden = true;
      statusTimer = setTimeout(() => {
        status.hidden = false;
      }, 800);
    }
    if (status.textContent !== text) status.textContent = text;
  }

  function previewFailed() {
    draft.needsGeneration = draft.failed = true;
    feedback('Couldn’t generate preview.', true);
    sync();
  }

  // A failed renderer can no longer vouch for the map on screen. Recover
  // the last completed layout once, never the incomplete replacement.
  function recoverPreview() {
    const previous = draft.lastReady;
    draft.preview = draft.lastReady = undefined;
    releasePreview();
    if (previous) {
      try {
        paintPreview(draft.view, previous);
        draft.preview = previous;
        if (!draft.nameEdited) nameInput.value = previous.world.name;
      } catch {
        releasePreview();
      }
    }
    previewFailed();
  }

  function syncPreviewStatus() {
    if (!draft || draft.busy) return;
    const state = el('scene').querySelector('canvas')?.dataset.renderState;
    if (state === 'error') return recoverPreview();
    if (state === 'ready') draft.lastReady = draft.preview;
    if (draft.needsGeneration || draft.createFailed) return;
    if (state === 'ready') feedback('Preview ready.');
    else progress('Building preview…');
  }

  function sync() {
    if (!draft) return;
    const { busy, creating, needsGeneration, preview } = draft;
    nameInput.disabled = seedInput.disabled = paletteInput.disabled = busy;
    for (const input of artInput.querySelectorAll('input')) input.disabled = busy;
    el('random-seed').disabled = busy;
    for (const name of preferenceNames) el(name).disabled = busy;
    el('reset-preferences').disabled =
      busy || preferenceNames.every((name) => Number(el(name).value) === 0);
    generateButton.disabled = busy || !seedValid() || (!needsGeneration && Boolean(preview));
    createButton.disabled =
      busy || needsGeneration || !preview || !seedValid() || !nameInput.value.trim();
    generateButton.classList.toggle('primary-button', needsGeneration);
    createButton.classList.toggle('primary-button', !needsGeneration);
    el('restore').hidden = !needsGeneration || !preview;
    el('restore').disabled = busy;
    generateButton.classList.toggle('hp-working', busy && !creating);
    createButton.classList.toggle('hp-working', creating);
    const generateText =
      busy && !creating ? 'Generating…' : draft.failed ? 'Retry' : 'Generate preview';
    if (generateLabel.textContent !== generateText) generateLabel.textContent = generateText;
    if (draft.failed) generateButton.setAttribute('aria-describedby', status.id);
    else generateButton.removeAttribute('aria-describedby');
    delete generateButton.dataset.tooltip;
    delete createButton.dataset.tooltip;
    if (!busy && !seedValid()) generateButton.dataset.tooltip = 'Enter a seed';
    else if (!busy && !needsGeneration && preview)
      generateButton.dataset.tooltip = 'Preview is up to date';
    if (!busy && needsGeneration) createButton.dataset.tooltip = 'Generate preview first';
    else if (!busy && !nameInput.value.trim())
      createButton.dataset.tooltip = 'Enter a campaign name';
    createButton.setAttribute('aria-describedby', 'cc-preview-status');
    const createText = creating ? 'Creating campaign…' : 'Create campaign';
    if (createLabel.textContent !== createText) createLabel.textContent = createText;
    for (const [button, working] of [
      [generateButton, busy && !creating],
      [createButton, creating],
    ]) {
      if (working) button.setAttribute('aria-busy', 'true');
      else button.removeAttribute('aria-busy');
    }
    el('dismiss').disabled = el('close').disabled = creating;
    for (const name of ['zoom-in', 'zoom-out', 'expand']) el(name).disabled = busy || !renderer;
    el('title-name').textContent = nameInput.value.trim() || 'New campaign';
  }

  function matchesPreview() {
    const world = draft.preview?.world;
    return (
      world &&
      seedInput.value.trim() === world.seed &&
      preferenceNames.every((name) => Number(el(name).value) === world.preferences[name])
    );
  }

  function changedGeneration() {
    draft.failed = draft.createFailed = false;
    draft.needsGeneration = !matchesPreview();
    if (draft.needsGeneration) feedback('Preview needs updating.');
    else syncPreviewStatus();
    sync();
  }

  function updateSliders() {
    for (const name of preferenceNames) {
      const value = Number(el(name).value);
      el(`${name}-value`).value = preferenceLabels[name][value + 2];
      el(name).setAttribute(
        'aria-valuetext',
        `${value > 0 ? '+' : ''}${value}: ${preferenceLabels[name][value + 2]}`,
      );
    }
  }

  function expand(enabled) {
    dialog.classList.toggle('cc-preview-expanded', enabled);
    el('expand').setAttribute('aria-pressed', String(enabled));
    const label = enabled ? 'Exit expanded preview' : 'Expand map preview';
    el('expand').setAttribute('aria-label', label);
    el('expand').dataset.tooltip = enabled ? 'Exit expanded preview (Esc)' : 'Expand preview';
    el('expand')
      .querySelector('use')
      .setAttribute('href', `/icons/pixelarticons.svg#${enabled ? 'close' : 'scale'}`);
  }

  function releasePreview() {
    previewObserver.disconnect();
    renderer?.dispose();
    renderer = undefined;
    delete el('scene').dataset.seed;
  }

  function close() {
    revision++;
    clearTimeout(statusTimer);
    previewObserver.disconnect();
    const instant = draft?.creating || listeners.signal.aborted;
    dialog.toggleAttribute('data-instant-close', instant);
    discardDialog.close();
    dialog.close();
    draft = undefined;
    if (instant) releasePreview();
    else if (renderer) {
      // Stop work at native close. Retain the last frame for the exit only.
      const retiring = renderer;
      retiring.pauseBuild();
      retiring.setMotion(false);
      afterDialogFade(dialog, () => {
        if (renderer === retiring) releasePreview();
      });
    }
  }

  function requestClose() {
    if (!draft || draft.creating) return;
    if (snapshot() !== draft.initial) {
      if (!discardDialog.open) openDialog(discardDialog);
    } else close();
  }

  function backdrop(target, dismiss) {
    const outside = (event) => {
      if (event.target !== target) return false;
      const rect = target.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressed = false;
    listen(target, 'pointerdown', (event) => {
      pressed = outside(event);
    });
    listen(target, 'click', (event) => {
      if (pressed && outside(event)) dismiss();
      pressed = false;
    });
  }

  function paintPreview(view, { world, layout }, { preserveFraming = false } = {}) {
    const initialView = !renderer;
    renderer ??= view.createIncrementalMapRenderer(el('scene'), {
      motion: defaultMotion(),
      artStyle: artStyle(),
    });
    if (!renderer) throw new Error('The map preview needs WebGL. Try another browser.');
    renderer.setPalette(library.get(paletteInput.value).colors);
    renderer.setBackground(backgroundFor(library.get(paletteInput.value).colors));
    renderer.setMap(layout, {
      // Only a style switch reuses this draft's layout.
      scope: layout,
      resetView: initialView,
      initialKey: '0,0',
      artStyle: artStyle(),
      preserveFraming: !initialView && preserveFraming,
    });
    if (initialView) renderer.zoom(1.6);
    const canvas = el('scene').querySelector('canvas');
    canvas.setAttribute(
      'aria-label',
      'Map preview. Drag to pan or use arrow keys to jump two hexes. Scroll or pinch to zoom; + and − also zoom.',
    );
    previewObserver.observe(canvas, { attributes: true, attributeFilter: ['data-render-state'] });
    el('scene').dataset.seed = world.seed;
  }

  async function generate(initial = false) {
    if (!draft || draft.busy || (!initial && generateButton.disabled)) return;
    if (!seedValid()) {
      seedInput.reportValidity();
      return;
    }
    const current = ++revision;
    draft.busy = true;
    draft.failed = draft.createFailed = false;
    progress('Generating…');
    sync();
    try {
      await afterPaint();
      if (current !== revision || !draft) return;
      const seed = seedInput.value.trim();
      const settings = preferences();
      const [view, preview] = await Promise.all([
        loadMapView(),
        import('./prepare-campaign-entry.js').then(({ prepareCampaignPreview }) =>
          prepareCampaignPreview(seed, settings),
        ),
      ]);
      if (current !== revision || !draft) return;
      try {
        paintPreview(view, preview);
      } catch {
        return recoverPreview();
      }
      draft.preview = preview;
      draft.view = view;
      seedInput.value = preview.world.seed;
      if (!draft.nameEdited) nameInput.value = preview.world.name;
      draft.needsGeneration = false;
      if (initial) draft.initial = snapshot();
    } catch {
      if (current === revision && draft) previewFailed();
    } finally {
      if (current === revision && draft) {
        draft.busy = false;
        sync();
        syncPreviewStatus();
      }
    }
  }

  listen(el('dismiss'), 'click', requestClose);
  listen(el('close'), 'click', requestClose);
  listen(dialog, 'cancel', (event) => {
    event.preventDefault();
    if (dialog.classList.contains('cc-preview-expanded')) expand(false);
    else requestClose();
  });
  backdrop(dialog, requestClose);
  backdrop(discardDialog, () => discardDialog.close());
  listen(document.getElementById('cc-keep-editing'), 'click', () => discardDialog.close());
  listen(document.getElementById('cc-discard'), 'click', close);
  listen(nameInput, 'input', () => {
    draft.nameEdited = true;
    sync();
  });
  listen(seedInput, 'input', changedGeneration);
  listen(el('random-seed'), 'click', () => {
    const seed = freshSeed();
    seedInput.value = seed;
    changedGeneration();
  });
  for (const name of preferenceNames)
    listen(el(name), 'input', () => {
      updateSliders();
      changedGeneration();
    });
  listen(el('reset-preferences'), 'click', () => {
    for (const name of preferenceNames) el(name).value = '0';
    updateSliders();
    changedGeneration();
  });
  listen(paletteInput, 'change', () => {
    renderer?.setPalette(library.get(paletteInput.value).colors);
    renderer?.setBackground(backgroundFor(library.get(paletteInput.value).colors));
    sync();
  });
  listen(artInput, 'change', () => {
    if (!draft || draft.busy) return;
    if (draft.preview) {
      try {
        paintPreview(draft.view, draft.preview, { preserveFraming: true });
      } catch {
        return recoverPreview();
      }
      syncPreviewStatus();
    }
    sync();
  });
  listen(generateButton, 'click', () => generate());
  listen(el('restore'), 'click', () => {
    const settings = draft.preview.world;
    seedInput.value = settings.seed;
    if (!draft.nameEdited) nameInput.value = settings.name;
    for (const name of preferenceNames) el(name).value = String(settings.preferences[name]);
    updateSliders();
    changedGeneration();
  });
  listen(el('zoom-in'), 'click', () => renderer?.zoom(1.2));
  listen(el('zoom-out'), 'click', () => renderer?.zoom(1 / 1.2));
  listen(el('expand'), 'click', () => expand(!dialog.classList.contains('cc-preview-expanded')));
  listen(dialog, 'keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      discardDialog.open ||
      event.target.closest('input, select, textarea') ||
      draft?.busy
    )
      return;
    const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
      event.key
    ];
    if (pan) {
      event.preventDefault();
      if (!event.repeat) renderer?.pan(...pan);
      return;
    }
    const factor = event.key === '+' || event.key === '=' ? 1.2 : event.key === '-' ? 1 / 1.2 : 0;
    if (factor) {
      event.preventDefault();
      renderer?.zoom(factor);
    }
  });
  listen(createButton, 'click', async () => {
    if (!draft || createButton.disabled) return;
    if (!matchesPreview()) return changedGeneration();
    const palette = library.get(paletteInput.value);
    const campaign = createCampaign(
      draft.preview.world,
      palette.colors,
      palette.name,
      0,
      defaultTimeOfDay?.(),
      artStyle(),
    );
    campaign.name = nameInput.value.trim();
    campaign.nameEdited = draft.nameEdited;
    draft.busy = draft.creating = true;
    draft.createFailed = false;
    progress('Creating campaign…');
    sync();
    const current = draft;
    const resume = renderer?.pauseBuild?.();
    try {
      // The modal covers the library until navigation swaps in the workspace.
      // Only plain map data crosses that boundary.
      await onCreate(campaign, { preview: draft.preview, onShell: close });
      if (draft === current) close();
    } catch (error) {
      if (draft !== current) return;
      resume?.();
      draft.createFailed = true;
      feedback(`Could not open the campaign. ${error.message}`, true);
    } finally {
      if (draft === current) {
        draft.busy = draft.creating = false;
        sync();
      }
    }
  });

  return {
    refreshTheme() {
      if (renderer && library.get(paletteInput.value))
        renderer.setBackground(backgroundFor(library.get(paletteInput.value).colors));
    },
    open() {
      if (dialog.open || draft?.creating || listeners.signal.aborted) return;
      releasePreview();
      dialog.removeAttribute('data-instant-close');
      delete status.dataset.kind;
      status.hidden = true;
      seedInput.value = freshSeed();
      nameInput.value = 'New campaign';
      paletteInput.replaceChildren(
        ...library.all().map((palette) => {
          const option = document.createElement('option');
          option.value = palette.id;
          option.textContent = palette.name;
          return option;
        }),
      );
      paletteInput.value = library.default().id;
      for (const input of artInput.querySelectorAll('input'))
        input.checked = input.value === (defaultMapArtStyle?.() ?? 'low-poly');
      for (const name of preferenceNames) el(name).value = '0';
      updateSliders();
      draft = {
        nameEdited: false,
        needsGeneration: false,
        busy: false,
        creating: false,
        initial: snapshot(),
      };
      expand(false);
      sync();
      openDialog(dialog);
      void generate(true);
    },
    dispose() {
      listeners.abort();
      close();
    },
  };
}
