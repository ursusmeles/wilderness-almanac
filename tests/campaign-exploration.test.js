import test from 'node:test';
import assert from 'node:assert/strict';
import { createCampaignSession } from '../src/application/campaign-session.js';
import { hexName } from '../src/application/hex-description.js';
import {
  createCampaign,
  exportCampaign,
  importCampaign,
  validateCampaign,
} from '../src/application/campaigns.js';
import { randomFor } from '../src/generation/seed.js';
import {
  visibleDiscoveries,
  manualDiscoveryLimit,
} from '../src/application/exploration-records.js';
import { generateWorld } from '../src/generation/world.js';
import ids from '../src/data/exploration-ids.json' with { type: 'json' };
import { ANIMAL_RULES } from '../src/generation/animal-exploration.js';
import { MONSTER_RULES } from '../src/generation/monster-exploration.js';

test('compact validation IDs include every current encounter and site action', () => {
  const expected = {
    animals: ANIMAL_RULES.animals,
    animalActions: ANIMAL_RULES.activities,
    monsterActions: MONSTER_RULES.activities,
    traits: MONSTER_RULES.adjectives,
    names: MONSTER_RULES.names,
    numbers: MONSTER_RULES.numbers,
  };
  for (const [field, rules] of Object.entries(expected)) {
    assert.deepEqual(
      ids[field],
      rules.map(({ id }) => id),
      'Run node tools/generate-exploration-ids.mjs',
    );
  }
});

const world = generateWorld('heliotest');
function fixture(seed = 24) {
  const writes = [];
  const session = createCampaignSession({
    persist(campaign) {
      writes.push(campaign);
      return { campaignSaved: true, preferencesSaved: true };
    },
  });
  session.open(createCampaign(world, ['#333333', '#ffffff', '#00ff00'], 'Test'), world);
  const random = randomFor(seed, 'smoke');
  const current = () => session.snapshot().campaign;
  const visit = (key) => current().exploration?.hexes[key];
  const change = (key, action, fields = {}) =>
    session.hexJournal({ action, key, ...fields }, random);
  return { session, writes, random, current, visit, change };
}

test('GM preparation stays separate from movement, fog, and the first Party Journal reference', () => {
  const { session, writes, change, visit, current } = fixture();
  const key = '1,0';
  assert.equal(change('0,1', 'explore').ok, false);
  assert.equal(change('1,0', 'note', { text: 'The gate is barred.' }).ok, true);
  assert.equal(visit(key).week, undefined);
  session.fogOfWar(true);
  assert.equal(session.undo().ok, false);
  session.fogOfWar(false);
  assert.equal(change(key, 'explore').ok, true);
  const batch = visit(key).discoveries;
  assert.ok(batch.length >= 2 && batch.length <= 3);
  assert.equal(current().journal, undefined);
  assert.equal(current().hexEdits.cells[key]?.visited, undefined);
  session.fogOfWar(true);
  assert.equal(change(key, 'note', { text: 'Hidden' }).ok, false);
  assert.equal(change(key, 'explore').ok, false);
  assert.equal(session.undo().ok, false);
  session.moveParty(key);
  assert.deepEqual(
    current().journal.map((entry) => entry.kind),
    ['move'],
  );
  session.nextWeek();
  const before = writes.length;
  assert.equal(
    session.addJournal('/explore', [], () => assert.fail('rerolled preparation')).ok,
    true,
  );
  assert.equal(writes.length, before + 1);
  assert.equal(current().journal.at(-1).week, 2);
  assert.equal(visit(key).week, 1);
  assert.deepEqual(visit(key).discoveries, batch);
  assert.equal(session.undo().ok, true);
  assert.deepEqual(visit(key).discoveries, batch);
  assert.equal(current().journal.at(-1).kind, 'week');
  assert.equal(session.undo().ok, true);
  assert.equal(current().partyToken.key, '0,0');
  assert.equal(change(key, 'explore').ok, false);
});

