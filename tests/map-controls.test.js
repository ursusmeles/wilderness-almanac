import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMapControls } from '../src/rendering/map-controls.js';
import { surfaceHeight } from '../src/generation/math.js';

function fixture(t, party, touchMultiSelect = true) {
  const original = globalThis.ResizeObserver;
  const originalFrame = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let frameId = 0,
    renderFrame = 0;
  function flushFrame() {
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(0);
  }
  globalThis.requestAnimationFrame = (callback) => {
    frames.set(++frameId, callback);
    return frameId;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const host = Object.assign(new EventTarget(), {
    ownerDocument: new EventTarget(),
    clientWidth: 400,
    clientHeight: 400,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: host.clientWidth,
      height: host.clientHeight,
    }),
    setPointerCapture() {},
  });
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  const material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), material);
  mesh.userData.key = '0,0';
  const neighbour = new THREE.Mesh(mesh.geometry, material);
  neighbour.userData.key = '1,0';
  neighbour.position.x = 3;
  map.add(mesh, neighbour);
  scene.add(map);
  const selections = [];
  const deselect = t.mock.fn();
  const hovers = [];
  const size = new THREE.Vector2();
  const sizes = [];
  const cells = [
    { key: '0,0', top: 0.5, g: mesh },
    { key: '1,0', top: 0.5, g: neighbour },
  ];
  const dataset = { motion: 'ambient' };
  const controls = createMapControls({
    host,
    scene,
    map,
    renderer: {
      getSize: (target) => target.copy(size),
      setSize(width, height, style) {
        size.set(width, height);
        sizes.push([width, height, style]);
      },
      domElement: { dataset, style: { removeProperty() {} } },
    },
    cells,
    materials: { line: material, hover: material },
    draw() {
      if (!renderFrame)
        renderFrame = globalThis.requestAnimationFrame(() => {
          renderFrame = 0;
          controls.updateHover();
          controls.applyBufferSize();
          scene.updateMatrixWorld(true);
        });
    },
    onSelect: (key, options) => selections.push({ key, ...options }),
    onDeselect: deselect,
    onHover: (key) => hovers.push(key),
    party,
    touchMultiSelect,
  });
  controls.refresh();
  flushFrame();
  t.after(() => {
    controls.dispose();
    globalThis.cancelAnimationFrame(renderFrame);
    mesh.geometry.dispose();
    material.dispose();
    globalThis.ResizeObserver = original;
    globalThis.requestAnimationFrame = originalFrame;
    globalThis.cancelAnimationFrame = originalCancel;
  });
  return {
    dataset,
    selections,
    deselect,
    hovers,
    host,
    sizes,
    frames,
    flushFrame,
    controls,
    mesh,
    cells,
    activeRing: scene.children[1],
    hoverRing: scene.children[2],
    pointer(type, options = {}) {
      const { timeStamp, ...pointerOptions } = options;
      const event = Object.assign(new Event(type), {
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
        clientX: 200,
        clientY: 200,
        ctrlKey: false,
        metaKey: false,
        ...pointerOptions,
      });
      if (timeStamp !== undefined) Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      host.dispatchEvent(event);
    },
  };
}

test('hover and selection share numeric outlines while owning separate reusable geometries', (t) => {
  const { pointer, controls, flushFrame, activeRing, hoverRing, cells } = fixture(t);
  pointer('pointermove');
  flushFrame();
  assert.ok(hoverRing.visible);
  controls.select('0,0');
  const single = activeRing.geometry;
  assert.notEqual(single, hoverRing.geometry);
  assert.equal(single.attributes.position.array, hoverRing.geometry.attributes.position.array);
  controls.setSelection(null);
  controls.refreshPicking();
  assert.equal(activeRing.geometry, single);

  controls.setSelection(['0,0', '1,0']);
  const batch = activeRing.geometry;
  let releases = 0;
  batch.addEventListener('dispose', () => releases++);
  controls.refreshPicking();
  controls.setSelection(['1,0', '0,0']);
  assert.equal(activeRing.geometry, batch);
  assert.equal(releases, 0);
  assert.deepEqual(
    batch.attributes.position.array.slice(0, single.attributes.position.array.length),
    single.attributes.position.array,
  );
  cells[0] = { ...cells[0], top: 1.5 };
  controls.refreshPicking();
  assert.equal(releases, 1);
  assert.notEqual(activeRing.geometry, batch);
  assert.equal(activeRing.geometry.attributes.position.getY(0), Math.fround(1.518));
  controls.setSelection([]);
  assert.equal(activeRing.visible, false);
  controls.setSelection(null);
  assert.equal(activeRing.geometry.attributes.position.getY(0), Math.fround(1.518));
});

