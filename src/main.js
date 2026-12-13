import { GENERATOR_VERSION } from './generation/generator-version.js';
import { readMapLink } from './ui/map-link.js';
import { createCampaign } from './application/campaign-records.js';
import { palettes, paletteNames, DEFAULT_PALETTE } from './palette.js';
import { campaignMapBackground, campaignUITheme } from './ui/campaign-theme.js';
import { changingTheme, createUITheme } from './ui/theme.js';
import { readUIPreferences, saveUIPreferences } from './ui/ui-preferences.js';
import { createBrowserStore } from './persistence/browser-store.js';
import { createSaveStatus } from './ui/save-status.js';
import { timeIncrementLabels } from './application/campaign-time.js';
import { createCampaignMenu } from './ui/campaign-menu.js';
import { createPaletteLibrary } from './application/palette-library.js';
import { createPaletteManager } from './ui/palette-manager.js';
import { createSettings } from './ui/settings.js';
import { createCampaignHistory } from './ui/campaign-history.js';
import { createCampaignCreator } from './ui/campaign-creator.js';
import { createPanels } from './ui/panels.js';
import { afterPaint, createViewNavigation } from './ui/view-navigation.js';
import { createCampaignLoadingShell } from './ui/campaign-loading-shell.js';
import { createControlTooltips } from './ui/control-help.js';

const root = document.getElementById('campaign-workspace');
const navigation = createViewNavigation(document.getElementById('campaign-menu'), root);
const loadingShell = createCampaignLoadingShell(root);
if (document.documentElement.hasAttribute('data-campaign-entry')) {
  document.getElementById('campaign-menu').hidden = true;
  root.hidden = false;
  root.inert = true;
  loadingShell.show('Opening campaign…');
  document.documentElement.removeAttribute('data-campaign-entry');
}
const element = (id) => root.querySelector(`#hp-${id}`);
let storage;
try {
  storage = window.localStorage;
} catch {
  /* Restricted browser storage. */
}
const browserStore = await createBrowserStore({
  storageManager: navigator.storage,
});
const saved = { ...browserStore.preferences, ...readUIPreferences(storage) };
saveUIPreferences(storage, saved);
const linked = readMapLink(window.location.href);
const freshSeed = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(2)), (part) =>
    part.toString(16).padStart(8, '0'),
  ).join('-');
const initialColors = linked.colors ?? saved.colors ?? palettes[DEFAULT_PALETTE].slice();
/** @type {ReturnType<typeof createCampaign> | undefined} */
let openingCampaign;
const paletteLibrary = createPaletteLibrary(saved);
const savedPalettes = paletteLibrary.custom;
let mapViewLoading;
let disposed = false;
const initialVariant =
  linked.variant ?? (linked.seed && linked.seed !== saved.seed ? 0 : (saved.variant ?? 0));
let defaultMovement = saved.motion ?? true;
let defaultJournalFirst = saved.journalFirst ?? false;
const campaignSettings = Object.assign(Object.create(null), saved.campaignSettings);
let defaultTimeOfDay = saved.defaultTimeOfDay ?? 'dawn';
let defaultMapArtStyle = saved.defaultMapArtStyle ?? 'low-poly';
let defaultTimeIncrement = saved.timeIncrement ?? 'week';
let campaignHistory;
const saveProgress = document.getElementById('save-progress');
const saveStatus = createSaveStatus(
  ({ campaigns, preferences, message }) => {
    document.getElementById('campaign-save-warning').hidden = !campaigns && !preferences;
    document.getElementById('campaign-save-message').textContent = message;
    element('save-warning').hidden = !campaigns && !preferences;
    element('save-message').textContent = message;
    element('download-unsaved').hidden = !campaigns;
  },
  (saving) => {
    saveProgress.hidden = !saving;
    saveProgress.togglePopover?.(saving);
  },
);
const listeners = new AbortController();
const listen = (target, type, handler) =>
  target.addEventListener(type, handler, { signal: listeners.signal });
const controlTooltips = createControlTooltips();

let workspace;
let mapView;
const panels = createPanels(root, saved, () => {
  persistPreferences();
  workspace?.refreshPanels();
});
let campaignMenu;
let campaignCreator;
let preferencesRevision = 0;
let preferencesFailed = false;
function persistPreferences() {
  // Noncritical UI defaults and panel preferences stay in localStorage.
  return saveUIPreferences(storage, {
    ...panels.preferences(),
    motion: defaultMovement,
    journalFirst: defaultJournalFirst,
    defaultTimeOfDay,
    defaultMapArtStyle,
    timeIncrement: defaultTimeIncrement,
    campaignSettings,
  });
}

