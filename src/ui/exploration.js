import { hexName } from '../application/hex-description.js';
import { timeIncrementLabels } from '../application/campaign-time.js';
import { createExplorationOverlay } from './exploration-overlay.js';
import { createExplorationWindow } from './exploration-window.js';
import { openDiscoveryNote } from './hex-journal.js';

export function createExploration({
  root,
  deferredMapWork,
  getMapView,
  getTimeIncrement,
  isBusy,
  onNavigate,
  onAction,
  onError,
}) {
  let state, pending, noteDialog;
  const markers = root.querySelector('#hp-discovery-pins');
  const overlay = createExplorationOverlay({
    root,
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
    onReplay: (key) => present(key, true),
    onClose() {
      noteDialog?.close();
      noteDialog = undefined;
      deferredMapWork.cancel('exploration-preview');
    },
    onAddNote(key, choices) {
      const cell = state.visibleWorld.cells.find((tile) => tile.key === key);
      if (!cell || !known(key)) return;
      const id = state.campaign.id;
      const dialog = openDiscoveryNote(key, cell, choices, (request) =>
        state?.campaign.id === id && known(key) && !isBusy()
          ? onAction(request)
          : { ok: false, error: 'This hex is no longer available.' },
      );
      noteDialog = dialog;
      dialog.addEventListener(
        'close',
        () => {
          if (noteDialog === dialog) noteDialog = undefined;
        },
        { once: true },
      );
    },
  });

  function known(key) {
    const campaign = state?.campaign;
    return (
      campaign?.exploration?.hexes[key]?.week &&
      (!campaign.fogOfWar || campaign.hexEdits?.cells[key]?.visited)
    );
  }

  function cancel() {
    pending = undefined;
    delete root.dataset.exploring;
    overlay.cancel();
    deferredMapWork.cancel('exploration-preview');
  }

  function present(key, fresh = false) {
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
    // Start the existing tile renderer during the map reveal, without holding up the dialog.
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
      pending = undefined;
      delete root.dataset.exploring;
      if (isBusy() || !known(key) || root.hidden || document.querySelector('dialog:modal')) {
        deferredMapWork.cancel('exploration-preview');
        return;
      }
      resultWindow.show(state, key, {
        title: hexName(tile),
        period: timeIncrementLabels(getTimeIncrement()).label + ' ' + exploration.hexes[key].week,
        movement: state.movement,
        fresh,
        preview: (ready) => image.then(ready),
      });
    }
    // Let the submitting journal or confirmation dialog finish handling the action first.
    requestAnimationFrame(() => {
      if (request !== pending) return;
      if (fresh) overlay.reveal(key, show);
      else show();
    });
  }
  function toggleMarkers() {
    const enabled = markers.getAttribute('aria-pressed') !== 'true';
    markers.setAttribute('aria-pressed', String(enabled));
    markers.dataset.tooltip = (enabled ? 'Hide' : 'Show') + ' discoveries and notes';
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
      resultWindow.close();
      overlay.suspend();
    },
    dispose() {
      window.removeEventListener('keydown', cancelReveal, true);
      markers.removeEventListener('click', toggleMarkers);
      cancel();
      resultWindow.dispose();
      overlay.dispose();
    },
  };
}