test('indexed outline samples preserve surface height at shared edges, holes and bin boundaries', (t) => {
  const { controls, activeRing, cells } = fixture(t);
  const surface = {
    vertices: [
      [-1, 0, 0],
      [1, 0.2, 0],
      [0, 1, 1],
      [-1, 0.8, 0],
      [1, 0.9, 0],
      [0, 0.7, -1],
    ],
    triangles: [
      [0, 1, 2],
      [3, 4, 5],
    ],
  };
  const corners = [
    [0, 1],
    [0.8, 0.5],
    [0.8, -0.5],
    [0, -1],
    [-0.8, -0.5],
    [-0.8, 0.5],
  ];
  const cell = cells[0];
  cell.riverSurface = surface;
  cell.riverCorners = corners;
  controls.select(cell.key);
  const actual = activeRing.geometry.attributes.position.array;
  const expected = [];
  for (let k = 0; k < 6; k++) {
    const a = corners[k],
      b = corners[(k + 1) % 6];
    const sample = (j, scale) => {
      const x = (a[0] + (b[0] - a[0]) * (j / 28)) * scale;
      const z = (a[1] + (b[1] - a[1]) * (j / 28)) * scale;
      return [x, cell.top + Math.max(0, surfaceHeight(surface, x, z)) + 0.018, z];
    };
    for (let j = 0; j < 28; j++) {
      const start = sample(j, 0.966),
        end = sample(j + 1, 0.996);
      expected.push(
        ...start,
        ...sample(j, 0.996),
        ...end,
        ...start,
        ...end,
        ...sample(j + 1, 0.966),
      );
    }
  }
  assert.deepEqual(actual, new Float32Array(expected));
  delete cell.riverSurface;
  controls.refreshPicking();
  assert.equal(activeRing.geometry.attributes.position.count, 36);
});

test('Command and Control map clicks request additive selection; plain clicks replace it', (t) => {
  const { pointer, selections } = fixture(t);
  for (const modifiers of [{ metaKey: true }, { ctrlKey: true }, {}]) {
    pointer('pointerdown', modifiers);
    pointer('pointerup', modifiers);
  }
  assert.deepEqual(selections, [
    { key: '0,0', additive: true, fromMap: true },
    { key: '0,0', additive: true, fromMap: true },
    { key: '0,0', additive: false, fromMap: true },
  ]);
});

test('empty map clicks request a guarded deselection and clearing the ring keeps single taps immediate', (t) => {
  const { pointer, controls, activeRing, deselect, selections } = fixture(t);
  const blank = { clientX: 20, clientY: 20 };
  pointer('pointerdown', blank);
  pointer('pointerup', blank);
  assert.equal(deselect.mock.callCount(), 0);
  controls.select('1,0', { notify: false });
  pointer('pointerdown', blank);
  pointer('pointerup', blank);
  assert.equal(deselect.mock.callCount(), 1);
  assert.ok(activeRing.visible, 'the app can still reject deselection');
  controls.select(null, { notify: false });
  controls.setSelection(null);
  controls.refreshPicking();
  assert.equal(activeRing.visible, false);
  pointer('pointerdown', { pointerType: 'touch', timeStamp: 0 });
  pointer('pointerup', { pointerType: 'touch', timeStamp: 40 });
  assert.ok(activeRing.visible);
  assert.deepEqual(selections, [{ key: '0,0', additive: false, fromMap: true }]);
});

