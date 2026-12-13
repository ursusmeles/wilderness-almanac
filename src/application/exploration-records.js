import { distance } from '../generation/hex.js';
import { ANIMAL_RULES } from '../generation/animal-exploration.js';
import { MONSTER_RULES } from '../generation/monster-exploration.js';

export const discoveryTypes = ['animal', 'monster', 'people', 'location', 'item'];
export const explorationTextLimit = 1000;
export const manualDiscoveryLimit = 100;
export const hexNoteLimit = 200;
const ids = (rows) => new Set(rows.map((row) => row.id));
const animals = ids(ANIMAL_RULES.animals);
const animalActions = ids(ANIMAL_RULES.activities);
const monsterActions = ids(MONSTER_RULES.activities);
const traits = ids(MONSTER_RULES.adjectives);
const names = ids(MONSTER_RULES.names);
const numbers = ids(MONSTER_RULES.numbers);
const clues = new Set(
  'hoof paw claw fur scale slime spores ember shadow earth wind voice'.split(' '),
);

function requireValid(condition) {
  if (!condition) throw new Error('The campaign contains invalid hex journal data.');
}
const text = (value, limit = explorationTextLimit) =>
  typeof value === 'string' && value.trim() && value.length <= limit;
const validId = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
function coordinates(key, radius) {
  requireValid(typeof key === 'string' && /^-?\d{1,2},-?\d{1,2}$/.test(key));
  const [q, r] = key.split(',').map(Number);
  requireValid(key === `${q},${r}` && distance({ q, r }) <= radius);
  return { q, r };
}

// Keep references explicit so editing, fog and imports agree on what a row relies on.
export function discoveryReferences(row) {
  return [
    ...new Set(
      [
        row.relatedDiscoveryId,
        row.settingId,
        row.relatedGroupId,
        row.connectionParentId,
        row.link?.discoveryId,
        row.trail?.sourceId,
        row.trail?.previousId,
        row.entityId !== row.id && row.entityId,
      ].filter(Boolean),
    ),
  ];
}

// Each campaign snapshot is immutable. Both Journals and the next draw use
// the same set of public observations, even for chains such as sign → owner → item.
const visibleIndexes = new WeakMap();
export function visibleDiscoveries(campaign) {
  if (visibleIndexes.has(campaign)) return visibleIndexes.get(campaign);
  const rows = new Map(),
    hidden = new Set(),
    dependents = new Map();
  for (const [key, hex] of Object.entries(campaign.exploration?.hexes ?? {})) {
    for (const row of hex.discoveries) {
      if (campaign.fogOfWar && !campaign.hexEdits?.cells[key]?.visited) {
        hidden.add(row.id);
        continue;
      }
      rows.set(row.id, row);
      if (campaign.fogOfWar)
        for (const ref of discoveryReferences(row)) {
          if (!dependents.has(ref)) dependents.set(ref, []);
          dependents.get(ref).push(row.id);
        }
    }
  }
  // Set iteration includes newly added IDs, terminating even on cycles.
  for (const id of hidden) {
    rows.delete(id);
    for (const child of dependents.get(id) ?? []) hidden.add(child);
  }
  visibleIndexes.set(campaign, rows);
  return rows;
}

function trailRecord(trail, key, radius) {
  const { clue, sourceId, path, step, previousId } = trail;
  requireValid(clues.has(clue));
  if (sourceId !== undefined) {
    requireValid(validId(sourceId) && path === undefined);
    return { clue, sourceId };
  }
  requireValid(
    Array.isArray(path) &&
      [2, 3].includes(path.length) &&
      Number.isInteger(step) &&
      path[step] === key,
  );
  const cells = path.map((value) => coordinates(value, radius));
  requireValid(
    cells.every(
      (cell, i) => distance(cell, cells[0]) === i && (!i || distance(cell, cells[i - 1]) === 1),
    ),
  );
  requireValid(step ? validId(previousId) : previousId === undefined);
  return { clue, path: path.slice(), step, ...(step ? { previousId } : {}) };
}

const stringFields = {
  animal: ['speciesId', 'sizeId', 'form', 'adjectiveId', 'locationId', 'scene', 'animalTier'],
  monster: [
    'nameId',
    'numberId',
    'origin',
    'site',
    'baseSentence',
    'connectionParentId',
    'relatedGroupId',
  ],
  people: [
    'personId',
    'personTier',
    'originSite',
    'subject',
    'theme',
    'tradeId',
    'activity',
    'activityTier',
  ],
  location: ['placeId', 'placeName', 'locationTier', 'source'],
  item: [
    'itemName',
    'itemTier',
    'description',
    'source',
    'itemTheme',
    'effect',
    'placement',
    'relatedKey',
  ],
};
const arrayFields = {
  animal: [],
  monster: ['adjectiveIds'],
  people: ['personTags', 'descriptors'],
  location: ['placeTags', 'descriptors'],
  item: ['itemTags', 'prefixes', 'suffixes'],
};

