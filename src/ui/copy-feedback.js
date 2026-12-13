import { revealUI } from './motion.js';

const confirmations = new WeakMap();

// Keep the same button, accessible name and icon box throughout confirmation.
export function confirmCopy(button) {
  const icon = button.querySelector('svg');
  if (!icon || !button.isConnected) return;
  const previous = confirmations.get(button);
  if (previous) clearTimeout(previous);
  else {
    const check = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    check.setAttribute('d', 'M3 11h3v3h3v3h2v-3h3v-3h3V8h3V5h3v4h-3v3h-3v3h-3v3h-3v2H8v-3H5v-3H3z');
    icon.append(check);
    button.dataset.copyConfirmed = '';
    revealUI(check);
  }
  confirmations.set(
    button,
    setTimeout(() => {
      delete button.dataset.copyConfirmed;
      icon.querySelector('path')?.remove();
      confirmations.delete(button);
    }, 1500),
  );
}
