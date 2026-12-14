import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/data/item-rules.js';
import locations from '../src/data/location-rules.js';
import { ANIMAL_RULES } from '../src/generation/animal-exploration.js';
import { createExplorationDemoWorld } from '../src/generation/exploration-demo-world.js';
import {
  createExplorationCampaign,
  explorationChoices,
  generateExplorationEncounters,
} from '../src/generation/hex-exploration.js';
import { createPeopleProfile } from '../src/generation/people-scenes.js';
import { monsterContext } from '../src/generation/monster-exploration.js';
import { randomFor } from '../src/generation/seed.js';
import { describeItem } from '../src/generation/item-descriptions.js';
import { drawItem, itemPool } from '../src/generation/item-exploration.js';
import { itemLinks } from '../src/generation/item-links.js';
import { itemSetting, itemPlacement } from '../src/generation/item-settings.js';
import { locationRules } from '../src/generation/location-exploration.js';

const world = createExplorationDemoWorld();
const campaign = createExplorationCampaign('The Shattered Marches', {
  random: randomFor(23, 'items'),
});
const plain = createPeopleProfile('Dales');
const context = monsterContext(world, '-1,2');
const rng =
  (...values) =>
  () =>
    values.shift() ?? 0;
const tiers = ['mundane', 'distinctive', 'exceptional'];
function place(name, tags, extra = {}) {
  return {
    type: 'location',
    id: 'place',
    key: context.key,
    q: context.q,
    r: context.r,
    placeName: name,
    placeTags: tags.split(' '),
    descriptors: [],
    sentence: 'A ' + name + '.',
    ...extra,
  };
}
const inn = place('tavern', 'inn tavern');
const named =
  /\b(?:dragons?|griffons?|unicorns?|direwolves|direwolf|basilisks?|hippogriffs?|pegasus|pegasi|cockatrices?|wyverns?|wyrms?|phoenix(?:es)?|mermaids?|goblins?|dwarven|elven)\b/i;

