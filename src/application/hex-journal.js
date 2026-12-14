import { freshDiscoveryId } from '../generation/exploration-common.js';
import { makeProfile, rollHex } from '../generation/campaign-exploration.js';
import { hexAddress } from '../generation/hex.js';
import { appendJournal, exploreEvent } from './party-journal.js';
import {
  discoveryRecord,
  discoveryReferences,
  discoveryTypes,
  explorationTextLimit,
  manualDiscoveryLimit,
  hexNoteLimit,
  visibleDiscoveries,
} from './exploration-records.js';

const labels = {
  explore: 'exploration',
  reexplore: 're-exploration',
  add: 'added discovery',
  edit: 'discovery edit',
  regenerate: 'discovery regeneration',
  remove: 'discovery removal',
  note: 'added note',
  editNote: 'note edit',
  removeNote: 'note removal',
};

function description(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > explorationTextLimit)
    throw new Error(`Enter between 1 and ${explorationTextLimit} characters.`);
  return text.trim();
}

// Drafts use the campaign's setting without reserving any encounters or
// creating trail promises that a plain-text manual row cannot fulfil.
export function suggestDiscovery({ campaign, world, dressing }, { key, type, text }, random) {
  if (campaign.fogOfWar) throw new Error('Turn off fog of war to manage discoveries.');
  if (!discoveryTypes.includes(type)) throw new Error('Choose a discovery category.');
  const [draft] = rollHex({
    world,
    dressing,
    key,
    profile: campaign.exploration?.profile ?? makeProfile(campaign.name, random),
    exploredKeys:
      type === 'animal' || type === 'monster' ? world.cells.map((cell) => cell.key) : [],
    random,
    replace: { type, sentence: text?.trim() },
  });
  return draft.sentence;
}

function manualDiscovery(campaign, row, { text, mentions = [] }) {
  const sentence = description(text);
  const offset = text.indexOf(sentence);
  const record = discoveryRecord(
    {
      ...row,
      sentence,
      mentions: offset
        ? mentions.map((ref) => ({ ...ref, start: ref.start - offset, end: ref.end - offset }))
        : mentions,
    },
    row.key,
    campaign,
  );
  for (const ref of record.mentions ?? [])
    if (ref.type === 'discovery' && !visibleDiscoveries(campaign).has(ref.key))
      throw new Error('This discovery no longer exists.');
  return record;
}

// Manual mentions are soft links. Removing their target keeps the user's prose
// and all other links, including on a different hex, in the same Undo snapshot.
function detachMentions(hexes, removed) {
  const lost = (ref) => ref.type === 'discovery' && removed.has(ref.key);
  for (const [key, hex] of Object.entries(hexes)) {
    if (!hex.discoveries.some((row) => row.mentions?.some(lost))) continue;
    const discoveries = hex.discoveries.map((row) => {
      if (!row.mentions?.some(lost)) return row;
      const { mentions, ...next } = row;
      const kept = mentions.filter((ref) => !lost(ref));
      if (kept.length) next.mentions = kept;
      return next;
    });
    hexes[key] = { ...hex, discoveries };
  }
}

// Generated dependencies must survive. Never rewrite another scene or leave
// behind a trail whose creature has been replaced.
function protectLinks(world, history, removed) {
  if (!removed.size) return;
  const dependent = history.find(
    (row) => !removed.has(row.id) && discoveryReferences(row).some((ref) => removed.has(ref)),
  );
  if (dependent) {
    const address = hexAddress(world.cells.find((cell) => cell.key === dependent.key));
    throw new Error(
      `Another discovery in ${address} depends on this. Remove that discovery first or edit the description.`,
    );
  }
}

function updateNote(hex, { action, text, id, discoveryId }) {
  if (action === 'note') {
    if (hex.notes.length >= hexNoteLimit)
      throw new Error(`This hex already has ${hexNoteLimit} notes.`);
    if (discoveryId !== undefined && !hex.discoveries.some((row) => row.id === discoveryId))
      throw new Error('This discovery no longer exists.');
    hex.notes.push({
      id: freshDiscoveryId(),
      text: description(text),
      ...(discoveryId ? { discoveryId } : {}),
    });
    return;
  }
  const index = hex.notes.findIndex((note) => note.id === id);
  if (index < 0) throw new Error('This note no longer exists.');
  if (action === 'editNote') hex.notes[index] = { ...hex.notes[index], text: description(text) };
  else hex.notes.splice(index, 1);
}

