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
  let campaignId, panelSplit, mapSplit, drag, measurementFrame;
  let journalFirst = preferences.journalFirst ?? false;
  let collapsed = { inspector: false, tracker: false };
  const mobileCollapsed = { inspector: true, tracker: true, party: false };
  let folded = false,
    partyMode = false,
    multiEdit = false,
    overviewHeight = 300;
  const order = () => (journalFirst ? ['tracker', 'inspector'] : ['inspector', 'tracker']);
  const panels = {};
  const handles = {};
  const title = (id) => ({ inspector: 'Inspector', tracker: 'Journal', party: 'Party panel' })[id];
  const desktopPreferences = () => ({
    ...(panelSplit !== undefined ? { panelSplit } : {}),
    ...(mapSplit !== undefined ? { mapSplit } : {}),
    panelsCollapsed: { ...collapsed },
    sidePanelsFolded: folded,
  });
  for (const id of ['inspector', 'tracker', 'party']) {
    const panel = cloneTemplate('tool-panel-template').firstElementChild;
    panel.classList.add(`hp-${id}-panel`);
    panel.dataset.panel = id;
    panel.setAttribute('aria-label', title(id));
    const heading = panel.querySelector('h2');
    heading.id = `hp-${id}-title`;
    heading.textContent = title(id);
    panel.querySelector('.hp-panel-body').id = `hp-${id}-body`;
    const handle = panel.querySelector('.hp-panel-resize');
    handles[id] = handle;
    const disclosure = panel.querySelector('[data-collapse]');
    disclosure.setAttribute('aria-controls', `hp-${id}-body`);
    listen(disclosure, 'click', () => {
      if (mobile.matches && !(id === 'tracker' && multiEdit))
        setMobileOpen(id, mobileCollapsed[id]);
    });
    if (id !== 'party')
      listen(panel.querySelector('.hp-panel-bar'), 'click', (event) => {
        if (mobile.matches && !event.target.closest('button')) disclosure.click();
      });
    handle.setAttribute('aria-controls', `hp-${id}-body`);
    handle.setAttribute('aria-label', `Resize ${title(id)}`);
    panels[id] = panel;
    side.append(panel);
    bindDivider(handle, panel, id);
    listen(handle, 'dblclick', () => {
      if (!mobile.matches) toggleTop();
    });
    listen(handle, 'keydown', (event) => {
      if (mobile.matches || (id === 'tracker' && multiEdit)) return;
      const bounds = splitBounds();
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleTop();
      } else if (bounds) {
        const height = panel.getBoundingClientRect().height,
          step = event.shiftKey ? 40 : 10;
        const next = {
          ArrowUp: height - step,
          ArrowDown: height + step,
          Home: bounds.min,
          End: bounds.max,
        }[event.key];
        if (next !== undefined) {
          event.preventDefault();
          resizeTop(next, bounds);
          onChange();
        }
      }
    });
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
  mapHandle.setAttribute('aria-controls', 'hp-inspector-body hp-tracker-body hp-party-body');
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
  function defaultSplit() {
    panelSplit = undefined;
    collapsed.inspector = collapsed.tracker = false;
  }
  function toggleMap() {
    folded = !folded;
    if (!folded) {
      mapSplit = undefined;
      defaultSplit();
    }
    render();
    onChange();
  }
  bindDivider(mapHandle, map, 'map');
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
  function splitBounds() {
    if (mobile.matches || partyMode || folded || multiEdit) return null;
    const top = order()[0],
      lower = order()[1];
    const min = panels[top].querySelector('.hp-panel-bar').getBoundingClientRect().height + 2;
    const bottom = panels[lower].querySelector('.hp-panel-bar').getBoundingClientRect().height + 2;
    const available = Math.max(
      min + bottom,
      side.clientHeight - parseFloat(getComputedStyle(side).rowGap),
    );
    return { id: top, lower, min, max: available - bottom, available };
  }
  function defaultTop(bounds) {
    const inspector = clamp(overviewHeight, bounds.min, bounds.max);
    return order()[0] === 'inspector' ? inspector : bounds.available - inspector;
  }
  function resizeTop(height, bounds = splitBounds()) {
    if (!bounds) return;
    const next = clamp(height, bounds.min, bounds.max);
    const topClosed = next <= bounds.min + 3;
    const lowerClosed = !topClosed && next >= bounds.max - 3;
    panelSplit = next / bounds.available;
    if (collapsed[bounds.id] !== topClosed || collapsed[bounds.lower] !== lowerClosed) {
      collapsed[bounds.id] = topClosed;
      collapsed[bounds.lower] = lowerClosed;
      render();
    } else applySizes(undefined, bounds);
  }
  function toggleTop() {
    const bounds = splitBounds();
    if (!bounds) return;
    const height = panels[bounds.id].getBoundingClientRect().height;
    if (collapsed[bounds.id] || height > defaultTop(bounds) + 3) defaultSplit();
    else {
      collapsed[bounds.id] = true;
      collapsed[bounds.lower] = false;
      panelSplit = undefined;
    }
    render();
    onChange();
  }
  function setMobileOpen(id, open) {
    mobileCollapsed[id] = !open;
    render();
    onChange();
    (open ? panels[id] : map).scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function bindDivider(handle, panel, id) {
    const axis = id === 'map' ? 'clientX' : 'clientY';
    const size = id === 'map' ? 'width' : 'height';
    const ownsDrag = (event) => drag?.handle === handle && drag.pointerId === event.pointerId;
    listen(handle, 'pointerdown', (event) => {
      if (drag || event.button !== 0 || mobile.matches || (id === 'tracker' && multiEdit)) return;
      event.preventDefault();
      handle.blur();
      drag = {
        id,
        handle,
        pointerId: event.pointerId,
        start: event[axis],
        size: panel.getBoundingClientRect()[size],
        moved: false,
      };
      handle.setPointerCapture(event.pointerId);
    });
    listen(handle, 'pointermove', (event) => {
      if (!ownsDrag(event)) return;
      const delta = event[axis] - drag.start;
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
      measureOverview();
    }
    drag = undefined;
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
    if (moved && save && !mobile.matches) onChange();
  }
  // Measure both axes before writing either one. A drag only needs to update
  // sizes and separator values unless it crosses a fold or collapse threshold.
  function applySizes(columns = mobile.matches ? null : widthBounds(), bounds = splitBounds()) {
    let tracks = '',
      mapPercent = 60;
    if (columns && folded) {
      const count = partyMode ? 1 : 2;
      tracks = `minmax(0, 1fr) calc(var(--panel-rail-size) * ${count} + var(--panel-margin) * ${count - 1})`;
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
    let rows = 'minmax(0, 1fr)';
    if (bounds) {
      const { id, lower, min, max, available } = bounds;
      const height =
        panelSplit === undefined ? defaultTop(bounds) : clamp(panelSplit * available, min, max);
      if (collapsed[id]) rows = 'max-content minmax(0, 1fr)';
      else if (collapsed[lower]) rows = 'minmax(0, 1fr) max-content';
      else rows = `${height}px minmax(0, 1fr)`;
      setPercent(
        handles[id],
        collapsed[id] ? 0 : collapsed[lower] ? 100 : (height / available) * 100,
      );
    } else if (columns && !partyMode && !folded && multiEdit) {
      rows = journalFirst ? 'max-content minmax(0, 1fr)' : 'minmax(0, 1fr) max-content';
    }
    setSize(root, '--workspace-columns', tracks);
    setSize(side, '--panel-rows', rows);
    setPercent(mapHandle, mapPercent);
  }
  function render({ entering = false, changeInspector = false } = {}) {
    const ids = partyMode ? ['party'] : order();
    const revealed = [];
    root.dataset.inspectorMode = partyMode ? 'party' : 'hex';
    root.dataset.panelRails = String(!mobile.matches && folded ? ids.length : 0);
    root.style.setProperty('--visible-panel-count', String(ids.length));
    side.style.setProperty(
      '--panel-columns',
      !mobile.matches && folded
        ? `repeat(${ids.length}, var(--panel-rail-size))`
        : 'minmax(0, 1fr)',
    );
    for (const id of ['inspector', 'tracker', 'party']) {
      const panel = panels[id],
        index = ids.indexOf(id);
      const body = panel.querySelector('.hp-panel-body');
      const wasHidden = panel.hidden || body.hidden;
      panel.hidden = index < 0;
      if (index < 0) continue;
      if (side.children[index] !== panel) side.insertBefore(panel, side.children[index]);
      const rail = !mobile.matches && folded;
      const closed = mobile.matches
        ? mobileCollapsed[id]
        : id !== 'party' && (collapsed[id] || (id === 'tracker' && multiEdit));
      panel.classList.toggle('is-side-collapsed', rail);
      panel.classList.toggle('is-collapsed', closed);
      panel.style.setProperty('--panel-column', rail ? String(index + 1) : '1');
      panel.style.setProperty('--panel-row', rail ? '1' : String(index + 1));
      body.hidden = closed || rail;
      if (!body.hidden && (wasHidden || (changeInspector && id === 'inspector')))
        revealed.push(body);
      const heading = panel.querySelector('h2');
      if (id === 'party') heading.classList.toggle('sr-only', !rail);
      const handle = handles[id];
      handle.hidden = mobile.matches || rail || partyMode || index !== 0 || multiEdit;
      handle.setAttribute('aria-disabled', String(id === 'tracker' && multiEdit));
      handle.tabIndex = id === 'tracker' && multiEdit ? -1 : 0;
      const disclosure = panel.querySelector('[data-collapse]');
      disclosure.hidden = !mobile.matches;
      disclosure.disabled = id === 'tracker' && multiEdit;
      disclosure.setAttribute('aria-expanded', String(!closed));
      disclosure.setAttribute('aria-label', `${closed ? 'Open' : 'Close'} ${title(id)}`);
      disclosure.dataset.tooltip = disclosure.disabled
        ? 'Turn off multiselect to open Journal'
        : `${closed ? 'Open' : 'Close'} panel`;
      disclosure
        .querySelector('use')
        .setAttribute('href', `/icons/pixelarticons.svg#${closed ? 'expand' : 'collapse'}`);
      handle.setAttribute('aria-valuemin', '0');
      handle.setAttribute('aria-valuemax', '100');
      handle.setAttribute(
        'aria-valuetext',
        closed ? 'Collapsed; activate to open' : 'Open; drag to resize',
      );
    }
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
    // Reveal only content, after committing the final tracks. Leave continuous
    // divider movements and the campaign's own entrance alone.
    if (campaignId && !entering && !drag && !root.classList.contains('hp-map-expanded'))
      for (const body of revealed) revealUI(body);
  }
  function measureOverview() {
    measurementFrame = undefined;
    const overview = panels.inspector.querySelector('.hp-inspector-overview');
    if (overview?.offsetHeight)
      overviewHeight =
        overview.offsetHeight + panels.inspector.querySelector('.hp-panel-bar').offsetHeight + 2;
    const pending = drag?.pending;
    if (pending === undefined || mobile.matches) applySizes();
    else {
      drag.pending = undefined;
      if (drag.id === 'map') resizeMap(pending);
      else resizeTop(pending);
    }
  }
  function scheduleMeasure() {
    measurementFrame ??= requestAnimationFrame(measureOverview);
  }
  const observer = new ResizeObserver(scheduleMeasure);
  observer.observe(root);
  observer.observe(side);
  const contentObserver = new MutationObserver(() => {
    const overview = panels.inspector.querySelector('.hp-inspector-overview');
    if (overview) {
      observer.observe(overview);
      contentObserver.disconnect();
    }
  });
  contentObserver.observe(panels.inspector.querySelector('.hp-panel-body'), {
    childList: true,
    subtree: true,
  });
  listen(mobile, 'change', () => {
    finishResize();
    if (mobile.matches) mobileCollapsed.inspector = mobileCollapsed.tracker = true;
    render();
    onChange();
  });
  const visible = (id) =>
    !root.hidden &&
    !root.classList.contains('hp-map-expanded') &&
    (mobile.matches ? !mobileCollapsed[id] : !folded && (id === 'party' || !collapsed[id]));
  render();
  return {
    inspector: panels.inspector.querySelector('.hp-panel-body'),
    tracker: panels.tracker.querySelector('.hp-panel-body'),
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
      if (mobile.matches) mobileCollapsed.tracker = false;
      else {
        folded = false;
        if (collapsed.tracker) defaultSplit();
      }
      render();
      panels.tracker.querySelector('.hp-panel-body').scrollTop = 0;
      if (mobile.matches) panels.tracker.scrollIntoView({ block: 'start' });
      onChange();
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
    journalFirst: () => journalFirst,
    setJournalFirst(value) {
      if (journalFirst === value) return;
      journalFirst = value;
      defaultSplit();
      render();
    },
    enterCampaign(id, options = {}) {
      finishResize();
      if (campaignId) campaignLayouts.set(campaignId, desktopPreferences());
      campaignId = id;
      journalFirst = options.journalFirst ?? journalFirst;
      const layout = campaignLayouts.get(id) ?? {};
      collapsed = { ...(layout.panelsCollapsed ?? { inspector: false, tracker: false }) };
      if (collapsed.inspector && collapsed.tracker) collapsed[order()[1]] = false;
      folded =
        layout.sidePanelsFolded ?? Object.values(layout.panelsHorizontal ?? {}).some(Boolean);
      panelSplit = layout.panelSplit;
      mapSplit = layout.mapSplit;
      mobileCollapsed.inspector = mobileCollapsed.tracker = true;
      render({ entering: true });
    },
    inspectorVisible: () => !partyMode && visible('inspector'),
    journalVisible: () => !partyMode && !multiEdit && visible('tracker'),
    partyVisible: () => partyMode && visible('party'),
    preferences() {
      const layouts = new Map(campaignLayouts);
      if (campaignId) layouts.set(campaignId, desktopPreferences());
      return { journalFirst, campaignPanels: Object.fromEntries(layouts) };
    },
    dispose() {
      finishResize(false);
      listeners.abort();
      cancelAnimationFrame(measurementFrame);
      observer.disconnect();
      contentObserver.disconnect();
      delete root.dataset.panelRails;
      root.style.removeProperty('--workspace-columns');
      mapHandle.remove();
      root.prepend(...map.children);
      map.remove();
      side.remove();
    },
  };
}