test('one Undo restores the previous hex, profile, and log while keeping later party notes', () => {
  const { session, current, visit, random } = fixture();
  session.fogOfWar(true);
  session.visit();
  assert.equal(session.addJournal('/explore').ok, false);
  session.visit();
  assert.equal(session.addJournal('/explore', [], random).ok, true);
  assert.ok(visit('0,0').discoveries.some((row) => row.type === 'people'));
  session.nextWeek();
  session.addJournal('Keep this.');
  assert.equal(session.addJournal('/explore', [], random, { week: 1 }).ok, false);
  assert.equal(session.undo().ok, true);
  assert.equal(current().exploration, undefined);
  assert.deepEqual(
    current().journal.map((entry) => entry.kind),
    ['week', 'note'],
  );
  assert.ok(current().hexEdits.cells['0,0'].visited);
  assert.equal(current().partyToken.weeks, 2);
});

test('campaign profiles and saved discoveries survive rename, scenery, transfer and edits, then reset on replacement', () => {
  const a = fixture(),
    b = fixture(55);
  for (const f of [a, b]) assert.ok(f.change('0,0', 'explore').ok);
  assert.notDeepEqual(a.current().exploration.profile, b.current().exploration.profile);
  const earlier = a.current().exploration;
  const file = exportCampaign(a.current());
  assert.equal(JSON.parse(file).version, 4);
  const saved = importCampaign(file);
  assert.deepEqual(saved.exploration, earlier);
  a.session.open({ ...saved, name: 'Autumn Marches' });
  a.session.regenerate();
  a.session.select('1,0');
  assert.ok(a.session.apply({ poi: null }).ok);
  assert.deepEqual(a.current().exploration, earlier);
  assert.ok(a.change('1,0', 'explore').ok);
  assert.deepEqual(a.current().exploration.profile, earlier.profile);
  assert.equal(a.session.replace('heliotest').requiresConfirmation, true);
  assert.ok(a.session.replace('heliotest', { confirmed: true }).ok);
  assert.equal(a.current().exploration, undefined);
  assert.equal(a.current().journal, undefined);
});

test('a visited hex allows discovery edits and re-exploration under fog, even away from the party', () => {
  const { session, change, visit, current } = fixture(41);
  const key = '-1,1';
  const edit = (action, fields) => change(key, action, fields);
  assert.ok(change('-1,0', 'explore').ok);
  assert.ok(edit('explore').ok);
  const [place, item, other] = visit(key).discoveries;
  assert.equal(place.type, 'location');
  assert.equal(item.type, 'item');
  assert.equal(item.settingId, place.id);
  session.select(key);
  session.visit();
  session.fogOfWar(true);
  assert.notEqual(current().partyToken.key, key);
  const name = hexName(world.cells.find((cell) => cell.key === key));
  for (const action of ['remove', 'regenerate']) {
    const { error } = edit(action, { id: place.id });
    assert.match(error, /depends/);
    assert.ok(error.includes(name));
  }
  assert.ok(edit('edit', { id: place.id, text: 'A new name.' }).ok);
  assert.ok(session.undo().ok);
  assert.ok(edit('note', { text: 'Inside the chest', discoveryId: item.id }).ok);
  assert.ok(edit('regenerate', { id: item.id }).ok);
  const updated = visit(key).discoveries;
  assert.deepEqual(updated[0], place);
  assert.deepEqual(updated[2], other);
  assert.equal(updated[1].type, item.type);
  assert.notEqual(updated[1].sentence, item.sentence);
  assert.equal(updated[1].id, visit(key).notes[0].discoveryId);
  assert.ok(session.undo().ok);
  assert.deepEqual(visit(key).discoveries, [place, item, other]);
  assert.ok(edit('remove', { id: item.id }).ok);
  assert.equal(visit(key).notes[0].discoveryId, undefined);
  assert.ok(edit('add', { type: 'monster', text: 'A tall shadow.' }).ok);
  const manual = visit(key).discoveries.at(-1);
  assert.ok(edit('edit', { id: manual.id, text: 'A tall, faceless shadow.' }).ok);
  assert.ok(edit('reexplore').ok);
  assert.equal(visit(key).discoveries.at(-1).sentence, 'A tall, faceless shadow.');
  const id = visit(key).notes[0].id;
  assert.ok(edit('editNote', { id, text: 'Left behind.' }).ok);
  assert.deepEqual(importCampaign(exportCampaign(current())).exploration, current().exploration);
  assert.ok(edit('removeNote', { id }).ok);
  assert.equal(visit(key).notes.length, 0);
  assert.equal(current().journal, undefined);
});

