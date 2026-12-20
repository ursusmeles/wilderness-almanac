import * as THREE from 'three';
import { resolveRiverSurface } from '../generation/river-surface-cache.js';
import { surfaceHeight } from '../generation/math.js';
import { PARTY_STYLES } from '../application/party-token.js';
import { createPartyPiece } from './party-piece.js';
import { partyColor } from './party-color.js';
import { createDaylight } from './daylight.js';

// Grounded nudge: a right sway, a much smaller left rebound, then rest.
export function partyNudgeAngle(progress) {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const [start, end, from, to] =
    p < 0.28 ? [0, 0.28, 0, 0.09] : p < 0.66 ? [0.28, 0.66, 0.09, -0.018] : [0.66, 1, -0.018, 0];
  return THREE.MathUtils.lerp(from, to, THREE.MathUtils.smoothstep(p, start, end));
}

// A separately rendered piece shares the map camera, but never moves it.
export function createPartyToken({
  host,
  draw,
  onMove,
  onSelect,
  artStyle = 'low-poly',
  motionEnabled = () => true,
}) {
  const scene = new THREE.Scene(),
    root = new THREE.Group();
  scene.add(root);
  const daylight = createDaylight(scene, { shadows: false, sunPatch: false });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const ray = new THREE.Raycaster(),
    mouse = new THREE.Vector2(),
    target = new THREE.Vector3(),
    screenRight = new THREE.Vector3();
  let piece,
    state,
    tiles,
    appearance,
    dragging = false,
    frame = 0,
    drop = -1,
    nudge = -1,
    lastTime = 0,
    previous,
    pointerStart,
    dragPoint,
    preview,
    moved = false;
  let leanX = 0,
    leanZ = 0;
  let selected = false;
  function select(value) {
    selected = value;
    piece?.setSelected(value);
    host.dataset.partySelected = String(value);
    schedule();
  }
  const offset = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function position(key) {
    const tile = tiles.find((tile) => tile.key === key);
    if (!tile) return null;
    const x = -0.48,
      z = 0.31,
      surface = tile.surface ?? resolveRiverSurface(tile.riverSurface);
    return new THREE.Vector3(
      tile.g.position.x + x,
      tile.top + Math.max(0, surface ? surfaceHeight(surface, x, z) : 0) + 0.025,
      tile.g.position.z + z,
    );
  }
  function cast(event, camera) {
    const rect = host.getBoundingClientRect();
    mouse.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      (-(event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(mouse, camera);
  }
  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function tick(time) {
    frame = 0;
    const dt = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    const animateDrag = motionEnabled() && !reduced.matches;
    if (!dragging) {
      root.position.copy(target);
      if (drop >= 0) {
        const progress = animateDrag ? THREE.MathUtils.clamp((time - drop) / 180, 0, 1) : 1;
        root.position.y += 0.38 * (1 - progress) ** 2;
        if (progress === 1) drop = -1;
      }
    }
    if (nudge >= 0) {
      const progress = Math.min(1, (time - nudge) / 400);
      const angle = partyNudgeAngle(progress);
      root.rotation.x = screenRight.z * angle;
      root.rotation.z = -screenRight.x * angle;
      if (progress === 1) nudge = -1;
    } else if (animateDrag) {
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, leanX, 14, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, leanZ, 14, dt);
    } else root.rotation.set(0, 0, 0);
    leanX *= 0.85;
    leanZ *= 0.85;
    draw();
    if (
      dragging ||
      drop >= 0 ||
      nudge >= 0 ||
      Math.abs(root.rotation.x) + Math.abs(root.rotation.z) > 0.001
    )
      schedule();
  }
  function land(fall = true) {
    dragging = false;
    dragPoint = preview = undefined;
    nudge = -1;
    leanX = leanZ = 0;
    host.style.removeProperty('cursor');
    if (!state) return;
    target.copy(position(state.key));
    drop = reduced.matches || !motionEnabled() || !fall ? -1 : performance.now();
    if (drop < 0) {
      root.position.copy(target);
      root.rotation.set(0, 0, 0);
    }
    schedule();
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        land(false);
      } else schedule();
    },
    { signal: listeners.signal },
  );
  reduced.addEventListener(
    'change',
    () => {
      if (reduced.matches) {
        drop = -1;
        nudge = -1;
        leanX = leanZ = 0;
        root.rotation.set(0, 0, 0);
      }
      schedule();
    },
    { signal: listeners.signal },
  );
  return {
    clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      state = tiles = undefined;
      dragPoint = preview = undefined;
      selected = dragging = moved = false;
      nudge = drop = -1;
      leanX = leanZ = 0;
      root.rotation.set(0, 0, 0);
      delete host.dataset.partySelected;
    },
    setArtStyle(value) {
      artStyle = value;
    },
    set(value, cells, seeds) {
      tiles = cells;
      const next = position(value.key);
      if (!next) return;
      const changed = state && state.key !== value.key;
      const color = value.color ?? partyColor(seeds),
        signature = `${artStyle}:${value.style}:${color}`;
      if (appearance !== signature) {
        piece?.group.removeFromParent();
        piece?.dispose();
        piece = createPartyPiece(PARTY_STYLES.indexOf(value.style), color, artStyle);
        piece.setSelected(selected);
        root.add(piece.group);
        appearance = signature;
      }
      state = value;
      target.copy(next);
      if (!dragging) root.position.copy(target);
      if (changed) land();
      draw();
    },
    start(event, camera) {
      if (!piece || !state || document.hidden) return false;
      cast(event, camera);
      root.updateWorldMatrix(true, true);
      if (!ray.intersectObject(root, true).length) return false;
      dragging = true;
      drop = -1;
      nudge = -1;
      root.rotation.set(0, 0, 0);
      screenRight.setFromMatrixColumn(camera.matrixWorld, 0);
      moved = false;
      pointerStart = { x: event.clientX, y: event.clientY };
      previous = null;
      plane.constant = -target.y - 0.55;
      const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
      offset.copy(root.position).sub(point ?? root.position);
      offset.y = 0;
      host.style.cursor = 'grabbing';
      schedule();
      return true;
    },
    move(event, camera) {
      if (!dragging) return;
      moved ||= Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 3;
      if (!moved) return;
      dragPoint = { x: event.clientX, y: event.clientY };
      cast(event, camera);
      const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (!point) return;
      point.add(offset);
      if (previous) {
        leanX = THREE.MathUtils.clamp(-(point.z - previous.z) * 1.8, -0.18, 0.18);
        leanZ = THREE.MathUtils.clamp((point.x - previous.x) * 1.8, -0.18, 0.18);
      }
      root.position.copy(point);
      previous = point;
      draw();
    },
    // Sample one pointer position per painted frame, using the same visible
    // terrain and props as a map click. The lifted piece itself is never picked.
    landing(hit) {
      if (!dragging || !dragPoint) return;
      if (preview?.point !== dragPoint)
        preview = { point: dragPoint, key: hit(dragPoint.x, dragPoint.y) ?? undefined };
      return preview.key;
    },
    end(event, hit) {
      if (!dragging) return;
      dragging = false;
      let key;
      if (moved) {
        const { clientX: x, clientY: y } = event;
        const rect = host.getBoundingClientRect();
        if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return land();
        // Ignore a few pixels of finger movement on lift at a shared edge.
        const nearPreview = preview && Math.hypot(x - preview.point.x, y - preview.point.y) <= 3;
        key = nearPreview ? preview.key : hit(x, y);
        if (!key) return land();
      }
      // Opening the inspector can resize the map. Finish picking before
      // changing selection so the terrain stays put throughout the drag.
      if (onSelect?.() === false) return land(false);
      select(true);
      if (key) onMove(key);
      land(moved);
      if (!moved && !reduced.matches) {
        nudge = performance.now();
        schedule();
      }
    },
    cancel: () => land(moved),
    deselect: () => select(false),
    setSelected: select,
    setTimeOfDay(value) {
      // The token has a separate scene. Lift its colours in moonlight
      // without illuminating the hex or losing the party's chosen accent.
      const mode = daylight.setMode(value);
      if (mode === 'night') {
        daylight.ambient.color.set('#e5deff');
        daylight.ambient.groundColor.set('#b19cc0');
        daylight.ambient.intensity = 2.1;
        daylight.sun.color.set('#c2e6ff');
        daylight.sun.intensity = 2.3;
      }
      return mode;
    },
    render(renderer, camera) {
      if (piece && state) {
        renderer.clearDepth();
        renderer.render(scene, camera);
      }
    },
    dispose() {
      listeners.abort();
      cancelAnimationFrame(frame);
      host.style.removeProperty('cursor');
      delete host.dataset.partySelected;
      piece?.dispose();
      daylight.dispose();
      scene.clear();
    },
  };
}
