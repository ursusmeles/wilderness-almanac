import { visibleDiscoveries } from '../application/exploration-records.js';
import { visitPaths } from './visit-trail.js';
import './exploration-overlay.css';

const tipGap = 12;
const controlClearance = 8;
const minMobileHexDiameter = 52;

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
    return { key, view: true };
  return water || (campaign.fogOfWar && key !== here) ? null : { key, view: false };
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

export function createExplorationOverlay({ root, isMobile, onExplore, onView, onMove, onPinch }) {
  const scene = root.querySelector('#hp-scene');
  const stage = scene.parentElement;
  const layer = document.createElement('div');
  layer.id = 'hp-exploration-overlay';
  layer.innerHTML =
    '<svg class="hp-visit-trail" width="100%" height="100%" aria-hidden="true"><g></g></svg>' +
    '<div class="hp-hex-markers" aria-hidden="true"></div>' +
    '<svg class="hp-party-landing" width="100%" height="100%" aria-hidden="true"><polygon/><circle r="5"/></svg>' +
    '<div id="hp-map-actions" hidden>' +
    '<button id="hp-move-map" type="button" aria-label="Move party here" aria-haspopup="dialog" hidden>' +
    '<img width="24" height="24" alt="" hidden>' +
    icon('user') +
    '</button>' +
    '<button id="hp-explore-map" class="primary-button" type="button" aria-haspopup="dialog" hidden>' +
    icon('compass') +
    '<span>Explore</span></button></div>';
  scene.after(layer);
  const actions = layer.querySelector('#hp-map-actions');
  const move = actions.querySelector('#hp-move-map');
  const button = actions.querySelector('#hp-explore-map');
  const label = button.querySelector('span');
  const trail = layer.querySelector('.hp-visit-trail g');
  const markers = layer.querySelector('.hp-hex-markers');
  const landingMarker = layer.querySelector('.hp-party-landing');
  const landingOutline = landingMarker.querySelector('polygon');
  const landingBase = landingMarker.querySelector('circle');
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true, passive: true };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Set();
  let actionTouch;

  const cells = new Map();
  let state, action, pose, project, effect, resumeTimer, markerSource, markerFog, hints;
  let width = 0;
  let height = 0;
  let navigating = false;
  let showMarkers = false;
  let trailDirty = false;

  function screenPoint(x, y, z) {
    const p = project(x, y, z);
    return {
      x: ((p.x + 1) * width) / 2,
      y: ((1 - p.y) * height) / 2,
      visible: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1,
    };
  }

  function point(cell, dx = 0, dz = 0) {
    const { x, z } = cell.g.position;
    return screenPoint(x + dx, cell.top + 0.02, z + dz);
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

  function placeActions() {
    const mobile = isMobile();
    const destination =
      mobile &&
      state &&
      !state.partySelected &&
      !state.multiEdit &&
      state.selected !== state.campaign.partyToken.key &&
      state.selected;
    const key = action?.key || destination;
    // Measure the nominal hex diameter in CSS pixels across different world sizes.
    const tooSmall =
      mobile && pose && (2 * width * pose.zoom) / (pose.right - pose.left) < minMobileHexDiameter;
    const cell = key && !tooSmall && !navigating && !effect && cells.get(key);
    const center = cell && point(cell);
    actions.hidden = !center?.visible;
    if (actions.hidden) return;
    move.hidden = !destination;
    button.hidden = !action;
    const box = bounds(cell);
    const w = actions.offsetWidth;
    const h = actions.offsetHeight;
    const x = Math.round(
      Math.max(controlClearance, Math.min(center.x - w / 2, width - w - controlClearance)),
    );
    const avoid = stage.querySelectorAll(
      ':scope > .hp-view-controls, .hp-zooms, .hp-journal-tools, .hp-mobile-map-controls > *, .hp-status, .hp-mobile-notice, .hp-party-key-hints kbd',
    );
    const origin = layer.getBoundingClientRect();
    const controls = [];
    for (const node of avoid) {
      const r = node.getBoundingClientRect();
      if (
        r.width &&
        r.right - origin.left > x - controlClearance &&
        r.left - origin.left < x + w + controlClearance
      )
        controls.push({ top: r.top - origin.top, bottom: r.bottom - origin.top });
    }
    // Stay attached to the hex. Flip only if the viewport or a control blocks its base.
    const fits = (y) =>
      y >= controlClearance &&
      y + h + controlClearance <= height &&
      controls.every((r) => y + h + controlClearance <= r.top || y >= r.bottom + controlClearance);
    const below = box.bottom + tipGap;
    const above = !fits(below);
    const y = above ? box.top - h - tipGap : below;
    if ((above && !fits(y)) || w + 2 * controlClearance > width) {
      actions.hidden = true;
      return;
    }
    actions.toggleAttribute('data-above', above);
    const pointed = destination && (!action || center.x - x < button.offsetLeft) ? move : button;
    move.toggleAttribute('data-pointed', pointed === move);
    button.toggleAttribute('data-pointed', pointed === button);
    pointed.style.setProperty(
      '--tip-x',
      Math.max(tipGap, Math.min(pointed.offsetWidth - tipGap, center.x - x - pointed.offsetLeft)) +
        'px',
    );
    actions.style.transform = 'translate(' + x + 'px,' + Math.round(y) + 'px)';
  }

  function placeLanding() {
    const target = pose?.landing;
    const cell = target && cells.get(target.key);
    if (!cell) {
      delete landingMarker.dataset.key;
      return;
    }
    const { x, y, z } = target.base;
    const base = screenPoint(x, y, z);
    const { points } = bounds(cell);
    landingOutline.setAttribute('points', points.map((p) => p.x + ',' + p.y).join(' '));
    landingBase.setAttribute('cx', base.x);
    landingBase.setAttribute('cy', base.y);
    landingMarker.dataset.key = target.key;
  }

  function placeTrail() {
    if (!markerFog) return;
    // The orthographic axes stay fixed. Pan and zoom move the entire outline.
    const origin = screenPoint(0, 0, 0);
    const scale = (width * pose.zoom) / (pose.right - pose.left);
    trail.setAttribute('transform', `translate(${origin.x} ${origin.y}) scale(${scale})`);
    if (!trailDirty) return;
    const paths = visitPaths(state, corners, (x, y, z) => {
      const p = screenPoint(x, y, z);
      return [(p.x - origin.x) / scale, (p.y - origin.y) / scale];
    });
    trail.replaceChildren(...paths);
    trailDirty = false;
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
      actions.hidden = true;
      return;
    }
    placeActions();
    placeTrail();
    placeMarkers();
    placeLanding();
    placeEffect();
  }

  function render(camera, nextCells, projectPoint, landing) {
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
    ) {
      if (pose.landing !== landing) {
        pose.landing = landing;
        placeLanding();
      }
      return;
    }
    if (layoutChanged) {
      cells.clear();
      for (const cell of nextCells) cells.set(cell.key, cell);
    }
    project = projectPoint;
    pose = { x, y, z, zoom, left, right, top, shortcut, first, landing };
    sync();
  }

  function updateMarkers() {
    const source = showMarkers && state?.campaign.exploration;
    const fog = showMarkers && state?.campaign.fogOfWar && state.campaign.hexEdits?.cells;
    if (source === markerSource && fog === markerFog) return;
    if (fog !== markerFog) {
      trailDirty = Boolean(fog);
      if (!fog) trail.replaceChildren();
    }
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
    effect.node.remove();
    effect = null;
    placeActions();
  }

  function finish() {
    if (!effect) return;
    const { done, restoreFocus } = effect;
    cancel();
    // Keep the map button as the result dialog's native focus-return target.
    if (
      restoreFocus &&
      document.activeElement === document.body &&
      !actions.hidden &&
      !button.hidden
    )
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
    effect = { key, node, done, restoreFocus };
    layer.append(node);
    sync();
    // Follow the painted fade, including its first frame, even on a cold map.
    const fade = node.getAnimations()[0];
    const complete = () => {
      if (effect?.node === node) finish();
    };
    if (fade) fade.finished.then(complete, complete);
    else complete();
  }

  function navigate() {
    clearTimeout(resumeTimer);
    navigating = true;
    actions.hidden = true;
    if (!pointers.size)
      resumeTimer = setTimeout(() => {
        navigating = false;
        placeActions();
      }, 105);
  }

  function suspend() {
    clearTimeout(resumeTimer);
    pointers.clear();
    actionTouch = undefined;
    navigating = false;
    state = action = pose = project = hints = undefined;
    cells.clear();
    cancel();
    placeLanding();
    actions.hidden = true;
    updateMarkers();
  }

  const size = new ResizeObserver((entries) => {
    for (const entry of entries)
      if (entry.target === layer) ({ width, height } = entry.contentRect);
    sync();
  });
  size.observe(layer);
  size.observe(stage.querySelector('.hp-mobile-notice'));
  actions.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === actionTouch?.pointerId) actionTouch = event;
    },
    options,
  );
  stage.addEventListener(
    'pointerdown',
    (event) => {
      const onButton = actions.contains(event.target);
      if (!onButton && !scene.contains(event.target)) return;
      // Leave single taps to the native button. Once a second finger lands,
      // give both pointers to the map before it can interpret one as a tap.
      if (event.pointerType === 'touch' && actionTouch && onPinch(actionTouch, event)) {
        event.stopPropagation();
        pointers.add(actionTouch.pointerId);
        actionTouch = undefined;
      } else if (onButton) {
        if (event.pointerType === 'touch') actionTouch = event;
        return;
      }
      pointers.add(event.pointerId);
      navigate();
    },
    options,
  );
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(
      type,
      (event) => {
        if (event.pointerId === actionTouch?.pointerId) actionTouch = undefined;
        // Moving capture from the button to the scene does not lift the finger.
        if (type === 'lostpointercapture' && scene.hasPointerCapture(event.pointerId)) return;
        if (pointers.delete(event.pointerId)) navigate();
      },
      options,
    );
  scene.addEventListener('wheel', navigate, options);
  window.addEventListener(
    'blur',
    () => {
      actionTouch = undefined;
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
  move.addEventListener(
    'click',
    () => {
      if (!actions.hidden && !move.hidden) onMove();
    },
    options,
  );
  button.addEventListener(
    'click',
    () => {
      if (action && !actions.hidden && !button.hidden)
        (action.view ? onView : onExplore)(action.key);
    },
    options,
  );

  return {
    update,
    render,
    inView(key) {
      const cell = cells.get(key);
      if (!cell || !project) return false;
      const box = bounds(cell);
      return box.left >= 0 && box.right <= width && box.top >= 0 && box.bottom <= height;
    },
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
