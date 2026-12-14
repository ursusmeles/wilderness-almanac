// @ts-check

/**
 * @typedef {object} DeferredOptions
 * @property {() => boolean} ready
 * @property {(changed: () => void) => (() => void)} observe
 * @property {(run: (deadline?: IdleDeadline) => void) => number} [schedule]
 * @property {(handle: number) => void} [cancel]
 * @property {() => void} [onReady]
 * @property {(key: string) => boolean} [allowed]
 * @typedef {{run: () => void | Promise<void>, cancel: () => void}} Job
 */

const priorities = [
  'exploration-preview',
  'hex-inspector',
  'party-inspector',
  'gallery-start',
  'gallery-tile',
  'party-button',
];

/**
 * The offscreen WebGL context belongs to one job until its readback finishes.
 * A cancelled job settles immediately but cannot publish its result or let
 * another job reuse the same drawing buffer mid-read.
 * @param {DeferredOptions} options
 */
export function createDeferredMapWork({
  ready,
  observe,
  allowed = () => true,
  schedule = (run) =>
    typeof requestIdleCallback === 'function'
      ? requestIdleCallback(run, { timeout: 1000 })
      : window.setTimeout(run, 32),
  cancel = (handle) =>
    typeof cancelIdleCallback === 'function'
      ? cancelIdleCallback(handle)
      : window.clearTimeout(handle),
  onReady = () => {},
}) {
  /** @type {Map<string, Job>} */
  const jobs = new Map();
  /** @type {Map<string, {identity: unknown[], value?: string}>} */
  const previews = new Map();
  /** @type {{key: string, job: Job} | undefined} */
  let active;
  /** @type {number | undefined} */
  let handle;
  let disposed = false;
  let open = false;
  let ticket = 0;
  let waitingSince = 0;

  function stop() {
    ticket++;
    waitingSince = 0;
    if (handle !== undefined) cancel(handle);
    handle = undefined;
  }
  function nextKey() {
    return (
      priorities.find((key) => jobs.has(key) && allowed(key)) ?? [...jobs.keys()].find(allowed)
    );
  }
  function wake() {
    if (disposed) return;
    const next = ready();
    const opened = next && !open;
    open = next;
    if (!open) {
      stop();
      return;
    }
    if (opened) onReady();
    if (active || handle !== undefined || !nextKey()) return;
    const current = ++ticket;
    waitingSince ||= performance.now();
    handle = schedule(async (deadline) => {
      if (disposed || current !== ticket) return;
      handle = undefined;
      if (!ready()) {
        open = false;
        return;
      }
      const key = nextKey();
      if (!key) return;
      // High-refresh displays can offer less than 8 ms indefinitely. Allow
      // progress after a second, still subject to the gesture and visibility gates.
      if (
        deadline &&
        !deadline.didTimeout &&
        deadline.timeRemaining() < 8 &&
        performance.now() - waitingSince < 1000
      ) {
        wake();
        return;
      }
      waitingSince = 0;
      const job = /** @type {Job} */ (jobs.get(key));
      jobs.delete(key);
      active = { key, job };
      const pending = job.run();
      if (pending) await pending;
      active = undefined;
      wake();
    });
  }
  const disconnect = observe(wake);

  /** @param {string} key */
  function cancelKey(key) {
    if (active?.key === key) active.job.cancel();
    jobs.get(key)?.cancel();
    jobs.delete(key);
    if (previews.get(key)?.value === undefined) previews.delete(key);
  }
  /** @template T @param {string} key @param {(signal: AbortSignal) => T | Promise<T>} run @returns {Promise<T | undefined>} */
  function enqueue(key, run) {
    cancelKey(key);
    if (disposed) return Promise.resolve(undefined);
    const controller = new AbortController();
    const result = new Promise((resolve) => {
      jobs.set(key, {
        cancel() {
          controller.abort();
          resolve(undefined);
        },
        run() {
          try {
            const value = run(controller.signal);
            if (value instanceof Promise) return value.then(resolve, () => resolve(undefined));
            resolve(value);
          } catch {
            resolve(undefined);
          }
        },
      });
    });
    wake();
    return /** @type {Promise<T | undefined>} */ (result);
  }
  function clear() {
    stop();
    active?.job.cancel();
    for (const job of jobs.values()) job.cancel();
    jobs.clear();
    previews.clear();
  }
  return {
    enqueue,
    cancel: cancelKey,
    clear,
    /**
     * A pending identity coalesces repeated inspector refreshes. Only its
     * current owner can publish an image, including after Back or a fog edit.
     * @param {string} key
     * @param {unknown[]} identity
     * @param {(signal: AbortSignal) => string | Promise<string>} build
     * @param {() => void} refresh
     * @returns {string}
     */
    preview(key, identity, build, refresh) {
      const cached = previews.get(key);
      if (
        cached &&
        identity.length === cached.identity.length &&
        identity.every((value, index) => value === cached.identity[index])
      )
        return cached.value ?? '';
      /** @param {string} value */
      const publish = (value) => {
        if (previews.get(key)?.identity !== identity) return;
        previews.set(key, { identity, value });
        refresh();
      };
      void enqueue(key, (signal) => {
        const image = build(signal);
        if (image instanceof Promise) return image.then(publish);
        publish(image);
      });
      previews.set(key, { identity });
      return '';
    },
    dispose() {
      disposed = true;
      clear();
      disconnect();
    },
  };
}