test('empty touch taps wait for a possible slide zoom and respect interaction cancellation', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, controls, deselect } = fixture(t);
  controls.select('0,0');
  const blank = { pointerType: 'touch', clientX: 20, clientY: 20 };
  function tap(timeStamp) {
    pointer('pointerdown', { ...blank, timeStamp });
    pointer('pointerup', { ...blank, timeStamp: timeStamp + 40 });
  }
  tap(0);
  pointer('pointerdown', { ...blank, timeStamp: 100 });
  pointer('pointermove', { ...blank, clientY: 60, timeStamp: 150 });
  pointer('pointerup', { ...blank, clientY: 60, timeStamp: 200 });
  t.mock.timers.tick(300);
  assert.ok(controls.camera.zoom > 1);
  assert.equal(deselect.mock.callCount(), 0);
  tap(1000);
  controls.cancelInteraction();
  t.mock.timers.tick(300);
  assert.equal(deselect.mock.callCount(), 0);
  tap(2000);
  t.mock.timers.tick(299);
  assert.equal(deselect.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(deselect.mock.callCount(), 1);
});

test('blank map navigation, cancelled presses and other selection modes never clear a hex', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, controls, deselect } = fixture(t);
  controls.select('0,0');
  const blank = { clientX: 2, clientY: 20 };
  for (const modifier of [{ button: 2 }, { ctrlKey: true }, { metaKey: true }]) {
    pointer('pointerdown', { ...blank, ...modifier });
    pointer('pointerup', { ...blank, ...modifier });
  }
  pointer('pointerdown', blank);
  pointer('pointerup', { ...blank, clientX: -1 });
  pointer('pointerdown', blank);
  pointer('pointercancel', blank);
  pointer('pointerup', blank);
  pointer('pointerdown', blank);
  pointer('pointermove', { ...blank, clientX: 40 });
  pointer('pointerup', blank);
  pointer('pointerdown', blank);
  pointer('wheel', { ...blank, deltaMode: 0, deltaY: 30 });
  pointer('pointerup', blank);
  const touch = { ...blank, pointerType: 'touch' };
  pointer('pointerdown', { ...touch, timeStamp: 0 });
  pointer('pointerup', { ...touch, timeStamp: 600 });
  pointer('pointerdown', touch);
  pointer('pointerdown', { ...touch, pointerId: 2 });
  pointer('pointerup', { ...touch, pointerId: 2 });
  pointer('pointerup', touch);
  for (const mode of [[], ['1,0']]) {
    controls.setSelection(mode);
    pointer('pointerdown', blank);
    pointer('pointerup', blank);
  }
  t.mock.timers.tick(600);
  assert.equal(deselect.mock.callCount(), 0);
});

test('ordinary touch taps select on release without waiting for the double-tap window', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, selections } = fixture(t);
  pointer('pointerdown', { pointerType: 'touch', timeStamp: 0 });
  assert.deepEqual(selections, []);
  pointer('pointerup', { pointerType: 'touch', timeStamp: 40 });
  assert.deepEqual(selections, [{ key: '0,0', additive: false, fromMap: true }]);
  t.mock.timers.tick(300);
  assert.equal(selections.length, 1, 'no delayed duplicate selection');
});

test('a second touch tap does not repeat an immediate selection', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, selections } = fixture(t);
  for (const timeStamp of [0, 100]) {
    pointer('pointerdown', { pointerType: 'touch', timeStamp });
    pointer('pointerup', { pointerType: 'touch', timeStamp: timeStamp + 40 });
  }
  t.mock.timers.tick(300);
  assert.deepEqual(selections, [{ key: '0,0', additive: false, fromMap: true }]);
});

test('double-tap slide still zooms after immediate selection without panning or selecting again', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, selections, controls } = fixture(t);
  const position = controls.camera.position.clone();
  const zoom = controls.camera.zoom;
  pointer('pointerdown', { pointerType: 'touch', timeStamp: 0 });
  pointer('pointerup', { pointerType: 'touch', timeStamp: 40 });
  pointer('pointerdown', { pointerType: 'touch', timeStamp: 100 });
  pointer('pointermove', { pointerType: 'touch', clientY: 250, timeStamp: 180 });
  t.mock.timers.tick(600);
  pointer('pointerup', { pointerType: 'touch', clientY: 250, timeStamp: 700 });
  assert.ok(controls.camera.zoom > zoom);
  assert.ok(controls.camera.position.equals(position));
  assert.deepEqual(selections, [{ key: '0,0', additive: false, fromMap: true }]);
});