// Whitelist the small pieces of generated history needed to continue the journey.
// Debug budgets, candidate tables, world cells and renderer data never enter saves.
export function discoveryRecord(value, key, radius) {
  const { id, type, sentence } = value ?? {};
  requireValid(validId(id) && discoveryTypes.includes(type) && value.key === key && text(sentence));
  const row = { id, type, key, sentence };
  if (value.manual === true) return { ...row, manual: true };
  const { q, r } = coordinates(key, radius);
  const { entityId, weight, countsTowardWeight, mode } = value;
  requireValid(
    value.q === q &&
      value.r === r &&
      validId(entityId) &&
      Number.isFinite(weight) &&
      weight >= 0 &&
      typeof countsTowardWeight === 'boolean',
  );
  Object.assign(row, { q, r, entityId, weight, countsTowardWeight });
  for (const field of [
    ...stringFields[type],
    'detailId',
    'descriptorTheme',
    'activityId',
    'relatedDiscoveryId',
    'settingId',
  ]) {
    const v = value[field];
    if (v === undefined) continue;
    requireValid(
      text(v) ||
        (v === null && ['adjectiveId', 'relatedGroupId', 'connectionParentId'].includes(field)),
    );
    row[field] = v;
  }
  for (const field of arrayFields[type]) {
    const list = value[field];
    requireValid(Array.isArray(list) && list.length <= 64 && list.every((s) => text(s, 300)));
    row[field] = list.slice();
  }
  for (const field of ['incidental', 'exceptionalDescriptor', 'themed']) {
    if (value[field] === undefined) continue;
    requireValid(typeof value[field] === 'boolean');
    row[field] = value[field];
  }
  if (type === 'animal' || type === 'monster') {
    requireValid(['sign', 'sighting', 'encounter'].includes(mode));
    row.mode = mode;
    if (value.trail) row.trail = trailRecord(value.trail, key, radius);
    if (row.trail?.path) {
      requireValid((mode === 'sign') === row.trail.step < row.trail.path.length - 1);
      requireValid((entityId === id) === (row.trail.step === 0));
    } else if (row.trail) requireValid(mode === 'sign' && row.trail.sourceId === entityId);
    else requireValid(entityId === id);
    if (mode === 'sign') requireValid(row.trail && row.activityId === 'sign-' + row.trail.clue);
    else requireValid((type === 'animal' ? animalActions : monsterActions).has(row.activityId));
    if (type === 'animal') requireValid(animals.has(row.speciesId) && row.sizeId && row.form);
    else
      requireValid(
        row.adjectiveIds.length === 2 &&
          row.adjectiveIds.every((s) => traits.has(s)) &&
          names.has(row.nameId) &&
          numbers.has(row.numberId),
      );
    if (value.link) {
      const { kind, discoveryId } = value.link;
      requireValid(text(kind, 100) && validId(discoveryId));
      row.link = { kind, discoveryId };
    }
  } else {
    requireValid(entityId === id && !countsTowardWeight && weight === 0);
    if (type === 'people') requireValid(row.personId && row.activity && row.subject);
    if (type === 'location') requireValid(row.placeId && row.placeName && row.source);
    if (type === 'item') requireValid(row.itemName && row.source);
  }
  return row;
}

export function validateExploration(value, campaign) {
  const { version, profile, hexes } = value ?? {};
  requireValid(version === 1 && hexes && typeof hexes === 'object' && !Array.isArray(hexes));
  const result = { version, hexes: {} };
  if (profile !== undefined) {
    requireValid(
      text(profile?.name, 100) &&
        Number.isInteger(profile.entropy) &&
        profile.entropy >= 0 &&
        profile.entropy <= 0xffffffff,
    );
    result.profile = { name: profile.name, entropy: profile.entropy };
  }
  const radius = campaign.seed === 'heliotest' ? 1 : 12;
  const rows = new Map();
  for (const [key, record] of Object.entries(hexes)) {
    coordinates(key, radius);
    const { week, discoveries, notes } = record ?? {};
    requireValid(
      Array.isArray(discoveries) &&
        discoveries.length <= manualDiscoveryLimit + 3 &&
        Array.isArray(notes) &&
        notes.length <= hexNoteLimit,
    );
    const hex = { discoveries: [], notes: [] };
    if (week !== undefined) {
      requireValid(
        profile &&
          Number.isSafeInteger(week) &&
          week >= 1 &&
          week <= (campaign.partyToken?.weeks ?? 1),
      );
      hex.week = week;
    }
    let generated = 0;
    for (const raw of discoveries) {
      const row = discoveryRecord(raw, key, radius);
      requireValid(!rows.has(row.id));
      if (!row.manual) requireValid(week && ++generated <= 3);
      rows.set(row.id, row);
      hex.discoveries.push(row);
    }
    requireValid(discoveries.length - generated <= manualDiscoveryLimit);
    const noteIds = new Set();
    for (const note of notes) {
      const { id, text: body, discoveryId } = note ?? {};
      requireValid(validId(id) && !noteIds.has(id) && text(body));
      noteIds.add(id);
      if (discoveryId !== undefined) requireValid(rows.get(discoveryId)?.key === key);
      hex.notes.push({ id, text: body, ...(discoveryId ? { discoveryId } : {}) });
    }
    result.hexes[key] = hex;
  }
  for (const row of rows.values()) {
    if (row.trail?.previousId) {
      const previous = rows.get(row.trail.previousId);
      requireValid(
        previous?.mode === 'sign' &&
          previous.entityId === row.entityId &&
          previous.trail.step === row.trail.step - 1 &&
          previous.trail.clue === row.trail.clue &&
          previous.trail.path.join('|') === row.trail.path.join('|'),
      );
    }
    for (const ref of discoveryReferences(row)) {
      const other = rows.get(ref);
      requireValid(other && other !== row && !other.manual && distance(row, other) <= 2);
      if (ref === row.settingId) requireValid(other.type === 'location' && row.key === other.key);
      if (ref === row.entityId) requireValid(other.type === row.type && other.entityId === ref);
    }
    if (row.relatedKey !== undefined)
      requireValid(rows.get(row.relatedDiscoveryId)?.key === row.relatedKey);
  }
  return result;
}
