import { hexName } from '../application/hex-description.js';
import { timeIncrementLabels } from '../application/campaign-time.js';
import { createExplorationOverlay } from './exploration-overlay.js';
import { createExplorationWindow } from './exploration-window.js';
import { openPrompt } from './hex-prompt.js';
import { hexAddress } from '../generation/hex.js';

export function createExploration({
  root,
  isMobile,
  onMove,
  onPinch,
  deferredMapWork,
  getMapView,
  getTimeIncrement,
  isBusy,
  onNavigate,
  onMention,
  onAction,
  onSuggest,
  showMap,
  onError,
}) {
  let state, pending, promptDialog;
  const markers = root.querySelector('#hp-discovery-pins');
  const overlay = createExplorationOverlay({
    root,
    isMobile,
    onMove,
    onPinch,
    onExplore(key) {
      if (!state || pending || isBusy()) return;
      const result = onAction({ action: 'explore', key });
      if (!result.ok && result.error) onError(result.error);
    },
    onView: present,
  });
  const resultWindow = createExplorationWindow({
    root,
    onNavigate,
    onMention,
    onRegenerate(key, onlyId) {
      if (!onlyId) return onAction({ action: 'reexplore', key });
      // A single added discovery can contain handwritten text. Confirm before replacing it.
      edit(
        key,
        { action: 'regenerate', id: onlyId },
        {
          onSaved: () => present(key, true, onlyId),
        },
      );
    },
    onPrompt: edit,
    onClose() {
      promptDialog?.close();
      promptDialog = undefined;
      deferredMapWork.cancel('exploration-preview');
    },
  });

  function edit(key, command, { choices, discovery, text = '', onSaved } = {}) {
    const cell = state?.visibleWorld.cells.find((tile) => tile.key === key);
    if (!cell || !known(key) || isBusy()) return;
    const id = state.campaign.id;
    const dialog = openPrompt(
      { ...command, key },
      text,
      (request) =>
        state?.campaign.id === id && known(key) && !isBusy()
          ? onAction(request)
          : { ok: false, error: 'This hex is no longer available.' },
      onSaved,
      {
        address: hexAddress(cell),
        discovery,
        choices,
        state,
        increment: getTimeIncrement(),
        row:
          command.id &&
          state.campaign.exploration.hexes[key].discoveries.find((row) => row.id === command.id),
        water: ['lake', 'ocean'].includes(cell.water),
        suggest: onSuggest,
      },
    );
    promptDialog = dialog;
    dialog.addEventListener(
      'close',
      () => {
        if (promptDialog === dialog) promptDialog = undefined;
      },
      { once: true },
    );
  }

  function known(key) {
    const campaign = state?.campaign;
    const hex = campaign?.exploration?.hexes[key];
    return (
      (hex?.week || hex?.discoveries.length) &&
      (!campaign.fogOfWar || campaign.hexEdits?.cells[key]?.visited)
    );
  }

  function cancel() {
    clearReveal();
    overlay.cancel();
    deferredMapWork.cancel('exploration-preview');
  }

  function clearReveal() {
    for (const list of pending?.lists ?? []) list.removeAttribute('data-revealing');
    pending = undefined;
    delete root.dataset.exploring;
  }

  function present(key, fresh = false, onlyId) {
    if (!known(key) || isBusy()) return;
    cancel();
    const tile = state.visibleLayout.find((cell) => cell.key === key);
    if (!tile) return;
    if (fresh && state.movement && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      root.dataset.exploring = key;
    const { colors, artStyle = 'low-poly', exploration } = state.campaign;
    const request = (pending = {
      key,
      campaign: state.campaign,
      selected: state.selected,
      partySelected: state.partySelected,
    });
    if (root.dataset.exploring) {
      request.lists = root.querySelectorAll(`.hp-discovery-list[data-key="${key}"]`);
      for (const list of request.lists) list.setAttribute('data-revealing', '');
    }
    // Reuse a ready preview. Cold renders stay queued until the map reveal finishes.
    const mapView = getMapView();
    const cached = mapView.cachedTilePreview(tile, colors, artStyle);
    const image = cached
      ? Promise.resolve(cached)
      : deferredMapWork
          .enqueue('exploration-preview', (signal) =>
            mapView.tilePreview(tile, colors, { artStyle, signal }),
          )
          .then(async (url) => {
            if (!url) return;
            const img = new Image();
            img.src = url;
            await img.decode();
            return url;
          })
          .catch(() => undefined);
    function show() {
      if (pending !== request) return;
      clearReveal();
      if (isBusy() || !known(key) || root.hidden || document.querySelector('dialog:modal')) {
        deferredMapWork.cancel('exploration-preview');
        return;
      }
      const hex = exploration.hexes[key];
      const week = onlyId ? hex.discoveries.find((row) => row.id === onlyId)?.week : hex.week;
      if (!week) return;
      resultWindow.show(state, tile, {
        onlyId,
        title: hexName(tile),
        period: timeIncrementLabels(getTimeIncrement()).label + ' ' + week,
        movement: state.movement,
        fresh,
        preview: (ready) => image.then(ready),
      });
    }
    // Let the submitting journal or confirmation dialog finish handling the action first.
    requestAnimationFrame(() => {
      if (request !== pending) return;
      if (fresh) {
        if (root.dataset.exploring) showMap(key, !overlay.inView(key));
        overlay.reveal(key, show);
      } else show();
    });
  }
  function toggleMarkers() {
    const enabled = markers.getAttribute('aria-pressed') !== 'true';
    for (const control of [markers, root.querySelector('#hp-party-locate-visited')]) {
      control.setAttribute('aria-pressed', String(enabled));
      control.dataset.tooltip = (enabled ? 'Hide' : 'Show') + ' discoveries and notes';
    }
    overlay.setMarkers(enabled);
  }
  function cancelReveal(event) {
    if (pending && event.key === 'Escape' && !document.querySelector('dialog:modal')) {
      event.preventDefault();
      cancel();
    }
  }
  window.addEventListener('keydown', cancelReveal, true);
  markers.addEventListener('click', toggleMarkers);

  return {
    render: overlay.render,
    toggleMarkers,
    close: resultWindow.close,
    edit,
    present,
    highlight(key) {
      cancel();
      overlay.highlight(key);
    },
    update(next) {
      if (
        pending &&
        (pending.campaign !== next.campaign ||
          pending.selected !== next.selected ||
          pending.partySelected !== next.partySelected ||
          next.multiEdit)
      )
        cancel();
      state = next;
      overlay.update(state);
      resultWindow.update(state);
    },
    suspend() {
      cancel();
      state = undefined;
      promptDialog?.close();
      resultWindow.close();
      overlay.suspend();
    },
    dispose() {
      window.removeEventListener('keydown', cancelReveal, true);
      markers.removeEventListener('click', toggleMarkers);
      cancel();
      promptDialog?.close();
      resultWindow.dispose();
      overlay.dispose();
    },
  };
}
