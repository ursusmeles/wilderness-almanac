// Keep pixels alive only for a native top-layer exit. There is no timer to
// delay disposal when motion is reduced or the dialog was hidden.
export function afterDialogFade(dialog, cleanup) {
  const fade = dialog
    .getAnimations?.()
    .find((animation) => animation.transitionProperty === 'opacity');
  if (fade) fade.finished.then(cleanup, cleanup);
  else cleanup();
}

// Native close events are queued. A rapid reopen must keep its own invoker
// even if the previous close event arrives after showModal().
const openings = new WeakMap();

function closed(event) {
  const dialog = event.currentTarget;
  if (dialog.open) return;
  dialog.removeEventListener('close', closed);
  const { invoker, removeOnClose } = openings.get(dialog);
  openings.delete(dialog);
  dialog.inert = true;
  const active = document.activeElement;
  if (
    (active === document.body || active === dialog || dialog.contains(active)) &&
    invoker?.isConnected &&
    !invoker.disabled &&
    invoker.getClientRects().length &&
    !invoker.closest('[hidden], [inert]')
  )
    invoker.focus({ preventScroll: true });
  if (removeOnClose)
    afterDialogFade(dialog, () => {
      if (!dialog.open) dialog.remove();
    });
}

// Remember the actual invoker, including when a draft guard was opened by a map click.
export function openDialog(dialog, initial, { removeOnClose = false } = {}) {
  if (dialog.open) return;
  openings.set(dialog, { invoker: document.activeElement, removeOnClose });
  dialog.inert = false;
  dialog.toggleAttribute('data-nested', Boolean(document.querySelector('dialog:modal')));
  dialog.addEventListener('close', closed);
  dialog.showModal();
  (initial || dialog.querySelector('[autofocus]'))?.focus({ preventScroll: true });
}
