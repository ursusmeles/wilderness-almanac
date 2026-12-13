// @ts-check

/** Let the committed shell paint before importing or generating its contents. */
export function afterPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/**
 * Serialize view changes, not decorative transitions and content loading.
 * Preparation is synchronous and runs with only the incoming view in layout.
 * @param {HTMLElement} menu
 * @param {HTMLElement} workspace
 */
export function createViewNavigation(menu, workspace) {
  /** @type {Promise<unknown>} */
  let queued = Promise.resolve();
  let disposed = false;
  /** @type {ViewTransition | undefined} */
  let transition;
  let menuScroll = 0;
  /** @type {HTMLElement | undefined} */
  let menuOrigin;
  // A slow decorative snapshot must never hold focus or block the next input.
  const interrupt = () => transition?.skipTransition();
  function endTransition() {
    transition = undefined;
    delete document.documentElement.dataset.viewDirection;
    for (const type of ['pointerdown', 'keydown', 'wheel'])
      document.removeEventListener(type, interrupt, true);
  }
  /**
   * @param {'forward' | 'back'} direction
   * @param {() => void} prepare
   * @param {(() => Promise<boolean | void>) | undefined} load
   * @param {HTMLElement | undefined} origin
   */
  async function show(direction, prepare, load, origin) {
    if (disposed) return false;
    interrupt();
    endTransition();
    const forward = direction === 'forward';
    const outgoing = forward ? menu : workspace;
    const incoming = forward ? workspace : menu;
    if (forward && !menu.hidden) {
      menuScroll = window.scrollY;
      menuOrigin = origin;
    }
    let committed = false;
    let succeeded = false;
    /** @type {() => void} */
    let resolveCommit = () => {};
    /** @type {(reason: unknown) => void} */
    let rejectCommit = () => {};
    const committedView = new Promise((resolve, reject) => {
      resolveCommit = () => resolve(undefined);
      rejectCommit = reject;
    });
    const commit = () => {
      if (committed) return;
      committed = true;
      if (disposed) {
        resolveCommit();
        return;
      }
      try {
        outgoing.hidden = true;
        incoming.hidden = false;
        prepare();
        window.scrollTo({ top: forward ? 0 : menuScroll, behavior: 'instant' });
        resolveCommit();
      } catch (error) {
        rejectCommit(error);
      }
    };
    outgoing.inert = incoming.inert = true;
    try {
      if (
        !outgoing.hidden &&
        document.startViewTransition &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        document.documentElement.dataset.viewDirection = direction;
        try {
          const current = document.startViewTransition(commit);
          transition = current;
          for (const type of ['pointerdown', 'keydown', 'wheel'])
            document.addEventListener(type, interrupt, { capture: true, passive: true });
          const done = () => {
            if (transition === current) endTransition();
          };
          current.finished.then(done, () => {
            commit();
            done();
          });
        } catch {
          endTransition();
          commit();
        }
      } else commit();
      await committedView;
      if (disposed) return false;
      if (load) {
        await afterPaint();
        if (disposed || (await load()) === false) return false;
      }
      succeeded = !disposed;
      return succeeded;
    } finally {
      if (!succeeded) {
        interrupt();
        endTransition();
      }
      if (!disposed) {
        if (!succeeded) {
          incoming.hidden = true;
          outgoing.hidden = false;
          window.scrollTo({ top: forward ? menuScroll : 0, behavior: 'instant' });
        }
        menu.inert = workspace.inert = false;
        const visible = succeeded ? incoming : outgoing;
        const target =
          visible === menu
            ? menuOrigin && menu.contains(menuOrigin) && !menuOrigin.matches(':disabled')
              ? menuOrigin
              : menu.querySelector('#new-campaign')
            : (workspace.querySelector('#hp-scene canvas') ??
              workspace.querySelector('#hp-back-menu'));
        if (target instanceof HTMLElement) target.focus({ preventScroll: true });
      }
    }
  }
  return {
    /**
     * @param {'forward' | 'back'} direction
     * @param {() => void} prepare
     * @param {() => Promise<boolean | void>} [load]
     * @param {HTMLElement} [origin]
     */
    show(direction, prepare, load, origin) {
      const next = queued.then(() => show(direction, prepare, load, origin));
      queued = next.catch(() => {});
      return next;
    },
    dispose() {
      disposed = true;
      interrupt();
      endTransition();
      menu.inert = workspace.inert = false;
    },
  };
}
