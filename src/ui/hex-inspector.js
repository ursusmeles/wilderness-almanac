import { createInspectorPreview } from './inspector-preview.js';
import { setBlankTile } from './blank-tile.js';
import { inspectDistances } from '../generation/campaign-world.js';
import { cloneTemplate } from './templates.js';
import { hexAddress } from '../generation/hex.js';
import { hexName } from '../application/hex-description.js';
import { explainDisabled } from './control-help.js';

export function createHexInspector(
  host,
  { onVisit, onSetIcon, onEdit, setHexName, visible, preview },
) {
  const listeners = new AbortController();
  const listen = (target, event, handler) =>
    target.addEventListener(event, handler, { signal: listeners.signal });
  host.replaceChildren(cloneTemplate('hex-inspector-template'));
  const el = (name) => host.querySelector(`#hp-hex-${name}`);
  const artwork = createInspectorPreview(el('preview'), visible);
  const portrait = host.querySelector('.hp-hex-portrait');
  let state;
  function reveal(shown) {
    portrait.classList.toggle('is-revealed', shown);
    el('reveal').setAttribute('aria-expanded', String(shown));
  }
  listen(el('reveal'), 'click', () => reveal(!portrait.classList.contains('is-revealed')));
  listen(document, 'pointerdown', (event) => {
    if (!portrait.contains(event.target)) reveal(false);
  });
  listen(portrait, 'focusout', (event) => {
    if (!portrait.contains(event.relatedTarget)) reveal(false);
  });
  listen(el('icon'), 'click', () => {
    onSetIcon();
    reveal(false);
  });
  listen(el('visited'), 'click', onVisit);
  listen(el('edit'), 'click', onEdit);
  function refreshPreview() {
    if (!state) return;
    const { tile, colors, artStyle } = state;
    artwork.refresh([tile, colors.join(','), artStyle], () => preview(tile, colors));
    const image = el('preview');
    if (image.hidden && visible()) setBlankTile(portrait, tile, colors);
  }

  return {
    update(next) {
      if (state?.cell.key !== next.cell.key || next.fogOfWar) reveal(false);
      state = next;
      const name = hexName(next.tile);
      setHexName(name);
      el('elevation').textContent =
        next.cell.fogState === 'undiscovered' ? '' : String(next.cell.elevation);
      el('address').textContent = hexAddress(next.cell);
      el('preview').alt = `Isometric view of ${name}`;
      host.dataset.hexKey = next.cell.key;
      const distances = inspectDistances(next.world, next.cell);
      for (const [name, value] of Object.entries(distances))
        el(`distance-${name}`).textContent =
          value === null
            ? next.fogOfWar
              ? 'None discovered'
              : 'None on map'
            : `${value} ${value === 1 ? 'hex' : 'hexes'}`;
      el('visited').setAttribute('aria-checked', String(next.visited));

      el('visited').dataset.tooltip = next.visited ? 'Mark as unvisited' : 'Mark as visited';
      host.querySelector('.hp-hex-distances').hidden = next.cell.fogState === 'undiscovered';
      el('edit').hidden = Boolean(next.fogOfWar);
      el('reveal').disabled = el('icon').hidden = Boolean(next.fogOfWar);
      explainDisabled(
        el('icon'),
        next.isIcon ? 'Already the campaign icon' : '',
        'Use as campaign icon',
      );
      el('feedback').textContent = '';
      refreshPreview();
    },
    beforeLeave: () => true,
    error(message) {
      el('feedback').textContent = message;
    },
    refreshPreview,
    reset() {
      reveal(false);
    },
    dispose() {
      listeners.abort();
      artwork.dispose();
    },
  };
}
