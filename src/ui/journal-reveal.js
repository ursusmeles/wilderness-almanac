import { openDialog } from './dialog-focus.js';
import { journalArtwork } from './journal-artwork.js';
import './journal-reveal.css';

// Each orientation of the same d6 has a front, top and right side. Opposites sum to seven.
const orientations = [
  [1, 2, 3],
  [2, 6, 3],
  [3, 2, 6],
  [4, 2, 1],
  [5, 1, 3],
  [6, 2, 4],
];

function die(face) {
  const cube = document.createElement('div');
  cube.className = 'hp-reveal-die';
  const visible = orientations[Number(face) - 1];
  for (const pips of [...visible, ...visible.map((value) => 7 - value)]) {
    const side = document.createElement('span');
    side.dataset.pips = pips;
    cube.append(side);
  }
  return cube;
}

function card(src) {
  const frame = document.createElement('div');
  frame.className = 'hp-reveal-card is-covered';
  const image = new Image();
  image.alt = '';
  // Keep the illustrated back visible on a cold request or an unavailable face.
  image.addEventListener('load', () => frame.classList.remove('is-covered'), { once: true });
  image.src = src;
  frame.append(image);
  return frame;
}

export function createJournalReveal(root, { onCommand, onReroll }) {
  const stage = root.querySelector('.hp-map-stage');
  const dialog = stage.querySelector('#hp-journal-reveal');
  const figure = dialog.querySelector('.hp-reveal-figure');
  const closeButton = dialog.querySelector('.icon-button');
  const again = dialog.querySelector('#hp-reveal-again');
  const result = dialog.querySelector('#hp-reveal-result');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const listen = (target, type, fn) =>
    target.addEventListener(type, fn, { signal: listeners.signal });
  let entryId, row;

  // A native modal keeps shortcuts and focus off the map. Match the map bounds on
  // desktop, and use the viewport when the mobile Journal is below the fold.
  function align() {
    const bounds = stage.getBoundingClientRect();
    for (const key of ['left', 'top', 'width', 'height'])
      dialog.style.setProperty('--map-' + key, bounds[key] + 'px');
  }
  const resize = new ResizeObserver(align);

  function finish() {
    root.removeAttribute('data-journal-reveal');
    row?.removeAttribute('data-revealing');
    row = undefined;
  }
  function close() {
    finish();
    resize.disconnect();
    entryId = undefined;
    dialog.close();
  }

  function show(entry, movement) {
    const artwork = journalArtwork(entry);
    if (!artwork || root.hidden || listeners.signal.aborted) return;
    finish();
    entryId = entry.id;
    dialog.dataset.kind = entry.kind;
    dialog.toggleAttribute('data-static', !movement || reduced.matches);
    const oracle = entry.kind === 'oracle';
    dialog.querySelector('#hp-reveal-kind').textContent = oracle ? 'Oracle' : 'Major Arcana';
    result.textContent = artwork.title;
    if (oracle) {
      const score = document.createElement('span');
      score.textContent = artwork.face;
      result.prepend(score, ' ');
    }
    // This slot also accommodates future card descriptions without a placeholder.
    dialog.querySelector('.hp-reveal-description').textContent = artwork.description ?? '';
    again.querySelector('span').textContent = oracle ? 'Roll again' : 'Draw again';
    figure.replaceChildren(oracle ? die(artwork.face) : card(artwork.src));
    if (!dialog.open) {
      align();
      resize.observe(stage);
      openDialog(dialog, closeButton);
    } else closeButton.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    if (dialog.hasAttribute('data-static')) return;
    // Start in the exact centre even for wrapped questions and a stacked phone layout.
    const box = figure.getBoundingClientRect();
    const frame = dialog.getBoundingClientRect();
    figure.style.setProperty(
      '--start-x',
      frame.left + (frame.width - box.width) / 2 - box.left + 'px',
    );
    figure.style.setProperty(
      '--start-y',
      frame.top + (frame.height - box.height) / 2 - box.top + 'px',
    );
    row = root.querySelector(`.hp-journal-entry[data-entry-id="${entry.id}"]`);
    row?.setAttribute('data-revealing', '');
    root.setAttribute('data-journal-reveal', '');
    const animation = figure.getAnimations()[0];
    if (animation) animation.finished.then(finish, finish);
    else finish();
  }

  for (const button of stage.querySelectorAll('.hp-journal-tools button'))
    listen(button, 'click', () => onCommand(button.dataset.command));
  listen(closeButton, 'click', close);
  listen(dialog.querySelector('.primary-button'), 'click', close);
  listen(again, 'click', () => onReroll(entryId));
  listen(dialog, 'click', (event) => {
    if (event.target.closest('button')) return;
    if (root.hasAttribute('data-journal-reveal')) finish();
    else if (event.target === dialog) close();
  });
  listen(dialog, 'cancel', (event) => {
    event.preventDefault();
    close();
  });
  listen(reduced, 'change', finish);
  return {
    show,
    close,
    dispose() {
      close();
      listeners.abort();
    },
  };
}
