// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeferredMapWork, observeDeferredMapWork } from '../src/ui/deferred-map-work.js';

function harness() {
  let ready = false;
  let serial = 0;
  let disconnected = false;
  let changed = () => {};
  /** @type {Map<number, (deadline?: IdleDeadline) => void>} */
  const callbacks = new Map();
  let timeout = 0;
  const queue = createDeferredMapWork({
    ready: () => ready,
    observe(callback) {
      changed = callback;
      return () => {
        disconnected = true;
      };
    },
    schedule(callback, limit) {
      timeout = limit;
      callbacks.set(++serial, callback);
      return serial;
    },
    cancel(handle) {
      callbacks.delete(handle);
    },
  });
  return {
    queue,
    callbacks,
    timeout: () => timeout,
    disconnected: () => disconnected,
    gate(value = true) {
      ready = value;
      changed();
    },
    /** @param {IdleDeadline} [deadline] */
    tick(deadline) {
      const entry = callbacks.entries().next().value;
      assert.ok(entry);
      callbacks.delete(entry[0]);
      entry[1](deadline);
    },
  };
}

test('blocked work has no polling; ready runs one job per opportunity', async () => {
  const h = harness();
  /** @type {string[]} */
  const ran = [];
  const a = h.queue.enqueue('a', () => ran.push('a'));
  const b = h.queue.enqueue('b', () => ran.push('b'));
  assert.equal(h.callbacks.size, 0);
  h.gate();
  h.tick();
  assert.deepEqual(ran, ['a']);
  h.tick();
  await Promise.all([a, b]);
  assert.deepEqual(ran, ['a', 'b']);
  assert.equal(h.callbacks.size, 0);
});

test('a visible preview upgrades the idle timeout and can use a short frame ahead of background work', () => {
  const h = harness();
  const ran = /** @type {string[]} */ ([]);
  const shortFrame = { didTimeout: false, timeRemaining: () => 1 };
  h.gate();
  void h.queue.enqueue('gallery-tile', () => ran.push('cover'));
  const stale = [...h.callbacks.values()][0];
  assert.equal(h.timeout(), 1000);
  void h.queue.enqueue('hex-inspector', () => ran.push('hex'));
  assert.equal(h.callbacks.size, 1);
  assert.equal(h.timeout(), 50);
  stale();
  assert.deepEqual(ran, []);
  h.tick(shortFrame);
  assert.deepEqual(ran, ['hex']);
  h.tick(shortFrame);
  assert.deepEqual(ran, ['hex']);
  h.tick();
  assert.deepEqual(ran, ['hex', 'cover']);
});

test('replace, cancel, clear and dispose settle promises and invalidate stale callbacks', async () => {
  const h = harness();
  const old = h.queue.enqueue('same', () => 'old');
  const next = h.queue.enqueue('same', () => 'new');
  assert.equal(await old, undefined);
  h.gate();
  const stale = [...h.callbacks.values()][0];
  h.queue.cancel('same');
  assert.equal(await next, undefined);
  const clear = h.queue.enqueue('clear', () => 'clear');
  h.queue.clear();
  stale();
  assert.equal(await clear, undefined);
  const disposed = h.queue.enqueue('dispose', () => 'dispose');
  h.queue.dispose();
  assert.equal(await disposed, undefined);
  assert.equal(await h.queue.enqueue('late', () => 'late'), undefined);
  assert.equal(h.callbacks.size, 0);
  assert.equal(h.disconnected(), true);
});

test('gate closing cancels the opportunity, preserves latest jobs, and reopens without polling', async () => {
  const h = harness();
  h.gate();
  let data = 'before';
  const result = h.queue.enqueue('latest', () => data);
  const stale = [...h.callbacks.values()][0];
  h.gate(false);
  data = 'after';
  stale();
  assert.equal(h.callbacks.size, 0);
  h.gate();
  h.tick();
  assert.equal(await result, 'after');
});

test('preview bridge renders only the latest data, refreshes once and consumes cached results', () => {
  const h = harness();
  /** @type {string[]} */
  const rendered = [];
  let refreshes = 0;
  const preview = (value = 'old') =>
    h.queue.preview(
      'inspector',
      [value],
      () => {
        rendered.push(value);
        return value;
      },
      () => {
        refreshes++;
      },
    );
  assert.equal(preview(), '');
  assert.equal(preview('new'), '');
  h.gate();
  h.tick();
  assert.deepEqual(rendered, ['new']);
  assert.equal(preview('new'), 'new');
  assert.equal(refreshes, 1);
  assert.equal(h.callbacks.size, 0);
});

test('a continuation can enqueue the next tile without a reentrant queue deadlock', async () => {
  const h = harness();
  h.gate();
  const gallery = (async () => {
    const first = await h.queue.enqueue('tile', () => 1);
    const second = await h.queue.enqueue('tile', () => 2);
    return [first, second];
  })();
  h.tick();
  await Promise.resolve();
  h.tick();
  assert.deepEqual(await gallery, [1, 2]);
});

