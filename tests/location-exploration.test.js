import test from 'node:test';
import assert from 'node:assert/strict';
import catalogue from '../src/data/location-rules.js';
import { createExplorationDemoWorld } from '../src/generation/exploration-demo-world.js';
import {
  createExplorationCampaign,
  explorationChoices,
  generateExplorationEncounters,
} from '../src/generation/hex-exploration.js';
import { createPeopleProfile } from '../src/generation/people-scenes.js';
import { drawLocation, locationRules } from '../src/generation/location-exploration.js';
import { creatureSetting, peopleSetting } from '../src/generation/location-settings.js';
import {
  monsterContext,
  annotateMonsterConnections,
} from '../src/generation/monster-exploration.js';
import { randomFor } from '../src/generation/seed.js';

const world = createExplorationDemoWorld();
const profile = createPeopleProfile('Dales');
const context = (key) => monsterContext(world, key);
const read = (key, p = profile, history = []) => locationRules(world, context(key), p, history);
function fixture(here = {}, nearby = [], history = []) {
  const cells = [here, ...nearby].map((cell, q) => ({
    q,
    r: 0,
    key: q + ',0',
    terrain: 'meadow',
    elevation: 0,
    ...cell,
  }));
  const map = { cells };
  return locationRules(map, monsterContext(map, '0,0'), profile, history);
}
const draw = (rules, random, occupied = false) =>
  drawLocation(
    rules,
    { key: '0,0', q: 0, r: 0 },
    { used: 0, cap: 1 },
    occupied,
    random,
    () => 'place',
  );
const has = (rules, id) => rules.choices.some((row) => row.place.id === id);
const lake = { water: 'lake', terrain: 'open water' };
const river = { water: 'river', terrain: 'river' };
const road = { exits: 3 };

test('a single location check uses the strongest signal, reserving road reductions for ordinary land', () => {
  for (const [key, expected] of Object.entries({
    '-3,0': 0.25,
    '-1,2': 0.28,
    '-3,2': 0.3,
    '0,0': 0.22,
    '-1,-2': 0.18,
    '0,3': 0.16,
    '3,-4': 0.2,
    '0,-1': 0,
    '-4,0': 0,
  })) {
    assert.equal(read(key).chance, expected, key);
  }
  for (const [terrain, chance] of Object.entries({
    meadow: 0.06,
    farmlands: 0.05,
    lightforest: 0.08,
    denseforest: 0.1,
    mountains: 0.13,
    wetlands: 0.12,
  })) {
    assert.equal(fixture({ terrain }, [{ pointOfLight: { type: 'village' } }]).chance, chance);
  }
  assert.equal(fixture({ terrain: 'farmlands', road }).chance, 0.04);
  assert.equal(fixture({ terrain: 'light forest', road }).chance, 0.06);
  assert.equal(fixture({ road }).chance, 0.04);
  assert.equal(fixture({ road }, [lake]).chance, 0.22);
  assert.equal(fixture({ road, pointsOfInterest: [{ kind: 'abbey' }] }).chance, 0.25);
  assert.equal(fixture({ road, pointOfLight: { type: 'city' } }).chance, 0.3);
  assert.equal(fixture({}, [river]).chance, 0.18);
  assert.equal(
    fixture({ road }, [{ pointsOfInterest: [{ kind: 'abbey' }] }]).choices.some(
      (row) => row.source === 'abbey',
    ),
    false,
  );
});

test('each of the sixteen landmarks has all three tiers and dominates its surroundings', () => {
  const random = randomFor(42, 'landmarks');
  const sites = new Set();
  for (const { key } of world.cells) {
    const [site] = context(key).sites;
    if (!site) continue;
    sites.add(site);
    const rules = read(key);
    assert.equal(rules.chance, 0.25, site);
    const own = rules.choices.filter((row) => row.source === site);
    assert.equal(new Set(own.map((row) => row.place.tier)).size, 3, site);
    assert.ok(own.length >= 6);
    let count = 0;
    for (let i = 0; i < 200; i++) {
      const row = draw(rules, random);
      if (row.source === site) count++;
      assert.ok(!row.countsTowardWeight && !row.weight);
      assert.doesNotMatch(
        row.sentence,
        /undefined|null|\bA [aeio]|\bAn (?:university|[bcdfghjklmnpqrstvwxyz])/,
      );
    }
    assert.ok(count >= 135 && count <= 185, site + ' ' + count);
  }
  assert.equal(sites.size, 16);
});

