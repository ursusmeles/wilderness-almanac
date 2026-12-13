// @ts-check

// Keep short, non-blocking effects independent of state changes. A second
// update to the same surface supersedes its previous appearance.
const active = new Map();
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
function settle() {
  for (const effect of active.values()) effect.finish();
}
function onPreferenceChange() {
  if (reduced?.matches) settle();
}
reduced?.addEventListener('change', onPreferenceChange);
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    settle();
    reduced?.removeEventListener('change', onPreferenceChange);
  });

/**
 * @param {Element} node
 * @param {Keyframe[] | PropertyIndexedKeyframes} keyframes
 * @param {string} [duration] App duration token in milliseconds.
 * @param {string} [easing] App easing token or timing function.
 * @returns {Animation | undefined}
 */
export function animateUI(node, keyframes, duration = '--d-fast', easing = '--ease-out-3') {
  active.get(node)?.cancel();
  if (
    !node.isConnected ||
    !node.animate ||
    reduced?.matches ||
    document.hidden ||
    node.closest('[hidden], [inert], [data-loading="true"]')
  )
    return;
  const tokens = getComputedStyle(document.documentElement);
  const ms = parseFloat(tokens.getPropertyValue(duration));
  if (!(ms > 0)) return;
  const animation = node.animate(keyframes, {
    duration: ms,
    easing: easing.startsWith('--') ? tokens.getPropertyValue(easing).trim() : easing,
  });
  active.set(node, animation);
  const release = () => {
    if (active.get(node) === animation) active.delete(node);
  };
  animation.finished.then(release, release);
  return animation;
}

/** @param {Element} node */
export function revealUI(node) {
  return animateUI(node, [{ opacity: 0 }, { opacity: 1 }]);
}

/** @param {Element} node */
export function tintUI(node) {
  return animateUI(
    node,
    [{ backgroundColor: 'color-mix(in oklab, var(--c-accent) 8%, transparent)', offset: 0 }],
    '--d-normal',
  );
}