test('DOM gate waits for a visible, ready map and pauses previews during the exploration reveal', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  /** @type {MutationCallback | undefined} */
  let changed;
  const original = globalThis.MutationObserver;
  let connected = true;
  class Observer {
    /** @param {MutationCallback} callback */
    constructor(callback) {
      changed = callback;
    }
    /** @param {EventTarget} target @param {MutationObserverInit} options */
    observe(target, options) {
      if (target === workspace) assert.ok(options.attributeFilter?.includes('data-exploring'));
    }
    disconnect() {
      connected = false;
    }
    takeRecords() {
      return [];
    }
  }
  globalThis.MutationObserver = Observer;
  const nativeWindow = globalThis.window;
  globalThis.window = Object.assign(
    /** @type {Window & typeof globalThis} */ (/** @type {unknown} */ (new EventTarget())),
    { setTimeout: globalThis.setTimeout },
  );
  const workspace = Object.assign(new EventTarget(), {
    hidden: true,
    /** @param {string} name */
    hasAttribute: (name) => (name === 'data-exploring' ? exploring : loading),
    ownerDocument: new EventTarget(),
  });
  let loading = true;
  let exploring = false;
  let state = 'building';
  const scene = { querySelector: () => ({ getAttribute: () => state }) };
  let opened = 0;
  try {
    const queue = observeDeferredMapWork(
      /** @type {HTMLElement} */ (/** @type {unknown} */ (workspace)),
      /** @type {HTMLElement} */ (/** @type {unknown} */ (scene)),
      () => {
        opened++;
      },
    );
    const notify = () => changed?.([], /** @type {MutationObserver} */ ({}));
    notify();
    workspace.hidden = false;
    notify();
    state = 'ready';
    notify();
    assert.equal(opened, 0);
    loading = false;
    notify();
    assert.equal(opened, 1);
    state = 'building';
    notify();
    state = 'ready';
    notify();
    assert.equal(opened, 2);
    let previews = 0;
    exploring = true;
    void queue.enqueue('exploration-preview', () => previews++);
    t.mock.timers.tick(500); // Past the gesture delay and first idle opportunity.
    assert.equal(previews, 0);
    exploring = false;
    notify();
    t.mock.timers.tick(50); // One idle opportunity, without another gesture delay.
    assert.equal(previews, 1);
    assert.equal(opened, 2);
    workspace.dispatchEvent(new Event('pointerdown'));
    const ran = /** @type {string[]} */ ([]);
    for (const key of ['gallery-alternate', 'gallery-tile', 'hex-inspector'])
      void queue.enqueue(key, () => ran.push(key));
    t.mock.timers.tick(500);
    assert.deepEqual(ran, []);
    workspace.ownerDocument.dispatchEvent(new Event('pointerup'));
    t.mock.timers.tick(50);
    t.mock.timers.tick(50);
    assert.deepEqual(ran, ['hex-inspector']);
    t.mock.timers.tick(100);
    t.mock.timers.tick(50);
    assert.deepEqual(ran, ['hex-inspector', 'gallery-tile']);
    t.mock.timers.tick(950);
    t.mock.timers.tick(50);
    assert.deepEqual(ran, ['hex-inspector', 'gallery-tile', 'gallery-alternate']);
    queue.dispose();
    assert.equal(connected, false);
  } finally {
    globalThis.MutationObserver = original;
    globalThis.window = nativeWindow;
  }
});

test('an active read keeps the renderer until settled and cannot publish after replacement', async () => {
  const h = harness();
  h.gate();
  let resolve = () => {};
  let refreshed = 0;
  let cancelled = false;
  const refresh = () => {
    refreshed++;
  };
  h.queue.preview(
    'hex-inspector',
    ['old'],
    (signal) =>
      new Promise((done) => {
        resolve = () => done('old');
        signal.addEventListener('abort', () => {
          cancelled = true;
        });
      }),
    refresh,
  );
  h.tick();
  const next = () => h.queue.preview('hex-inspector', ['new'], () => 'new', refresh);
  assert.equal(next(), '');
  assert.equal(cancelled, true);
  assert.equal(h.callbacks.size, 0);
  resolve();
  await new Promise((done) => setImmediate(done));
  assert.equal(refreshed, 0);
  h.tick();
  assert.equal(next(), 'new');
  assert.equal(refreshed, 1);
});

test('the visible inspector and chosen cover take priority over gallery alternatives', () => {
  const h = harness();
  const ran = /** @type {string[]} */ ([]);
  for (const key of ['gallery-alternate', 'gallery-tile', 'hex-inspector']) {
    void h.queue.enqueue(key, () => ran.push(key));
  }
  h.gate();
  h.tick();
  h.tick();
  h.tick();
  assert.deepEqual(ran, ['hex-inspector', 'gallery-tile', 'gallery-alternate']);
});
