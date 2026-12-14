import { visibleDiscoveries } from '../application/exploration-records.js';
import { neighbours } from '../generation/hex.js';
import './exploration-overlay.css';

const corners = Array.from({ length: 6 }, (_, index) => {
  const angle = (index * Math.PI) / 3;
  return [Math.sin(angle), Math.cos(angle)];
});

const icon = (id) =>
  '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/icons/pixelarticons.svg#' +
  id +
  '"></use></svg>';

function known(campaign, key) {
  return !campaign.fogOfWar || campaign.hexEdits?.cells[key]?.visited;
}

function mapAction({ campaign, world, multiEdit, partySelected, selected }) {
  const here = campaign.partyToken.key;
  const key = partySelected ? here : selected;
  if (!key || multiEdit || !known(campaign, key)) return null;
  const tile = world.cells.find((cell) => cell.key === key);
  if (!tile) return null;
  const water = tile.water === 'lake' || tile.water === 'ocean';
  const explored = campaign.exploration?.hexes[key]?.week;
  // A prepared hex can still be entered in the Party Journal on arrival.
  if (
    explored &&
    (water || key !== here || campaign.journal?.some((e) => e.kind === 'explore' && e.key === key))
  )
    return { key, tile, view: true };
  return water || (campaign.fogOfWar && key !== here) ? null : { key, tile, view: false };
}

function markerNodes(campaign) {
  const discoveries = visibleDiscoveries(campaign);
  const nodes = [];
  for (const [key, hex] of Object.entries(campaign.exploration?.hexes ?? {})) {
    if (!known(campaign, key)) continue;
    const note = hex.notes.some(({ discoveryId }) => !discoveryId || discoveries.has(discoveryId));
    if (!hex.week && !note && !hex.discoveries.some(({ id }) => discoveries.has(id))) continue;
    const node = document.createElement('span');
    node.dataset.key = key;
    node.innerHTML = icon(note ? 'pencil' : 'compass');
    nodes.push(node);
  }
  return nodes;
}

function buttonPosition(box, h, height, obstacles) {
  let y = box.bottom + 12;
  for (const r of obstacles.sort((a, b) => a.top - b.top)) {
    if (y + h + 8 > r.top && y < r.bottom + 8) y = r.bottom + 8;
  }
  if (y + h + 8 <= height) return { above: false, y, gap: y - box.bottom };
  y = box.top - h - 16;
  for (const r of obstacles.reverse()) {
    if (y + h + 8 > r.top && y < r.bottom + 8) y = r.top - h - 8;
  }
  if (y >= 8) return { above: true, y, gap: box.top - y - h };
}