async function persistPalettes() {
  const revision = ++preferencesRevision;
  const success = await browserStore.save({ palettes: paletteLibrary.preferences() });
  if (revision === preferencesRevision) {
    preferencesFailed = !success;
    saveStatus.update('preferences', success);
  }
  return success;
}

async function persistCampaign(campaign) {
  campaignHistory?.update(campaign);
  persistPreferences();
  const revision = ++preferencesRevision;
  const campaignSaved = await campaignMenu.update(campaign, paletteLibrary.preferences());
  if (revision === preferencesRevision) {
    preferencesFailed = !campaignSaved;
    saveStatus.update('preferences', campaignSaved);
  }
  return { campaignSaved, preferencesSaved: campaignSaved };
}

async function retrySaving() {
  const uiSaved = persistPreferences();
  const revision = ++preferencesRevision;
  const success = await campaignMenu.save(
    paletteLibrary.preferences(),
    workspace?.snapshot()?.campaign.id,
  );
  if (revision === preferencesRevision) {
    preferencesFailed = !success || !uiSaved;
    saveStatus.update('preferences', success && uiSaved);
  }
}
listen(document.getElementById('retry-campaign-save'), 'click', retrySaving);
listen(element('retry-save'), 'click', retrySaving);
const downloadUnsaved = () => campaignMenu.downloadRecovery(paletteLibrary.preferences());
listen(document.getElementById('download-unsaved-library'), 'click', downloadUnsaved);
listen(element('download-unsaved-data'), 'click', downloadUnsaved);
listen(window, 'beforeunload', (event) => {
  if (
    browserStore.status().pending ||
    browserStore.status().unsaved ||
    preferencesFailed ||
    (browserStore.status().reason && workspace?.snapshot())
  ) {
    event.preventDefault();
    event.returnValue = '';
  }
});

// Observe the import immediately, even when generation or storage delays
// the caller's await. Both paths see the original result, including failures.
function loadMapView() {
  if (!mapViewLoading) {
    mapViewLoading = import('./ui/campaign-map-view.js');
    mapViewLoading.then(
      (module) => {
        mapView = module;
      },
      () => {
        mapViewLoading = undefined;
      },
    );
  }
  return mapViewLoading;
}

async function openCampaign(
  campaign,
  { fromHistory = false, baseWorld, preview, onShell, origin, view } = {},
) {
  try {
    const opened = await navigation.show(
      'forward',
      () => {
        onShell?.();
        workspace?.suspend();
        openingCampaign = campaign;
        applyWorkspaceTheme();
        loadingShell.show(campaign.name);
        element('find-party-preview').hidden = true;
        element('find-party').querySelector('svg').removeAttribute('hidden');
        panels.setMultiEdit(false);
        panels.setInspectorMode('hex');
        panels.enterCampaign(campaign.id, {
          journalFirst: campaignSettings[campaign.id]?.journalFirst ?? defaultJournalFirst,
        });
      },
      async () => {
        view ??= loadMapView();
        if (!workspace) {
          const { createCampaignWorkspace } = await import('./campaign-workspace.js');
          if (disposed) return false;
          workspace = createCampaignWorkspace({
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
          });
        }
        const entered = await workspace.enter(campaign, {
          view,
          baseWorld,
          preview,
          defaultMovement,
          defaultTimeIncrement,
        });
        if (!entered) return false;
        loadingShell.finish();
        if (!fromHistory) campaignHistory?.enter(workspace.snapshot().campaign);
      },
      origin,
    );
    if (opened) workspace.refreshPanels();
    return opened;
  } catch (error) {
    workspace?.suspend();
    document.title = 'The Wilderness Almanac';
    throw error;
  } finally {
    openingCampaign = undefined;
    applyWorkspaceTheme();
    loadingShell.finish();
  }
}

async function showMenu() {
  await navigation.show('back', () => {
    loadingShell.clear();
    workspace?.leave();
    document.title = 'The Wilderness Almanac';
    campaignMenu.show();
  });
}