test('fog limits drafts, mentions and edits to visited hexes while first search requires the party', () => {
  const { session, writes, change, visit, current, random } = fixture();
  const key = '1,0';
  const type = 'item';
  const add = (mentions) => change(key, 'add', { type, text: 'Party', mentions });
  session.fogOfWar(true);
  const count = writes.length;
  assert.equal(session.suggestDiscovery({ key, type }, random).ok, false);
  assert.equal(add().ok, false);
  assert.equal(writes.length, count);
  session.select(key);
  session.visit();
  assert.match(change(key, 'explore').error, /Move the party/);
  assert.ok(session.suggestDiscovery({ key, type }, random).text);
  assert.equal(add([{ type: 'hex', key: '1,-1', start: 0, end: 5 }]).ok, false);
  assert.ok(add([{ type: 'party', key: 'party', start: 0, end: 5 }]).ok);
  const original = visit(key).discoveries[0];
  assert.ok(change(key, 'note', { discoveryId: original.id, text: 'Keep me.' }).ok);
  session.nextWeek();
  const before = visit(key);
  assert.ok(change(key, 'regenerate', { id: original.id }).ok);
  const updated = visit(key).discoveries[0];
  assert.equal(updated.id, original.id);
  assert.equal(updated.week, 1);
  assert.notEqual(updated.sentence, original.sentence);
  assert.equal(updated.mentions, undefined);
  assert.equal(visit(key).week, undefined);
  assert.deepEqual(visit(key).notes, before.notes);
  assert.deepEqual(validateCampaign(current()).exploration, current().exploration);
  assert.ok(session.undo().ok);
  assert.deepEqual(visit(key), before);
});

test('drafts never save a search, and re-exploring redraws generated discoveries only', () => {
  const { session, writes, change, visit, current, random } = fixture();
  const key = '0,0';
  const before = current();
  const count = writes.length;
  const draft = session.suggestDiscovery({ key, type: 'people' }, random);
  assert.ok(draft.ok && draft.text);
  assert.equal(session.suggestDiscovery({ key: '0,1', type: 'item' }).ok, false);
  assert.equal(current(), before);
  assert.equal(writes.length, count);
  assert.equal(session.snapshot().canUndo, false);
  assert.ok(change(key, 'add', { type: 'people', text: draft.text }).ok);
  assert.equal(visit(key).week, undefined);
  assert.equal(session.snapshot().explorationUndoKey, undefined);
  assert.equal(session.undo().scope, 'journal');
  assert.equal(current().exploration, undefined);

  const fixed = () => 0.3;
  assert.ok(session.hexJournal({ action: 'explore', key }, fixed).ok);
  const first = visit(key).discoveries;
  const suggestion = session.suggestDiscovery(
    { key, type: 'people', text: first[0].sentence },
    random,
  );
  assert.ok(suggestion.ok && suggestion.text !== first[0].sentence);
  assert.ok(
    change(key, 'add', {
      type: 'people',
      text: 'Clue: ' + suggestion.text,
      mentions: [{ type: 'discovery', key: first[0].id, start: 0, end: 4 }],
    }).ok,
  );
  const manual = visit(key).discoveries.at(-1);
  assert.ok(change(key, 'note', { text: 'Follow up', discoveryId: first[0].id }).ok);
  const saved = current();
  assert.match(session.hexJournal({ action: 'reexplore', key }, fixed).error, /different/);
  assert.equal(current(), saved);
  assert.ok(change(key, 'reexplore').ok);
  assert.equal(visit(key).discoveries.at(-1).sentence, manual.sentence);
  assert.equal(visit(key).discoveries.at(-1).mentions, undefined);
  assert.equal(manual.mentions[0].key, first[0].id);
  assert.ok(
    visit(key).discoveries.some(
      (row) => !row.manual && !first.some((old) => old.sentence === row.sentence),
    ),
  );
  assert.equal(visit(key).notes[0].discoveryId, undefined);
  assert.equal(current().journal.length, 1);
});