test('terrain, river relief, crossings, vineyards and actual islands constrain the catalogue', () => {
  assert.equal(has(fixture(river), 'waterfall'), false);
  assert.equal(has(fixture(river, [{ terrain: 'mountains', elevation: 3 }]), 'waterfall'), true);
  assert.equal(has(fixture({ terrain: 'mountains', elevation: 3 }), 'waterfall'), false);
  assert.equal(has(fixture({ terrain: 'dense forest', elevation: 3 }, [river]), 'waterfall'), true);
  assert.equal(has(fixture(river), 'gravel-island'), false);
  assert.ok(has(fixture({ ...river, hasIsland: true }), 'gravel-island'));
  assert.ok(!has(read('-1,-1'), 'shallow-ford'));
  assert.ok(!has(fixture({}, [lake]), 'small-island'));
  assert.ok(has(fixture({}, [lake, { islandId: 'i' }]), 'small-island'));
  assert.ok(!has(fixture({ pointOfLight: { type: 'city' } }), 'shipyard'));
  assert.ok(has(read('-3,2'), 'shipyard'));
  assert.ok(!has(read('-1,3'), 'grape-press'));
  assert.ok(has(read('0,3'), 'grape-press'));
  assert.ok(!has(fixture({ terrain: 'meadow' }), 'hidden-room'));
  const nest = { pointsOfInterest: [{ kind: 'lair', variant: 'nest' }] };
  const owner = {
    type: 'monster',
    site: 'nest',
    activityId: 'nest/nest-lining',
    mode: 'encounter',
    key: '0,0',
    numberId: 'single',
    adjectiveIds: ['cloven-hoofed', 'cunning'],
  };
  assert.ok(!has(fixture(nest, [], [owner]), 'enormous-communal-nesting-ground'));
  assert.ok(
    has(
      fixture(nest, [], [{ ...owner, mode: 'sign', adjectiveIds: null }]),
      'enormous-communal-nesting-ground',
    ),
  );
});

test('name-specific discoveries and weights honour their source and two-step repetition falloff', () => {
  const marches = createPeopleProfile('The Shattered Marches');
  const key = '3,1';
  const inspect = (p, history = []) => read(key, p, history).choices;
  const weight = (p, id, history) => inspect(p, history).find((row) => row.place.id === id)?.weight;
  assert.equal(weight(profile, 'disputed-boundary-stone'), undefined);
  assert.equal(weight(marches, 'disputed-boundary-stone'), 7);
  assert.equal(weight(marches, 'guardroom'), 3 * weight(profile, 'guardroom'));
  assert.equal(
    weight(marches, 'guardroom', [{ type: 'location', q: 3, r: 1, placeId: 'guardroom' }]),
    undefined,
  );
  for (const [steps, factor] of [
    [1, 0.15],
    [2, 0.45],
    [3, 1],
  ]) {
    assert.equal(
      weight(marches, 'guardroom', [
        { type: 'location', q: 3 - steps, r: 1, placeId: 'guardroom' },
      ]),
      3 * factor,
    );
  }
  assert.ok(!has(read('3,-4', marches), 'disputed-boundary-stone'));
  const all = inspect(profile).map(({ place }) => ({
    type: 'location',
    q: 3,
    r: 1,
    placeId: place.id,
  }));
  assert.equal(read(key, profile, all).chance, 0);
});

test('location tiers, descriptors, exceptional details and occupancy match their conditional targets', () => {
  const rules = read('-3,2', createPeopleProfile('The Hallowed Crownlands'));
  const rng = randomFor(133, 'levels');
  const rows = Array.from({ length: 6000 }, () => draw(rules, rng));
  const eligible = rows.filter((row) => !row.placeTags.includes('complete'));
  assert.ok(rows.every((row) => !row.placeTags.includes('complete') || !row.descriptors.length));
  const ordinary = rows.filter(
    (row) => row.locationTier !== 'exceptional' && row.descriptors.length,
  );
  for (const [tier, expected] of Object.entries({
    mundane: 0.35,
    distinctive: 0.55,
    exceptional: 0.1,
  })) {
    assert.ok(
      Math.abs(rows.filter((row) => row.locationTier === tier).length / rows.length - expected) <
        0.02,
    );
  }
  assert.ok(
    Math.abs(eligible.filter((row) => row.descriptors.length).length / eligible.length - 0.75) <
      0.02,
  );
  assert.ok(
    Math.abs(ordinary.filter((row) => row.exceptionalDescriptor).length / ordinary.length - 0.05) <
      0.015,
  );
  assert.ok(rows.some((row) => row.descriptors.length === 2));
  assert.ok(rows.some((row) => row.themed));
  assert.ok(
    rows.every(
      (row) =>
        row.descriptors.length <= 2 &&
        !(row.exceptionalDescriptor && row.locationTier === 'exceptional'),
    ),
  );
  const occupied = new Set(
    catalogue.descriptors.filter((row) => row.needs.includes('occupied')).map((row) => row.text),
  );
  assert.ok(rows.every((row) => row.descriptors.every((text) => !occupied.has(text))));
  const tavern = { ...rules, choices: rules.choices.filter((row) => row.place.id === 'tavern') };
  assert.ok(
    Array.from({ length: 500 }, () => draw(tavern, rng, true)).some((row) =>
      row.descriptors.includes('crowded'),
    ),
  );
});