function applyWorkspaceTheme() {
  const campaign = openingCampaign ?? workspace?.snapshot()?.campaign;
  const colors = campaign?.colors ?? initialColors;
  const { panel, ...roles } = campaignUITheme(colors, document.documentElement.dataset.theme);
  if (
    root.style.getPropertyValue('--hp-bg') !== roles.bg ||
    root.style.getPropertyValue('--hp-text') !== roles.text
  )
    changingTheme(root);
  for (const [role, value] of Object.entries(roles)) root.style.setProperty(`--hp-${role}`, value);
  root.style.setProperty('--hp-panel-bg', panel);
  root.style.setProperty(
    '--hp-map-bg',
    campaignMapBackground(colors, campaign?.timeOfDay, document.documentElement.dataset.theme),
  );
  workspace?.setBackground(document.documentElement.dataset.theme === 'light' ? roles.bg : null);
  campaignCreator?.refreshTheme();
}

function paletteLabel(candidate) {
  const same = (other) =>
    other.every((color, index) => color.toLowerCase() === candidate[index].toLowerCase());
  const builtin = Object.keys(palettes).find((key) => same(palettes[key]));
  return builtin
    ? paletteNames[builtin]
    : (savedPalettes.find((palette) => same(palette.colors))?.name ?? 'Custom');
}

const uiTheme = createUITheme({ storage, onChange: applyWorkspaceTheme });
applyWorkspaceTheme();
campaignMenu = createCampaignMenu({
  store: browserStore,
  getTimeIncrement: (campaign) =>
    campaignSettings[campaign.id]?.timeIncrement ?? defaultTimeIncrement,
  defaultPalette: () => {
    const palette = paletteLibrary.default();
    return { colors: palette.colors, paletteName: palette.name };
  },
  onEnter: openCampaign,
  onNewCampaign: () => campaignCreator.open(),
  saveStatus,
});
campaignCreator = createCampaignCreator({
  library: paletteLibrary,
  loadMapView,
  freshSeed,
  defaultTimeOfDay: () => defaultTimeOfDay,
  defaultMapArtStyle: () => defaultMapArtStyle,
  defaultMotion: () => defaultMovement,
  backgroundFor: (colors) =>
    uiTheme.current() === 'light' ? campaignUITheme(colors, 'light').bg : null,
  async onCreate(campaign, options) {
    await campaignMenu.add(campaign);
    return campaignMenu.enter(campaign, undefined, options);
  },
});
const paletteManager = createPaletteManager({
  library: paletteLibrary,
  onChoose(id) {
    const picker = document.getElementById('settings-palette');
    if (!picker.querySelector(`option[value="${id}"]`)) {
      const palette = paletteLibrary.get(id);
      const option = document.createElement('option');
      option.value = id;
      option.textContent = palette.name;
      picker.append(option);
    }
    picker.value = id;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  },
  onChange() {
    workspace?.refreshPalettes();
    return persistPalettes();
  },
});
const settings = createSettings({
  library: paletteLibrary,
  canRegenerate: () => !workspace?.snapshot()?.campaign.fogOfWar,
  read: () => ({
    defaultTimeOfDay,
    defaultMapArtStyle,
    motion: defaultMovement,
    journalFirst: defaultJournalFirst,
    timeIncrement: defaultTimeIncrement,
    theme: uiTheme.preference(),
  }),

  readCampaign: () => workspace.readCampaign(),
  onCampaignSave: (values, id) => workspace.onCampaignSave(values, id),
  onRegenerate: (button) => workspace.onRegenerate(button),
  async onSave(values, imported) {
    paletteLibrary.setDefault(values.defaultPalette);
    defaultTimeOfDay = values.defaultTimeOfDay;
    defaultMapArtStyle = values.defaultMapArtStyle;
    defaultTimeIncrement = timeIncrementLabels(values.timeIncrement).unit;
    defaultMovement = values.motion;
    defaultJournalFirst = values.journalFirst;
    uiTheme.choose(values.theme);
    const uiSaved = persistPreferences();
    const revision = ++preferencesRevision;
    const saved = imported
      ? await campaignMenu.add(imported, paletteLibrary.preferences())
      : await campaignMenu.save(paletteLibrary.preferences());
    if (revision === preferencesRevision) {
      preferencesFailed = !saved || !uiSaved;
      saveStatus.update('preferences', saved && uiSaved);
    }
    campaignMenu.render();
    const message = document.getElementById('campaign-message');
    message.dataset.kind = saved && uiSaved ? 'status' : 'error';
    message.textContent =
      !saved || !uiSaved
        ? 'Some settings could not be saved in this browser. Keep this page open and retry saving.'
        : imported
          ? `Settings saved. Imported “${imported.name}”.`
          : 'Settings saved.';
  },
});
const accountButton = document.getElementById('open-account');
accountButton.hidden = import.meta.env.VITE_API_ENABLED !== 'true';
let accountPanel;
let accountLoading;
listen(accountButton, 'click', async () => {
  accountButton.disabled = true;
  try {
    accountLoading ??= import('./ui/account-sync.js');
    const { createAccountPanel } = await accountLoading;
    if (disposed) return;
    accountPanel ??= createAccountPanel({ store: browserStore, library: campaignMenu });
    // Disabling a button during lazy loading removes browser focus. Restore it
    // before openDialog captures the invoker for its close/focus contract.
    accountButton.disabled = false;
    accountButton.focus({ preventScroll: true });
    await accountPanel.open();
  } catch {
    accountLoading = undefined;
    document.getElementById('campaign-message').textContent =
      'Account sync could not open. Your local campaigns are still available.';
  } finally {
    accountButton.disabled = false;
  }
});
const replayState = {
  artStyle: linked.artStyle,
  seed: linked.seed,
  generatorVersion: linked.generatorVersion ?? GENERATOR_VERSION,
  preferences: linked.preferences,
  variant: initialVariant,
  colors: initialColors,
};
const matchesLink = (campaign) =>
  !linked.seed ||
  campaignMenu.findReplay({ ...replayState, campaignId: campaign.id })?.id === campaign.id;