test('manual periods and links survive edits and transfer, respect fog and detach on removal', () => {
  const { session, current, change, visit } = fixture();
  const key = '0,0';
  assert.ok(change('1,0', 'add', { type: 'item', text: 'A compass.' }).ok);
  const target = visit('1,0').discoveries[0];
  session.nextWeek();
  const text = 'Party found compass at town in Week 1.';
  const mentions = [
    { type: 'party', key: 'party', start: 0, end: 5 },
    { type: 'discovery', key: target.id, start: 12, end: 19 },
    { type: 'hex', key, start: 23, end: 27 },
    { type: 'week', key: '1', start: 31, end: 37 },
  ];
  assert.ok(change(key, 'add', { type: 'people', text, mentions }).ok);
  const row = () => visit(key).discoveries[0];
  const id = row().id;
  session.nextWeek();
  assert.ok(
    change(key, 'edit', {
      id,
      text: ' ' + text + ' Now missing.',
      mentions: mentions.map((ref) => ({ ...ref, start: ref.start + 1, end: ref.end + 1 })),
    }).ok,
  );
  assert.equal(row().week, 2);
  assert.deepEqual(row().mentions, mentions);
  assert.deepEqual(importCampaign(exportCampaign(current())).exploration, current().exploration);
  for (const corrupt of [
    (item) => {
      item.week = 4;
    },
    (item) => {
      item.mentions[0].end = 15;
    },
    (item) => {
      item.mentions[1].key = 'missing';
    },
    (item) => {
      item.mentions[2].key = '2,0';
    },
    (item) => {
      item.mentions[3].key = '4';
    },
  ]) {
    const invalid = structuredClone(current());
    corrupt(invalid.exploration.hexes[key].discoveries[0]);
    assert.throws(() => validateCampaign(invalid), /invalid/);
  }
  session.fogOfWar(true);
  assert.ok(!visibleDiscoveries(current()).has(id));
  assert.equal(change(key, 'edit', { id, text: 'Spoiler' }).ok, false);
  assert.equal(change(key, 'remove', { id }).ok, false);
  assert.equal(change(key, 'regenerate', { id }).ok, false);
  assert.ok(change(key, 'explore').ok);
  assert.ok(change(key, 'reexplore').ok);
  assert.deepEqual(visit(key).discoveries.at(-1).mentions, mentions);
  assert.ok(session.undo().ok);
  assert.ok(session.undo().ok);
  session.select('1,0');
  session.visit();
  session.select(key);
  session.visit();
  assert.match(change('1,0', 'remove', { id: target.id }).error, /hidden discovery/);
  assert.deepEqual(row().mentions, mentions);
  session.fogOfWar(false);
  assert.ok(change('1,0', 'remove', { id: target.id }).ok);
  assert.equal(row().sentence, text + ' Now missing.');
  assert.deepEqual(
    row().mentions,
    mentions.filter((ref) => ref.type !== 'discovery'),
  );
  assert.deepEqual(validateCampaign(current()).exploration, current().exploration);
  assert.ok(session.undo().ok);
  assert.deepEqual(row().mentions, mentions);
});

test('imports reject bad discovery coordinates, orphaned links, duplicate IDs and invalid future paths', () => {
  const { change, current } = fixture(41);
  for (const key of ['-1,0', '-1,1', '0,-1', '0,0']) assert.ok(change(key, 'explore').ok);
  const saved = current();
  assert.deepEqual(validateCampaign(saved).exploration, saved.exploration);
  for (const breakRecord of [
    (hexes) => {
      hexes['3,3'] = hexes['0,0'];
    },
    (hexes) => {
      hexes['-1,0'].discoveries[0].q = 1;
    },
    (hexes) => {
      hexes['-1,1'].discoveries[1].settingId = 'missing';
    },
    (hexes) => {
      hexes['0,0'].discoveries[1].id = hexes['0,0'].discoveries[0].id;
    },
    (hexes) => {
      hexes['0,-1'].discoveries.find((row) => row.trail).trail.path.push('9,9');
    },
    (hexes) => {
      delete hexes['0,0'];
    },
  ]) {
    const bad = structuredClone(saved);
    breakRecord(bad.exploration.hexes);
    assert.throws(() => validateCampaign(bad), /invalid/);
  }
});

