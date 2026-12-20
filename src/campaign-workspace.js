import { createMapSearch } from './ui/map-search.js';
import { revealUI } from './ui/motion.js';
import { prepareMap } from './generation/presentation.js';
import { createMapConsole } from './ui/map-console.js';
import { createFogViewer } from './application/fog-view.js';
import { createCampaignSession } from './application/campaign-session.js';
import { visibleDiscoveries } from './application/exploration-records.js';
import { timeOfDay, nextTimeOfDay } from './application/time-of-day.js';
import { createHexInspector } from './ui/hex-inspector.js';
import { createPartyInspector } from './ui/party-inspector.js';
import { createPartyJournal } from './ui/party-journal.js';
import { createJournalReveal } from './ui/journal-reveal.js';
import { createExploration } from './ui/exploration.js';
import { createHexJournal } from './ui/hex-journal.js';
import { createBatchInspector } from './ui/batch-inspector.js';
import { createMapAction } from './ui/map-action.js';
import { loadThumbnails, saveThumbnails } from './ui/thumbnail-cache.js';
import { CAMPAIGN_HEXES_WIDE, PARTY_HEXES_WIDE } from './map-framing.js';
import { createWorkspaceControls } from './ui/workspace-controls.js';
import { createMapSelection, PARTY_SELECTION } from './ui/map-selection.js';
import { hexAddress } from './generation/hex.js';
import { observeDeferredMapWork } from './ui/deferred-map-work.js';
import { prepareCampaignEntry } from './ui/prepare-campaign-entry.js';
import { describeHex, shortCoordinates } from './ui/map-link.js';
import { campaignIconCandidates } from './application/campaign-records.js';

function hexCount(count, qualifier = '') {
  return `${count} ${qualifier}${count === 1 ? 'hex' : 'hexes'}`;
}

