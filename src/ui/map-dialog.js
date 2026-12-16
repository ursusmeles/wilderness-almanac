import { openDialog } from './dialog-focus.js';

// Native modals live in the viewport's top layer, outside the map layout.
export function createMapDialog(stage, dialog) {
  function align() {
    const bounds = stage.getBoundingClientRect();
    for (const key of ['left', 'top', 'width', 'height'])
      dialog.style.setProperty('--map-' + key, bounds[key] + 'px');
  }
  const resize = new ResizeObserver(align);

  return {
    open(initial) {
      if (dialog.open) return initial.focus({ preventScroll: true });
      align();
      resize.observe(stage);
      openDialog(dialog, initial);
    },
    close() {
      resize.disconnect();
      dialog.close();
    },
  };
}