test('multiselect and party destinations wait for the zoom window before notifying selection', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, selections, controls } = fixture(t);
  for (const [index, keys] of [[], ['1,0']].entries()) {
    controls.setSelection(keys);
    pointer('pointerdown', { pointerType: 'touch', timeStamp: index * 1000 });
    pointer('pointerup', { pointerType: 'touch', timeStamp: index * 1000 + 40 });
    assert.deepEqual(selections, []);
    t.mock.timers.tick(299);
    assert.deepEqual(selections, []);
    t.mock.timers.tick(1);
    assert.deepEqual(selections.pop(), { key: '0,0', additive: false, fromMap: true });
  }
});

test('double-tap slide does not toggle multiselect or request a party destination', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, selections, controls } = fixture(t);
  for (const [index, keys] of [[], ['1,0']].entries()) {
    controls.setSelection(keys);
    const zoom = controls.camera.zoom;
    const timeStamp = index * 1000;
    pointer('pointerdown', { pointerType: 'touch', timeStamp });
    pointer('pointerup', { pointerType: 'touch', timeStamp: timeStamp + 40 });
    pointer('pointerdown', { pointerType: 'touch', timeStamp: timeStamp + 100 });
    pointer('pointermove', { pointerType: 'touch', clientY: 250, timeStamp: timeStamp + 180 });
    t.mock.timers.tick(600);
    pointer('pointerup', { pointerType: 'touch', clientY: 250, timeStamp: timeStamp + 700 });
    assert.ok(controls.camera.zoom > zoom);
    assert.deepEqual(selections, []);
  }
});

test('interaction cancellation clears double-tap zoom recognition after immediate selection', (t) => {
  const { pointer, controls, selections } = fixture(t);
  pointer('pointerdown', { pointerType: 'touch', timeStamp: 0 });
  pointer('pointerup', { pointerType: 'touch', timeStamp: 40 });
  controls.cancelInteraction();
  const position = controls.camera.position.clone();
  const zoom = controls.camera.zoom;
  pointer('pointerdown', { pointerType: 'touch', timeStamp: 100 });
  pointer('pointermove', { pointerType: 'touch', clientY: 250, timeStamp: 180 });
  pointer('pointerup', { pointerType: 'touch', clientY: 250, timeStamp: 200 });
  assert.equal(controls.camera.zoom, zoom);
  assert.ok(!controls.camera.position.equals(position));
  assert.equal(selections.length, 1);
});

test('clicking or dragging the party never pans or selects the map', (t) => {
  let moved = false;
  const { pointer, selections, controls } = fixture(t, {
    start: () => {
      moved = false;
      return true;
    },
    move: () => {
      moved = true;
    },
    end: () => (moved ? null : '0,0'),
    cancel() {},
  });
  const position = controls.camera.position.clone();
  pointer('pointerdown');
  pointer('pointerup');
  assert.deepEqual(selections, []);
  selections.length = 0;
  pointer('pointerdown');
  pointer('pointermove', { clientX: 230 });
  pointer('pointerup', { clientX: 230 });
  assert.deepEqual(selections, []);
  assert.ok(controls.camera.position.equals(position));
});

test('modified drags, cancelled gestures and secondary clicks do not select hexes', (t) => {
  const { pointer, selections } = fixture(t);
  pointer('pointerdown', { metaKey: true });
  pointer('pointermove', { metaKey: true, clientX: 230 });
  pointer('pointerup', { metaKey: true, clientX: 230 });
  pointer('pointerdown', { metaKey: true });
  pointer('pointercancel');
  pointer('pointerup', { metaKey: true });
  pointer('pointerdown', { button: 2, ctrlKey: true });
  pointer('pointerup', { button: 2, ctrlKey: true });
  assert.deepEqual(selections, []);
});

