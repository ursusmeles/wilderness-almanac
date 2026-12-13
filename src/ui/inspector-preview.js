import { revealUI } from './motion.js';

// The deferred preview queue supplies a URL. Keep the reserved image slot
// empty until that exact selection has also finished decoding in the browser.
export function createInspectorPreview(image, visible) {
  let current, frame;
  function cancel() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    current = undefined;
  }
  function refresh(identity, preview) {
    if (!current || identity.some((value, i) => value !== current.identity[i])) {
      cancel();
      current = { identity };
      image.hidden = true;
      image.removeAttribute('src');
    }
    if (!visible() || frame !== undefined || current.decoding) return;
    if (current.ready) {
      if (image.hidden) image.hidden = false;
      return;
    }
    const request = current;
    frame = requestAnimationFrame(async () => {
      if (current !== request) return;
      frame = undefined;
      if (!visible()) return;
      const source = preview();
      if (!source) return;
      request.decoding = true;
      image.src = source;
      try {
        await image.decode();
      } catch {
        // A superseded or failed image must never replace a newer one.
        return;
      } finally {
        request.decoding = false;
      }
      if (current !== request) return;
      request.ready = true;
      if (!visible()) return;
      image.hidden = false;
      revealUI(image);
    });
  }
  return { refresh, dispose: cancel };
}
