import { openDialog } from './dialog-focus.js';
import { journalArtwork, oracleDieSrc } from './journal-artwork.js';
import './journal-reveal.css';

function sprite(src) {
  const image = new Image();
  image.alt = '';
  image.src = src;
  return image;
}

async function decode(image) {
  try {
    await image.decode();
    return true;
  } catch {
    image.hidden = true;
    return false;
  }
}

// Adjacent frames show neighbouring faces. The strip rolls back to frame zero,
// the saved score, without drawing another random number.
const faces = [1, 3, 2, 6, 4, 5];
const particleCount = 24;
function die(images, face, animate) {
  const frame = document.createElement('div');
  frame.className = 'hp-reveal-die';
  const strip = document.createElement('div');
  strip.className = 'hp-die-strip';
  const start = faces.indexOf(Number(face));
  strip.append(images[start]);
  // A slow or missing intermediate sprite must not hold up the first throw.
  if (animate) {
    for (let i = 1; i < images.length; i++) {
      const image = images[(start + i) % images.length];
      if (image.naturalWidth && !image.hidden) strip.append(image);
    }
    strip.style.setProperty('--frames', strip.childElementCount);
  }
  frame.append(strip);
  return frame;
}

function burst() {
  const sparks = document.createElement('div');
  sparks.className = 'hp-reveal-sparks';
  for (let i = 0; i < particleCount; i++) {
    const pixel = document.createElement('i');
    pixel.style.setProperty('--angle', i / particleCount + 'turn');
    sparks.append(pixel);
  }
  return sparks;
}

function card(src) {
  const frame = document.createElement('div');
  frame.className = 'hp-reveal-card';
  const back = sprite('/images/major-arcana/back.png');
  back.className = 'hp-reveal-back';
  const front = sprite(src);
  front.className = 'hp-reveal-front';
  frame.append(back, front);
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
  // The workspace loads before the map is ready for input. Decode the six
  // small sprites here and reuse the image nodes across rolls.
  const dice = faces.map((face) => sprite(oracleDieSrc(face)));
  for (const image of dice) void decode(image);
  const listeners = new AbortController();
  const listen = (target, type, fn) =>
    target.addEventListener(type, fn, { signal: listeners.signal });
  let entryId, row, active, period;

  // A native modal keeps shortcuts and focus off the map. Match the map bounds on
  // desktop, and use the viewport when the mobile Journal is below the fold.
  function align() {
    const bounds = stage.getBoundingClientRect();
    for (const key of ['left', 'top', 'width', 'height'])
      dialog.style.setProperty('--map-' + key, bounds[key] + 'px');
  }
  const resize = new ResizeObserver(align);

  function clearPeriod() {
    period?.remove();
    period = undefined;
  }

  function showPeriod(label, movement) {
    clearPeriod();
    if (!movement || reduced.matches || root.hidden || listeners.signal.aborted) return false;
    // The Journal already announces the new period. Leave focus and input alone.
    const overlay = document.createElement('div');
    overlay.className = 'hp-period-reveal';
    overlay.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.textContent = label;
    overlay.append(title, burst());
    stage.append(overlay);
    period = overlay;
    const fade = overlay.getAnimations()[0];
    if (!fade) {
      clearPeriod();
      return false;
    }
    const done = () => {
      if (period === overlay) clearPeriod();
    };
    fade.finished.then(done, done);
    return true;
  }

  function finish() {
    clearPeriod();
    active = undefined;
    root.removeAttribute('data-journal-reveal');
    row?.removeAttribute('data-revealing');
    row = undefined;
  }
  function close() {
    dialog.toggleAttribute('data-instant-close', Boolean(active));
    finish();
    resize.disconnect();
    entryId = undefined;
    dialog.close();
  }

  async function show(entry, movement) {
    const artwork = journalArtwork(entry);
    if (!artwork || root.hidden || listeners.signal.aborted) return;
    finish();
    entryId = entry.id;
    dialog.dataset.kind = entry.kind;
    const animate = movement && !reduced.matches;
    dialog.toggleAttribute('data-static', !animate);
    dialog.removeAttribute('data-instant-close');
    const oracle = entry.kind === 'oracle';
    const art = oracle ? die(dice, artwork.face, animate) : card(artwork.src);
    if (animate) {
      active = art;
      row = root.querySelector(`.hp-journal-entry[data-entry-id="${entry.id}"]`);
      row?.setAttribute('data-revealing', '');
      // Hide the answer before showModal() can paint or focus the new contents.
      root.dataset.journalReveal = 'preparing';
      figure.style.removeProperty('--start-x');
      figure.style.removeProperty('--start-y');
    }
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
    figure.replaceChildren(art);
    if (animate) figure.append(burst());
    if (!dialog.open) {
      align();
      resize.observe(stage);
      openDialog(dialog, closeButton);
    } else closeButton.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    const cardReady = !oracle && Promise.all(Array.from(art.querySelectorAll('img'), decode));
    if (!animate) return;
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
    // Keep the card face down while it loads. Skipping, closing or rerolling
    // invalidates this particular set of sprites, including a late decode.
    if (cardReady) {
      const decoded = await cardReady;
      if (active !== art) return;
      if (decoded.includes(false)) return finish();
    }
    root.setAttribute('data-journal-reveal', '');
    const animation = figure
      .getAnimations()
      .find((item) => item.animationName === 'hp-reveal-arrival');
    if (animation) await animation.finished.catch(() => {});
    if (active === art) finish();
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
    showPeriod,
    close,
    dispose() {
      close();
      listeners.abort();
    },
  };
}