test('arrow panning jumps two hex spacings at any zoom without changing selection or camera height', (t) => {
  const { controls, selections, pointer } = fixture(t);
  controls.select('1,0');
  const before = controls.camera.position.clone();
  const angle = controls.camera.quaternion.clone();
  const expected = 2 * Math.sqrt(3);
  for (const zoom of [0.7, 3, 12]) {
    controls.zoom(zoom / controls.camera.zoom);
    const beforeZoom = controls.camera.zoom;
    assert.equal(controls.pan(1, 0), true);
    assert.ok(Math.abs(controls.camera.position.distanceTo(before) - expected) < 1e-10);
    controls.pan(-1, 0);
    assert.ok(controls.camera.position.distanceTo(before) < 1e-10);
    controls.pan(0, 1);
    assert.ok(Math.abs(controls.camera.position.distanceTo(before) - expected) < 1e-10);
    controls.pan(0, -1);
    assert.equal(controls.camera.position.y, before.y);
    assert.ok(controls.camera.quaternion.equals(angle));
    assert.equal(controls.camera.zoom, beforeZoom);
  }
  assert.deepEqual(selections, [{ key: '1,0', additive: false }]);
  pointer('pointerdown');
  assert.equal(controls.pan(1, 0), false, 'an active map gesture blocks keyboard panning');
  assert.ok(controls.camera.position.distanceTo(before) < 1e-10);
  pointer('pointercancel');
});

test('explicit focus centres an elevated hex and zooms closer without changing selection or camera angle', (t) => {
  const { controls, mesh, selections } = fixture(t);
  mesh.position.set(7, 0, -3);
  controls.zoom(0.7);
  const beforeZoom = controls.camera.zoom;
  const angle = controls.camera.quaternion.clone();
  assert.equal(controls.focus('0,0'), true);
  const projected = new THREE.Vector3(7, 0.5, -3).project(controls.camera);
  assert.ok(Math.abs(projected.x) < 1e-10);
  assert.ok(Math.abs(projected.y) < 1e-10);
  assert.ok(controls.camera.zoom > beforeZoom && controls.camera.zoom <= 12);
  assert.ok(controls.camera.quaternion.equals(angle));
  assert.deepEqual(selections, []);

  controls.zoom(100);
  controls.focus('0,0');
  assert.equal(controls.camera.zoom, 12, 'an already closer view is retained');
  const position = controls.camera.position.clone();
  assert.equal(controls.focus('missing'), false);
  assert.ok(controls.camera.position.equals(position));
  assert.equal(controls.camera.zoom, 12);
});

test('Find party eases toward the same framing as immediate focus and honours motion changes', (t) => {
  const { controls, dataset, frames, flushFrame } = fixture(t);
  const { camera } = controls;
  const options = { hexesWide: 9 / 1.2 ** 3, animate: true };
  controls.zoom(0.7);
  const target = new THREE.Vector3(3, 0.5, 0);
  const before = target.clone().project(camera);
  const distance = (point) => Math.hypot(point.x, point.y);
  controls.focus('1,0', options);
  assert.equal(camera.zoom, 0.7);
  assert.equal(controls.advanceFocus(performance.now() + 110), true);
  const halfway = target.clone().project(camera);
  assert.ok(distance(halfway) > 0 && distance(halfway) < distance(before) / 2);
  const partialZoom = camera.zoom;
  assert.equal(controls.advanceFocus(performance.now() + 220), false);
  assert.ok(distance(target.clone().project(camera)) < 1e-10);
  assert.ok(camera.zoom > partialZoom && partialZoom > 0.7);
  const finalZoom = camera.zoom;
  flushFrame();
  controls.focus('1,0', options);
  assert.equal(frames.size, 0, 'already at the target');

  controls.zoom(0.7);
  controls.pan(1, 0);
  controls.focus('1,0', options);
  dataset.motion = 'still';
  assert.equal(controls.advanceFocus(performance.now()), false);
  assert.equal(camera.zoom, finalZoom);
  controls.zoom(0.7);
  controls.focus('1,0', options);
  assert.equal(camera.zoom, finalZoom, 'still mode reaches the target without a frame');
});

test('input, another selection and suspension stop Find party at the displayed pose', (t) => {
  const { controls, host } = fixture(t);
  const { camera } = controls;
  for (const interrupt of [
    ...['pointerdown', 'keydown', 'wheel'].map(
      (type) => () => host.ownerDocument.dispatchEvent(new Event(type)),
    ),
    () => controls.select('0,0'),
    () => controls.cancelInteraction(),
  ]) {
    controls.refresh({ resetView: true });
    controls.focus('1,0', { hexesWide: 2, animate: true });
    assert.equal(controls.advanceFocus(performance.now() + 60), true);
    const position = camera.position.clone();
    const zoom = camera.zoom;
    interrupt();
    assert.equal(controls.advanceFocus(performance.now() + 300), false);
    assert.ok(camera.position.equals(position));
    assert.equal(camera.zoom, zoom);
  }
});