export function createExplorationOverlay({ root, onExplore, onView }) {
  const scene = root.querySelector('#hp-scene');
  const stage = scene.parentElement;
  const layer = document.createElement('div');
  layer.id = 'hp-exploration-overlay';
  layer.innerHTML =
    '<div class="hp-hex-markers" aria-hidden="true"></div>' +
    '<button id="hp-explore-map" class="primary-button" type="button" aria-haspopup="dialog" hidden>' +
    icon('compass') +
    '<span>Explore</span></button>';
  scene.after(layer);
  const button = layer.querySelector('button');
  const label = button.querySelector('span');
  const markers = layer.firstElementChild;
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true, passive: true };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Set();

  const cells = new Map();
  let state, action, pose, project, effect, resumeTimer, markerSource, markerFog, hints;
  let width = 0;
  let height = 0;
  let navigating = false;
  let showMarkers = false;

  function point(cell, dx = 0, dz = 0) {
    const { x, z } = cell.g.position;
    const p = project(x + dx, cell.top + 0.02, z + dz);
    return {
      x: ((p.x + 1) * width) / 2,
      y: ((1 - p.y) * height) / 2,
      visible: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1,
    };
  }

  function bounds(cell) {
    const points = (cell.riverCorners || cell.corners || corners).map(([x, z]) =>
      point(cell, x, z),
    );
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    return {
      points,
      left: Math.min(...xs),
      top: Math.min(...ys),
      right: Math.max(...xs),
      bottom: Math.max(...ys),
    };
  }

  function placeButton() {
    const cell = action && !navigating && !effect && cells.get(action.key);
    const center = cell && point(cell);
    button.hidden = !center?.visible;
    if (button.hidden) return;
    const box = bounds(cell);
    const w = button.offsetWidth;
    const h = button.offsetHeight;
    const x = Math.round(Math.max(9, Math.min(center.x - w / 2, width - w - 9)));
    const avoid = stage.querySelectorAll(
      ':scope > .hp-view-controls, .hp-zooms, .hp-mobile-map-controls > *, .hp-status, .hp-mobile-notice, .hp-party-key-hints kbd',
    );
    const origin = layer.getBoundingClientRect();
    const controls = [];
    for (const node of avoid) {
      const r = node.getBoundingClientRect();
      if (r.width && r.right - origin.left > x - 6 && r.left - origin.left < x + w + 6)
        controls.push({ top: r.top - origin.top, bottom: r.bottom - origin.top });
    }
    // Keep neighboring centers tappable when possible. On short screens,
    // prioritize the controls and keyboard shortcuts over the extra clearance.
    const obstacles = [...controls];
    for (const neighbour of neighbours(action.tile, cells)) {
      const p = point(neighbour);
      if (p.visible && p.x > x - 8 && p.x < x + w + 8) obstacles.push({ top: p.y, bottom: p.y });
    }
    const position =
      buttonPosition(box, h, height, obstacles) ?? buttonPosition(box, h, height, controls);
    if (!position || w + 18 > width) {
      button.hidden = true;
      return;
    }
    const { above, y, gap } = position;
    button.toggleAttribute('data-above', above);
    button.toggleAttribute('data-stem', gap > 20 && (!hints || hints.hidden));
    button.style.setProperty('--stem', Math.round(gap - 10) + 'px');
    button.style.setProperty('--tip-x', Math.max(12, Math.min(w - 12, center.x - x)) + 'px');
    button.style.transform = 'translate(' + x + 'px,' + Math.round(y) + 'px)';
  }

  function placeMarkers() {
    if (!markers.childElementCount) return;
    for (const node of markers.children) {
      const cell = cells.get(node.dataset.key);
      const center = cell && point(cell);
      node.hidden = !center?.visible;
      if (node.hidden) continue;
      // The party figure stands on the opposite edge.
      const edge = point(cell, 0.57, -0.29);
      node.style.transform =
        'translate(' + Math.round(edge.x - 9) + 'px,' + Math.round(edge.y - 9) + 'px)';
    }
  }

  function placeEffect() {
    if (!effect) return;
    const { node, key } = effect;
    const cell = cells.get(key);
    node.hidden = !cell;
    if (!cell) return;
    const { points, left, top, right, bottom } = bounds(cell);
    node.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    node.style.width = right - left + 'px';
    node.style.height = bottom - top + 'px';
    const local = points.map((p) => [p.x - left, p.y - top]);
    node.querySelector('polygon').setAttribute('points', local.join(' '));
    node.firstElementChild.style.clipPath =
      'polygon(' + local.map(([x, y]) => x + 'px ' + y + 'px').join(', ') + ')';
  }

  function sync() {
    if (!project || !state || !width || !height) {
      button.hidden = true;
      return;
    }
    placeButton();
    placeMarkers();
    placeEffect();
  }

  function render(camera, nextCells, projectPoint) {
    if (listeners.signal.aborted) return;
    const { x, y, z } = camera.position;
    const { zoom, left, right, top } = camera;
    if (project !== projectPoint) hints = scene.querySelector('.hp-party-key-hints');
    // The hint elements are replaced when the party moves with shortcuts visible.
    const shortcut = hints?.hidden ? null : hints?.firstElementChild;
    // The renderer reuses its array but replaces the cells for a new layout.
    const first = nextCells[0];
    const layoutChanged = !pose || pose.first !== first || cells.size !== nextCells.length;
    // Ambient frames must not allocate, project or trigger layout.
    if (
      !layoutChanged &&
      project === projectPoint &&
      pose.shortcut === shortcut &&
      pose.x === x &&
      pose.y === y &&
      pose.z === z &&
      pose.zoom === zoom &&
      pose.left === left &&
      pose.right === right &&
      pose.top === top
    )
      return;
    if (layoutChanged) {
      cells.clear();
      for (const cell of nextCells) cells.set(cell.key, cell);
    }
    project = projectPoint;
    pose = { x, y, z, zoom, left, right, top, shortcut, first };
    sync();
  }

  function updateMarkers() {
    const source = showMarkers && state?.campaign.exploration;
    const fog = source && state.campaign.fogOfWar && state.campaign.hexEdits?.cells;
    if (source === markerSource && fog === markerFog) return;
    markerSource = source;
    markerFog = fog;
    markers.replaceChildren(...(source ? markerNodes(state.campaign) : []));
  }

  function update(next) {
    if (listeners.signal.aborted) return;
    if (!next?.campaign) return suspend();
    if (state && next.campaign.id !== state.campaign.id) suspend();
    state = next;
    action = mapAction(next);
    if (effect && !known(next.campaign, effect.key)) cancel();
    if (action) {
      const text = action.view ? 'View discoveries' : 'Explore';
      if (label.textContent !== text) {
        label.textContent = action.view ? 'View' : text;
        if (action.view) {
          const suffix = document.createElement('span');
          suffix.className = 'hp-discovery-suffix';
          suffix.textContent = ' discoveries';
          label.append(suffix);
        }
      }
      button.setAttribute('aria-label', text);
      button.toggleAttribute('data-view', action.view);
      button.dataset.key = action.key;
    }
    updateMarkers();
    sync();
    if (effect && next.movement === false) finish();
  }

  function cancel() {
    if (!effect) return;
    clearTimeout(effect.timer);
    effect.node.remove();
    effect = null;
    placeButton();
  }

  function finish() {
    if (!effect) return;
    const { done, restoreFocus } = effect;
    cancel();
    // Keep the map button as the result dialog's native focus-return target.
    if (restoreFocus && document.activeElement === document.body && !button.hidden)
      button.focus({ preventScroll: true });
    done?.();
  }

  function trace(key, done, highlight) {
    cancel();
    if (!state || listeners.signal.aborted) return;
    if (!known(state.campaign, key)) return;
    if (reduce.matches || state.movement === false) return done?.();
    const node = document.createElement('div');
    node.className = 'hp-hex-trace';
    node.setAttribute('aria-hidden', 'true');
    node.toggleAttribute('data-highlight', highlight);
    node.innerHTML = '<div></div><svg width="100%" height="100%"><polygon pathLength="1"/></svg>';
    if (!highlight) {
      for (let i = 0; i < 10; i++) {
        const pixel = document.createElement('i');
        pixel.style.left = 12 + i * 8 + '%';
        pixel.style.top = 35 + ((i * 13) % 46) + '%';
        pixel.style.animationDelay = 65 + i * 10 + 'ms';
        node.append(pixel);
      }
    }
    const restoreFocus = document.activeElement === button;
    effect = { key, node, done, restoreFocus, timer: setTimeout(finish, highlight ? 780 : 400) };
    layer.append(node);
    sync();
  }

  function navigate() {
    clearTimeout(resumeTimer);
    navigating = true;
    button.hidden = true;
    if (!pointers.size)
      resumeTimer = setTimeout(() => {
        navigating = false;
        placeButton();
      }, 105);
  }

  function suspend() {
    clearTimeout(resumeTimer);
    pointers.clear();
    navigating = false;
    state = action = pose = project = hints = undefined;
    cells.clear();
    cancel();
    button.hidden = true;
    updateMarkers();
  }

  const size = new ResizeObserver((entries) => {
    for (const entry of entries)
      if (entry.target === layer) ({ width, height } = entry.contentRect);
    sync();
  });
  size.observe(layer);
  size.observe(stage.querySelector('.hp-mobile-notice'));
  scene.addEventListener(
    'pointerdown',
    (event) => {
      pointers.add(event.pointerId);
      navigate();
    },
    options,
  );
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(
      type,
      (event) => {
        if (pointers.delete(event.pointerId)) navigate();
      },
      options,
    );
  scene.addEventListener('wheel', navigate, options);
  window.addEventListener(
    'blur',
    () => {
      pointers.clear();
      if (navigating) navigate();
    },
    options,
  );
  reduce.addEventListener(
    'change',
    () => {
      if (reduce.matches) finish();
    },
    options,
  );
  button.addEventListener(
    'click',
    () => {
      if (action && !button.hidden) (action.view ? onView : onExplore)(action.key);
    },
    options,
  );

  return {
    update,
    render,
    reveal: (key, done) => trace(key, done, false),
    highlight: (key) => trace(key, undefined, true),
    cancel,
    setMarkers(enabled) {
      showMarkers = enabled;
      updateMarkers();
      sync();
    },
    suspend,
    dispose() {
      listeners.abort();
      size.disconnect();
      suspend();
      layer.remove();
    },
  };
}
