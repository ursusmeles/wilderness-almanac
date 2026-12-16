// @ts-check
import * as THREE from 'three';
import { MAP_CAMERA_POSITION, MAP_LOOK_AT_HEIGHT } from '../map-framing.js';
import { combineOutlines, createOutlineCache } from './selection-outlines.js';
import { fitPreviewCamera } from './preview-framing.js';
import { createMapPicker } from './map-picking.js';

const FOCUS_MS = 220;
const DOUBLE_TAP_MS = 300;
const LONG_PRESS_MS = 550;

/** Match --ease-out-3: invert x = t²(0.9 + 0.1t), then evaluate y.
 * @param {number} progress
 */
function focusEase(progress) {
  let t = Math.sqrt(progress);
  for (let i = 0; i < 3; i++) t = Math.sqrt(progress / (0.9 + 0.1 * t));
  return t * t * (3 - 2 * t);
}

/**
 * Own camera navigation, selection rings and pointer lifetimes for a shared cell list.
 * @param {import('./map-renderer-types.js').ControlsOptions} options
 */
export function createMapControls({
  host,
  renderer,
  scene,
  map,
  cells,
  materials,
  draw,
  requestHover = draw,
  onSelect,
  onDeselect,
  onHover,
  party,
  touchMultiSelect = false,
  navigation = true,
  picker = () => createMapPicker([map]),
}) {
  const listeners = new AbortController();
  /**
   * @template {keyof HTMLElementEventMap} K
   * @param {HTMLElement} target
   * @param {K} event
   * @param {(event: HTMLElementEventMap[K]) => void} handler
   * @param {AddEventListenerOptions} [options]
   */
  const listen = (target, event, handler, options = {}) =>
    target.addEventListener(event, handler, { ...options, signal: listeners.signal });
  const camera = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.1, 180);
  camera.position.set(...MAP_CAMERA_POSITION);
  camera.lookAt(0, MAP_LOOK_AT_HEIGHT, 0);
  const outline = createOutlineCache();
  const activeRing = new THREE.Mesh(new THREE.BufferGeometry(), materials.line),
    hoverRing = new THREE.Mesh(new THREE.BufferGeometry(), materials.hover);
  scene.add(activeRing, hoverRing);
  hoverRing.visible = false;
  /** @param {THREE.Mesh} ring @param {Float32Array} points */
  function setGeometry(ring, points) {
    ring.geometry.dispose();
    ring.geometry = new THREE.BufferGeometry();
    ring.geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    ring.geometry.computeVertexNormals();
  }
  /** @param {THREE.Mesh} ring @param {import('./map-renderer-types.js').ControlCell} cell */
  function setRing(ring, cell) {
    const { positions, x, z } = outline(cell);
    if (ring.geometry.attributes.position?.array !== positions) setGeometry(ring, positions);
    ring.position.set(x, 0, z);
  }
  /** @type {string | null} */
  let selected = null;
  /** @type {Set<string> | null} */
  let selectionKeys = null;
  /** @param {string} key */
  const isSelected = (key) => (selectionKeys ? selectionKeys.has(key) : selected === key);
  /** @type {import('./selection-outlines.js').Outline[]} */
  let batch = [];
  /** @type {string | null} */
  let hovered = null;
  let zoom = 1,
    fitContent = false;
  function showSelection() {
    if (selectionKeys === null) {
      batch = [];
      const cell = cells.find((cell) => cell.key === selected);
      activeRing.visible = Boolean(cell);
      if (cell) setRing(activeRing, cell);
      return;
    }
    const keys = selectionKeys;
    const next = cells.filter((cell) => keys.has(cell.key)).map(outline);
    activeRing.visible = next.length > 0;
    if (next.length === batch.length && next.every((part, i) => part === batch[i])) return;
    batch = next;
    setGeometry(activeRing, combineOutlines(batch));
    activeRing.position.set(0, 0, 0);
  }
  /** @param {string | null} key @param {import('./map-renderer-types.js').SelectionOptions} [options] */
  function choose(key, { notify = true, additive = false, fromMap = false } = {}) {
    cancelFocus();
    cancelTap();
    cancelHover();
    lastTap = null;
    if (key !== null && !cells.some((cell) => cell.key === key)) return;
    canDeselect = false;
    selected = key;
    hoverRing.visible = false;
    if (selectionKeys === null) showSelection();
    if (notify && key !== null) onSelect(key, { additive, ...(fromMap ? { fromMap } : {}) });
    draw();
  }
  activeRing.visible = false;
  let frameInsets = { left: 0, right: 0 };
  const bufferSize = new THREE.Vector2();
  let bufferWidth = 0,
    bufferHeight = 0;
  /** @type {{width: number, height: number} | undefined} */
  let extents;
  // Changing the canvas backing store clears its pixels. Wait until the frame
  // that paints the new view, even when several resize notifications arrive.
  function applyBufferSize() {
    if (!bufferWidth || !bufferHeight) return;
    renderer.getSize(bufferSize);
    if (bufferSize.x !== bufferWidth || bufferSize.y !== bufferHeight)
      renderer.setSize(bufferWidth, bufferHeight, false);
    bufferWidth = bufferHeight = 0;
  }
  // The axes are fixed across zoom, pan and resize. Measure once per layout.
  function mapExtents() {
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const point = new THREE.Vector3();
    let width = 5,
      height = 4;
    for (const cell of cells) {
      const ridgeHeight = cell.surface ? Math.max(...cell.surface.vertices.map((v) => v[1])) : 0;
      point.set(cell.g.position.x, cell.top + ridgeHeight, cell.g.position.z);
      width = Math.max(width, Math.abs(point.dot(right)) + 1.5);
      height = Math.max(height, Math.abs(point.dot(up)) + 1.5);
    }
    return { width, height };
  }
  function setFrameInsets({ left = 0, right = 0 } = {}) {
    frameInsets = {
      left: Number.isFinite(left) ? Math.max(0, left) : 0,
      right: Number.isFinite(right) ? Math.max(0, right) : 0,
    };
    resize();
  }
  function resize() {
    // The host and stylesheet own CSS sizing, including panel/browser resizes.
    // Fiber may install fixed inline dimensions when configuring this canvas.
    renderer.domElement.style.removeProperty('width');
    renderer.domElement.style.removeProperty('height');
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    pendingHover = hoverPoint;
    bufferWidth = w;
    bufferHeight = h;
    const contentWidth = Math.max(1, w - frameInsets.left - frameInsets.right);
    if (fitContent && fitPreviewCamera(camera, map, contentWidth / h)) {
      // Extend the frustum for shadows without changing the fitted map scale.
      const unitsPerPixel = (camera.right - camera.left) / contentWidth;
      camera.left -= frameInsets.left * unitsPerPixel;
      camera.right += frameInsets.right * unitsPerPixel;
      camera.updateProjectionMatrix();
      zoom = 1;
      draw();
      return;
    }
    const { width, height } = (extents ??= mapExtents());
    const vertical = Math.max(height, width / (w / h)) * 1.06;
    camera.left = (-vertical * w) / h;
    camera.right = (vertical * w) / h;
    camera.top = vertical;
    camera.bottom = -vertical;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    draw();
  }
  /**
   * Keep the same world point under the cursor or moving pinch midpoint.
   * Keyboard, buttons and double-tap slide retain the centre of the view.
   * @param {number} factor
   * @param {import('./map-renderer-types.js').PointerPosition} [from]
   * @param {import('./map-renderer-types.js').PointerPosition} [to]
   */
  function changeZoom(factor, from, to = from) {
    if (!navigation) return false;
    canDeselect = false;
    cancelFocus();
    const next = Math.min(12, Math.max(0.7, zoom * factor));
    if (from && to) {
      const rect = host.getBoundingClientRect();
      if (rect.width && rect.height) {
        const cx = rect.left + rect.width / 2,
          cy = rect.top + rect.height / 2;
        const dx =
          (((from.x - cx) / zoom - (to.x - cx) / next) * (camera.right - camera.left)) / rect.width;
        const dy =
          (((cy - from.y) / zoom - (cy - to.y) / next) * (camera.top - camera.bottom)) /
          rect.height;
        camera.position.add(new THREE.Vector3(dx, dy, 0).applyQuaternion(camera.quaternion));
        camera.updateMatrixWorld();
      }
    }
    zoom = next;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    pendingHover = hoverPoint;
    draw();
  }
  /** @param {number} horizontal @param {number} vertical */
  function pan(horizontal, vertical) {
    if (!navigation) return false;
    if (pointers.size || partyPointer !== null) return false;
    canDeselect = false;
    cancelFocus();
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    right.y = up.y = 0;
    right.normalize();
    up.normalize();
    // Jump two centre-to-centre hex spacings on the ground, independent of zoom.
    const step = 2 * Math.sqrt(3);
    camera.position.addScaledVector(right, horizontal * step).addScaledVector(up, vertical * step);
    camera.updateMatrixWorld();
    pendingHover = hoverPoint;
    draw();
    return true;
  }
  /** @type {{start: number, from: THREE.Vector3, to: THREE.Vector3, fromZoom: number, toZoom: number, events: AbortController} | undefined} */
  let focusMove;
  function cancelFocus() {
    focusMove?.events.abort();
    focusMove = undefined;
  }
  function updateFocusProjection() {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    pendingHover = hoverPoint;
  }
  /** Advance inside the shared render frame, before picking and drawing. @param {number} now */
  function advanceFocus(now) {
    if (!focusMove) return false;
    const { start, from, to, fromZoom, toZoom } = focusMove;
    const progress = Math.max(0, now - start) / FOCUS_MS;
    if (progress >= 1 || renderer.domElement.dataset.motion !== 'ambient') {
      camera.position.copy(to);
      zoom = toZoom;
      cancelFocus();
    } else {
      const t = focusEase(progress);
      zoom = THREE.MathUtils.lerp(fromZoom, toZoom, t);
      // Interpolate in screen space so zooming in cannot push the target away first.
      camera.position.lerpVectors(from, to, (t * toZoom) / zoom);
    }
    updateFocusProjection();
    return Boolean(focusMove);
  }
  /** @param {string} key @param {{hexesWide?: number, animate?: boolean}} [options] */
  function focus(key, { hexesWide, animate = false } = {}) {
    if (!navigation) return false;
    canDeselect = false;
    cancelFocus();
    const cell = cells.find((cell) => cell.key === key);
    if (!cell) return false;
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const target = new THREE.Vector3(cell.g.position.x, cell.top, cell.g.position.z);
    const delta = target.sub(camera.position);
    const to = camera.position
      .clone()
      .addScaledVector(right, delta.dot(right))
      .addScaledVector(up, delta.dot(up));
    // Find party frames a fixed horizontal span; Inspector pins retain a closer view.
    const toZoom = Math.min(
      12,
      Math.max(
        0.7,
        hexesWide
          ? (camera.right - camera.left) / (hexesWide * 2)
          : Math.max(zoom, (camera.top - camera.bottom) / 6),
      ),
    );
    if (toZoom === zoom && to.distanceToSquared(camera.position) < 1e-20) return true;
    if (
      animate &&
      renderer.domElement.dataset.motion === 'ambient' &&
      !pointers.size &&
      partyPointer === null
    ) {
      const events = new AbortController();
      // Capture before the workspace handles shortcuts, gestures or another control.
      for (const type of ['pointerdown', 'keydown', 'wheel'])
        host.ownerDocument.addEventListener(type, cancelFocus, {
          capture: true,
          passive: true,
          signal: events.signal,
        });
      focusMove = {
        start: performance.now(),
        from: camera.position.clone(),
        to,
        fromZoom: zoom,
        toZoom,
        events,
      };
    } else {
      camera.position.copy(to);
      zoom = toZoom;
      updateFocusProjection();
    }
    draw();
    return true;
  }
  const raycaster = new THREE.Raycaster(),
    mouse = new THREE.Vector2();
  let pick = picker();
  /** @param {number} x @param {number} y @param {DOMRect} rect */
  function inside(x, y, rect) {
    return (
      x >= rect.left && y >= rect.top && x < rect.left + rect.width && y < rect.top + rect.height
    );
  }
  /** @param {number} x @param {number} y @returns {string | null} */
  function hit(x, y) {
    const rect = host.getBoundingClientRect();
    if (!inside(x, y, rect)) return null;
    mouse.set(((x - rect.left) / rect.width) * 2 - 1, (-(y - rect.top) / rect.height) * 2 + 1);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(mouse, camera);
    const intersection = pick(raycaster);
    if (!intersection) return null;
    const metadata = /** @type {{key: string, faceRanges?: {end: number, key: string}[]}} */ (
      intersection.object.userData
    );
    const ranges = metadata.faceRanges;
    if (!ranges) return metadata.key;
    let low = 0,
      high = ranges.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (/** @type {number} */ (intersection.faceIndex) < ranges[mid].end) high = mid;
      else low = mid + 1;
    }
    return ranges[low].key;
  }
  /** @type {import('./map-renderer-types.js').PointerPosition | undefined} */
  let pendingHover;
  /** @type {import('./map-renderer-types.js').PointerPosition | undefined} */
  let hoverPoint;
  function cancelHover() {
    pendingHover = hoverPoint = undefined;
  }
  function clearHover() {
    cancelHover();
    hovered = null;
    if (!navigation) renderer.domElement.style.cursor = '';
    // A click can also put coordinates in the readout without a hover ring.
    onHover(null);
    if (hoverRing.visible) {
      hoverRing.visible = false;
      draw();
    }
  }
  function updateHover() {
    if (!pendingHover) return;
    const { x, y } = pendingHover;
    pendingHover = undefined;
    const key = hit(x, y);
    if (key === hovered) return;
    hovered = key;
    if (!navigation) renderer.domElement.style.cursor = key ? 'pointer' : '';
    onHover(key);
    hoverRing.visible = !!key && !isSelected(key);
    if (hoverRing.visible)
      setRing(
        hoverRing,
        /** @type {import('./map-renderer-types.js').ControlCell} */ (
          cells.find((cell) => cell.key === key)
        ),
      );
    return true;
  }
  /** @type {Map<number, import('./map-renderer-types.js').PointerPosition>} */
  const pointers = new Map();
  /** @type {number | null} */
  let partyPointer = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let longPressTimer;
  let longPressed = false,
    canDeselect = false,
    gestureMoved = false;
  function cancelLongPress() {
    clearTimeout(longPressTimer);
    longPressTimer = undefined;
  }
  /** @type {import('./map-renderer-types.js').PointerPosition | null} */
  let last = null;
  /** @type {import('./map-renderer-types.js').Tap | null} */
  let start = null;
  /** @type {import('./map-renderer-types.js').Tap | null} */
  let lastTap = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let tapTimer;
  /** @type {(() => void) | undefined} */
  let tapAction;
  let slideZoom = false,
    slideTapSelected = false,
    pinched = false,
    interactionRevision = 0;
  function cancelTap() {
    clearTimeout(tapTimer);
    tapTimer = tapAction = undefined;
  }
  function flushTap() {
    const action = tapAction;
    cancelTap();
    action?.();
  }
  /** @param {PointerEvent} event */
  function capturePointer(event) {
    host.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  listen(host, 'pointerdown', (e) => {
    if (!navigation) return;
    if (e.button !== 0) return;
    clearHover();
    cancelLongPress();
    const secondTap =
      e.pointerType === 'touch' &&
      pointers.size === 0 &&
      partyPointer === null &&
      lastTap &&
      e.timeStamp - lastTap.time <= DOUBLE_TAP_MS &&
      Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24;
    const secondTapSelected =
      secondTap && /** @type {import('./map-renderer-types.js').Tap} */ (lastTap).selected;
    const revision = interactionRevision;
    if (secondTap) cancelTap();
    else flushTap();
    if (revision !== interactionRevision || listeners.signal.aborted) return;
    lastTap = null;
    if (partyPointer !== null) {
      /** @type {import('./map-renderer-types.js').PartyController} */ (party).cancel();
      partyPointer = null;
      return;
    }
    if (!secondTap && pointers.size === 0 && party?.start(e, camera)) {
      partyPointer = e.pointerId;
      start = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      gestureMoved = false;
      host.setPointerCapture(e.pointerId);
      return;
    }
    capturePointer(e);
    if (pointers.size === 1) {
      last = { x: e.clientX, y: e.clientY };
      start = { ...last, time: e.timeStamp };
      slideZoom = Boolean(secondTap);
      slideTapSelected = Boolean(secondTapSelected);
      pinched = false;
      longPressed = false;
      gestureMoved = false;
      canDeselect =
        !!onDeselect &&
        selected !== null &&
        selectionKeys === null &&
        !slideZoom &&
        !e.ctrlKey &&
        !e.metaKey;
      const key =
        touchMultiSelect && e.pointerType === 'touch' && !slideZoom
          ? hit(e.clientX, e.clientY)
          : null;
      const hasSelection = selectionKeys ? selectionKeys.size > 0 : selected !== null;
      if (key && hasSelection && !isSelected(key)) {
        longPressTimer = setTimeout(() => {
          longPressed = true;
          choose(key, { additive: true, fromMap: true });
        }, LONG_PRESS_MS);
      }
    } else {
      pinched = true;
      slideZoom = false;
    }
  });
  listen(host, 'pointermove', (e) => {
    if (!navigation) return;
    if (partyPointer === e.pointerId) {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 3) gestureMoved = true;
      /** @type {import('./map-renderer-types.js').PartyController} */ (party).move(e, camera);
      return;
    }
    const previous = pointers.get(e.pointerId);
    if (previous) {
      if (longPressed) return;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 6) {
        gestureMoved = true;
        cancelLongPress();
      }
      const current = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, current);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const other = a === current ? b : a;
        const before = Math.hypot(previous.x - other.x, previous.y - other.y);
        const after = Math.hypot(current.x - other.x, current.y - other.y);
        if (before > 0)
          changeZoom(
            after / before,
            { x: (previous.x + other.x) / 2, y: (previous.y + other.y) / 2 },
            { x: (current.x + other.x) / 2, y: (current.y + other.y) / 2 },
          );
        return;
      }
      if (last) {
        const dx = e.clientX - last.x,
          dy = e.clientY - last.y;
        if (slideZoom) {
          if (gestureMoved) {
            last = { x: e.clientX, y: e.clientY };
            changeZoom(Math.exp(dy * 0.01));
          }
          return;
        }
        const scale = (camera.right - camera.left) / (host.clientWidth * zoom);
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        camera.position.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
        last = { x: e.clientX, y: e.clientY };
        draw();
      }
      return;
    }
    if (e.pointerType === 'mouse' && !pointers.size && partyPointer === null) {
      pendingHover = hoverPoint = { x: e.clientX, y: e.clientY };
      requestHover();
    }
  });
  /** @param {PointerEvent} e */
  function release(e) {
    if (!navigation) return;
    if (partyPointer !== e.pointerId && !pointers.has(e.pointerId)) return;
    cancelLongPress();
    if (partyPointer === e.pointerId) {
      partyPointer = null;
      if (
        e.pointerType === 'touch' &&
        !gestureMoved &&
        start &&
        e.timeStamp - start.time <= DOUBLE_TAP_MS &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) < 3
      )
        lastTap = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      start = null;
      /** @type {import('./map-renderer-types.js').PartyController} */ (party).end(e, hit);
      return;
    }
    const wasLast = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (
      wasLast &&
      !pinched &&
      !longPressed &&
      !gestureMoved &&
      start &&
      Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6
    ) {
      const key = hit(e.clientX, e.clientY);
      const additive = e.ctrlKey || e.metaKey;
      const duration = e.timeStamp - start.time;
      const emptyTap =
        !key &&
        canDeselect &&
        !additive &&
        e.button === 0 &&
        duration < LONG_PRESS_MS &&
        inside(e.clientX, e.clientY, host.getBoundingClientRect());
      if (e.pointerType === 'touch' && !slideZoom && duration <= DOUBLE_TAP_MS) {
        const tap = { x: e.clientX, y: e.clientY, time: e.timeStamp };
        if (selectionKeys === null && !additive) {
          // Single selection can happen now; the second press only controls zoom.
          const revision = interactionRevision;
          if (key) choose(key, { additive, fromMap: true });
          else if (emptyTap) {
            // A second press on empty space may still start a slide zoom.
            tapAction = () => {
              if (canDeselect) onDeselect?.();
            };
            tapTimer = setTimeout(flushTap, DOUBLE_TAP_MS);
          }
          if (revision === interactionRevision && !listeners.signal.aborted)
            lastTap = { ...tap, selected: true };
        } else {
          // Wait for toggles and party destinations, which zoom must not trigger.
          lastTap = tap;
          tapAction = () => {
            if (key) choose(key, { additive, fromMap: true });
          };
          tapTimer = setTimeout(flushTap, DOUBLE_TAP_MS);
        }
      } else if (key && !slideTapSelected) {
        const revision = interactionRevision;
        choose(key, { additive, fromMap: true });
        // A click supplies a fresh position after pointerdown invalidated hover.
        // Keep it for camera changes unless selection started a new interaction.
        if (e.pointerType === 'mouse' && revision === interactionRevision && selected === key) {
          hovered = key;
          hoverPoint = { x: e.clientX, y: e.clientY };
        }
      } else if (emptyTap && e.pointerType !== 'touch') onDeselect?.();
    }
    last = null;
    start = null;
    slideZoom = false;
    slideTapSelected = false;
    if (pointers.size === 1) last = [...pointers.values()][0];
  }
  listen(host, 'pointerup', release);
  listen(host, 'pointercancel', (e) => {
    cancelLongPress();
    cancelTap();
    lastTap = null;
    slideZoom = false;
    slideTapSelected = false;
    if (partyPointer === e.pointerId) {
      partyPointer = null;
      start = null;
      /** @type {import('./map-renderer-types.js').PartyController} */ (party).cancel();
      return;
    }
    pointers.delete(e.pointerId);
    last = null;
    start = null;
  });
  listen(host, 'contextmenu', (event) => {
    if (longPressTimer !== undefined || longPressed) event.preventDefault();
  });
  listen(host, 'pointerleave', clearHover);
  if (navigation)
    listen(
      host,
      'wheel',
      (e) => {
        e.preventDefault();
        // Firefox and some mouse drivers report lines/pages rather than pixels.
        const mode = e.deltaMode;
        const unit = mode === 1 ? 16 : mode === 2 ? host.clientHeight : 1;
        changeZoom(Math.exp(-e.deltaY * unit * 0.001), { x: e.clientX, y: e.clientY });
      },
      { passive: false },
    );
  if (!navigation) {
    /** @type {(import('./map-renderer-types.js').PointerPosition & {id: number, moved: boolean}) | null} */
    let press = null;
    listen(host, 'pointerdown', (event) => {
      if (event.button !== 0) return;
      if (press && press.id !== event.pointerId) {
        press.moved = true;
        return;
      }
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    });
    listen(host, 'pointermove', (event) => {
      if (event.pointerType === 'mouse' && !event.buttons) {
        hoverPoint = pendingHover = { x: event.clientX, y: event.clientY };
        requestHover();
      }
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8)
        press.moved = true;
    });
    listen(host, 'pointercancel', () => {
      press = null;
    });
    listen(host, 'click', (event) => {
      const moved = press?.moved;
      press = null;
      if (event.button !== 0 || moved) return;
      const key = hit(event.clientX, event.clientY);
      if (key) choose(key, { fromMap: true });
    });
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  return {
    camera,
    advanceFocus,
    resize,
    applyBufferSize,
    updateHover,
    setFrameInsets,
    isInteracting: () => pointers.size > 0 || partyPointer !== null,
    partyLanding: () => party?.landing(hit),
    /** Refresh displayed hit targets without cancelling an active drag or reframing. @returns {void} */
    refreshPicking() {
      map.updateWorldMatrix(true, true);
      pick = picker();
      showSelection();
      pendingHover = hoverPoint;
      requestHover();
    },
    /** @param {import('./map-renderer-types.js').RefreshOptions} [options] */
    refresh({ resetView = false, fitContent: fit = false, preserveFraming = false } = {}) {
      cancelFocus();
      cancelHover();
      extents = undefined;
      map.updateWorldMatrix(true, true);
      pick = picker();
      fitContent = fit;
      hovered = null;
      onHover(null);
      hoverRing.visible = false;
      if (resetView) {
        zoom = 1;
        camera.position.set(24, 30, 37);
        camera.lookAt(0, 0.3, 0);
      }
      const present = selected && cells.some((cell) => cell.key === selected);
      if (selected && present) choose(selected, { notify: false });
      if (selectionKeys !== null || !present) showSelection();
      if (preserveFraming) draw();
      else resize();
    },
    cancelInteraction() {
      cancelFocus();
      clearHover();
      interactionRevision++;
      cancelLongPress();
      cancelTap();
      for (const id of [...pointers.keys(), partyPointer])
        if (id !== null && host.hasPointerCapture?.(id)) host.releasePointerCapture(id);
      pointers.clear();
      partyPointer = null;
      last = start = null;
      lastTap = null;
      slideZoom = false;
      slideTapSelected = false;
      pinched = longPressed = gestureMoved = false;
      party?.cancel();
    },
    select: choose,
    focus,
    /** @param {Iterable<string> | null} keys */
    setSelection(keys) {
      cancelFocus();
      if (keys !== null) canDeselect = false;
      selectionKeys = keys === null ? null : new Set(keys);
      showSelection();
      draw();
    },
    /** Take over a two-finger gesture that began on an interactive overlay.
     * @param {PointerEvent} first
     * @param {PointerEvent} second
     */
    startPinch(first, second) {
      if (!navigation || pointers.size || partyPointer !== null) return false;
      cancelFocus();
      cancelTap();
      clearHover();
      lastTap = null;
      longPressed = slideZoom = false;
      pinched = true;
      capturePointer(first);
      capturePointer(second);
      return true;
    },
    zoom: changeZoom,
    pan,
    dispose() {
      cancelFocus();
      cancelHover();
      pick = () => null;
      cancelLongPress();
      cancelTap();
      listeners.abort();
      observer.disconnect();
      batch = [];
      for (const ring of [activeRing, hoverRing]) {
        ring.geometry.dispose();
        ring.removeFromParent();
      }
    },
  };
}