test('location settings refer to real discoveries and respect profession, access, size, habitat and clue secrecy', () => {
  const site = (tags, placeName) => ({
    type: 'location',
    id: 'place',
    placeName,
    placeTags: tags.split(' '),
    descriptors: [],
  });
  const fresh = new Set(['place']);
  const people = (role, place, roll = 0, now = fresh) =>
    peopleSetting(new Set([role]), 'mundane', [place], now, () => roll);
  const cemetery = site('grave', 'small cemetery');
  assert.match(people('monk', cemetery).text, /tending the small cemetery/);
  const tavern = site('inn building', 'tavern');
  assert.equal(people('trader', tavern).text, 'staying at the tavern');
  assert.ok(!people('trader', tavern, 0.4, new Set()));
  assert.ok(people('trader', tavern, 0.39, new Set()));
  assert.ok(!people('trader', { ...tavern, descriptors: ['abandoned'] }));
  const monster = {
    id: 'beast',
    type: 'monster',
    activityId: 'sleep',
    numberId: 'single',
    adjectiveIds: ['cloven-hoofed', 'cunning'],
    nameId: 'creature',
    mode: 'encounter',
  };
  const mill = site('mill empty', 'abandoned windmill');
  const at = (creature, place) => creatureSetting(creature, [place], [place], () => 0);
  const atMill = at(monster, mill);
  assert.equal(atMill.settingId, mill.id);
  const [shown] = annotateMonsterConnections([{ ...monster, ...atMill }]);
  assert.match(shown.sentence, /sleeps in the abandoned windmill/);
  assert.doesNotMatch(at({ ...monster, numberId: 'pack' }, mill).sentence, /in the abandoned/);
  assert.ok(!at({ ...monster, mode: 'sign', adjectiveIds: null }, mill));
  assert.ok(!at(monster, site('sealed room', 'tomb')));
  const deer = {
    type: 'animal',
    scene: 'ground',
    activityId: 'graze-here',
    locationId: 'here',
    sentence: 'A deer grazes here.',
  };
  assert.match(
    at(deer, site('field', 'wildflower field')).sentence,
    /grazes in the grass near the wildflower field/,
  );
  const grove = site('grove', 'grove');
  for (const [activityId, sentence, expected] of [
    [
      'browse-the-undergrowth-here',
      'A deer browses the undergrowth here.',
      'A deer browses the undergrowth near the grove.',
    ],
    [
      'hide-in-the-undergrowth-here',
      'A deer hides here.',
      'A deer hides in the undergrowth near the grove.',
    ],
  ])
    assert.equal(at({ ...deer, activityId, sentence }, grove).sentence, expected);
  assert.ok(!at(deer, tavern));
  assert.ok(!at({ ...deer, scene: 'water' }, cemetery));
  const trout = {
    type: 'animal',
    scene: 'water',
    activityId: 'swim-in-the-shallows',
    speciesId: 'trout',
    locationId: 'nearby-waters',
    sentence: 'A trout swims in the waters nearby.',
  };
  const pier = { ...site('dock', 'pier'), source: 'lake' };
  assert.match(at(trout, pier).sentence, /near the pier/);
  assert.ok(!at(trout, { ...pier, source: 'sea' }));
});

test('one slot per location, with people linked across the same batch and a later visit', () => {
  const campaign = createExplorationCampaign('Dales', { random: randomFor(30, 'pool') });
  const key = '-3,2';
  const roll = (history, values, count = 3) =>
    generateExplorationEncounters(world, key, campaign, {
      discoveries: history,
      random: () => values.shift() ?? 0,
      count,
    });
  const square = () => [0.5, 0.1, 0, 0, 0, 0, 0, 0, 0.99];
  const first = roll([], square());
  assert.deepEqual(
    first.map((row) => row.type),
    ['people', 'people', 'location'],
  );
  const place = first[2];
  assert.ok(first.some((row) => row.settingId === place.id));
  const copy = structuredClone(first);
  const second = roll(first, square());
  assert.notEqual(place.placeId, second[2].placeId);
  assert.deepEqual(first, copy);
  // A second visit can use the square without repeating the first activity.
  const revisit = roll(first, [0, 0, 0, 0.8], 2);
  assert.ok(revisit.some((row) => row.settingId === place.id));
  assert.equal(explorationChoices(world, key, campaign, { discoveries: first }).budget.used, 0);
  assert.deepEqual(
    roll([], [], 3).map((row) => row.type),
    ['people', 'people', 'people'],
  );
});