function changeDiscoveries({ campaign, world, dressing }, exploration, hex, request, random) {
  const { action, key, type, text, id } = request;
  const index = ['remove', 'edit', 'regenerate'].includes(action)
    ? hex.discoveries.findIndex((row) => row.id === id)
    : -1;
  const target = hex.discoveries[index];
  if (action === 'add') {
    if (!discoveryTypes.includes(type)) throw new Error('Choose a discovery category.');
    if (hex.discoveries.filter((row) => row.manual).length >= manualDiscoveryLimit)
      throw new Error(`This hex already has ${manualDiscoveryLimit} manual discoveries.`);
    const row = {
      id: freshDiscoveryId(),
      type,
      key,
      manual: true,
      week: campaign.partyToken.weeks ?? 1,
    };
    hex.discoveries.push(manualDiscovery(campaign, row, request));
    return;
  }
  if (['remove', 'edit', 'regenerate'].includes(action) && !target)
    throw new Error('This discovery no longer exists.');
  if (action === 'edit') {
    hex.discoveries[index] = target.manual
      ? manualDiscovery(campaign, target, request)
      : { ...target, sentence: description(text) };
    return;
  }
  if (action === 'regenerate' && target.manual)
    throw new Error('Manual discoveries can be edited directly.');
  if (action === 'reexplore' && !hex.week) throw new Error('Explore this hex first.');
  const removed = new Set(
    action === 'reexplore'
      ? hex.discoveries.filter((row) => !row.manual).map((row) => row.id)
      : target
        ? [target.id]
        : [],
  );
  const history = [...visibleDiscoveries(campaign).values()];
  protectLinks(world, history, removed);
  let replacement;
  if (action !== 'remove') {
    exploration.profile ??= makeProfile(campaign.name, random);
    const discoveries = history.filter((row) => !row.manual && !removed.has(row.id));
    const exploredKeys = Object.keys(exploration.hexes).filter(
      (other) => exploration.hexes[other].week,
    );
    const batch = rollHex({
      world,
      dressing,
      key,
      profile: exploration.profile,
      discoveries,
      exploredKeys,
      random,
      replace: target,
      previous: action === 'reexplore' ? hex.discoveries.filter((row) => !row.manual) : undefined,
    }).map((row) => discoveryRecord(row, key, campaign));
    if (!batch.length) throw new Error('No compatible discoveries remain here.');
    if (target) {
      [replacement] = batch;
      hex.discoveries[index] = replacement;
    } else {
      hex.week = campaign.partyToken.weeks ?? 1;
      hex.discoveries = [...batch, ...hex.discoveries.filter((row) => row.manual)];
      // Non-integer hex keys retain insertion order. An earlier note must not
      // place a newly explored hex ahead of older batches in encounter history.
      delete exploration.hexes[key];
    }
  } else hex.discoveries.splice(index, 1);
  hex.notes = hex.notes.map((note) =>
    removed.has(note.discoveryId)
      ? { id: note.id, text: note.text, ...(replacement ? { discoveryId: replacement.id } : {}) }
      : note,
  );
  return removed;
}

// Prepare a complete change before the session records Undo or touches storage.
export function changeHexJournal(state, request, random = Math.random) {
  const { campaign, world } = state;
  const { action, key } = request;
  const cell = world.cells.find((row) => row.key === key);
  if (!cell || !Object.hasOwn(labels, action))
    throw new Error('Choose a hex and a Journal action.');
  const here = key === campaign.partyToken.key;
  const note = ['note', 'editNote', 'removeNote'].includes(action);
  const fogSafe = note || (action === 'explore' && here);
  if (campaign.fogOfWar) {
    if (!campaign.hexEdits?.cells[key]?.visited) throw new Error('Mark this hex visited first.');
    if (note) {
      const target =
        action === 'note'
          ? request.discoveryId
          : campaign.exploration?.hexes[key]?.notes.find((n) => n.id === request.id)?.discoveryId;
      if (target && !visibleDiscoveries(campaign).has(target))
        throw new Error('This discovery is hidden by fog of war.');
    }
    if (!fogSafe)
      throw new Error(
        action === 'explore'
          ? 'Move the party here to explore.'
          : 'Turn off fog of war to manage discoveries.',
      );
  }
  const exploration = {
    version: 1,
    ...campaign.exploration,
    hexes: { ...campaign.exploration?.hexes },
  };
  const existing = exploration.hexes[key];
  const hex = {
    ...existing,
    discoveries: [...(existing?.discoveries ?? [])],
    notes: [...(existing?.notes ?? [])],
  };
  const log = action === 'explore' && here;
  let removed;
  if (action === 'explore' && hex.week) {
    const entry = campaign.journal?.find((row) => row.kind === 'explore' && row.key === key);
    if (!log || entry) return { existing: true, explorationEntryId: entry?.id };
  } else if (note) updateNote(hex, request);
  else removed = changeDiscoveries(state, exploration, hex, request, random);
  exploration.hexes[key] = hex;
  if (removed?.size) detachMentions(exploration.hexes, removed);
  let next = { ...campaign, exploration };
  if (log) next = appendJournal(next, exploreEvent(cell));
  return {
    next,
    action: labels[action],
    fogSafe,
    explorationEntryId: log ? next.journal.at(-1).id : undefined,
  };
}
