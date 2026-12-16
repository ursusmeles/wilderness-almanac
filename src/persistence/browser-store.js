import { validateCampaign } from '../application/campaign-records.js';
import { paletteNames, DEFAULT_PALETTE } from '../palette.js';
import {
  openDatabase,
  requested,
  transact,
  readDatabase,
  requestPersistence,
  STORES,
} from './database.js';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const revision = (row) => row?.revision ?? 0;
const conflict = () => {
  throw new Error('conflict');
};
const validRevision = (row) => Number.isSafeInteger(row?.revision) && row.revision > 0;
const unknownFields = (raw, validated) =>
  Object.fromEntries(Object.entries(raw).filter(([key]) => !Object.hasOwn(validated, key)));

// Only translate retired built-in defaults on read. Unknown IDs still fail validation.
function savedPaletteDefault(id) {
  if (id === 'sand') return 'forbidden';
  if (id === 'ember') return DEFAULT_PALETTE;
  return id;
}

function validatePalettes(value) {
  const ids = new Set();
  if (!Array.isArray(value?.palettes)) throw new Error('Invalid palette library');
  const palettes = value.palettes.map((palette) => {
    if (
      typeof palette?.id !== 'string' ||
      !palette.id.startsWith('custom:') ||
      palette.id.length > 128 ||
      ids.has(palette.id) ||
      typeof palette.name !== 'string' ||
      !palette.name.trim() ||
      palette.name.length > 60 ||
      !Array.isArray(palette.colors) ||
      palette.colors.length !== 3 ||
      !palette.colors.every((color) => /^#[0-9a-f]{6}$/i.test(color))
    )
      throw new Error('Invalid palette');
    ids.add(palette.id);
    return { id: palette.id, name: palette.name.trim(), colors: palette.colors.slice() };
  });
  if (!ids.has(value.defaultPalette) && !Object.hasOwn(paletteNames, value.defaultPalette))
    throw new Error('Invalid default palette');
  return { palettes, defaultPalette: value.defaultPalette };
}

function validateDeleted(value) {
  if (value === null) return null;
  if (!Number.isSafeInteger(value?.index) || value.index < 0) throw new Error('Invalid deletion');
  return { index: value.index, campaign: validateCampaign(value.campaign) };
}

// Browser persistence owns no live world/renderer/UI state. Records are replay
// data; each campaign's edits, dressing, party and visits commit together.
export async function createBrowserStore({
  indexedDB = globalThis.indexedDB,
  storageManager,
} = {}) {
  let db;
  let data;
  let reason = null;
  let readOnly = false;
  let preservedCount = 0;
  let durability = 'unknown';
  let libraryRow;
  let paletteRow;
  let deletedRow;
  let activeRow;
  let campaignRows = new Map();
  let paletteRows = new Map();
  let baseline = new Map();
  let paletteBaseline;
  let deletedBaseline = null;
  let currentCampaigns = [];
  let currentDeleted = null;
  let currentPalettes = { palettes: [], defaultPalette: DEFAULT_PALETTE };
  let pending;
  let writing;
  let pendingCount = 0;
  const unsaved = { campaigns: false, palettes: false };
  const failures = {};
  const unreadableIds = [];
  const subscribers = new Set();
  const notify = () => {
    for (const callback of subscribers) callback();
  };
  try {
    db = await openDatabase(indexedDB);
    db.onversionchange = () => {
      db.close();
      readOnly = true;
      reason = 'versionchange';
      notify();
    };
    data = await readDatabase(db);
    libraryRow = data.settings.find(({ id }) => id === 'library');
    paletteRow = data.settings.find(({ id }) => id === 'palettes');
    deletedRow = data.recovery.find(({ id }) => id === 'deleted');
    activeRow = data.settings.find(({ id }) => id === 'activeCampaign');
    if (
      !validRevision(libraryRow) ||
      !validRevision(paletteRow) ||
      !Array.isArray(libraryRow.value) ||
      !libraryRow.value.every(
        (id) => typeof id === 'string' && id.length > 0 && id.length <= 128,
      ) ||
      new Set(libraryRow.value).size !== libraryRow.value.length
    )
      throw new Error('unreadable');
    campaignRows = new Map(data.campaigns.map((row) => [row.id, row]));
    const journals = new Map();
    for (const entry of data.journal) {
      if (!journals.has(entry.campaignId)) journals.set(entry.campaignId, []);
      journals.get(entry.campaignId).push(entry);
    }
    currentCampaigns = [];
    for (const id of libraryRow.value) {
      try {
        const row = campaignRows.get(id);
        if (!validRevision(row) || row.value.id !== id) throw new Error('unreadable');
        const rows = (journals.get(id) ?? []).sort((a, b) => a.id - b.id);
        if (rows.some((entry) => entry.value?.id !== entry.id)) throw new Error('unreadable');
        const raw = {
          ...row.value,
          ...(rows.length ? { journal: rows.map((entry) => entry.value) } : {}),
        };
        const campaign = validateCampaign(raw);
        currentCampaigns.push(campaign);
        // Library cards edit live records in place. The committed baseline
        // must never alias those objects or a rename could look unchanged.
        baseline.set(id, structuredClone(campaign));
      } catch {
        // Keep the original row and library identity, never replace it via a
        // stale library snapshot merely because this app cannot open it.
        preservedCount++;
        unreadableIds.push(id);
      }
    }
    paletteRows = new Map(data.palettes.map((row) => [row.id, row]));
    currentPalettes = validatePalettes({
      palettes: paletteRow.value.ids.map((id) => {
        const row = paletteRows.get(id);
        if (!validRevision(row) || row.value.id !== id) throw new Error('unreadable');
        return row.value;
      }),
      defaultPalette: savedPaletteDefault(paletteRow.value.defaultPalette),
    });
    paletteBaseline = validatePalettes(currentPalettes);
    currentDeleted = deletedRow ? validateDeleted(deletedRow.value) : null;
    if (
      currentDeleted &&
      (!validRevision(deletedRow) || libraryRow.value.includes(currentDeleted.campaign.id))
    )
      throw new Error('unreadable');
    deletedBaseline = structuredClone(currentDeleted);
  } catch (error) {
    readOnly = true;
    reason = /conflict/.test(error.message)
      ? 'conflict'
      : error.message === 'unreadable'
        ? 'unreadable'
        : 'unavailable';
    // A damaged primary store remains available as raw recovery data.
    if (db && !data) data = await readDatabase(db).catch(() => undefined);
  }
  // Permission refusal never disables saves. Do not delay boot on a prompt.
  void requestPersistence(storageManager).then((value) => {
    durability = value;
    notify();
  });

  async function commit(change) {
    if (readOnly || !db) return false;
    try {
      const nextCampaigns = change.campaigns;
      const nextDeleted = change.deletedCampaign;
      const nextPalettes = change.palettes;
      const activeChanged =
        change.activeCampaignId !== undefined && change.activeCampaignId !== activeRow?.value;
      const changed = [];
      for (const [id, value] of nextCampaigns ?? []) {
        const previous = baseline.get(id);
        if (previous !== value && !equal(previous, value)) changed.push(value);
      }
      const removed = nextCampaigns
        ? [...baseline.keys()].filter((id) => !nextCampaigns.has(id))
        : [];
      const membersChanged = Boolean(
        nextCampaigns && !equal([...nextCampaigns.keys()], [...baseline.keys()]),
      );
      const deletionChanged =
        nextDeleted !== undefined &&
        nextDeleted !== deletedBaseline &&
        !equal(nextDeleted, deletedBaseline);
      const palettesChanged = nextPalettes !== undefined && !equal(nextPalettes, paletteBaseline);
      if (
        !changed.length &&
        !removed.length &&
        !membersChanged &&
        !deletionChanged &&
        !palettesChanged &&
        !activeChanged
      ) {
        if (nextCampaigns) baseline = nextCampaigns;
        if (!readOnly) reason = null;
        return true;
      }
      const updates = await transact(db, STORES, 'readwrite', async (stores) => {
        const updates = { campaigns: new Map(), palettes: new Map() };
        const clock = await requested(stores.settings.get('clock'));
        const nextRevision = (clock?.value ?? 1) + 1;
        if (!Number.isSafeInteger(nextRevision)) throw new Error('Revision limit reached');
        stores.settings.put({ id: 'clock', value: nextRevision });
        if (activeChanged) {
          const target = await requested(stores.campaigns.get(change.activeCampaignId));
          if (!target && !changed.some(({ id }) => id === change.activeCampaignId)) conflict();
          updates.active = { id: 'activeCampaign', value: change.activeCampaignId };
          stores.settings.put(updates.active);
        }
        if (membersChanged) {
          const current = await requested(stores.settings.get('library'));
          if (revision(current) !== revision(libraryRow)) conflict();
          updates.library = {
            ...current,
            revision: revision(current) + 1,
            value: [...nextCampaigns.keys(), ...unreadableIds],
          };
          stores.settings.put(updates.library);
        }
        for (const value of changed) {
          const current = await requested(stores.campaigns.get(value.id));
          const expected = campaignRows.get(value.id);
          if (unreadableIds.includes(value.id)) conflict();
          if (revision(current) !== revision(expected)) conflict();
          // Restore unknown local fields too, including after deletion Undo.
          const original =
            current?.value ??
            (deletedRow?.value?.campaign?.id === value.id ? deletedRow.value.campaign : {});
          const row = {
            id: value.id,
            revision: nextRevision,
            value: { ...unknownFields(original, baseline.get(value.id) ?? value), ...value },
          };
          // Known fields removed by reset/replacement must stay removed.
          for (const key of [
            'hexEdits',
            'partyToken',
            'fogOfWar',
            'timeOfDay',
            'artStyle',
            'preferences',
            'journalSequence',
            'exploration',
          ])
            if (!Object.hasOwn(value, key)) delete row.value[key];
          // Keep journal bodies out of the replay row. Update only changed
          // entries, in the same revision-checked transaction as party/visits.
          delete row.value.journal;
          const previousEntries = new Map(
            (baseline.get(value.id)?.journal ?? []).map((entry) => [entry.id, entry]),
          );
          const entries = value.journal ?? [];
          const ids = new Set(entries.map((entry) => entry.id));
          const storedKeys = await requested(stores.journal.index('campaign').getAllKeys(value.id));
          const storedIds = new Set(storedKeys.map((key) => key[1]));
          for (const entry of entries)
            if (!storedIds.has(entry.id) || !equal(previousEntries.get(entry.id), entry))
              stores.journal.put({ campaignId: value.id, id: entry.id, value: entry });
          for (const id of previousEntries.keys())
            if (!ids.has(id)) stores.journal.delete([value.id, id]);
          stores.campaigns.put(row);
          updates.campaigns.set(value.id, row);
        }
        for (const id of removed) {
          const current = await requested(stores.campaigns.get(id));
          if (revision(current) !== revision(campaignRows.get(id))) conflict();
          stores.campaigns.delete(id);
          // Deletion recovery carries the full in-memory journal for Undo.
          const keys = await requested(stores.journal.index('campaign').getAllKeys(id));
          for (const key of keys) stores.journal.delete(key);
        }
        if (deletionChanged) {
          const current = await requested(stores.recovery.get('deleted'));
          if (revision(current) !== revision(deletedRow)) conflict();
          // Retain a tombstone revision so delete/restore ABA cannot pass CAS.
          let value = nextDeleted;
          if (value) {
            const original =
              campaignRows.get(value.campaign.id)?.value ?? deletedRow?.value?.campaign ?? {};
            value = {
              ...value,
              campaign: {
                ...unknownFields(original, baseline.get(value.campaign.id) ?? value.campaign),
                ...value.campaign,
              },
            };
          }
          updates.deleted = { id: 'deleted', revision: revision(current) + 1, value };
          stores.recovery.put(updates.deleted);
        }
        if (palettesChanged) {
          const current = await requested(stores.settings.get('palettes'));
          if (revision(current) !== revision(paletteRow)) conflict();
          updates.paletteSettings = {
            id: 'palettes',
            revision: revision(current) + 1,
            value: {
              ids: nextPalettes.palettes.map(({ id }) => id),
              defaultPalette: nextPalettes.defaultPalette,
            },
          };
          stores.settings.put(updates.paletteSettings);
          for (const palette of nextPalettes.palettes) {
            const changed = !equal(paletteRows.get(palette.id)?.value, palette);
            const row = changed
              ? { id: palette.id, revision: nextRevision, value: palette }
              : paletteRows.get(palette.id);
            if (changed) stores.palettes.put(row);
            updates.palettes.set(palette.id, row);
          }
          for (const id of paletteRows.keys())
            if (!nextPalettes.palettes.some((palette) => palette.id === id))
              stores.palettes.delete(id);
        }
        return updates;
      });
      if (updates.library) libraryRow = updates.library;
      if (updates.active) activeRow = updates.active;
      for (const [id, row] of updates.campaigns) campaignRows.set(id, row);
      for (const id of removed) campaignRows.delete(id);
      if (nextCampaigns) baseline = nextCampaigns;
      if (updates.deleted) {
        deletedRow = updates.deleted;
        deletedBaseline = nextDeleted;
      }
      if (updates.paletteSettings) {
        paletteRow = updates.paletteSettings;
        paletteRows = updates.palettes;
        paletteBaseline = nextPalettes;
      }
      if (!readOnly) reason = null;
      return true;
    } catch (error) {
      reason =
        error.message === 'conflict'
          ? 'conflict'
          : error.name === 'QuotaExceededError'
            ? 'quota'
            : 'unavailable';
      if (reason === 'conflict') readOnly = true;
      return false;
    }
  }

  async function drain() {
    while (pending) {
      const batch = pending;
      pending = undefined;
      writing = batch.change;
      const success = await commit(writing);
      for (const target of ['campaigns', 'palettes']) {
        if (batch.change[target] === undefined) continue;
        unsaved[target] = !success || pending?.change[target] !== undefined;
        if (success) delete failures[target];
        else failures[target] = reason ?? 'unavailable';
      }
      if (!readOnly) reason = Object.values(failures)[0] ?? null;
      pendingCount -= batch.waiters.length;
      for (const resolve of batch.waiters) resolve(success);
      notify();
    }
    writing = undefined;
  }

  return {
    campaigns: currentCampaigns,
    deletedCampaign: currentDeleted,
    preferences: {
      ...currentPalettes,
      ...(typeof activeRow?.value === 'string' ? { campaignId: activeRow.value } : {}),
    },
    status: () => ({
      reason,
      readOnly,
      preservedCount,
      pending: pendingCount > 0,
      unsaved: unsaved.campaigns || unsaved.palettes,
      durability,
      hasRecovery: Boolean(data),
    }),
    subscribe(callback) {
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    async remoteState(accountId, campaignId) {
      if (!db || readOnly) throw new Error('Account sync requires writable browser storage.');
      const id = `account-sync:${JSON.stringify([accountId, campaignId])}`;
      return transact(db, ['settings'], 'readonly', (stores) => requested(stores.settings.get(id)));
    },
    async rememberRemote(accountId, campaignId, value, expected) {
      if (!db || readOnly) throw new Error('Account sync requires writable browser storage.');
      if (
        !Number.isSafeInteger(value?.remoteRevision) ||
        value.remoteRevision < 1 ||
        !/^[a-f0-9]{64}$/.test(value.hash)
      )
        throw new Error('Invalid account sync state.');
      const id = `account-sync:${JSON.stringify([accountId, campaignId])}`;
      return transact(db, ['settings'], 'readwrite', async (stores) => {
        const current = await requested(stores.settings.get(id));
        if (revision(current) !== revision(expected))
          throw new Error(
            'Account sync changed in another tab. Refresh the account copies before retrying.',
          );
        const row = { id, revision: revision(current) + 1, value };
        stores.settings.put(row);
        return row;
      });
    },
    save({ campaigns, deletedCampaign, palettes, activeCampaignId, changedCampaignIds } = {}) {
      let change;
      try {
        change = {};
        if (campaigns !== undefined) {
          if (!Array.isArray(campaigns)) throw new Error('Invalid campaign list');
          // Reuse only detached, validated values, including edits still queued
          // behind a transaction. Full saves, imports and retries revalidate all.
          const previous = pending?.change.campaigns ? pending.change : writing;
          const records = previous?.campaigns ?? baseline;
          const edits =
            changedCampaignIds && !failures.campaigns && reason !== 'invalid'
              ? new Set(changedCampaignIds)
              : null;
          change.campaigns = new Map();
          for (const campaign of campaigns) {
            const id = campaign.id;
            if (change.campaigns.has(id)) throw new Error('Duplicate campaign');
            const reused = edits && !edits.has(id) ? records.get(id) : undefined;
            change.campaigns.set(id, reused ?? validateCampaign(campaign));
          }
          if (edits && [...edits].some((id) => !change.campaigns.has(id)))
            throw new Error('Invalid campaign edit');
          const deleted = previous?.campaigns ? previous.deletedCampaign : deletedBaseline;
          change.deletedCampaign =
            edits &&
            deleted &&
            deleted.index === deletedCampaign?.index &&
            deleted.campaign.id === deletedCampaign.campaign.id
              ? deleted
              : validateDeleted(deletedCampaign ?? null);
          if (change.deletedCampaign && change.campaigns.has(change.deletedCampaign.campaign.id))
            throw new Error('Ambiguous deletion');
        }
        if (palettes !== undefined) change.palettes = validatePalettes(palettes);
        if (activeCampaignId !== undefined) {
          if (typeof activeCampaignId !== 'string' || !change.campaigns?.has(activeCampaignId))
            throw new Error('Invalid active campaign');
          change.activeCampaignId = activeCampaignId;
        }
      } catch {
        reason = 'invalid';
        notify();
        return Promise.resolve(false);
      }
      return new Promise((resolve) => {
        for (const target of ['campaigns', 'palettes'])
          if (change[target] !== undefined) unsaved[target] = true;
        // Bound transient full snapshots to one in-flight and one pending
        // batch, even during colour-input bursts. Callers settle on commit.
        pending ??= { change: {}, waiters: [] };
        Object.assign(pending.change, change);
        pending.waiters.push(resolve);
        pendingCount++;
        notify();
        if (!writing) void drain();
      });
    },
    async recovery() {
      const snapshot = db ? await readDatabase(db).catch(() => data) : data;
      return JSON.stringify(
        {
          format: 'wilderness-almanac-recovery',
          version: 1,
          database: snapshot ?? null,
        },
        null,
        2,
      );
    },
    close() {
      db?.close();
      subscribers.clear();
    },
  };
}