test('all terrain, landmark and setting sources supply three tiers, placement and descriptive creature names', () => {
  const sources = new Set(data.items.flatMap((row) => row.sources));
  const sites = new Set(world.cells.flatMap((cell) => monsterContext(world, cell.key).sites));
  assert.equal(sites.size, 16);
  for (const key of [
    ...sites,
    'village',
    'town',
    'city',
    'waterfront',
    'meadow',
    'lightforest',
    'denseforest',
    'mountains',
    'wetlands',
    'river',
    'lake',
    'sea',
    'road',
    'farmlands',
    'vineyard',
    'wilderness',
  ])
    assert.ok(sources.has(key), key);
  for (const source of sources) {
    for (const tier of tiers) {
      const { choices } = itemPool(source, tier, context, [], plain);
      assert.ok(choices.length, source + ' ' + tier);
      const text = itemPlacement(
        source,
        source.startsWith('@') ? inn : null,
        choices[0].item,
        () => 0,
      );
      assert.doesNotMatch(text, /#|undefined/);
    }
  }
  assert.equal(data.oddities.length, 20);
  for (const item of data.oddities)
    for (const source of item.sources) assert.ok(sources.has(source), source);
  for (const animal of ANIMAL_RULES.animals)
    assert.doesNotMatch(animal.name + ' ' + animal.plural, named);
  for (const row of locations.places) assert.doesNotMatch(row.noun + ' ' + row.name, named);
  for (const row of [...data.items, ...data.oddities])
    assert.doesNotMatch(row.noun + ' ' + (row.effect ?? ''), named);
  assert.ok(data.items.some((row) => row.noun === 'skull with three eye sockets'));
});

test('each available slot can yield at most one item per batch, after guaranteed people and a location', () => {
  const roll = (key, values, discoveries = [], count = 3) => {
    let id = 0;
    return generateExplorationEncounters(world, key, campaign, {
      random: rng(...values),
      discoveries,
      count,
      nextId: () => String(++id),
    });
  };
  const town = roll('-1,2', [0.8, 0.12, 0, 0, 0, 0, 0, 0, 0.99, 0.13]);
  assert.deepEqual(
    town.map((row) => row.type),
    ['people', 'location', 'item'],
  );
  assert.deepEqual(
    town.map((row) => row.id),
    ['1', '2', '3'],
  );
  const item = town[2];
  assert.equal(item.settingId, town[1].id);
  assert.equal(item.source, '@inn');
  assert.match(item.sentence, /tavern/);
  assert.equal(item.weight, 0);
  assert.equal(item.countsTowardWeight, false);
  assert.equal(
    explorationChoices(world, context.key, campaign, { discoveries: town }).budget.used,
    0,
  );
  assert.deepEqual(
    roll('-3,2', [0.5, 0.4]).map((row) => row.type),
    ['people', 'people', 'item'],
  );
  assert.deepEqual(
    roll('-3,2', [0.5, 0.4], [], 2).map((row) => row.type),
    ['people', 'people'],
  );
  assert.equal(explorationChoices(world, '-4,0', campaign).itemChance, 0);
  const forest = explorationChoices(world, '3,-4', campaign, { count: 1 });
  const boundary = forest.monsterChance + forest.locationChance;
  const batch = roll('3,-4', [0.135]);
  assert.deepEqual(
    batch.map((row) => row.type),
    ['item', 'monster', 'animal'],
  );
  assert.equal(batch[1].budgetBefore.used, 0);
  assert.equal(roll('3,-4', [boundary + 0.01], [], 1)[0].type, 'item');
  assert.equal(
    roll('3,-4', [boundary + (1 - forest.locationChance) * forest.itemChance + 0.001], [], 1)[0]
      .type,
    'animal',
  );
});

test('the newest accessible local place wins once, at 85% now or 50% on a later visit', () => {
  const lab = place('alchemist’s laboratory', 'room study', { id: 'lab' });
  const gone = place('library', 'hall study', { id: 'gone', key: '3,1', q: 3, r: 1 });
  const inaccessible = [
    place('tomb', 'grave sealed'),
    place('drowned temple', 'temple submerged'),
    place('floating garden', 'garden floating'),
    { ...inn, descriptors: ['flooded'] },
  ];
  for (const row of inaccessible) assert.equal(itemSetting(row), undefined);
  const local = [inn, lab, gone, ...inaccessible];
  const saved = structuredClone(local);
  function draw(chance, fresh) {
    return drawItem(context, new Set(), plain, local, fresh, rng(0.65, chance));
  }
  assert.equal(draw(0.849, 'lab').settingId, 'lab');
  assert.equal(draw(0.85, 'lab').settingId, undefined);
  assert.equal(draw(0.499).source, '@lab');
  assert.equal(draw(0.5).settingId, undefined);
  assert.deepEqual(local, saved);
  for (const [name, tags, expected] of [
    ['underground crypt', 'grave room underground', '@grave'],
    ['library', 'hall study', '@study'],
    ['royal apartments', 'room royal secret', '@royal'],
    ['secret meeting cellar', 'room cellar secret', '@cellar'],
    ['hidden room', 'room secret', '@secret'],
    ['waterfall', 'falls cavern', '@falls'],
    ['shipwreck', 'wreck', '@wreck'],
    ['tasting hall', 'hall wine', '@wine'],
    ['guardroom', 'guard room', undefined],
    ['fountain', 'well', undefined],
  ])
    assert.equal(itemSetting(place(name, tags)), expected);
});

test('nest evidence uses the visible parent, never a hidden or passing creature', () => {
  const owner = {
    type: 'monster',
    site: 'nest',
    key: context.key,
    mode: 'encounter',
    activityId: 'nest/nest-lining',
    numberId: 'single',
    adjectiveIds: ['cloven-hoofed', 'cunning'],
  };
  const contents = (row) =>
    tiers.flatMap((tier) =>
      itemPool('nest', tier, context, [row], plain).choices.map((c) => c.item),
    );
  const hasEgg = (row) => contents(row).some((item) => item.tags.includes('eggs'));
  assert.ok(!hasEgg(owner));
  assert.ok(!contents(owner).some((row) => row.tags.includes('prey')));
  assert.ok(hasEgg({ ...owner, mode: 'sign', adjectiveIds: null }));
  assert.ok(hasEgg({ ...owner, activityId: 'nest/travel' }));
  const hunter = { ...owner, adjectiveIds: ['serpentine', 'flesh-eating'] };
  assert.ok(hasEgg(hunter));
  assert.ok(contents(hunter).some((row) => row.tags.includes('prey')));
});

test('item clues need real discoveries within two hexes, are never inferred from signs and can be followed back', () => {
  const target = {
    type: 'people',
    personTags: ['trader'],
    id: 'merchant',
    key: '1,2',
    q: 1,
    r: 2,
    activity: 'asking about a missing delivery',
    sentence: 'A merchant is asking about a missing delivery.',
  };
  const source = place('prison cell', 'prison room', { key: '0,2', q: 0 });
  const monster = {
    ...target,
    id: 'beast',
    type: 'monster',
    adjectiveIds: ['goat-headed', 'cunning'],
    nameId: 'creature',
    numberId: 'single',
    mode: 'encounter',
  };
  const evidence = [target, source, monster];
  const copy = structuredClone(evidence);
  const links = (source, tier, entries = evidence) => itemLinks(context, entries, source, tier);
  assert.ok(links('road', 'mundane').some((row) => row.target === source));
  assert.match(links('abbey', 'exceptional')[0].text, /goat-headed creature/);
  assert.equal(
    links('abbey', 'exceptional', [{ ...monster, mode: 'sign', adjectiveIds: null }]).length,
    0,
  );
  assert.equal(links('road', 'distinctive', [{ ...target, q: 2, key: '2,2' }]).length, 0);
  assert.equal(links('@lab', 'distinctive').length, 0);
  assert.match(
    links('@grave', 'distinctive', [
      { ...target, descriptors: ['wearing a ring bearing the family crest'] },
    ])[0].item.noun,
    /coffin/,
  );
  assert.match(
    links('lightforest', 'mundane', [
      { ...target, activity: 'describing a missing child’s wooden horse' },
    ])[0].item.noun,
    /wooden horse/,
  );
  const item = drawItem(context, new Set(), plain, [target], undefined, rng(0.65, 0, 0.24));
  assert.equal(item.relatedDiscoveryId, target.id);
  assert.equal(item.relatedKey, target.key);
  assert.match(item.sentence, /chest.*missing shipment.*two hexes away/);
  assert.ok(
    !drawItem(context, new Set(), plain, [target], undefined, rng(0.65, 0, 0.25))
      .relatedDiscoveryId,
  );
  assert.equal(links('road', 'distinctive', [target, { ...item, type: 'item' }]).length, 0);
  assert.deepEqual(copy, evidence);
});

test('item themes, fresh choices and campaign-unique curiosities retain their geography', () => {
  const pool = (source, profile, history = []) =>
    itemPool(source, 'distinctive', context, history, profile).choices;
  const marches = campaign.people;
  const weight = (source, name, profile) =>
    pool(source, profile).find((row) => row.item.noun === name)?.weight;
  assert.equal(weight('watchtower', 'disputed border deed', marches), 7);
  assert.equal(weight('watchtower', 'disputed border deed', plain), undefined);
  assert.equal(weight('lake', 'disputed border deed', marches), undefined);
  assert.equal(weight('watchtower', 'captain’s badge', marches), 3);
  const old = { ...context, type: 'item', itemName: 'captain’s badge' };
  assert.ok(!pool('watchtower', marches, [old]).some((row) => row.item.noun === old.itemName));
  const seen = data.oddities.map((row) => ({
    type: 'item',
    itemName: row.noun,
    key: '5,0',
    q: 5,
    r: 0,
  }));
  for (const row of data.oddities) {
    assert.equal(itemPool(row.sources[0], 'exceptional', context, seen, plain).unique.length, 0);
    const desc = describeItem(row, plain, new Set(), () => 0);
    assert.equal(desc.effect, row.effect);
    assert.deepEqual([...desc.prefixes, ...desc.suffixes], []);
  }
});

function distinctiveFind(...cells) {
  const map = {
    cells: cells.map((cell, q) => ({
      q,
      r: 0,
      key: q + ',0',
      terrain: 'meadow',
      elevation: 0,
      ...cell,
    })),
  };
  const here = monsterContext(map, '0,0');
  const { features } = locationRules(map, here, campaign.people);
  return (...rolls) =>
    drawItem(here, features, campaign.people, [], undefined, rng(...rolls), 'distinctive');
}

test('gear is more likely on and around military sites but everyday finds stay in the majority', () => {
  const gear = (item) => item.itemTags.includes('gear');
  for (const kind of ['battlefield', 'stronghold']) {
    const site = { pointsOfInterest: [{ kind }] };
    const at = distinctiveFind(site);
    const near = distinctiveFind({}, site);
    const far = distinctiveFind({}, {}, site);
    // Choose the landmark or terrain first, then probe both sides of the gear roll.
    assert.ok(gear(at(0, 0, 0.299)));
    assert.ok(!gear(at(0, 0, 0.3)));
    assert.ok(gear(near(0, 0.119)));
    assert.ok(!gear(near(0, 0.12)));
    assert.equal(near(0, 0).source, 'meadow');
    assert.ok(gear(far(0, 0.029)));
    assert.ok(!gear(far(0, 0.03)));
    const pool = (history) => itemPool(kind, 'distinctive', context, history, campaign.people);
    const seen = pool([]).choices.map(({ item }) => ({
      ...context,
      type: 'item',
      itemName: item.noun,
    }));
    assert.ok(pool(seen).choices.some((row) => !row.item.tags.includes('gear')));
  }
});

test('special gear placements require their own terrain and keep the story together', () => {
  const shore = distinctiveFind({}, { terrain: 'open water', water: 'lake' });
  assert.match(shore(0.99, 0).sentence, /shallows of the lake.*sword/);
  for (const terrain of ['light forest', 'dense forest']) {
    const forest = distinctiveFind({ terrain });
    assert.match(forest(0, 0, 0.999).sentence, /trunk of a tree.*axe/);
  }
  const field = distinctiveFind({ pointsOfInterest: [{ kind: 'battlefield' }] });
  assert.match(field(0, 0, 0, 0.999).sentence, /old skeleton.*helmet/);
  const meadow = itemPool('meadow', 'distinctive', context, [], plain);
  assert.ok(!meadow.gear.some(({ item }) => /skeleton|trunk|shallows/.test(item.placement)));
});

test('tier and descriptor rolls allow plain, layered and uncanny finds without conflicting materials or effects', () => {
  const random = randomFor(723, 'items');
  const results = Array.from({ length: 5000 }, () =>
    drawItem(context, new Set(), plain, [], undefined, random),
  );
  for (const [tier, expected] of Object.entries({
    mundane: 0.3,
    distinctive: 0.65,
    exceptional: 0.05,
  }))
    assert.ok(
      Math.abs(results.filter((row) => row.itemTier === tier).length / results.length - expected) <
        0.025,
    );
  const words = new Set();
  const odd = new Set(
    [...data.prefixes, ...data.suffixes]
      .filter((d) => d.kind === 'eerie' || d.slot === 'eerie' || d.slot === 'power')
      .map((d) => d.text),
  );
  const flags = new Set();
  for (const row of data.items)
    for (let i = 0; i < 30; i++) {
      const { description, prefixes, suffixes } = describeItem(
        row,
        i % 2 ? plain : campaign.people,
        new Set(),
        random,
      );
      if (!prefixes.length && !suffixes.length) flags.add('plain');
      if (prefixes.length === 3) flags.add('triple');
      if (suffixes.length === 2) flags.add('double');
      for (const word of [...prefixes, ...suffixes]) words.add(word);
      assert.ok(prefixes.length <= 3 && suffixes.length <= 2);
      assert.ok(
        [...prefixes, ...suffixes].filter((text) => odd.has(text)).length <=
          (row.tags.includes('magic') ? 0 : 1),
        description,
      );
      if (prefixes.includes('rusty')) assert.ok(row.tags.includes('iron'), description);
      if (prefixes.includes('broken')) assert.ok(!row.tags.includes('cloth'), description);
      if (row.tags.includes('empty')) assert.doesNotMatch(description, /filled with|containing/);
      if (row.tags.includes('pristine'))
        assert.doesNotMatch(description, /missing piece|cracked|dirty cloth/);
      assert.doesNotMatch(
        description,
        /undefined|null|\b(an [bcdfghjklmnpqrstvwxyz]|a [aeio])|\b(\w+) \2\b|\b(?:new|pristine) (?:broken|cracked)|new ancient\b/i,
      );
    }
  assert.equal(flags.size, 3);
  assert.ok(words.has('that always feels wet when touched'));
});

test('every magical suffix has an eligible base object and both example descriptions can be built', () => {
  const possible = new Set();
  const descriptions = new Set();
  for (const item of data.items.filter(
    (item) => item.tier === 'exceptional' || item.tags.includes('wet'),
  )) {
    // Walk the weighted suffix table with no prefixes and no second detail.
    for (let i = 0; i < 100; i++) {
      const row = describeItem(item, plain, new Set(), rng(0.99, 0, i / 100, 0.99));
      for (const word of row.suffixes) possible.add(word);
      descriptions.add(row.description);
    }
  }
  for (const row of data.suffixes.filter((row) => row.slot === 'power'))
    assert.ok(possible.has(row.text), row.text);
  assert.ok(descriptions.has('a clay monster figurine that always feels wet when touched'));
  const golden = data.items.find((row) => row.noun === 'golden ring');
  for (let i = 0; i < 100; i++)
    descriptions.add(
      describeItem(golden, plain, new Set(), rng(0, i / 100, 0.99, 0.99)).description,
    );
  assert.ok(descriptions.has('an ancient golden ring'));
});

test('wilderness clues reflect local habitats and earlier discoveries without inventing unseen animals', () => {
  const bird = {
    type: 'animal',
    id: 'raven',
    mode: 'sighting',
    form: 'single',
    speciesId: 'raven',
    sentence: 'A raven flies overhead.',
    q: 0,
    r: 2,
    key: '0,2',
  };
  const fish = {
    ...bird,
    id: 'fish',
    speciesId: 'pike',
    sentence: 'A pike swims in shallow water.',
  };
  const beast = {
    ...bird,
    type: 'monster',
    id: 'beast',
    nameId: 'creature',
    adjectiveIds: ['goat-headed', 'cunning'],
    numberId: 'single',
    sentence: 'A cunning goat-headed creature is resting.',
  };
  const map = place('hidden pool', 'pool', { key: '1,2', q: 1 });
  const links = (source, tier = 'mundane') =>
    itemLinks(context, [bird, fish, beast, map], source, tier);
  const river = links('river');
  assert.ok(river.some((link) => link.target === bird && link.item.tags.includes('feather')));
  assert.ok(river.some((link) => link.target === fish && link.item.tags.includes('fishing')));
  assert.ok(!links('mountains').some((link) => link.target === fish));
  assert.ok(!links('sea').some((link) => link.target === fish));
  assert.ok(
    links('mountains', 'distinctive').some(
      (link) => link.target === map && link.text.includes('hidden pool'),
    ),
  );
  assert.ok(
    links('wetlands', 'distinctive').some(
      (link) => link.target === beast && link.item.noun === 'clay monster figurine',
    ),
  );
  assert.equal(
    itemLinks(context, [{ ...bird, mode: 'sign', speciesId: undefined }], 'river', 'mundane')
      .length,
    0,
  );
});
