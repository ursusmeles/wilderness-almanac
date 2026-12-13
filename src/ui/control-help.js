export function explainDisabled(control, reason, help = '') {
  control.disabled = Boolean(reason);
  if (reason || help) control.dataset.tooltip = reason || help;
  else delete control.dataset.tooltip;
}

// Prefer above or below a row, moving beside a vertical stack (e.g. zoom)
// when either placement would cover another action.
function placeTooltip(tooltip, control) {
  const gap = 8;
  const anchor = control.getBoundingClientRect();
  const { width, height } = tooltip.getBoundingClientRect();
  const clamp = (value, limit) => Math.max(gap, Math.min(value, limit - gap));
  const x = clamp(anchor.left + (anchor.width - width) / 2, innerWidth - width);
  const y = clamp(anchor.top + (anchor.height - height) / 2, innerHeight - height);
  const positions = [
    [x, anchor.top - gap - height],
    [x, anchor.bottom + gap],
    [anchor.left - gap - width, y],
    [anchor.right + gap, y],
  ].filter(
    ([left, top]) =>
      left >= gap &&
      top >= gap &&
      left + width <= innerWidth - gap &&
      top + height <= innerHeight - gap,
  );
  const siblings = [...control.parentElement.children]
    .filter(
      (node) => node !== control && node.matches('button, a, input, select, label, [data-tooltip]'),
    )
    .map((node) => node.getBoundingClientRect());
  const clear = ([left, top]) =>
    siblings.every(
      (box) =>
        box.right <= left ||
        box.left >= left + width ||
        box.bottom <= top ||
        box.top >= top + height,
    );
  const [left, top] = positions.find(clear) ??
    positions[0] ?? [x, clamp(anchor.bottom + gap, innerHeight - height)];
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

// One delegated tooltip handles existing and dynamically rendered controls.
export function createControlTooltips() {
  const tooltip = document.createElement('div');
  tooltip.id = 'control-tooltip';
  tooltip.className = 'ui-tooltip';
  tooltip.popover = 'manual';
  tooltip.setAttribute('role', 'tooltip');
  document.body.append(tooltip);
  const listeners = new AbortController();
  const listen = (type, handler, options = {}) =>
    document.addEventListener(type, handler, { ...options, signal: listeners.signal });
  let current;
  let input = 'keyboard';
  let pending;
  let hoverTimer;
  let dismissTimer;
  function hide() {
    clearTimeout(hoverTimer);
    pending = undefined;
    clearTimeout(dismissTimer);
    dismissTimer = undefined;
    if (current) {
      const ids = (current.getAttribute('aria-describedby') || '')
        .split(' ')
        .filter((id) => id && id !== tooltip.id);
      if (ids.length) current.setAttribute('aria-describedby', ids.join(' '));
      else current.removeAttribute('aria-describedby');
    }
    if (tooltip.matches(':popover-open')) tooltip.hidePopover();
    current = undefined;
  }
  function show(control) {
    hide();
    if (!control?.dataset.tooltip || !control.getClientRects().length) return;
    const dialog = document.activeElement?.closest('dialog[open]');
    if (dialog && !dialog.contains(control)) return;
    current = control;
    const ids = [control.getAttribute('aria-describedby'), tooltip.id].filter(Boolean);
    control.setAttribute('aria-describedby', ids.join(' '));
    tooltip.textContent = control.dataset.tooltip;
    tooltip.style.left = '0px';
    tooltip.showPopover();
    placeTooltip(tooltip, control);
    if (input === 'touch') dismissTimer = setTimeout(hide, 1500);
  }
  listen(
    'pointerdown',
    (event) => {
      input = event.pointerType;
      hide();
    },
    { capture: true },
  );
  listen('pointerover', (event) => {
    if (event.pointerType === 'touch' || event.buttons) return;
    input = event.pointerType;
    const control = event.target.closest('[data-tooltip]');
    if (
      !control ||
      control === current ||
      control === pending ||
      control.contains(event.relatedTarget)
    )
      return;
    hide();
    pending = control;
    hoverTimer = setTimeout(() => {
      if (control.matches(':hover')) show(control);
      else hide();
    }, 300);
  });
  listen('pointerout', (event) => {
    const control = pending || current;
    if (
      event.pointerType !== 'touch' &&
      control?.contains(event.target) &&
      !control.contains(event.relatedTarget)
    )
      hide();
  });
  listen(
    'pointerup',
    (event) => {
      // Only disabled reasons and opt-in warnings need an extra message over
      // neighbouring touch controls. Ignore the synthetic focus and click.
      if (event.pointerType !== 'touch') return;
      input = 'touch';
      const control = event.target.closest('[data-tooltip]');
      if (
        control?.matches(':disabled, [aria-disabled="true"], [data-tooltip-touch], :has(:disabled)')
      )
        show(control);
    },
    { capture: true },
  );
  listen('focusin', (event) => {
    if (input === 'keyboard') show(event.target.closest('[data-tooltip]'));
  });
  listen('focusout', (event) => {
    if (current?.contains(event.target)) hide();
  });
  listen(
    'keydown',
    () => {
      input = 'keyboard';
      hide();
    },
    { capture: true },
  );
  listen('input', () => {
    if (input !== 'touch') hide();
  });
  listen('pointercancel', hide);
  window.addEventListener('blur', hide, { signal: listeners.signal });
  document.addEventListener('scroll', hide, { capture: true, signal: listeners.signal });
  window.addEventListener('resize', hide, { signal: listeners.signal });
  return {
    dispose() {
      hide();
      listeners.abort();
      tooltip.remove();
    },
  };
}