/**
 * Observe the shell and canvas, never panel image mutations. Pointer capture
 * can end outside the workspace. A short quiet period covers wheel bursts and
 * the longer delay lets gallery alternatives yield to the next interaction.
 * @param {HTMLElement} workspace
 * @param {HTMLElement} scene
 * @param {() => void} [onReady]
 */
export function observeDeferredMapWork(workspace, scene, onReady) {
  const page = workspace.ownerDocument;
  const pointers = new Set();
  let quiet = true;
  let alternatives = false;
  let idleTimer = 0;
  let galleryTimer = 0;
  let notify = () => {};
  function postponeGallery() {
    alternatives = false;
    clearTimeout(galleryTimer);
    galleryTimer = window.setTimeout(() => {
      alternatives = true;
      notify();
    }, 1200);
  }

  function interact() {
    quiet = false;
    clearTimeout(idleTimer);
    if (pointers.size) return;
    postponeGallery();
    idleTimer = window.setTimeout(() => {
      quiet = true;
      notify();
    }, 180);
  }

  return createDeferredMapWork({
    ready: () =>
      !page.hidden &&
      !workspace.hidden &&
      !workspace.hasAttribute('data-loading') &&
      scene.querySelector('canvas')?.getAttribute('data-render-state') === 'ready',
    allowed: (key) => quiet && (key !== 'gallery-alternate' || alternatives),
    observe(changed) {
      const listeners = new AbortController();
      const options = { signal: listeners.signal, capture: true, passive: true };
      notify = changed;
      /** @param {PointerEvent} event */
      function release(event) {
        if (pointers.delete(event.pointerId)) interact();
      }
      function reset() {
        pointers.clear();
        interact();
        changed();
      }
      workspace.addEventListener(
        'pointerdown',
        (event) => {
          pointers.add(event.pointerId);
          interact();
        },
        options,
      );
      workspace.addEventListener('wheel', interact, options);
      workspace.addEventListener('keydown', interact, options);
      page.addEventListener('pointerup', release, options);
      page.addEventListener('pointercancel', release, options);
      page.addEventListener('visibilitychange', reset, options);
      // A canvas press can blur a focused control mid-gesture. Only reset
      // held pointers when the window itself loses focus.
      window.addEventListener('blur', reset, { signal: listeners.signal });
      const observer = new MutationObserver(changed);
      observer.observe(workspace, {
        attributes: true,
        attributeFilter: ['hidden', 'data-loading'],
      });
      observer.observe(scene, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-render-state'],
      });
      return () => {
        observer.disconnect();
        listeners.abort();
        clearTimeout(idleTimer);
        clearTimeout(galleryTimer);
      };
    },
    onReady() {
      // Leave a short input window after the final map frame before the
      // first optional job creates a second WebGL context.
      interact();
      onReady?.();
    },
  });
}
