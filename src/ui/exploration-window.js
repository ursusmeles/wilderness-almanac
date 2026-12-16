import { hexAddress } from '../generation/hex.js';
import { afterDialogFade } from './dialog-focus.js';
import { createMapDialog } from './map-dialog.js';
import { renderDiscoveryList } from './discovery-list.js';
import { setBlankTile } from './blank-tile.js';
import { createHexNote } from './hex-prompt.js';
import { tintUI } from './motion.js';
import './exploration-window.css';

export function createExplorationWindow({
  root,
  onPrompt,
  onNavigate,
  onMention,
  onClose,
  onRegenerate,
}) {
  const dialog = document.createElement('dialog');
  dialog.id = 'exploration-window';
  dialog.setAttribute('aria-labelledby', 'exploration-title');
  dialog.setAttribute('aria-describedby', 'exploration-caption');
  dialog.innerHTML = `
    <header>
      <button type="button" id="exploration-regenerate">
        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">
          <use href="/icons/pixelarticons.svg#refresh"></use>
        </svg><span>Regenerate</span>
      </button>
      <button type="button" class="icon-button" aria-label="Close">
        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">
          <use href="/icons/pixelarticons.svg#close"></use>
        </svg>
      </button>
      <div class="exploration-tile" aria-hidden="true">
        <img alt="" hidden>
      </div>
      <div>
        <h2 id="exploration-title"></h2>
        <p id="exploration-caption"></p>
      </div>
    </header>
    <h3 id="exploration-heading">Discoveries</h3>
    <section tabindex="0" aria-labelledby="exploration-heading"></section>
    <p class="hp-journal-error" role="alert"></p>
    <footer>
      <button type="button" id="exploration-add-note" aria-haspopup="dialog">
        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">
          <use href="/icons/pixelarticons.svg#pencil"></use>
        </svg>Add note
      </button>
      <button type="button" id="exploration-continue" class="primary-button">Continue</button>
    </footer>`;
  root.append(dialog);
  const modal = createMapDialog(root.querySelector('.hp-map-stage'), dialog);
  const content = dialog.querySelector('section');
  const tile = dialog.querySelector('img');
  const error = dialog.querySelector('.hp-journal-error');
  const addNote = dialog.querySelector('#exploration-add-note');
  const regenerate = dialog.querySelector('#exploration-regenerate');
  const proceed = dialog.querySelector('#exploration-continue');
  let current;

  function close() {
    if (!current) return;
    current = undefined;
    modal.close();
    onClose?.();
  }
  function navigate(key) {
    close();
    onNavigate(key);
  }
  function follow(type, key) {
    close();
    onMention(type, key);
  }
  function notePrompt(action, data, text) {
    return (event) => {
      if (!current) return;
      const origin = event.currentTarget;
      const slot = [...content.querySelectorAll('.hp-hex-actions button')].indexOf(origin);
      onPrompt(
        current.key,
        { action, ...data },
        {
          discovery: origin.closest('li'),
          text: text?.(),
          onSaved: () => {
            const buttons = content.querySelectorAll('.hp-hex-actions button');
            (buttons[slot] ?? addNote).focus();
          },
        },
      );
    };
  }
  function update(state) {
    if (!current || current.campaign === state.campaign) return;
    const { campaign } = state;
    const { key, onlyId } = current;
    const hex = campaign.exploration?.hexes[key];
    if (
      !(onlyId ? hex?.discoveries.some((row) => row.id === onlyId) : hex?.week) ||
      (current.campaign && current.campaign.id !== campaign.id) ||
      (campaign.fogOfWar && !campaign.hexEdits?.cells[key]?.visited)
    ) {
      close();
      return;
    }

    // Keep the journal's visibility rules, linked observations and local targets.
    const previous = current.campaign?.exploration.hexes[key];
    current.campaign = campaign;
    if (previous) dialog.removeAttribute('data-fresh');
    content.replaceChildren();
    const discoveries = renderDiscoveryList(content, state, key, navigate, {
      onlyId,
      onMention: follow,
    });
    current.targets = discoveries?.targets;
    if (!discoveries) {
      const empty = document.createElement('p');
      empty.className = 'hp-hex-hint';
      empty.textContent = 'No discoveries recorded.';
      content.append(empty);
    }
    const added = previous && hex.notes.length > previous.notes.length ? hex.notes.at(-1) : null;
    for (const note of hex.notes) {
      if (onlyId && note.discoveryId !== onlyId && !current.newNotes.has(note.id) && note !== added)
        continue;
      if (note === added) current.newNotes.add(note.id);
      const host = note.discoveryId ? discoveries?.targets.get(note.discoveryId) : content;
      if (!host) continue;
      const { entry } = createHexNote(note, notePrompt);
      host.append(entry);
      if (note === added) {
        entry.scrollIntoView({ block: 'nearest' });
        if (state.movement !== false) tintUI(entry);
      }
    }
  }

  function show(state, cell, { fresh, movement, title, period, preview, onlyId }) {
    const { key } = cell;
    const opening = { key, onlyId, newNotes: new Set() };
    error.textContent = '';
    dialog.querySelector('h3').textContent = onlyId ? 'Discovery added' : 'Discoveries';
    current = opening;
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('#exploration-caption').textContent = [hexAddress(cell), period]
      .filter(Boolean)
      .join(' · ');
    dialog.toggleAttribute('data-fresh', Boolean(fresh && movement !== false));
    dialog.toggleAttribute('data-static', movement === false);
    regenerate.hidden = ['lake', 'ocean'].includes(cell.water);
    if (onlyId) regenerate.setAttribute('aria-haspopup', 'dialog');
    else regenerate.removeAttribute('aria-haspopup');
    tile.hidden = true;
    setBlankTile(tile.parentElement, cell, state.campaign.colors);
    update(state);
    if (!current) return;
    preview?.((url) => {
      if (current !== opening || !url) return;
      tile.src = url;
      tile.hidden = false;
    });
    modal.open(proceed);
    content.scrollTop = 0;
  }

  dialog.querySelector('header .icon-button').addEventListener('click', close);
  proceed.addEventListener('click', close);
  regenerate.addEventListener('click', () => {
    if (!current) return;
    const result = onRegenerate(current.key, current.onlyId);
    if (result && !result.ok) error.textContent = result.error;
  });
  addNote.addEventListener('click', () => {
    if (!current) return;
    const { key, targets, onlyId } = current;
    onPrompt(key, { action: 'note' }, { choices: targets, discovery: targets?.get(onlyId) });
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    close();
    afterDialogFade(dialog, () => {
      if (current) return;
      tile.removeAttribute('src');
      content.replaceChildren();
    });
  });
  content.addEventListener('focusin', () => dialog.removeAttribute('data-fresh'));
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < left || x > right || y < top || y > bottom) close();
  });

  return {
    show,
    update,
    close,
    dispose() {
      close();
      dialog.remove();
    },
  };
}
