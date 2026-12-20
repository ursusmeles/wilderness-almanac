import { cloneTemplate } from './templates.js';
import { revealUI } from './motion.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const MOBILE = '(max-width: 760px), (max-width: 1024px) and (max-height: 500px)';

function setSize(node, property, value) {
  if (node.style.getPropertyValue(property) !== value) node.style.setProperty(property, value);
}
function setPercent(handle, percent) {
  const value = String(Math.round(percent));
  if (handle.getAttribute('aria-valuenow') !== value) handle.setAttribute('aria-valuenow', value);
}

// Own layout and noncritical preferences; campaign selection/content stay with the session.
export function createPanels(root, preferences, onChange) {
  const listeners = new AbortController();
  const listen = (target, type, handler) =>
    target.addEventListener(type, handler, { signal: listeners.signal });
  const map = document.createElement('section');
  map.className = 'hp-map-panel';
  map.setAttribute('aria-label', 'Map');
  map.append(...[...root.children].filter((child) => child.tagName !== 'DIALOG'));
  root.prepend(map);
  const side = document.createElement('aside');
  side.className = 'hp-side-panels';
  side.setAttribute('aria-label', 'Campaign tools');
  root.append(side);
  const mobile = matchMedia(MOBILE);
  const campaignLayouts = new Map(Object.entries(preferences.campaignPanels ?? {}));
  let campaignId, mapSplit, drag, measurementFrame;
  const mobileCollapsed = { inspector: true, party: false };
  let folded = false,
    partyMode = false,
    multiEdit = false;
  const panels = {};
  let selectedName = '';
  const title = (id) => (id === 'party' ? 'Party panel' : multiEdit ? 'Edit mode' : 'Hex Explorer');
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.id = 'hp-hex-edit';
  edit.textContent = 'Edit mode';
  const desktopPreferences = () => ({
    sidePanelsFolded: folded,
    ...(mapSplit !== undefined ? { mapSplit } : {}),
  });
  for (const id of ['inspector', 'party']) {
    const panel = cloneTemplate('tool-panel-template').firstElementChild;
    panel.classList.add(`hp-${id}-panel`);
    panel.dataset.panel = id;
    const heading = panel.querySelector('h2');
    heading.id = `hp-${id}-title`;
    panel.querySelector('.hp-panel-body').id = `hp-${id}-body`;
    const disclosure = panel.querySelector('[data-collapse]');
    disclosure.setAttribute('aria-controls', `hp-${id}-body`);
    listen(disclosure, 'click', () => setMobileOpen(id, mobileCollapsed[id]));
    if (id === 'inspector') {
      listen(panel.querySelector('.hp-panel-bar'), 'click', (event) => {
        if (mobile.matches && !event.target.closest('button')) disclosure.click();
      });
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'icon-button hp-panel-button';
      close.id = 'hp-close-edit';
      close.setAttribute('aria-label', 'Close edit mode');
      close.append(disclosure.querySelector('svg').cloneNode(true));
      close.querySelector('use').setAttribute('href', '/icons/pixelarticons.svg#close');
      disclosure.after(edit, close);
    }
    panels[id] = panel;
    side.append(panel);
  }
  const partyHeader = panels.party.querySelector('.hp-panel-bar');
  partyHeader.insertBefore(
    cloneTemplate('party-panel-name-template'),
    partyHeader.querySelector('[data-collapse]'),
  );
  const mapHandle = document.createElement('div');
  mapHandle.className = 'hp-map-resize';
  mapHandle.tabIndex = 0;
  mapHandle.setAttribute('role', 'separator');
  mapHandle.setAttribute('aria-orientation', 'vertical');
  mapHandle.setAttribute('aria-label', 'Resize map and side panels');
  mapHandle.setAttribute('aria-controls', 'hp-inspector-body hp-party-body');
  map.append(mapHandle);
  function widthBounds() {
    const style = getComputedStyle(root);
    const width = root.clientWidth;
    const available = Math.max(1, width - parseFloat(style.columnGap));
    const unit = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return {
      width,
      unit,
      available,
      mapMin: Math.min(24 * unit, available / 2),
      sideMin: Math.min(18.75 * unit, available / 2),
    };
  }
  function resizeMap(width, bounds = widthBounds()) {
    const wasFolded = folded;
    if (width > bounds.available - bounds.sideMin + 48) folded = true;
    else {
      folded = false;
      mapSplit = clamp(width, bounds.mapMin, bounds.available - bounds.sideMin) / bounds.available;
    }
    if (folded !== wasFolded) render();
    else applySizes(bounds);
  }
  function toggleMap() {
    folded = !folded;
    if (!folded) {
      mapSplit = undefined;
    }
    render();
    onChange();
  }
  bindDivider(mapHandle);
  listen(mapHandle, 'dblclick', toggleMap);
  listen(mapHandle, 'keydown', (event) => {
    const bounds = widthBounds(),
      width = map.getBoundingClientRect().width;
    const step = event.shiftKey ? 40 : 10;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleMap();
    } else if (
      event.key === 'End' ||
      (event.key === 'ArrowRight' && !folded && width >= bounds.available - bounds.sideMin - 1)
    ) {
      event.preventDefault();
      folded = true;
      render();
      onChange();
    } else if (event.key === 'ArrowLeft' && folded) {
      event.preventDefault();
      folded = false;
      mapSplit = (bounds.available - bounds.sideMin) / bounds.available;
      render();
      onChange();
    } else {
      const next = { ArrowLeft: width - step, ArrowRight: width + step, Home: bounds.mapMin }[
        event.key
      ];
      if (next !== undefined) {
        event.preventDefault();
        resizeMap(next, bounds);
        onChange();
      }
    }
  });
  function setMobileOpen(id, open) {
    mobileCollapsed[id] = !open;
    render();
    onChange();
    (open ? panels[id] : map).scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function bindDivider(handle) {
    const ownsDrag = (event) => drag?.handle === handle && drag.pointerId === event.pointerId;
    listen(handle, 'pointerdown', (event) => {
      if (drag || event.button !== 0 || mobile.matches) return;
      event.preventDefault();
      handle.blur();
      drag = {
        handle,
        pointerId: event.pointerId,
        start: event.clientX,
        size: map.getBoundingClientRect().width,
        moved: false,
      };
      handle.setPointerCapture(event.pointerId);
    });
    listen(handle, 'pointermove', (event) => {
      if (!ownsDrag(event)) return;
      const delta = event.clientX - drag.start;
      if (!drag.moved && Math.abs(delta) < 3) return;
      drag.moved = true;
      drag.pending = drag.size + delta;
      scheduleMeasure();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      listen(handle, type, (event) => {
        if (ownsDrag(event)) finishResize();
      });
  }
  function finishResize(save = true) {
    if (!drag) return;
    const { handle, pointerId, moved } = drag;
    if (drag.pending !== undefined && save && !mobile.matches) {
      cancelAnimationFrame(measurementFrame);
      measureMap();
    }
    drag = undefined;
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
    if (moved && save && !mobile.matches) onChange();
  }
  function applySizes(columns = mobile.matches ? null : widthBounds()) {
    let tracks = '',
      mapPercent = 60;
    if (columns && folded) {
      tracks = 'minmax(0, 1fr) var(--panel-rail-size)';
      mapPercent = 100;
    } else if (columns?.width) {
      const { available, unit, mapMin, sideMin } = columns;
      const width = clamp(
        mapSplit === undefined
          ? Math.max(innerWidth * 0.6, available - 35 * unit)
          : mapSplit * available,
        mapMin,
        available - sideMin,
      );
      tracks = `${width}px minmax(0, 1fr)`;
      mapPercent = (width / available) * 100;
    }
    setSize(root, '--workspace-columns', tracks);
    setPercent(mapHandle, mapPercent);
  }
  function render({ entering = false, changeInspector = false } = {}) {
    const id = partyMode ? 'party' : 'inspector';
    const panel = panels[id];
    const body = panel.querySelector('.hp-panel-body');
    const wasHidden = panel.hidden || body.hidden;
    const rail = !mobile.matches && folded;
    const closed = mobile.matches && mobileCollapsed[id];
    root.dataset.inspectorMode = partyMode ? 'party' : 'hex';
    root.dataset.panelRails = String(Number(rail));
    panels.party.hidden = !partyMode;
    panels.inspector.hidden = partyMode;
    panel.classList.toggle('is-side-collapsed', rail);
    panel.classList.toggle('is-collapsed', closed);
    body.hidden = closed || rail;
    const heading = panel.querySelector('h2');
    heading.textContent = !partyMode && !multiEdit && selectedName ? selectedName : title(id);
    panel.setAttribute('aria-label', title(id));
    if (partyMode) heading.classList.toggle('sr-only', !rail);
    const disclosure = panel.querySelector('[data-collapse]');
    disclosure.hidden = !mobile.matches;
    disclosure.setAttribute('aria-expanded', String(!closed));
    disclosure.setAttribute('aria-label', `${closed ? 'Open' : 'Collapse'} ${title(id)}`);
    disclosure.dataset.tooltip = closed ? 'Open panel' : 'Collapse panel';
    disclosure
      .querySelector('use')
      .setAttribute('href', `/icons/pixelarticons.svg#${closed ? 'expand' : 'collapse'}`);
    edit.hidden = !selectedName || multiEdit || rail;
    panels.inspector.querySelector('#hp-close-edit').hidden = !multiEdit || rail;
    if (changeInspector || entering) body.scrollTop = 0;
    mapHandle.hidden = mobile.matches;
    mapHandle.setAttribute('aria-valuemin', '0');
    mapHandle.setAttribute('aria-valuemax', '100');
    mapHandle.setAttribute(
      'aria-valuetext',
      folded
        ? 'Side panels folded; activate to restore default layout'
        : 'Side panels open; activate to fold',
    );
    applySizes();
    if (
      campaignId &&
      !entering &&
      !drag &&
      !body.hidden &&
      (wasHidden || changeInspector) &&
      !root.classList.contains('hp-map-expanded')
    )
      revealUI(body);
  }
  function measureMap() {
    measurementFrame = undefined;
    if (drag?.pending === undefined || mobile.matches) applySizes();
    else {
      const width = drag.pending;
      drag.pending = undefined;
      resizeMap(width);
    }
  }
  function scheduleMeasure() {
    measurementFrame ??= requestAnimationFrame(measureMap);
  }
  const observer = new ResizeObserver(scheduleMeasure);
  observer.observe(root);
  listen(mobile, 'change', () => {
    finishResize();
    if (mobile.matches) mobileCollapsed.inspector = true;
    render();
    onChange();
  });
  const visible = (id) =>
    !root.hidden &&
    !root.classList.contains('hp-map-expanded') &&
    (mobile.matches ? !mobileCollapsed[id] : !folded);
  render();
  return {
    inspector: panels.inspector.querySelector('.hp-panel-body'),
    party: panels.party.querySelector('.hp-panel-body'),
    partyHeader: panels.party.querySelector('.hp-panel-bar'),
    openInspector() {
      if (mobile.matches) setMobileOpen('inspector', true);
    },
    openParty() {
      if (!mobile.matches) folded = false;
      mobileCollapsed.party = false;
      render();
      onChange();
    },
    openJournal() {
      if (partyMode || multiEdit) return;
      if (mobile.matches) mobileCollapsed.inspector = false;
      else folded = false;
      render();
      onChange();
      panels.inspector.querySelector('.hp-hex-journal')?.scrollIntoView({ block: 'nearest' });
    },
    setHexName(name) {
      selectedName = name;
      edit.hidden = !name || multiEdit || (!mobile.matches && folded);
      if (!multiEdit) panels.inspector.querySelector('h2').textContent = name || title('inspector');
    },
    setMultiEdit(enabled) {
      if (multiEdit !== Boolean(enabled)) {
        multiEdit = Boolean(enabled);
        render({ changeInspector: true });
      }
    },
    setInspectorMode(mode) {
      if (partyMode !== (mode === 'party')) {
        partyMode = mode === 'party';
        render();
      }
    },
    enterCampaign(id) {
      finishResize();
      if (campaignId) campaignLayouts.set(campaignId, desktopPreferences());
      campaignId = id;
      selectedName = '';
      const layout = campaignLayouts.get(id) ?? {};
      folded = layout.sidePanelsFolded ?? false;
      mapSplit = layout.mapSplit;
      mobileCollapsed.inspector = true;
      render({ entering: true });
    },
    inspectorVisible: () => !partyMode && visible('inspector'),
    journalVisible: () => !partyMode && !multiEdit && visible('inspector'),
    partyVisible: () => partyMode && visible('party'),
    preferences() {
      const layouts = new Map(campaignLayouts);
      if (campaignId) layouts.set(campaignId, desktopPreferences());
      return { campaignPanels: Object.fromEntries(layouts) };
    },
    dispose() {
      finishResize(false);
      listeners.abort();
      cancelAnimationFrame(measurementFrame);
      observer.disconnect();
      delete root.dataset.panelRails;
      root.style.removeProperty('--workspace-columns');
      mapHandle.remove();
      root.prepend(...map.children);
      map.remove();
      side.remove();
    },
  };
}