test('touch hold adds an unselected hex once while keeping the previous selection', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, controls, selections } = fixture(t);
  controls.select('1,0');
  selections.length = 0;
  pointer('pointerdown', { pointerType: 'touch' });
  t.mock.timers.tick(549);
  assert.deepEqual(selections, []);
  t.mock.timers.tick(1);
  assert.deepEqual(selections, [{ key: '0,0', additive: true, fromMap: true }]);
  pointer('pointerup', { pointerType: 'touch' });
  assert.equal(selections.length, 1, 'release does not replace the additive selection');
});

test('touch holds on selected hexes or without a selection remain ordinary taps', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, controls, selections } = fixture(t);
  for (const keys of [[], ['0,0']]) {
    controls.setSelection(keys);
    pointer('pointerdown', { pointerType: 'touch' });
    t.mock.timers.tick(600);
    assert.equal(selections.length, 0);
    pointer('pointerup', { pointerType: 'touch' });
    t.mock.timers.tick(300);
    assert.deepEqual(selections.pop(), { key: '0,0', additive: false, fromMap: true });
  }
});

test('pan, pinch, cancellation and disposal cancel a pending touch hold', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, controls, selections } = fixture(t);
  controls.setSelection(['1,0']);
  pointer('pointerdown', { pointerType: 'touch' });
  pointer('pointermove', { pointerType: 'touch', clientX: 230 });
  pointer('pointermove', { pointerType: 'touch', clientX: 200 });
  t.mock.timers.tick(600);
  pointer('pointerup', { pointerType: 'touch' });
  assert.deepEqual(selections, []);

  pointer('pointerdown', { pointerType: 'touch' });
  pointer('pointerdown', { pointerType: 'touch', pointerId: 2, clientX: 230 });
  t.mock.timers.tick(600);
  pointer('pointerup', { pointerType: 'touch', pointerId: 2 });
  pointer('pointerup', { pointerType: 'touch' });
  assert.deepEqual(selections, []);

  pointer('pointerdown', { pointerType: 'touch' });
  pointer('pointercancel', { pointerType: 'touch' });
  t.mock.timers.tick(600);
  pointer('pointerup', { pointerType: 'touch' });
  assert.deepEqual(selections, []);

  pointer('pointerdown', { pointerType: 'touch' });
  controls.dispose();
  t.mock.timers.tick(600);
  assert.deepEqual(selections, []);
});

test('creation previews can retain ordinary touch selection without multiselect holds', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { pointer, controls, selections } = fixture(t, undefined, false);
  controls.setSelection(['1,0']);
  pointer('pointerdown', { pointerType: 'touch' });
  t.mock.timers.tick(600);
  assert.deepEqual(selections, []);
  pointer('pointerup', { pointerType: 'touch' });
  t.mock.timers.tick(300);
  assert.deepEqual(selections, [{ key: '0,0', additive: false, fromMap: true }]);
});

test('wheel zoom normalizes pixel, line and page units', (t) => {
  const { pointer, controls } = fixture(t);
  for (const [deltaMode, deltaY] of [
    [0, 48],
    [1, 3],
    [2, 0.12],
  ]) {
    const before = controls.camera.zoom;
    pointer('wheel', { deltaMode, deltaY });
    assert.ok(Math.abs(controls.camera.zoom / before - Math.exp(-0.048)) < 1e-10);
  }
});

test('wheel zoom anchors the pointer while keyboard zoom repicks a stationary mouse', (t) => {
  const { pointer, controls, flushFrame, hovers, cells } = fixture(t);
  const raycast = t.mock.method(cells[1].g, 'raycast');
  const target = new THREE.Vector3(3, 0.5, 0);
  const projected = target.clone().project(controls.camera);
  const mouse = { clientX: (1 + projected.x) * 200, clientY: (1 - projected.y) * 200 };
  pointer('pointermove', mouse);
  flushFrame();
  assert.equal(hovers.at(-1), '1,0');
  pointer('wheel', { ...mouse, deltaMode: 0, deltaY: -Math.log(2) * 1000 });
  flushFrame();
  assert.equal(controls.camera.zoom, 2);
  assert.ok(target.clone().project(controls.camera).distanceTo(projected) < 1e-10);
  assert.equal(raycast.mock.callCount(), 2, 'the wheel frame repicks the stationary pointer');
  assert.equal(hovers.at(-1), '1,0');

  pointer('wheel', { ...mouse, deltaMode: 0, deltaY: Math.log(2) * 1000 });
  flushFrame();
  pointer('pointerdown', mouse);
  pointer('pointerup', mouse);
  controls.zoom(6);
  flushFrame();
  assert.equal(hovers.at(-1), '0,0');
  const count = hovers.length;
  pointer('pointermove', mouse);
  flushFrame();
  assert.equal(hovers.length, count, 'the readout was already correct');
  pointer('pointerleave');
  controls.zoom(1 / 3);
  flushFrame();
  assert.equal(hovers.at(-1), null);
});