test('two-step trails survive saves, protect the middle sign and hide dependent observations in fog', () => {
  const { session, current, visit, change } = fixture();
  const path = ['0,-1', '1,-1', '1,0'];
  const start = {
    id: 'tracks',
    entityId: 'tracks',
    type: 'animal',
    mode: 'sign',
    sentence: 'Fresh hoofprints.',
    key: path[0],
    q: 0,
    r: -1,
    speciesId: 'chamois',
    sizeId: 'single',
    form: 'single',
    adjectiveId: 'young',
    weight: 0.03,
    countsTowardWeight: true,
    animalTier: 'distinctive',
    activityId: 'sign-hoof',
    trail: { path, step: 0, clue: 'hoof' },
  };
  const exploration = {
    version: 1,
    profile: { name: 'The hills', entropy: 29 },
    hexes: { [path[0]]: { week: 1, discoveries: [start], notes: [] } },
  };
  session.open(validateCampaign({ ...current(), exploration }));
  for (const key of path.slice(1)) {
    assert.ok(session.moveParty(key).ok);
    assert.ok(session.addJournal('/explore', [], () => 0.1).ok);
    session.open(importCampaign(exportCampaign(current())));
  }
  const middle = visit(path[1]).discoveries[0],
    end = visit(path[2]).discoveries[0];
  assert.equal(middle.trail.previousId, start.id);
  assert.equal(end.trail.previousId, middle.id);
  assert.equal(end.entityId, start.id);
  assert.notEqual(end.mode, 'sign');
  assert.match(change(path[1], 'reexplore').error, /depends/);
  const broken = structuredClone(current());
  broken.exploration.hexes[path[1]].discoveries.shift();
  assert.throws(() => validateCampaign(broken), /invalid/);
  const note = change(path[2], 'note', { discoveryId: end.id, text: 'The trail leads here.' });
  assert.ok(note.ok);
  session.fogOfWar(true);
  assert.ok(!visibleDiscoveries(current()).has(middle.id));
  assert.ok(!visibleDiscoveries(current()).has(end.id));
  const hidden = current();
  assert.match(change(path[2], 'reexplore').error, /hidden/);
  for (const action of ['remove', 'edit', 'regenerate'])
    assert.equal(change(path[2], action, { id: end.id, text: 'Spoiler' }).ok, false);
  assert.equal(change(path[2], 'removeNote', { id: visit(path[2]).notes[0].id }).ok, false);
  assert.equal(current(), hidden);
  session.select(path[0]);
  session.visit();
  assert.ok(visibleDiscoveries(current()).has(end.id));
  session.select(path[1]);
  session.visit();
  assert.ok(!visibleDiscoveries(current()).has(end.id));
  const protectedSource = current();
  for (const action of ['remove', 'regenerate', 'reexplore']) {
    const { error } = change(path[0], action, { id: start.id });
    assert.equal(error, 'A hidden discovery depends on this. Reveal it first.');
  }
  assert.equal(current(), protectedSource);
  session.fogOfWar(false);
  assert.ok(visibleDiscoveries(current()).has(end.id));
});

test('hidden sources cannot leak through later links, and imported manual content leaves room to roll', () => {
  const { current } = fixture();
  const manual = Array.from({ length: manualDiscoveryLimit + 1 }, (_, i) => ({
    id: 'item-' + i,
    type: 'item',
    manual: true,
    key: '0,0',
    sentence: 'A key.',
  }));
  const exploration = { version: 1, hexes: { '0,0': { discoveries: manual, notes: [] } } };
  assert.throws(() => validateCampaign({ ...current(), exploration }), /invalid/);
  const hexes = {
    '1,0': { discoveries: [{ id: 'secret' }] },
    '0,0': {
      discoveries: [
        { id: 'middle', relatedDiscoveryId: 'secret' },
        { id: 'item', relatedDiscoveryId: 'middle' },
        { id: 'public' },
      ],
    },
  };
  assert.deepEqual(
    [...visibleDiscoveries({ ...current(), fogOfWar: true, exploration: { hexes } }).keys()],
    ['public'],
  );
});