// One workspace per page. Campaign state and all map tools stay behind entry.
export function createCampaignWorkspace({
  root,
  element,
  panels,
  listen,
  persistCampaign,
  persistPreferences,
  paletteLibrary,
  initialColors,
  campaignMenu,
  campaignHistory,
  campaignSettings,
  settings,
  uiTheme,
  applyWorkspaceTheme,
}) {
  let movement;
  let campaignTimeIncrement;
  let hexJournal;
  const mapAction = createMapAction(root, (text) => {
    element('announcement').textContent = text;
  });
  let layout;
  let mapScope;
  let displayView;
  let presentedStyle;
  const fogViewer = createFogViewer();
  let inspector;
  let batchInspector;
  let partyInspector;
  let partyJournal;
  const activeInspector = () =>
    session.snapshot()?.partySelected
      ? partyInspector
      : session.snapshot()?.multiEdit
        ? batchInspector
        : inspector;
  let cellsByKey = new Map();
  let renderer;
  let mapView;
  let disposed = false;
  let iconCacheRevision = 0;
  const deferredMapWork = observeDeferredMapWork(root, element('scene'), () => {
    syncParty();
    refreshPanels();
  });
  const session = createCampaignSession({ persist: persistCampaign });
  const journalReveal = createJournalReveal(root, {
    onCommand: (command) => handleAction(session.addJournal(command)),
    onReroll: (id) => handleAction(session.regenerateJournal(id)),
  });
  const selection = element('selection');
  const preset = element('preset');
  const message = element('message');
  const mapConsole = createMapConsole({
    write(text, kind) {
      message.textContent = kind === 'summary' ? text.replace(' · ', '\n· ') : text;
      message.title = text;
      message.dataset.kind = kind;
      const notice = element('mobile-notice');
      notice.textContent = text;
      notice.dataset.kind = kind;
      notice.hidden = !['action', 'error'].includes(kind) || !text;
    },
    announce(text) {
      element('announcement').textContent = text;
    },
  });
  const workspaceControls = createWorkspaceControls(root, {
    getState: session.snapshot,
    getRenderer: () => renderer,
    getLayout: () => displayView.layout,
    isBusy: () => root.hasAttribute('data-loading') || mapAction.isBusy(),
    onPartyMove: (key) => handleAction(session.moveParty(key)),
    notify: (text) => mapConsole.notify(text),

    refreshPreview: refreshPanels,
  });
  const mapSelection = createMapSelection(root, {
    session,
    getRenderer: () => renderer,
    getInspectors: () => ({ hex: inspector, batch: batchInspector, party: partyInspector }),
    isBusy: () => root.hasAttribute('data-loading') || mapAction.isBusy(),
    isMobile: workspaceControls.isMobile,
    syncSelection,
    onPartySelected() {
      panels.openParty();
      partyJournal?.reveal();
    },
    updateInspector,
    onAction: handleAction,
    onHover: (key) => mapConsole.hover(shortCoordinates(cellsByKey.get(key))),
    notify: (text) => mapConsole.notify(text),
  });

  const mapSearch = createMapSearch({
    element,
    listen,
    read: () => ({
      campaign: session.snapshot().campaign,
      visibleLayout: displayView.layout,
      timeIncrement: campaignTimeIncrement,
    }),
    onParty: mapSelection.findParty,
    onHex: (key) => mapSelection.selectHex(key, { navigate: true }),
  });
  listen(element('mobile-done'), 'click', toggleMultiEdit);
  listen(element('mobile-edit'), 'click', () => {
    workspaceControls.setExpanded(false);
    panels.openInspector();
  });

  function refreshPanels() {
    // A panel can close after its RAF has handed off a job to the idle queue.
    if (!panels.inspectorVisible()) deferredMapWork.cancel('hex-inspector');
    if (!panels.partyVisible()) deferredMapWork.cancel('party-inspector');
    inspector?.refreshPreview();
    partyInspector?.refreshPreview();
    hexJournal?.reveal();
    partyJournal?.reveal();
  }

  async function enter(
    campaign,
    { view, baseWorld, preview, defaultMovement, defaultTimeIncrement },
  ) {
    const local = campaignSettings[campaign.id] ?? {};
    movement = local.motion ?? defaultMovement;
    campaignTimeIncrement = local.timeIncrement ?? defaultTimeIncrement;
    const prepared = await prepareCampaignEntry(campaign, () => view, {
      baseWorld,
      preview,
      active: () => !disposed,
    });
    if (!prepared) return false;

    mapView = await view;
    if (disposed) return false;
    session.openPrepared(campaign, prepared);
    presentCampaign(prepared.layout);
    return true;
  }

  function suspend() {
    mapSearch.close();
    journalReveal.close();
    exploration.suspend();
    deferredMapWork.clear();
    partyButtonSource = undefined;
    iconCacheRevision++;
    renderer?.suspend();
  }

  function presentCampaign(preparedLayout) {
    const { campaign, world } = session.snapshot();
    mapScope = {};
    inspector.reset();
    batchInspector.reset();
    root.hidden = false;
    if (!renderer)
      renderer = mapView.createCampaignMapRenderer(element('scene'), {
        motion: movement,
        touchMultiSelect: true,
        onMapFrame: exploration.render,
        onPartyMove: mapSelection.moveParty,
        onPartySelect: mapSelection.selectParty,
        onSelect: mapSelection.selectHex,
        onDeselect: mapSelection.deselect,
        onHover(key) {
          mapConsole.hover(shortCoordinates(cellsByKey.get(key)));
        },
      });
    if (!renderer)
      throw new Error('This map needs WebGL support. Try again or use another browser.');
    renderer.resume(movement);
    updatePaletteOptions();
    syncTimeOfDay();
    applyPalette();
    // Suspend drops the old cells. Measure the newly installed layout before
    // party focus, including when reopening the same campaign after a resize.
    renderWorld({ resetView: true, preparedLayout });
    renderer?.focus(campaign.partyToken.key, {
      hexesWide: workspaceControls.isMobile() ? PARTY_HEXES_WIDE : CAMPAIGN_HEXES_WIDE,
    });
    root.querySelector('.hp-title').textContent = campaign.name;
    document.title = `${campaign.name} · Wilderness Almanac`;
    root.dataset.mapName = world.name;
    root.dataset.seed = campaign.seed;
    root.dataset.hexCount = String(world.cells.length);
    const regions = world.regions.length;
    mapConsole.reset(
      `${hexCount(world.cells.length)} · ${regions} ${regions === 1 ? 'region' : 'regions'}`,
    );
    scheduleCampaignIcons();
  }

  function scheduleCampaignIcons() {
    const revision = ++iconCacheRevision;
    deferredMapWork.cancel('gallery-tile');
    deferredMapWork.cancel('gallery-alternate');
    void deferredMapWork.enqueue('gallery-start', () => {
      void cacheCampaignIcons(revision);
    });
  }

  async function cacheCampaignIcons(revision) {
    const { campaign, world } = session.snapshot();
    const tiles = layout;
    const current = () => !disposed && revision === iconCacheRevision;
    try {
      const previous = await loadThumbnails(campaign);
      const cached = new Map(previous.map((entry) => [entry.key, entry]));
      const keys = [
        ...new Set([...campaignIconCandidates(world).map((cell) => cell.key), campaign.iconKey]),
      ];
      const images = new Map();
      const entries = () => keys.map((key) => images.get(key)).filter(Boolean);
      // Publish the chosen tile first; a cancelled gallery job still leaves a cover.
      for (const key of new Set([campaign.iconKey, ...keys])) {
        if (!current()) return;
        let entry = cached.get(key);
        if (!entry) {
          const kind = key === campaign.iconKey ? 'gallery-tile' : 'gallery-alternate';
          const image = await deferredMapWork.enqueue(kind, (signal) => {
            if (!current()) return '';
            return mapView.tilePreview(
              tiles?.find((tile) => tile.key === key),
              campaign.colors,
              { artStyle: campaign.artStyle, signal },
            );
          });
          if (!current()) return;
          if (image) entry = { key, image };
        }
        if (!entry && key === campaign.iconKey) return;
        if (entry) images.set(key, entry);
        if (key === campaign.iconKey && !cached.has(key)) {
          await saveThumbnails(campaign, entries());
          if (current()) campaignMenu.refreshThumbnail(campaign);
        }
      }
      const gallery = entries();
      if (!current()) return;
      if (
        gallery.length !== previous.length ||
        gallery.some((entry, index) => entry !== previous[index])
      )
        await saveThumbnails(campaign, gallery);
      if (current()) campaignMenu.refreshThumbnail(campaign);
    } catch {
      /* Optional thumbnails never interfere with the current campaign. */
    }
  }

  function handleAction(result) {
    if (!result.ok) {
      if (result.error) {
        activeInspector().error(result.error);
        mapConsole.error(result.error);
      }
      return false;
    }
    if (result.scope === 'journal') {
      syncJournals(session.snapshot());
      updateInspector();
      // Let the Journal restore its input or row focus before the dialog saves its invoker.
      if (result.journalEntry)
        queueMicrotask(() => journalReveal.show(result.journalEntry, movement));
    } else if (result.scope === 'appearance') {
      syncTimeOfDay();
      applyPalette();
      refreshPresentation();
      syncSelection();
      updateInspector();
    } else if (result.scope === 'lighting') syncTimeOfDay();
    else if (result.scope === 'world') renderWorld();
    else {
      if (result.scope === 'palette') applyPalette();
      refreshPresentation();
      syncSelection();
      updateInspector();
    }
    syncParty();
    if (['world', 'palette', 'icon', 'appearance'].includes(result.scope)) scheduleCampaignIcons();
    if (result.notification) mapConsole.notify(result.notification);
    return true;
  }

  function refreshPresentation({ resetView = false } = {}) {
    const { world, campaign, visibility } = session.snapshot();
    workspaceControls.syncFog(Boolean(campaign.fogOfWar));
    const view = fogViewer(world, layout, visibility);
    const artStyle = campaign.artStyle ?? 'low-poly';
    if (view === displayView && artStyle === presentedStyle) return;
    displayView = view;
    presentedStyle = artStyle;
    cellsByKey = new Map(displayView.world.cells.map((cell) => [cell.key, cell]));
    const partyOption = document.createElement('option');
    partyOption.value = PARTY_SELECTION;
    partyOption.textContent = campaign.partyToken.name ?? 'Adventurers';
    selection.replaceChildren(
      partyOption,
      ...displayView.layout.map((cell) => {
        const option = document.createElement('option');
        option.value = cell.key;
        option.textContent = describeHex(cell);
        if (cell.fogState !== 'undiscovered') {
          option.dataset.elevation = String(cell.elevation);
          option.dataset.terrain = cell.terrain;
          option.dataset.settlement = cell.pointOfLight?.type ?? '';
          option.dataset.poi =
            cell.pointsOfInterest.map((poi) => poi.kind).join(',') || cell.crossing?.kind || '';
        }
        return option;
      }),
    );
    renderer?.setMap(displayView.layout, {
      source: layout,
      scope: mapScope,
      initialKey: campaign.partyToken.key,
      resetView,
      preserveFraming: !resetView,
      artStyle,
    });
    renderer?.select(session.snapshot().selected, { notify: false });
    syncParty();
  }

  function renderWorld({ resetView = false, preparedLayout } = {}) {
    const { world, dressing, campaign } = session.snapshot();
    campaignMenu.rememberWorld(campaign, world);
    layout = preparedLayout ?? prepareMap(world, dressing, { deferRiverSurfaces: true });
    refreshPresentation({ resetView });
    syncSelection();
    root.dataset.variant = String(campaign.variant);
    updateInspector();
  }

  function updatePaletteOptions() {
    preset.replaceChildren(
      ...paletteLibrary.all().map((palette) => {
        const option = document.createElement('option');
        option.value = palette.id;
        option.textContent = palette.name;
        return option;
      }),
    );
    const custom = document.createElement('option');
    custom.value = 'custom';
    custom.hidden = true;
    custom.textContent = 'Current campaign colours';
    preset.append(custom);
  }

  function applyPalette() {
    const colors = session.snapshot()?.campaign.colors ?? initialColors;
    renderer?.setPalette(colors);
    syncParty();
    applyWorkspaceTheme();
    selectPalette(colors);
  }

  function syncParty() {
    const campaign = session.snapshot()?.campaign;
    if (campaign?.partyToken) {
      renderer?.setParty(campaign.partyToken, campaign.colors);
      const option = selection.querySelector(`option[value="${PARTY_SELECTION}"]`);
      if (option) option.textContent = campaign.partyToken.name ?? 'Adventurers';
      syncPartyButton();
    }
  }

  let partyButtonSource;
  function syncPartyButton() {
    const { campaign } = session.snapshot();
    const { partyToken, colors, artStyle } = campaign;
    const color = partyToken.color ?? mapView.partyColor(colors);
    const image = element('find-party-preview');
    const button = element('find-party');
    const src = deferredMapWork.preview(
      'party-button',
      [partyToken.style, color, colors.join(','), artStyle],
      (signal) =>
        mapView.partyPreview(partyToken, colors, color, artStyle, {
          signal,
          size: Math.ceil(parseFloat(getComputedStyle(image).width)) || image.width,
        }),
      syncPartyButton,
    );
    if (src === partyButtonSource && (src || image.hidden)) return;
    partyButtonSource = src;
    const fallback = button.querySelector('svg');
    const moveImage = element('move-map').querySelector('img');
    image.hidden = true;
    moveImage.hidden = true;
    fallback.removeAttribute('hidden');
    if (!src) return;
    image.src = src;
    moveImage.src = src;
    image.decode().then(
      () => {
        if (partyButtonSource !== src || disposed || root.hidden) return;
        image.hidden = false;
        moveImage.hidden = false;
        fallback.setAttribute('hidden', '');
        revealUI(image);
      },
      () => {
        if (partyButtonSource === src) partyButtonSource = undefined;
      },
    );
  }

  function paletteId(colors, name) {
    const matches = paletteLibrary
      .all()
      .filter((palette) =>
        palette.colors.every((color, index) => color.toLowerCase() === colors[index].toLowerCase()),
      );
    return (matches.find((palette) => palette.name === name) ?? matches[0])?.id ?? 'custom';
  }
  function selectPalette(colors) {
    preset.value = paletteId(colors, session.snapshot()?.campaign.paletteName);
  }

  function syncTimeOfDay() {
    const value = timeOfDay(session.snapshot()?.campaign.timeOfDay);
    const label = value[0].toUpperCase() + value.slice(1);
    const next = nextTimeOfDay(value);
    element('time-of-day-label').textContent = `Time: ${label}`;
    element('time-of-day').dataset.tooltip =
      `Change time to ${next[0].toUpperCase() + next.slice(1)}`;
    element('time-of-day')
      .querySelector('use')
      .setAttribute(
        'href',
        `/icons/pixelarticons.svg#${value === 'dawn' || value === 'day' ? 'sun' : 'moon'}`,
      );
    renderer?.setTimeOfDay(value);
    root.dataset.timeOfDay = value;
    applyWorkspaceTheme();
  }
  listen(element('time-of-day'), 'click', () => {
    handleAction(session.setTimeOfDay(nextTimeOfDay(session.snapshot().campaign.timeOfDay)));
  });
  listen(element('fog'), 'click', () => {
    if (mapAction.isBusy()) return;
    const enabled = !session.snapshot().campaign.fogOfWar;
    const change = () => {
      inspector.reset();
      batchInspector.reset();
      return handleAction(session.fogOfWar(enabled));
    };
    if (activeInspector().beforeLeave(change)) change();
  });
  function syncSelection() {
    const state = session.snapshot();
    if (!state) return;
    const activeHex = !state.partySelected && !state.multiEdit && Boolean(state.selected);
    const empty = !state.partySelected && !state.multiEdit && !state.selected;
    renderer?.setSelection(state.partySelected ? [] : state.multiEdit ? state.selectedKeys : null);
    renderer?.setPartySelected(state.partySelected);
    root.dataset.multiEdit = String(state.multiEdit);
    element('mobile-batch').hidden = !state.multiEdit;
    element('go-to').disabled = state.multiEdit;
    if (state.multiEdit)
      element('mobile-count').textContent = state.selectedKeys.length + ' selected';
    root.dataset.selectionCount = String(
      state.multiEdit ? state.selectedKeys.length : Number(activeHex),
    );
    root.dataset.selected = state.partySelected ? '' : (state.selected ?? '');
    if (empty && !emptyOption.isConnected) selection.append(emptyOption);
    else if (!empty) emptyOption.remove();
    selection.value = state.partySelected ? PARTY_SELECTION : (state.selected ?? '');
    selection.setAttribute(
      'aria-label',
      state.multiEdit ? 'Add or remove a hex' : 'Select hex or party',
    );
    workspaceControls.syncPartyKeys();
    singleInspectorHost.hidden = !activeHex;
    emptyInspector.hidden = !empty;
    batchInspectorHost.hidden = state.partySelected || !state.multiEdit;
    partyInspectorHost.hidden = !state.partySelected;
    panels.setMultiEdit(state.multiEdit);
    panels.setInspectorMode(state.partySelected ? 'party' : 'hex');
    syncJournals(state);
  }
  function syncJournals(state) {
    const view = {
      ...state,
      movement,
      timeIncrement: campaignTimeIncrement,
      visibleWorld: displayView.world,
      visibleLayout: displayView.layout,
    };
    exploration.update(view);
    partyJournal?.update(view);
    hexJournal.update(view);
  }
  function toggleMultiEdit() {
    const change = () => {
      session.setMultiEdit(!session.snapshot().multiEdit);
      inspector.reset();
      batchInspector.reset();
      syncSelection();
      updateInspector();
      mapConsole.notify(session.snapshot().multiEdit ? 'Multiselect on' : 'Multiselect off');
      const focus = root.querySelector(
        session.snapshot().multiEdit ? '#hp-batch-count' : '#hp-hex-edit',
      );
      if (panels.inspectorVisible()) focus?.focus({ preventScroll: true });
    };
    if (!mapAction.isBusy() && activeInspector().beforeLeave(change)) change();
  }
  listen(element('back-menu'), 'click', () => {
    if (!mapAction.isBusy()) campaignHistory.back();
  });
  listen(element('download-unsaved'), 'click', () =>
    campaignMenu.download(session.snapshot().campaign),
  );
  listen(preset, 'change', () => {
    const palette = paletteLibrary.get(preset.value);
    if (palette) handleAction(session.palette(palette.colors, palette.name));
  });

  function updateInspector() {
    const state = session.snapshot();
    if (!state) return;
    deferredMapWork.cancel('hex-inspector');
    deferredMapWork.cancel('party-inspector');
    const { dressing, selected, campaign, canUndo } = state;
    if (state.partySelected) {
      partyInspector?.update({ ...state, visibleWorld: displayView.world });
      return;
    }
    if (state.multiEdit) {
      const keys = new Set(state.selectedKeys);
      batchInspector?.update({
        cells: displayView.world.cells.filter((cell) => keys.has(cell.key)),
        fogOfWar: Boolean(campaign.fogOfWar),
        edits: campaign.hexEdits?.cells,
        dressing: displayView.layout,
        join: campaign.fogOfWar ? null : state.join,
        canUndo,
        undoLabel: state.undoLabel,
        undoReason: state.undoReason,
      });
      return;
    }
    const colors = campaign.colors;
    const cell = cellsByKey.get(selected);
    if (!cell || !dressing || !layout) return;
    const edit = campaign.hexEdits?.cells[selected];
    const tile = displayView.layout.find((entry) => entry.key === selected);
    inspector?.update({
      world: displayView.world,
      cell,
      dressed: tile,
      tile,
      fogOfWar: Boolean(campaign.fogOfWar),
      colors,
      artStyle: campaign.artStyle ?? 'low-poly',
      visited: edit?.visited ?? false,
      cropStyle: edit?.cropStyle,
      locked: Boolean(edit?.lock),
      canUndo,
      undoLabel: state.undoLabel,
      undoReason: state.undoReason,
      isIcon: campaign.iconKey === selected,
    });
  }

  const singleInspectorHost = document.createElement('div');
  const emptyOption = new Option('Select hex or party', '');
  emptyOption.hidden = true;
  emptyOption.disabled = true;
  const emptyInspector = document.createElement('p');
  emptyInspector.className = 'hp-hex-hint hp-inspector-empty';
  emptyInspector.textContent = 'Select a hex to inspect it.';
  const batchInspectorHost = document.createElement('div');
  const partyInspectorHost = document.createElement('div');
  const partyJournalHost = document.createElement('div');
  partyInspectorHost.className = 'hp-party-metadata';
  partyJournalHost.className = 'hp-party-journal';
  panels.party.append(partyInspectorHost, partyJournalHost);
  function showJournalHex(key, reveal = true, discoveryId) {
    if (!cellsByKey.has(key) || mapAction.isBusy()) return;
    renderer.select(key);
    const state = session.snapshot();
    if (!state.partySelected && !state.multiEdit && state.selected === key) {
      renderer.focus(key);
      exploration.highlight(key);
      if (reveal) panels.openJournal();
      if (discoveryId) hexJournal.focusDiscovery(discoveryId);
    }
  }
  function followReference(type, key, reveal = true) {
    if (mapAction.isBusy()) return;
    if (type === 'party' || type === 'week') {
      mapSelection.selectParty(() => {
        if (type === 'week') partyJournal.showWeek(key);
        else if (workspaceControls.isMobile()) panels.party.scrollIntoView({ block: 'start' });
      });
    } else if (type === 'discovery') {
      const row = visibleDiscoveries(session.snapshot().campaign).get(key);
      if (row) showJournalHex(row.key, true, key);
    } else showJournalHex(key, reveal);
  }
  const exploration = createExploration({
    root,
    isMobile: workspaceControls.isMobile,
    onMove: mapSelection.requestMove,
    onPinch: (first, second) => renderer?.startPinch(first, second),
    deferredMapWork,
    getMapView: () => mapView,
    getTimeIncrement: () => campaignTimeIncrement,
    onSuggest: session.suggestDiscovery,
    isBusy: () => mapAction.isBusy() || root.hasAttribute('data-loading'),
    onMention: followReference,
    showMap(key, offscreen) {
      if (offscreen) renderer.focus(key);
      if (workspaceControls.isMobile())
        element('scene').scrollIntoView({ block: 'center', behavior: 'instant' });
    },
    onNavigate(key) {
      showJournalHex(key, false);
      if (workspaceControls.isMobile())
        element('scene').scrollIntoView({ block: 'center', behavior: 'instant' });
    },
    onAction: editHex,
    onError: (text) => mapConsole.error(text),
  });
  function editHex(request) {
    const { action, key } = request;
    const wasExplored =
      action === 'explore' && session.snapshot().campaign.exploration?.hexes[key]?.week;
    const result = action === 'undo' ? session.undo() : session.hexJournal(request);
    if (result.ok) {
      if (action === 'reexplore' || action === 'regenerate') exploration.close();
      handleAction(result);
      if (action === 'explore' || action === 'reexplore') {
        exploration.present(key, action === 'reexplore' || !wasExplored);
      } else if (action === 'add') {
        const hex = result.state.campaign.exploration.hexes[key];
        exploration.present(key, true, hex.discoveries.at(-1).id);
      }
    }
    return result;
  }
  hexJournal = createHexJournal(panels.tracker, {
    visible: panels.journalVisible,
    getTimeIncrement: () => campaignTimeIncrement,
    isBusy: mapAction.isBusy,
    onSuggest: session.suggestDiscovery,
    onMention: followReference,
    onNavigate: showJournalHex,
    onView: exploration.present,
    onAction: editHex,
  });
  partyJournal = createPartyJournal(partyJournalHost, {
    visible: panels.partyVisible,
    getTimeIncrement: () => campaignTimeIncrement,
    isBusy: mapAction.isBusy,
    onView: exploration.present,
    onDiscoveryPrompt: exploration.edit,
    onSubmit(text, mentions, week) {
      const { campaign } = session.snapshot();
      const result = session.addJournal(text, mentions, undefined, { week });
      if (result.ok) {
        handleAction(result);
        if (result.explorationEntryId !== undefined) {
          const key = campaign.partyToken.key;
          exploration.present(key, !campaign.exploration?.hexes[key]?.week);
        }
      }
      return result;
    },
    onEdit(id, text, mentions) {
      const result = session.editJournal(id, text, mentions);
      if (result.ok) handleAction(result);
      return result;
    },
    onNextWeek() {
      const result = session.nextWeek(campaignTimeIncrement);
      if (result.ok) {
        const { notification, ...change } = result;
        handleAction(change);
        if (!journalReveal.showPeriod(notification, movement)) mapConsole.notify(notification);
      }
      return result;
    },
    onEntryAction(action, id) {
      const result =
        action === 'undo'
          ? session.undo()
          : action === 'delete'
            ? session.deleteJournal(id)
            : session.regenerateJournal(id);
      if (result.ok) handleAction(result);
      return result;
    },
    onMention: followReference,
  });
  partyInspectorHost.hidden = true;
  batchInspectorHost.hidden = true;
  panels.inspector.append(singleInspectorHost, batchInspectorHost, emptyInspector);
  partyInspector = createPartyInspector(partyInspectorHost, {
    getTimeIncrement: () => campaignTimeIncrement,
    nameHost: panels.partyHeader,
    onShowWeek: (week) => partyJournal.showWeek(week),
    onChange: (patch) => handleAction(session.partyDetails(patch)),
    onNavigate(key) {
      if (mapAction.isBusy()) return;
      renderer.select(key);
      const state = session.snapshot();
      if (!state.partySelected && !state.multiEdit && state.selected === key) {
        renderer.focus(key);
        mapConsole.notify(`Showing ${hexAddress(cellsByKey.get(key))}`);
      }
    },
    onSelectVisited: (button) =>
      mapAction.run(
        button,
        () => {
          if (!session.selectVisited()) return;
          inspector.reset();
          batchInspector.reset();
          renderer.select(session.snapshot().selected, { notify: false });
          syncSelection();
          updateInspector();
          mapConsole.notify(
            `${hexCount(session.snapshot().selectedKeys.length, 'visited ')} selected`,
          );
        },
        'Selecting…',
      ),
    preview: (party, colors, color) => {
      const artStyle = session.snapshot()?.campaign.artStyle;
      const identity = [party.style, colors.join(','), color, artStyle];
      return deferredMapWork.preview(
        'party-inspector',
        identity,
        (signal) => mapView.partyPreview(party, colors, color, artStyle, { signal }),
        () => partyInspector.refreshPreview(),
      );
    },
    colorFor: (colors) => mapView.partyColor(colors),
    visible: panels.partyVisible,
  });
  inspector = createHexInspector(singleInspectorHost, {
    visible: () => !singleInspectorHost.hidden && panels.inspectorVisible(),
    preview: (tile, colors) => {
      const artStyle = session.snapshot()?.campaign.artStyle;
      const cached = mapView.cachedTilePreview(tile, colors, artStyle);
      if (cached) return cached;
      const identity = [tile, colors.join(','), artStyle];
      return deferredMapWork.preview(
        'hex-inspector',
        identity,
        (signal) => mapView.tilePreview(tile, colors, { artStyle, signal }),
        () => inspector.refreshPreview(),
      );
    },
    onApply: (patch, button) => mapAction.run(button, () => handleAction(session.apply(patch))),
    onVisit: (event) =>
      mapAction.run(event.currentTarget, () => handleAction(session.visit()), 'Updating visit…'),
    onLock: () => handleAction(session.lock()),
    onRegenerate: (event) =>
      mapAction.run(
        event.currentTarget,
        () => handleAction(session.regenerateHex()),
        'Regenerating…',
      ),
    onReset: (event) =>
      mapAction.run(event.currentTarget, () => handleAction(session.reset()), 'Resetting…'),
    onUndo: (event) =>
      mapAction.run(event.currentTarget, () => handleAction(session.undo()), 'Undoing…'),
    onSetIcon: () => handleAction(session.icon()),
    onMultiEdit: toggleMultiEdit,
    onNotify: (text) => mapConsole.notify(text),
  });
  batchInspector = createBatchInspector(batchInspectorHost, {
    onNotify: (text) => mapConsole.notify(text),
    onApply: (patch, button) =>
      mapAction.run(button, () => handleAction(session.applyBatch(patch))),
    onJoin: (button) =>
      mapAction.run(button, () => handleAction(session.joinSelection()), 'Joining…'),
    onResetSelected: (button) =>
      mapAction.run(
        button,
        () => handleAction(session.resetSelected({ confirmed: true })),
        'Resetting…',
      ),
    onUndo: (button) => mapAction.run(button, () => handleAction(session.undo()), 'Undoing…'),
    onSelectAll: (button) =>
      mapAction.run(
        button,
        () => {
          session.selectAll();
          syncSelection();
          updateInspector();
          mapConsole.notify(`${hexCount(session.snapshot().selectedKeys.length)} selected`);
        },
        'Selecting…',
      ),
    onTurnOff: toggleMultiEdit,
    onClear: (button) =>
      mapAction.run(
        button,
        () => {
          session.clearSelection();
          syncSelection();
          updateInspector();
          mapConsole.notify('Selection cleared');
        },
        'Clearing…',
      ),
  });

  listen(element('appearance-settings'), 'click', () => {
    const open = () => settings.openCampaign();
    if (!mapAction.isBusy() && activeInspector().beforeLeave(open)) open();
  });

  return {
    enter,
    suspend,
    refreshPanels,
    snapshot: session.snapshot,
    isBusy: mapAction.isBusy,
    setBackground: (value) => renderer?.setBackground(value),
    beforeLeave: (retry) => activeInspector().beforeLeave(retry),
    leave() {
      suspend();
      workspaceControls.setExpanded(false);
      session.save();
    },
    readCampaign() {
      const campaign = session.snapshot().campaign;
      return {
        id: campaign.id,
        defaultPalette: paletteId(campaign.colors, campaign.paletteName),
        defaultTimeOfDay: timeOfDay(campaign.timeOfDay),
        defaultMapArtStyle: campaign.artStyle ?? 'low-poly',
        motion: movement,
        journalFirst: panels.journalFirst(),
        timeIncrement: campaignTimeIncrement,
        theme: uiTheme.current(),
      };
    },
    async onCampaignSave(values, id, { regenerate, palettesChanged }) {
      const campaign = session.snapshot().campaign;
      if (root.hidden || campaign.id !== id)
        throw new Error('Reopen this campaign’s appearance settings.');
      const palette = paletteLibrary.get(values.defaultPalette);
      const appearance = {
        colors: palette?.colors ?? campaign.colors,
        paletteName: palette?.name ?? campaign.paletteName,
        timeOfDay: values.defaultTimeOfDay,
        artStyle: values.defaultMapArtStyle,
      };
      const changed =
        JSON.stringify([
          appearance.colors,
          appearance.paletteName,
          appearance.timeOfDay,
          appearance.artStyle,
        ]) !==
        JSON.stringify([
          campaign.colors,
          campaign.paletteName,
          campaign.timeOfDay,
          campaign.artStyle ?? 'low-poly',
        ]);
      const result = changed || regenerate ? session.appearance(appearance, regenerate) : undefined;
      if (result && !result.ok) throw new Error(result.error);
      if (palettesChanged) {
        updatePaletteOptions();
        if (!result) selectPalette(campaign.colors);
      }
      if (regenerate) {
        syncTimeOfDay();
        applyPalette();
      }
      const previous = {
        motion: movement,
        journalFirst: panels.journalFirst(),
        timeIncrement: campaignTimeIncrement,
      };
      for (const key of Object.keys(previous)) {
        if (values[key] === previous[key]) continue;
        campaignSettings[id] ??= {};
        campaignSettings[id][key] = values[key];
      }
      movement = values.motion;
      campaignTimeIncrement = values.timeIncrement;
      panels.setJournalFirst(values.journalFirst);
      uiTheme.choose(values.theme);
      renderer?.setMotion(movement);
      if (result) handleAction(result);
      else {
        syncSelection();
        updateInspector();
        mapConsole.notify('Appearance saved');
      }
      const uiSaved = persistPreferences();
      const stored = result
        ? await result.persistence
        : palettesChanged
          ? await session.save()
          : { saved: true };
      if (!uiSaved || !stored.saved)
        throw new Error(
          'These settings are active but could not be saved. Keep this page open and retry.',
        );
    },
    dispose() {
      disposed = true;
      journalReveal.dispose();
      exploration.dispose();
      deferredMapWork.dispose();
      iconCacheRevision++;
      workspaceControls.dispose();
      mapSelection.dispose();
      mapAction.dispose();
      mapConsole.dispose();
      renderer?.dispose();
      inspector.dispose();
      partyInspector.dispose();
      partyJournal.dispose();
      batchInspector.dispose();
    },
  };
}