test('pinching tracks the moving midpoint without selecting or leaving a stale hover', (t) => {
  const { pointer, controls, selections, hovers, flushFrame } = fixture(t);
  pointer('pointermove');
  flushFrame();
  assert.equal(hovers.at(-1), '0,0');
  const a = { pointerType: 'touch', pointerId: 1, clientX: 230, clientY: 210 };
  const b = { pointerType: 'touch', pointerId: 2, clientX: 290, clientY: 230 };
  const moved = { ...b, clientX: 360, clientY: 250 };
  const midpoint = new THREE.Vector3((260 - 200) / 200, (200 - 220) / 200, 0).unproject(
    controls.camera,
  );
  pointer('pointerdown', a);
  pointer('pointerdown', b);
  pointer('pointermove', moved);
  flushFrame();
  const projected = midpoint.project(controls.camera);
  assert.ok(Math.abs(controls.camera.zoom - Math.hypot(130, 40) / Math.hypot(60, 20)) < 1e-10);
  assert.ok(Math.abs((1 + projected.x) * 200 - 295) < 1e-10);
  assert.ok(Math.abs((1 - projected.y) * 200 - 230) < 1e-10);
  assert.equal(hovers.at(-1), null);
  pointer('pointerup', moved);
  pointer('pointerup', a);
  assert.deepEqual(selections, []);
});

test('resizing updates camera immediately but only changes the buffer at paint time', (t) => {
  const { host, controls, sizes, flushFrame } = fixture(t);
  assert.deepEqual(sizes, [[400, 400, false]]);
  host.clientWidth = 460;
  controls.resize();
  host.clientWidth = 500;
  controls.resize();
  assert.equal(controls.camera.right / controls.camera.top, 500 / 400);
  assert.equal(sizes.length, 1);
  flushFrame();
  assert.deepEqual(sizes, [
    [400, 400, false],
    [500, 400, false],
  ]);
  controls.resize();
  flushFrame();
  assert.equal(sizes.length, 2, 'same dimensions preserve the existing drawing buffer');
});

test('hover picks the latest position in the render frame and cancels stale work', (t) => {
  const { pointer, mesh, hovers, flushFrame, frames, controls } = fixture(t);
  let casts = 0;
  const raycast = mesh.raycast;
  mesh.raycast = function (...args) {
    casts++;
    return raycast.apply(this, args);
  };
  hovers.length = 0;
  for (let i = 0; i < 20; i++) pointer('pointermove', { clientX: 2000 });
  pointer('pointermove', { clientX: 200 });
  assert.equal(casts, 0);
  assert.equal(frames.size, 1);
  flushFrame();
  assert.equal(casts, 1);
  assert.deepEqual(hovers, ['0,0']);
  assert.equal(frames.size, 0, 'the highlight does not wait for another render frame');
  pointer('pointermove');
  pointer('pointerleave');
  flushFrame();
  assert.equal(casts, 1, 'leaving the map discards the pending hover pick');
  pointer('pointermove');
  pointer('pointerdown');
  flushFrame();
  assert.equal(casts, 1, 'starting a gesture discards the pending hover pick');
  pointer('pointerup');
  const beforeRefresh = casts;
  pointer('pointermove');
  controls.refresh();
  flushFrame();
  assert.equal(casts, beforeRefresh, 'map refresh discards the pending hover pick');
  pointer('pointermove');
  controls.dispose();
  flushFrame();
  assert.equal(casts, beforeRefresh, 'disposal discards the pending hover pick');
});