campaignHistory = createCampaignHistory({
  hasCampaign: (id) =>
    browserStore.campaigns.some((campaign) => campaign.id === id && matchesLink(campaign)),
  async onNavigate(id, retry) {
    if (workspace?.isBusy() || document.querySelector('dialog[open]')) return false;
    if (!root.hidden && workspace && !workspace.beforeLeave(retry)) return false;
    if (id === null) {
      await showMenu();
      return true;
    }
    const campaign = campaignMenu.snapshotCampaign(id);
    if (!campaign) return false;
    try {
      return root.hidden
        ? await campaignMenu.enter(campaign, undefined, { fromHistory: true })
        : await openCampaign(campaign, { fromHistory: true });
    } catch (error) {
      document.getElementById('campaign-message').textContent =
        `Could not open the map. ${error.message}`;
      return false;
    }
  },
});
/** Restore the library when startup does not resolve to a campaign. @returns {void} */
function showInitialMenu() {
  root.hidden = true;
  loadingShell.finish();
  root.inert = false;
  campaignMenu.show();
  document.title = 'The Wilderness Almanac';
}

async function openInitialCampaign(campaign) {
  try {
    let baseWorld;
    let view;
    if (!campaign) {
      await afterPaint();
      view = loadMapView();
      const { generateWorld } = await import('./generation/world.js');
      if (disposed) return;
      baseWorld = generateWorld(linked.seed, {
        generatorVersion: linked.generatorVersion ?? GENERATOR_VERSION,
        preferences: linked.preferences,
      });
      campaign = createCampaign(
        baseWorld,
        initialColors,
        paletteLabel(initialColors),
        initialVariant,
        defaultTimeOfDay,
        linked.artStyle ?? 'low-poly',
      );
      await campaignMenu.add(campaign);
    }
    await openCampaign(campaign, { baseWorld, view });
  } catch (error) {
    showInitialMenu();
    const message = document.getElementById('campaign-message');
    message.textContent = `Could not open the map. ${error.message}`;
    message.dataset.kind = 'error';
  }
}
const routedCampaign = campaignMenu.snapshotCampaign(campaignHistory.initialCampaignId);
if (linked.error) {
  showInitialMenu();
  const message = document.getElementById('campaign-message');
  message.textContent = linked.error;
  message.dataset.kind = 'error';
} else if (routedCampaign && matchesLink(routedCampaign)) {
  void openInitialCampaign(routedCampaign);
} else if (linked.seed) {
  const state = {
    ...replayState,
    campaignId: campaignHistory.initialCampaignId ?? saved.campaignId,
  };

  void openInitialCampaign(campaignMenu.findReplay(state));
} else showInitialMenu();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true;
    workspace?.dispose();
    loadingShell.clear();
    navigation.dispose();
    campaignHistory.dispose();
    listeners.abort();
    controlTooltips.dispose();
    uiTheme.dispose();
    campaignMenu.dispose();
    saveStatus.dispose();
    browserStore.close();
    campaignCreator.dispose();
    paletteManager.dispose();
    settings.dispose();
    accountPanel?.dispose();
    panels.dispose();
    mapView?.disposeTilePreview();
  });
