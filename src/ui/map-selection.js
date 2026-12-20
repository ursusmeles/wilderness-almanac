import { PARTY_HEXES_WIDE } from '../map-framing.js';
import { openDialog } from './dialog-focus.js';

export const PARTY_SELECTION = '__party__';

// Coordinate map/dropdown selection and guarded party placement through session actions.
export function createMapSelection(
  root,
  {
    session,
    getRenderer,
    getInspectors,
    isBusy,
    isMobile,
    syncSelection,
    onPartySelected = () => {},
    updateInspector,
    onAction,
    onHover,
    notify,
  },
) {
  const element = (id) => root.querySelector(`#hp-${id}`);
  const selection = element('selection');
  const dialog = element('move-party-dialog');
  const listeners = new AbortController();
  const listen = (target, type, handler) =>
    target.addEventListener(type, handler, { signal: listeners.signal });
  let pending;
  let pressedButton = null;
  const focusMap = () => element('scene').querySelector('canvas')?.focus({ preventScroll: true });
  const activeInspector = () => {
    const { hex, batch, party } = getInspectors();
    const state = session.snapshot();
    return state?.partySelected ? party : state?.multiEdit ? batch : hex;
  };

  function selectParty(afterSelect = () => {}) {
    if (isBusy()) {
      syncSelection();
      return false;
    }
    if (session.snapshot().partySelected) {
      onPartySelected();
      focusMap();
      afterSelect();
      return true;
    }
    const change = () => {
      session.selectParty();
      const { hex, batch, party } = getInspectors();
      hex.reset();
      batch.reset();
      party.reset();
      syncSelection();
      updateInspector();
      onPartySelected();
      focusMap();
      afterSelect();
    };
    if (!activeInspector().beforeLeave(change)) {
      syncSelection();
      return false;
    }
    change();
    return true;
  }

  function requestMove() {
    const { campaign, selected, multiEdit, partySelected } = session.snapshot();
    if (
      !isMobile() ||
      isBusy() ||
      dialog.open ||
      multiEdit ||
      partySelected ||
      !selected ||
      selected === campaign.partyToken.key
    )
      return;
    getRenderer().cancelInteraction();
    pressedButton = null;
    pending = { key: selected, campaignId: campaign.id };
    const name = campaign.partyToken.name ?? 'Adventurers';
    // The dropdown already masks undiscovered destinations.
    element('move-party-question').textContent =
      `Move ${name} token to ${selection.selectedOptions[0].textContent}?`;
    openDialog(dialog);
  }

  function revealMap() {
    if (isMobile() && !root.classList.contains('hp-map-expanded'))
      element('scene')
        .closest('.hp-map-panel')
        .scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function selectHex(key, { additive = false, navigate = false } = {}) {
    if (!key) return;
    const renderer = getRenderer();
    if (isBusy()) {
      renderer.select(session.snapshot().selected, { notify: false });
      syncSelection();
      return;
    }
    const { selected, multiEdit, partySelected } = session.snapshot();
    const { hex, batch, party } = getInspectors();
    const enableMultiEdit = additive && !multiEdit && !partySelected && Boolean(selected);
    const proceed = () =>
      navigate ? selectHex(key, { navigate }) : renderer.select(key, { additive });
    const ready = enableMultiEdit
      ? activeInspector().beforeLeave(proceed)
      : multiEdit
        ? batch.beforeLeave(proceed)
        : partySelected
          ? party.beforeLeave(proceed)
          : hex.beforeSelection(key, proceed);
    if (!ready) {
      renderer.select(selected, { notify: false });
      selection.value = selected;
      syncSelection();
      return;
    }
    if (enableMultiEdit) {
      session.setMultiEdit(true);
      hex.reset();
      batch.reset();
    }
    if (!enableMultiEdit || key !== selected) session.select(key);
    selection.value = key;
    root.dataset.selected = key;
    onHover(key);
    if (navigate) {
      renderer.select(key, { notify: false });
      revealMap();
      renderer.focus(key, { animate: true });
      focusMap();
    }
    // Reveal the destination panel before its visibility-gated preview refresh.
    syncSelection();
    updateInspector();
  }

  function deselect() {
    const state = session.snapshot();
    if (
      !state?.selected ||
      state.partySelected ||
      state.multiEdit ||
      isBusy() ||
      root.hidden ||
      root.ownerDocument.querySelector('dialog:modal')
    )
      return;
    const clear = () => {
      if (!session.deselectHex()) return;
      getRenderer().select(null, { notify: false });
      onHover(null);
      syncSelection();
      updateInspector();
    };
    if (getInspectors().hex.beforeLeave(clear)) clear();
  }

  // The renderer handles empty canvas taps after distinguishing them from pans.
  // Outside it, leave interactive controls, text selection and editing alone.
  listen(root.ownerDocument, 'click', (event) => {
    if (
      event.defaultPrevented ||
      !event.detail ||
      event.button !== 0 ||
      root.hidden ||
      !(event.target instanceof Element)
    )
      return;
    if (
      event.target.closest(
        '.hp-map-stage, .hp-panel-bar, dialog, form, button, a, input, select, textarea, label, [role="separator"], [contenteditable], .hp-discovery-list, .hp-hex-note, .hp-inspector-overview',
      )
    )
      return;
    if (root.ownerDocument.getSelection()?.isCollapsed === false) return;
    deselect();
  });

  function takeDestination() {
    const target = pending;
    pending = undefined;
    pressedButton = null;
    getRenderer()?.cancelInteraction();
    return target;
  }
  function cancelMove() {
    takeDestination();
    dialog.close();
  }

  function findParty() {
    selectParty(() => {
      revealMap();
      const party = session.snapshot().campaign.partyToken;
      getRenderer().focus(party.key, { hexesWide: PARTY_HEXES_WIDE, animate: true });
      notify(`Showing ${party.name ?? 'Adventurers'} token`);
    });
  }
  listen(element('find-party'), 'click', findParty);
  listen(selection, 'change', () => {
    if (selection.value === PARTY_SELECTION) selectParty();
    else getRenderer()?.select(selection.value, { additive: session.snapshot()?.multiEdit });
  });
  listen(dialog, 'pointerdown', (event) => {
    pressedButton = event.button === 0 ? event.target.closest('button') : null;
  });
  listen(dialog, 'pointercancel', () => {
    pressedButton = null;
  });
  dialog.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('button');
      const pressed = pressedButton;
      pressedButton = null;
      const pointerClick =
        event.detail > 0 ||
        Boolean(event.pointerType) ||
        event.sourceCapabilities?.firesTouchEvents;
      // Pointer activation must begin on the button after the dialog opens.
      if (button && pointerClick && button !== pressed) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { capture: true, signal: listeners.signal },
  );
  listen(element('move-party-cancel'), 'click', cancelMove);
  listen(dialog, 'cancel', (event) => {
    event.preventDefault();
    cancelMove();
  });
  listen(element('move-party-confirm'), 'click', () => {
    const target = takeDestination();
    if (target && target.campaignId === session.snapshot()?.campaign.id && !isBusy())
      onAction(session.moveParty(target.key));
    dialog.close();
    focusMap();
  });

  return {
    selectHex,
    findParty,
    selectParty,
    requestMove,
    deselect,
    moveParty(key) {
      if (isBusy() || dialog.open || !session.snapshot()?.partySelected) return false;
      return onAction(session.moveParty(key));
    },
    dispose() {
      listeners.abort();
      pending = undefined;
      if (dialog.open) dialog.close();
    },
  };
}
