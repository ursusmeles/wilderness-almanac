import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MONSTER_RULES as rules,
  MONSTER_CONNECTION_SENTENCE,
  annotateMonsterConnections,
  compatibleMonsterTraits,
  composeMonster,
  createMonsterCampaign,
  drawMonsterEncounter,
  generateMonsterEncounters,
  monsterChoices,
  monsterActivityProbabilities,
  monsterContext,
  monsterProbability,
  monsterWeight,
  monsterWeightChance,
} from '../src/generation/monster-exploration.js';
import {
  createExplorationCampaign,
  explorationChoices,
  generateExplorationEncounters,
} from '../src/generation/hex-exploration.js';
import { createExplorationDemoWorld } from '../src/generation/exploration-demo-world.js';
import { POI_RULES } from '../src/generation/points-of-interest.js';
import { animalContext, animalWeightBudget } from '../src/generation/animal-context.js';
import { animalChoices } from '../src/generation/animal-exploration.js';
import { generateDressing } from '../src/generation/world.js';
import { prepareMap } from '../src/generation/presentation.js';
import { distance } from '../src/generation/hex.js';
import { randomFor } from '../src/generation/seed.js';
import {
  peopleRules,
  rollPeopleCount,
  relatePeople,
} from '../src/generation/people-exploration.js';
import { nextTrailKey, trailClue } from '../src/generation/exploration-trails.js';
import { describeCreature } from '../src/generation/exploration-scenes.js';
import { canonicalExplorationActivity } from '../src/generation/exploration-activities.js';

const trait = (id) => rules.adjectives.find((row) => row.id === id);
const number = (id) => rules.numbers.find((row) => row.id === id);
const activity = (id) => rules.activities.find((row) => row.id === id);
const name = (id) => rules.names.find((row) => row.id === id);
const bare = (terrain = 'meadow', extra = {}) => ({
  cells: [{ q: 0, r: 0, key: '0,0', terrain, ...extra }],
});
const campaign = createMonsterCampaign('Enchanted mycelium woods', {
  random: randomFor('monsters', 'pool'),
});
const all = {
  version: rules.version,
  pool: rules.adjectives.map((row) => ({ id: row.id, chance: row.chance })),
};
function formsFor(world, ...ids) {
  const profile = { version: rules.version, pool: ids.map((id) => ({ id, chance: 1 })) };
  return monsterChoices(world, '0,0', profile).anchors[0]?.partners[0].pair.forms ?? [];
}
const parent = {
  id: 'parent',
  type: 'monster',
  key: '1,0',
  q: 1,
  r: 0,
  adjectiveIds: ['goat-headed', 'blood-sucking'],
  numberId: 'pack',
  nameId: 'creature',
  activityId: 'travel',
  weight: 1,
  countsTowardWeight: false,
  origin: 'ordinary',
  baseSentence: 'A pack of goat-headed, blood-sucking creatures travel through here.',
};

test('campaign preferences and discoveries draw fresh randomness on the same map seed', (t) => {
  const world = createExplorationDemoWorld();
  let value = 0;
  t.mock.method(Math, 'random', () => value);
  const first = createExplorationCampaign(world.name);
  const roll = (profile) => generateExplorationEncounters(world, '3,-4', profile, { count: 1 })[0];
  assert.equal(roll(first).type, 'monster');
  value = 0.99;
  const second = createExplorationCampaign(world.name);
  assert.notDeepEqual(first.animals.pool, second.animals.pool);
  assert.notDeepEqual(first.monsters.pool, second.monsters.pool);
  assert.equal(roll(second).type, 'animal');
  assert.equal(roll(first).type, 'animal', 'existing profiles also use fresh encounter rolls');
});

test('cached compatibility preserves each campaign’s trait order and handles mutable copies', () => {
  const world = bare('mountains');
  const pool = (ids) => ({
    version: rules.version,
    pool: ids.map((id) => ({ id, chance: 1 })),
  });
  const order = (profile) => monsterChoices(world, '0,0', profile).anchors.map(({ row }) => row.id);
  const ids = ['moonlit', 'mycelium-veined'];
  assert.deepEqual(order(pool(ids.toReversed())), ids.toReversed());
  const restored = pool(ids);
  assert.deepEqual(order(restored), ids);
  restored.pool[0].id = 'winged';
  assert.deepEqual(order(restored), ['winged', 'mycelium-veined']);
  const profile = createExplorationCampaign('Quiet realm');
  assert.ok(Object.isFrozen(profile));
  assert.throws(() => profile.animals.preferred.pop(), TypeError);
  assert.throws(() => (profile.monsters.pool[0].id = 'winged'), TypeError);
  assert.throws(() => (profile.animals.pool[0].chance = 0), TypeError);
});

test('checking monster presence leaves full choices and cached habitats intact', () => {
  const world = bare();
  const profile = {
    version: rules.version,
    pool: ['moonlit', 'mycelium-veined', 'winged'].map((id) => ({ id, chance: 1 })),
  };
  const choices = () => monsterChoices(world, '0,0', profile);
  const first = choices();
  assert.ok(first.available);
  first.context.terrain = 'denseforest';
  first.context.sites.push('abbey');
  first.budget.used = 10;
  const expected = monsterChoices(world, '0,0', { ...profile }).pairs;
  assert.equal(expected.length, 3);
  assert.deepEqual(first.pairs, expected);
  assert.deepEqual(choices().pairs, expected);
});

test('mixed draws use the inspected forest budget and one ID per discovery', () => {
  const world = createExplorationDemoWorld();
  const profile = createExplorationCampaign('Quiet realm', { random: randomFor(14, 'pool') });
  const key = '3,-4';
  const state = explorationChoices(world, key, profile);
  assert.equal(state.animals.context.wilderness, 1);
  assert.equal(state.budget.cap, 0.78);
  assert.deepEqual(state.animals.budget, state.monsters.budget);
  assert.deepEqual(
    animalChoices(world, key, profile.animals, { weightThreshold: 0.6 }).budget,
    state.budget,
  );
  let id = 0;
  const result = generateExplorationEncounters(world, key, profile, {
    random: () => 0.08,
    nextId: () => String(++id),
  });
  assert.deepEqual(
    result.map((entry) => entry.id),
    ['1', '2', '3'],
  );
  assert.deepEqual(
    result.map((entry) => entry.type),
    ['location', 'monster', 'animal'],
  );
  let used = 0;
  for (const entry of result) {
    assert.deepEqual(entry.budgetBefore, { used, cap: state.budget.cap });
    used += entry.weight;
  }
});

test('the snapshot has 118 distinct traits and promotes every fey/fungal trait to primary', () => {
  assert.equal(rules.adjectives.length, 118);
  assert.equal(new Set(rules.adjectives.map((row) => row.id)).size, 118);
  assert.deepEqual(
    Object.fromEntries(
      ['original', 'supporting', 'animal likeness'].map((pool) => [
        pool,
        rules.adjectives.filter((row) => row.pool === pool).length,
      ]),
    ),
    { original: 78, supporting: 20, 'animal likeness': 20 },
  );
  for (const row of rules.adjectives.filter((row) =>
    row.grants.some((tag) => ['fey', 'fungal'].includes(tag)),
  ))
    assert.equal(row.pool, 'original', row.id);
  assert.ok(!rules.numbers.some((row) => row.id === 'host'));
  for (const id of ['search', 'reside', 'sighting', 'travel', 'pillage']) assert.ok(activity(id));
  assert.ok(Object.isFrozen(rules.adjectives[0]));
});

test('campaigns freeze 60 distinct traits, quota coverage and one category preference', () => {
  for (let i = 0; i < 20; i++) {
    const profile = createMonsterCampaign(i % 2 ? 'Enchanted mycelium woods' : 'Haunted graves', {
      random: randomFor(`profile-${i}`, 'pool'),
    });
    assert.equal(profile.pool.length, 60);
    assert.equal(new Set(profile.pool.map((row) => row.id)).size, 60);
    assert.ok(['fey', 'fungal', 'undead'].includes(profile.theme));
    assert.equal(profile.preferred, undefined);
    assert.ok(profile.pool.some((row) => row.id === 'diminutive'));
    for (const tags of [
      ['fey'],
      ['fungal'],
      ['undead'],
      ...['wind', 'water', 'earth', 'fire'].map((element) => [`element-${element}`]),
    ])
      assert.ok(
        profile.pool.some((row) => trait(row.id).grants.some((tag) => tags.includes(tag))),
        tags.join('/'),
      );
    for (const [pool, count] of Object.entries(rules.settings.quotas))
      assert.equal(profile.pool.filter((row) => trait(row.id).pool === pool).length, count);
    for (const row of profile.pool)
      assert.ok(
        profile.pool.some((other) => compatibleMonsterTraits(trait(row.id), trait(other.id))),
      );
    assert.deepEqual(JSON.parse(JSON.stringify(profile)), profile);
  }
  assert.throws(() => createMonsterCampaign(''), /map name/);
  assert.throws(() => createMonsterCampaign('Test', { theme: 'bogus' }), /theme/);
});

test('theme preferences apply to categories and animal likeness affects normalized pool shares', () => {
  for (const theme of rules.settings.campaignThemes) {
    const profile = createMonsterCampaign('Test', { theme, random: randomFor(theme, 'pool') });
    assert.equal(profile.theme, theme);
    for (const row of profile.pool)
      assert.equal(
        row.chance,
        trait(row.id).chance *
          (theme !== 'none' && trait(row.id).theme === theme ? rules.settings.themeMultiplier : 1),
      );
  }
  for (const [mapName, expected] of [
    ['Mycelium mire', 'fungal'],
    ['Enchanted wood', 'fey'],
    ['Haunted graves', 'undead'],
    ['Wolf hollow', 'animal likeness'],
    ['Forgotten realm', 'classical'],
    ['Storm furnace', 'elemental'],
  ])
    assert.equal(createMonsterCampaign(mapName).theme, expected);
  const neutral = monsterChoices(bare('mountains'), '0,0', { ...all, theme: 'none' });
  const bestial = monsterChoices(bare('mountains'), '0,0', { ...all, theme: 'animal likeness' });
  const shares = (state) => state.anchors[0].groups.find((g) => g.pool === 'animal likeness').share;
  assert.equal(shares(bestial) / shares(neutral), rules.settings.themeMultiplier);
  assert.equal(createExplorationCampaign('Test', { monsterTheme: 'none' }).monsters.theme, 'none');
});

test('elemental affinity strongly favors the specified terrains, actual shores and cliff edges', () => {
  const score = (world, id) => monsterChoices(world, '0,0', all).traitScores.get(id);
  const meadow = bare(),
    mountain = bare('mountains');
  const cliff = bare('meadow', { elevation: 2 });
  cliff.cells.push({ q: 1, r: 0, key: '1,0', terrain: 'meadow', elevation: 0 });
  assert.equal(monsterContext(cliff, '0,0').hasCliff, true);
  assert.equal(monsterContext(meadow, '0,0').hasCliff, false);
  for (const id of ['bell-lunged', 'wind-hollowed', 'storm-whispering', 'wind-bound']) {
    assert.ok(score(mountain, id) >= score(meadow, id) * 4);
    assert.ok(score(cliff, id) >= score(meadow, id) * 4);
  }
  for (const terrain of ['wetlands', 'light forest', 'farmlands'])
    for (const id of ['mud-hearted', 'clay-sealed', 'root-fingered', 'soil-fed', 'stone-skinned'])
      assert.ok(score(bare(terrain), id) >= score(meadow, id) * 4);
  for (const id of [
    'ash-veined',
    'furnace-born',
    'ember-stitched',
    'coal-hearted',
    'fire-breathing',
  ])
    assert.ok(score(meadow, id) >= score(mountain, id) * 4);
  for (const water of ['lake', 'ocean', 'river']) {
    const shore = bare();
    shore.cells.push({
      q: 1,
      r: 0,
      key: '1,0',
      terrain: water === 'river' ? 'river' : 'open water',
      water,
    });
    for (const id of [
      'salt-veined',
      'mirror-drowned',
      'tide-driven',
      'well-haunting',
      'water-breathing',
    ])
      assert.ok(score(shore, id) >= score(meadow, id) * 4);
  }
  const river = bare('river', { water: 'river' });
  assert.ok(score(river, 'mirror-drowned') >= score(meadow, 'mirror-drowned') * 4);
  assert.equal(monsterChoices(bare('open water', { water: 'lake' }), '0,0', all).available, false);
  assert.equal(compatibleMonsterTraits(trait('wind-bound'), trait('ash-veined')), false);
});

test('ancient constructs cannot lay eggs and elemental activities require real local features', () => {
  const forms = formsFor(bare('mountains'), 'mercury-jointed', 'winged');
  assert.ok(forms.length);
  assert.ok(
    forms.every(
      (form) =>
        form.number.id !== 'brood' && !form.activities.some((row) => row.id === 'laid-eggs'),
    ),
  );
  assert.ok(forms.some((form) => form.activities.some((row) => row.id === 'forgotten-task')));
  const flat = formsFor(bare('meadow'), 'wind-bound', 'uncanny');
  assert.ok(flat.every((form) => !form.activities.some((row) => row.id === 'cliff-song')));
  const cliff = bare('meadow', { elevation: 2 });
  cliff.cells.push({ q: 1, r: 0, key: '1,0', terrain: 'meadow', elevation: 0 });
  assert.ok(
    formsFor(cliff, 'wind-bound', 'uncanny').some((form) =>
      form.activities.some((row) => row.id === 'cliff-song'),
    ),
  );
  assert.ok(
    formsFor(bare('meadow'), 'mirror-drowned', 'uncanny').every(
      (form) => !form.activities.some((row) => row.id === 'silver-ripples'),
    ),
  );
  assert.ok(
    formsFor(bare('river', { water: 'river' }), 'mirror-drowned', 'uncanny').some((form) =>
      form.activities.some((row) => row.id === 'silver-ripples'),
    ),
  );
});

test('ordinary and exceptional actions require the right body, senses, numbers and surroundings', () => {
  const acts = (world, first, second, count = 'single') => {
    const form = formsFor(world, first, second).find((row) => row.number.id === count);
    assert.ok(form, [first, second, count].join('/'));
    return new Set(form.activities.map((row) => row.id));
  };
  const mountain = bare('mountains');
  assert.ok(acts(mountain, 'serpentine', 'shaggy').has('laid-eggs'));
  assert.ok(!acts(mountain, 'owl-headed', 'shaggy').has('laid-eggs'));
  assert.ok(!acts(mountain, 'wind-bound', 'shaggy').has('stretch-wings'));
  assert.ok(acts(mountain, 'winged', 'shaggy').has('stretch-wings'));
  assert.ok(!acts(mountain, 'winged', 'shaggy').has('cliff-roost'));
  assert.ok(!acts(mountain, 'eyeless', 'shaggy').has('keep-watch'));
  assert.ok(!acts(mountain, 'light-shunning', 'scaled').has('bask-in-the-sun-here'));
  assert.ok(!acts(mountain, 'shadow-bodied', 'uncanny').has('sleep'));
  assert.ok(!acts(mountain, 'shaggy', 'uncanny').has('gather'));
  assert.ok(acts(mountain, 'shaggy', 'uncanny', 'horde').has('gather'));
  for (const pair of [
    ['faceless', 'many-eyed'],
    ['faceless', 'iron-toothed'],
    ['boneless', 'bone-plated'],
    ['rotting', 'clay-sealed'],
  ])
    assert.deepEqual(formsFor(mountain, ...pair), []);
  const river = bare('river', { water: 'river' });
  const shore = bare();
  shore.cells.push({ q: 1, r: 0, key: '1,0', terrain: 'open water', water: 'ocean' });
  assert.ok(acts(river, 'web-fingered', 'shaggy').has('drink'));
  assert.ok(!acts(shore, 'web-fingered', 'shaggy').has('drink'));
  assert.ok(!acts(river, 'faceless', 'shaggy').has('drink'));
  assert.ok(!acts(river, 'deathless', 'shaggy').has('drink'));
  assert.ok(acts(river, 'web-fingered', 'shaggy').has('river-circle'));
  assert.ok(!acts(shore, 'web-fingered', 'shaggy').has('river-circle'));
  assert.ok(!acts(river, 'uncanny', 'shaggy').has('river-circle'));
  assert.ok(!acts(bare('wetlands'), 'water-breathing', 'winged').has('skim-and-dive'));
  assert.ok(acts(river, 'water-breathing', 'winged').has('skim-and-dive'));
  const road = { road: { exits: 1 } };
  assert.ok(acts(bare(), 'cunning', 'shaggy').has('flatten-grass'));
  assert.ok(
    !acts(bare('meadow', { pointOfLight: { type: 'town' } }), 'cunning', 'shaggy').has(
      'flatten-grass',
    ),
  );
  const farms = bare('farmlands', road);
  assert.ok(acts(farms, 'cunning', 'shaggy').has('follow-caravan'));
  assert.ok(!acts(farms, 'cunning', 'eyeless').has('follow-caravan'));
  assert.ok(!acts(farms, 'cunning', 'shaggy', 'horde').has('follow-caravan'));
  assert.ok(!acts(bare('farmlands'), 'cunning', 'shaggy').has('follow-caravan'));
  assert.ok(!acts(bare('meadow', road), 'cunning', 'shaggy').has('follow-caravan'));
  assert.ok(acts(farms, 'flesh-eating', 'shaggy').has('marked-prey'));
  assert.ok(!acts(farms, 'cunning', 'shaggy').has('marked-prey'));
});

test('ordinary monster rolls split 60/30/10 regardless of catalogue size or urban preferences', () => {
  const generals = [
    'linger',
    'search',
    'reside',
    'sighting',
    'travel',
    'rest-here',
    'drink',
    'hunt-here',
    'keep-watch',
    'leave-tracks',
    'woodland-trail',
    'stretch-wings',
    'bask-in-the-sun-here',
    'shelter',
    'sleep',
    'listen',
    'swim-in-the-shallows',
    'pause',
    'gather',
    'groom',
  ];
  assert.equal(new Set(rules.activities.map((row) => row.id)).size, rules.activities.length);
  const ordinary = rules.activities.filter((row) => !row.site);
  assert.equal(ordinary.filter((row) => row.specificity === 'general').length, 20);
  for (const row of ordinary) {
    assert.equal(row.specificity, generals.includes(row.id) ? 'general' : 'specific', row.id);
    assert.ok(row.chance > 0);
  }
  assert.equal(activity('bark').specificity, 'specific');
  assert.equal(activity('stalk').specificity, 'specific');
  const mass = (rows, specificity) =>
    rows
      .filter((row) => row.activity.specificity === specificity)
      .reduce((sum, row) => sum + row.chance, 0);
  for (const transientOnly of [false, true]) {
    const probabilities = monsterActivityProbabilities(ordinary, { transientOnly });
    assert.ok(Math.abs(mass(probabilities, 'general') - 0.6) < 1e-12);
    assert.ok(
      Math.abs(
        mass(
          probabilities.filter((row) => !row.activity.exceptional),
          'specific',
        ) - 0.3,
      ) < 1e-12,
    );
    assert.ok(
      Math.abs(
        mass(
          probabilities.filter((row) => row.activity.exceptional),
          'specific',
        ) - 0.1,
      ) < 1e-12,
    );
    assert.ok(
      probabilities.find((row) => row.activity.id === 'travel').chance >
        probabilities.find((row) => row.activity.id === 'bark').chance,
    );
  }
  for (const specificity of ['general', 'specific']) {
    const probabilities = monsterActivityProbabilities(
      ordinary.filter((row) => row.specificity === specificity),
      { transientOnly: false },
    );
    assert.ok(Math.abs(mass(probabilities, specificity) - 1) < 1e-12);
  }
  assert.deepEqual(monsterActivityProbabilities([], {}), []);
  const depleted = monsterActivityProbabilities([activity('bark'), activity('riddle')], {});
  assert.deepEqual(
    depleted.map((row) => row.chance),
    [0.9, 0.1],
  );
});

test('ordinary travel can recur nearby, specific actions decay and exceptional hooks stay rare', () => {
  const ids = ['travel', 'search', 'stalk', 'bark', 'follow-caravan'];
  const chances = (q, selected = ids) => {
    const state = monsterChoices(bare(), '0,0', campaign, {
      discoveries: ['travel', 'stalk', 'follow-caravan'].map((activityId) => ({
        ...parent,
        activityId,
        q,
      })),
    });
    const rows = monsterActivityProbabilities(
      selected.map(activity),
      state.context,
      state.nearbyActivities,
    );
    return Object.fromEntries(rows.map(({ activity, chance }) => [activity.id, chance]));
  };
  const base = chances(3);
  for (const [q, factor] of [
    [1, 0.25],
    [2, 0.5],
    [3, 1],
  ]) {
    const scores = chances(q);
    assert.ok(Math.abs(scores.travel / scores.search - base.travel / base.search) < 1e-12);
    const lone = chances(q, ['travel', 'stalk']);
    assert.ok(Math.abs(lone.stalk - 0.3 * factor) < 1e-12);
    assert.ok(Math.abs(lone.travel + lone.stalk - 1) < 1e-12);
    assert.ok(Math.abs(scores.stalk / scores.bark - factor) < 1e-12);
    assert.ok(Math.abs(scores['follow-caravan'] - 0.1 * factor) < 1e-12);
    assert.ok(Math.abs(scores.travel + scores.search - (0.7 - 0.1 * factor)) < 1e-12);
    assert.ok(Math.abs(Object.values(scores).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  }
  assert.ok(Math.abs(chances(3, ['travel', 'follow-caravan'])['follow-caravan'] - 0.1) < 1e-12);
  const rare = rules.activities.filter((row) => !row.site && row.exceptional);
  const rows = monsterActivityProbabilities([...rare, activity('travel')], {});
  assert.ok(
    Math.abs(
      rows.filter((row) => row.activity.exceptional).reduce((n, row) => n + row.chance, 0) - 0.1,
    ) < 1e-12,
  );
  assert.deepEqual(monsterActivityProbabilities(rare, {}), []);
  const discoveries = rules.activities
    .filter((row) => !row.exceptional)
    .map((row) => ({ q: 0, r: 0, activityId: row.id, countsTowardWeight: false }));
  const world = bare('meadow', { road: { exits: 1 }, pointOfLight: { type: 'town' } });
  const restricted = {
    version: rules.version,
    pool: ['riddle-speaking', 'shaggy'].map((id) => ({ id, chance: 1 })),
  };
  assert.ok(
    formsFor(world, 'riddle-speaking', 'shaggy')[0].activities.some((row) => row.id === 'riddle'),
  );
  assert.ok(monsterChoices(world, '0,0', restricted, { discoveries }).exhausted);
});

test('POLs are exclusively villages/towns/cities; watchtowers only have a POI effect', () => {
  const empty = animalContext(bare('dense forest'), '0,0');
  for (const kind of ['watchtower', 'abbey', 'ruins']) {
    const world = bare('dense forest', {
      pointsOfInterest: [{ kind }],
      pointOfLight: { type: kind },
    });
    world.cells.push({
      key: '1,0',
      q: 1,
      r: 0,
      terrain: 'dense forest',
      pointOfLight: { type: kind },
    });
    const context = animalContext(world, '0,0');
    assert.equal(context.settlementType, null);
    assert.equal(context.polDistance, Infinity);
    assert.equal(context.pols, 0);
    assert.equal(context.civilization, empty.civilization);
    assert.equal(context.wilderness, empty.wilderness);
    assert.equal(context.domesticAllowed, false);
    assert.equal(monsterContext(world, '0,0').transientOnly, false);
    assert.equal(monsterContext(world, '0,0').inhabited, false);
  }
  for (const type of ['village', 'town', 'city']) {
    const context = animalContext(bare('dense forest', { pointOfLight: { type } }), '0,0');
    assert.equal(context.settlementType, type);
    assert.equal(context.polDistance, 0);
    assert.equal(context.pols, 1);
  }
  const world = createExplorationDemoWorld(),
    tower = monsterContext(world, '3,1');
  assert.equal(tower.minorSite, true);
  assert.ok(tower.pois.includes('watchtower'));
  assert.ok(tower.polDistance > 1 && tower.roadDistance > 0);
  assert.equal(tower.domesticAllowed, false);
  assert.equal(tower.transientOnly, false);
  assert.equal(tower.inhabited, false);
  const state = monsterChoices(world, tower.key, campaign);
  assert.ok(
    state.anchors.some((anchor) =>
      anchor.partners.some((partner) =>
        partner.pair.forms.some((form) => form.activities.some((row) => row.mode === 'resident')),
      ),
    ),
  );
});

test('type probabilities honor wilderness, POL, farmland, roads, and on-hex POI precedence', () => {
  const chance = (world) => {
    const context = monsterContext(world, '0,0');
    return monsterProbability(context, animalWeightBudget(context, [], 0.6)).baseline;
  };
  assert.equal(chance(bare('mountains')), 0.65);
  assert.equal(chance(bare('dense forest')), 0.65);
  for (const [type, rate] of Object.entries({ village: 0.05, town: 0.03, city: 0.02 }))
    assert.equal(chance(bare('meadow', { pointOfLight: { type } })), rate);
  assert.equal(chance(bare('farmlands')), 0.18);
  assert.equal(chance(bare('dense forest', { road: { exits: 1 } })), 0.25);
  const adjacent = bare('meadow');
  adjacent.cells.push({
    q: 1,
    r: 0,
    key: '1,0',
    terrain: 'meadow',
    pointOfLight: { id: 'town', type: 'town' },
  });
  assert.equal(chance(adjacent), 0.18);
  const ordinary = chance(bare());
  for (const kind of ['ruins', 'mystic', 'battlefield', 'dungeon'])
    assert.equal(chance(bare('meadow', { pointsOfInterest: [{ kind }] })), 0.7);
  for (const variant of ['nest', 'cave'])
    assert.equal(chance(bare('meadow', { pointsOfInterest: [{ kind: 'lair', variant }] })), 0.8);
  for (const poi of [
    { kind: 'abbey' },
    { kind: 'watchtower' },
    { kind: 'stronghold' },
    { kind: 'dungeon', variant: 'mine' },
  ]) {
    assert.equal(chance(bare('meadow', { pointsOfInterest: [poi], road: { exits: 1 } })), 0.4);
    assert.equal(chance(bare('mountains', { pointsOfInterest: [poi] })), 0.65);
  }
  assert.equal(
    chance(bare('river', { water: 'river', crossing: { kind: 'bridge' } })),
    chance(bare('river', { water: 'river' })),
  );
  const neighbourOnly = bare();
  neighbourOnly.cells.push({
    q: 1,
    r: 0,
    key: '1,0',
    terrain: 'meadow',
    pointsOfInterest: [{ kind: 'ruins' }],
  });
  assert.equal(chance(neighbourOnly), ordinary, 'POI proximity alone does not alter the roll');
  assert.equal(chance(bare('open water', { water: 'ocean' })), 0);
});

test('POIs prefer undead/fey/fungi while leaving animal probabilities intact', () => {
  const baseline = monsterChoices(bare('light forest'), '0,0', all);
  const abbey = monsterChoices(
    bare('light forest', { pointsOfInterest: [{ kind: 'abbey' }] }),
    '0,0',
    all,
  );
  const mystic = monsterChoices(
    bare('light forest', { pointsOfInterest: [{ kind: 'mystic' }] }),
    '0,0',
    all,
  );
  for (const id of ['rotting', 'deathless', 'shadow-bodied'])
    assert.ok(
      Math.abs(
        abbey.traitScores.get(id) -
          baseline.traitScores.get(id) * rules.settings.undeadSiteMultiplier,
      ) < 1e-10,
    );
  for (const id of ['glamour-veiled', 'mycelium-veined', 'fungus-grown'])
    assert.ok(
      Math.abs(
        mystic.traitScores.get(id) -
          baseline.traitScores.get(id) * rules.settings.mysticSiteMultiplier,
      ) < 1e-10,
    );
  const profile = createExplorationCampaign('Flooded mire', {
    random: randomFor('animals-poi', 'pool'),
  });
  const animalStates = [
    bare('light forest'),
    bare('light forest', { pointsOfInterest: [{ kind: 'mystic' }] }),
  ].map((world) => animalChoices(world, '0,0', profile.animals));
  assert.deepEqual(animalStates[0].context, animalStates[1].context);
  assert.deepEqual(
    animalStates[0].choices.map((row) => [row.animal.id, row.chance]),
    animalStates[1].choices.map((row) => [row.animal.id, row.chance]),
  );
});

test('group Weight grows geometrically with an explicit small-creature swarm exception', () => {
  const pair = ['goat-headed', 'blood-sucking'].map(trait);
  const single = monsterWeight(pair, number('single'));
  assert.equal(monsterWeight(pair, number('pair')), single * 2);
  assert.equal(monsterWeight(pair, number('horde')), single * 64);
  assert.equal(monsterWeight(['diminutive', 'moth-resembling'].map(trait), number('swarm')), 0.8);
  const light = 0.2,
    heavy = 2;
  let previous = Infinity;
  for (const used of [0, 0.2, 1, 5]) {
    const budget = { used, cap: 0.6 };
    const odds = monsterWeightChance(heavy, budget) / monsterWeightChance(light, budget);
    assert.ok(odds <= previous);
    previous = odds;
    assert.ok(monsterWeightChance(heavy, budget) > 0);
  }
});

test('same-hex traits are banned while nearby traits decay, including Weight opt-outs', () => {
  const original = monsterChoices(bare(), '0,0', all);
  for (const [q, factor] of [
    [1, 0.6],
    [2, Math.sqrt(0.6)],
    [3, 1],
  ]) {
    const state = monsterChoices(bare(), '0,0', all, { discoveries: [{ ...parent, q }] });
    assert.ok(
      Math.abs(
        state.traitScores.get('goat-headed') / original.traitScores.get('goat-headed') - factor,
      ) < 1e-12,
    );
  }
  const local = monsterChoices(bare(), '0,0', all, {
    discoveries: [{ ...parent, q: 0, r: 0, key: '0,0' }],
  });
  for (const anchor of local.anchors)
    for (const partner of anchor.partners)
      assert.ok(partner.pair.pair.every((row) => !parent.adjectiveIds.includes(row.id)));
  assert.equal(local.connections.length, 0);
  assert.equal(local.budget.used, 0);
});

test('connected smaller groups copy both traits and noun, with the exact hint', () => {
  const result = generateMonsterEncounters(bare(), '0,0', campaign, {
    discoveries: [parent],
    count: 1,
    random: () => 0,
    nextId: () => 'child',
  })[0];
  assert.equal(result.origin, 'connection');
  assert.deepEqual(result.adjectiveIds, parent.adjectiveIds);
  assert.equal(result.nameId, parent.nameId);
  assert.ok(['single', 'pair'].includes(result.numberId));
  assert.equal(result.connectionParentId, parent.id);
  assert.ok(result.sentence.endsWith(MONSTER_CONNECTION_SENTENCE));
  for (const [roll, expected] of [
    [0.149, 'connection'],
    [0.151, 'ordinary'],
  ])
    assert.equal(
      generateMonsterEncounters(bare(), '0,0', campaign, {
        discoveries: [parent],
        count: 1,
        random: () => roll,
      })[0].origin,
      expected,
    );
  assert.equal(
    annotateMonsterConnections([result])[0].sentence,
    result.baseSentence,
    'Removed parent removes the hint',
  );
  assert.equal(
    annotateMonsterConnections([{ ...parent, q: 3 }, result])[1].sentence,
    result.baseSentence,
  );
  const ordinary = { ...result, origin: 'ordinary', connectionParentId: null };
  assert.ok(
    annotateMonsterConnections([parent, ordinary])[1].sentence.endsWith(
      MONSTER_CONNECTION_SENTENCE,
    ),
  );
  assert.equal(
    annotateMonsterConnections([{ ...parent, nameId: 'horror' }, ordinary])[1].sentence,
    result.baseSentence,
  );
});

test('the forest guardian bypasses campaign membership but keeps local bans and exact eligibility', () => {
  const restricted = {
    version: rules.version,
    pool: ['goat-headed', 'blood-sucking'].map((id) => ({ id, chance: 1 })),
  };
  const forest = bare('dense forest');
  const result = generateMonsterEncounters(forest, '0,0', restricted, {
    count: 1,
    random: () => 0,
  })[0];
  assert.equal(result.origin, 'forest-guardian');
  assert.equal(
    result.sentence,
    'A stag-headed, moss-grown beast strips bark from the oldest trees.',
  );
  assert.equal(result.weight, 0.21);
  const crowded = generateMonsterEncounters(forest, '0,0', restricted, {
    count: 1,
    random: () => 0,
    discoveries: [{ q: 1, r: 0, weight: 50 }],
  })[0];
  assert.equal(crowded.origin, 'forest-guardian');
  for (const [q, chance] of [
    [1, 0.0375],
    [2, 0.075],
    [3, 0.15],
  ]) {
    const roll = (value) =>
      generateMonsterEncounters(forest, '0,0', restricted, {
        count: 1,
        random: () => value,
        discoveries: [{ ...result, q, key: q + ',0' }],
      })[0].origin;
    assert.equal(roll(chance - 0.001), 'forest-guardian');
    assert.equal(roll(chance + 0.001), 'ordinary');
  }
  assert.equal(monsterChoices(forest, '0,0', restricted, { discoveries: [result] }).guardian, null);
  assert.equal(monsterChoices(bare('light forest'), '0,0', restricted).guardian, null);
  assert.equal(
    monsterChoices(bare('dense forest', { road: { exits: 1 } }), '0,0', restricted).guardian,
    null,
  );
});

test('remaining related results stay available after the ordinary pool is exhausted', () => {
  const restricted = {
    version: rules.version,
    pool: ['winged', 'flesh-eating'].map((id) => ({ id, chance: 1 })),
  };
  const used = {
    ...parent,
    id: 'used-local',
    key: '0,0',
    q: 0,
    r: 0,
    adjectiveIds: ['winged', 'flesh-eating'],
    numberId: 'single',
  };
  const state = monsterChoices(bare(), '0,0', restricted, { discoveries: [parent, used] });
  assert.equal(state.anchors.length, 0);
  assert.ok(state.connections.length > 0);
  const results = generateMonsterEncounters(bare(), '0,0', restricted, {
    discoveries: [parent, used],
    count: 3,
    random: () => 0.9,
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].origin, 'connection');
  assert.equal(
    monsterChoices(bare(), '0,0', restricted, { discoveries: [parent, used, ...results] })
      .exhausted,
    true,
  );
});

test('articles, adjective order and plural activities compose correctly', () => {
  assert.equal(
    composeMonster(
      ['owl-headed', 'glamour-veiled'].map(trait),
      number('single'),
      name('figure'),
      activity('unnamed-price'),
    ),
    'An owl-headed, glamour figure offers a gift and refuses to name its price.',
  );
  assert.equal(
    composeMonster(
      ['red', 'fox-headed'].map(trait),
      number('pair'),
      name('beast'),
      activity('travel'),
    ),
    'A pair of red fox-headed beasts travel through here.',
  );
  assert.ok(!compatibleMonsterTraits(trait('wolf-headed'), trait('wolf-bodied')));
  assert.ok(!compatibleMonsterTraits(trait('venomous'), trait('red')));
  assert.ok(compatibleMonsterTraits(trait('glamour-veiled'), trait('fungus-grown')));
});

test('shared animal/monster actions cannot bypass the same-hex activity ban', () => {
  const animal = {
    type: 'animal',
    q: 0,
    r: 0,
    key: '0,0',
    activityId: 'travel-through-here',
    weight: 0.01,
  };
  const state = monsterChoices(bare(), '0,0', all, { discoveries: [animal] });
  for (const anchor of state.anchors)
    for (const partner of anchor.partners)
      for (const form of partner.pair.forms)
        assert.ok(form.activities.every((row) => row.id !== 'travel'));
  const monster = { ...parent, q: 0, key: '0,0', activityId: 'travel' };
  const profile = createExplorationCampaign('Flooded mire', {
    random: randomFor('action', 'pool'),
  });
  for (const choice of animalChoices(bare(), '0,0', profile.animals, { discoveries: [monster] })
    .choices)
    assert.ok(choice.details.activities.every((row) => row.id !== 'travel-through-here'));
  assert.equal(
    monsterChoices(bare('dense forest'), '0,0', all, {
      discoveries: [{ ...monster, activityId: 'bark' }],
    }).guardian,
    null,
  );
});

test('settled corridors exclude residence and incompatible anatomy/water activities', () => {
  const profile = createMonsterCampaign('Haunted graves', { random: randomFor('city', 'pool') });
  for (const world of [
    bare('meadow', { pointOfLight: { type: 'city' } }),
    bare('farmlands'),
    bare('light forest', { road: { exits: 1 } }),
  ]) {
    const state = monsterChoices(world, '0,0', profile);
    for (const anchor of state.anchors)
      for (const partner of anchor.partners)
        for (const form of partner.pair.forms)
          assert.ok(form.activities.every((row) => row.mode !== 'resident'));
    const results = generateMonsterEncounters(world, '0,0', profile, {
      count: 20,
      random: randomFor('urban-results', 'roll'),
    });
    assert.ok(results.length > 0);
    for (const result of results) {
      assert.notEqual(activity(result.activityId).mode, 'resident');
      assert.equal(activity(result.activityId).water, '', 'No actual water is available');
      const tags = new Set(result.adjectiveIds.flatMap((id) => trait(id).grants));
      if (tags.has('incorporeal') || tags.has('undead'))
        assert.notEqual(result.activityId, 'laid-eggs');
    }
  }
});

test('mixed repeat exploration shares Weight, preserves bans, and stops at exhaustion', () => {
  const world = bare('mountains');
  const profile = createExplorationCampaign('Forgotten peaks', {
    random: randomFor('mixed', 'pool'),
  });
  const random = randomFor('mixed', 'roll'),
    history = [];
  const before = JSON.stringify({ world, profile });
  for (let i = 0; i < 60; i++) {
    const state = explorationChoices(world, '0,0', profile, { discoveries: history });
    const result = generateExplorationEncounters(world, '0,0', profile, {
      discoveries: history,
      random,
    });
    if (!state.available) {
      assert.deepEqual(result, []);
      break;
    }
    assert.ok(result.length >= 2 && result.length <= 3);
    for (const entry of result) {
      assert.ok(
        Math.abs(entry.budgetBefore.used - history.reduce((sum, row) => sum + row.weight, 0)) <
          1e-8,
      );
      history.push(entry);
    }
  }
  assert.equal(explorationChoices(world, '0,0', profile, { discoveries: history }).exhausted, true);
  const monsters = history.filter((row) => row.type === 'monster'),
    animals = history.filter((row) => row.type === 'animal');
  assert.ok(monsters.length && animals.length);
  const ids = monsters.flatMap((row) => row.adjectiveIds);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(monsters.map((row) => row.activityId)).size, monsters.length);
  assert.equal(new Set(animals.map((row) => row.speciesId)).size, animals.length);
  assert.equal(new Set(animals.map((row) => row.activityId)).size, animals.length);
  assert.equal(
    new Set([...monsters, ...animals].map((row) => canonicalExplorationActivity(row.activityId)))
      .size,
    monsters.length + animals.length,
  );
  assert.equal(JSON.stringify({ world, profile }), before, 'Inputs stay unchanged');
});

test('towns and cities reserve people slots, shores stay physical and animal mixtures stay conditional', () => {
  const world = createExplorationDemoWorld(),
    profile = createExplorationCampaign('Flooded mire', { random: randomFor('map', 'pool') });
  for (const key of ['-3,2', '-1,2']) {
    const results = generateExplorationEncounters(world, key, profile, {
      random: randomFor(key, 'roll'),
    });
    assert.ok(results.length >= 2 && results.length <= 3);
    assert.ok(results.filter((row) => row.type === 'people').length >= (key === '-3,2' ? 2 : 1));
    assert.ok(results.every((row) => ['people', 'monster', 'location', 'item'].includes(row.type)));
  }
  for (const key of ['0,-1', '-4,0']) {
    assert.equal(explorationChoices(world, key, profile).available, false);
    assert.throws(() => generateExplorationEncounters(world, key, profile), /Open water/);
  }
  for (const [key, expected] of [
    ['-3,0', 0.75],
    ['2,1', 0.5],
  ]) {
    const state = explorationChoices(world, key, profile);
    const domestic = state.animals.choices
      .filter((row) => row.animal.tags.includes('domestic'))
      .reduce((sum, row) => sum + row.chance, 0);
    assert.ok(Math.abs(domestic - expected) < 1e-10);
  }
  const low = explorationChoices(world, '4,-2', profile);
  const crowded = explorationChoices(world, '4,-2', profile, {
    discoveries: [{ q: 4, r: -2, weight: 3 }],
  });
  assert.ok(crowded.monsterChance < low.monsterChance && crowded.monsterChance > 0);
});

test('the fixture covers all sites and an encampment leaves terrain-based monster odds alone', () => {
  const world = createExplorationDemoWorld();
  assert.equal(world.cells.length, 61);
  assert.equal(monsterContext(world, '3,-4').wilderness, 1);
  assert.equal(animalContext(world, '3,-4').terrain, 'denseforest');
  const kinds = new Set(world.pointsOfInterest.map((poi) => poi.kind));
  assert.deepEqual(
    new Set([...kinds, ...world.crossings.map((crossing) => crossing.kind)]),
    new Set(POI_RULES.map((rule) => rule.kind)),
  );
  const ordinary = monsterContext(bare(), '0,0');
  const camp = monsterContext(
    bare('meadow', { pointsOfInterest: [{ kind: 'encampment' }] }),
    '0,0',
  );
  assert.deepEqual(camp, { ...ordinary, pois: ['encampment'], sites: ['encampment'] });
  assert.equal(world.crossings.length, 2);
  assert.equal(prepareMap(world, generateDressing(world)).length, 61);
  const context = monsterContext(world, '3,-4');
  assert.ok(
    world.cells.filter((cell) => cell.pointOfLight).every((cell) => distance(context, cell) >= 5),
  );
});

test('all 16 demo landmarks have four everyday, four distinctive and two exceptional activities', () => {
  const world = createExplorationDemoWorld();
  const sites = world.cells.flatMap((cell) => monsterContext(world, cell.key).sites);
  assert.equal(sites.length, 16);
  assert.equal(new Set(sites).size, 16);
  const rows = rules.activities.filter((row) => row.site);
  assert.equal(rows.length, 160);
  for (const site of sites) {
    const local = rows.filter((row) => row.site === site);
    assert.deepEqual(
      [
        local.filter((row) => row.specificity === 'general').length,
        local.filter((row) => row.specificity === 'specific' && !row.exceptional).length,
        local.filter((row) => row.exceptional).length,
      ],
      [4, 4, 2],
      site,
    );
    for (const row of local) {
      assert.ok(row.singular && row.plural && row.chance > 0);
      assert.ok(Object.isFrozen(row));
      assert.ok(row.id.startsWith(site.replaceAll(' ', '-') + '/'));
    }
  }
});

test('one campaign switches site variants without leaking cached activities to similar hexes', () => {
  const profile = {
    version: rules.version,
    pool: ['shaggy', 'winged'].map((id) => ({ id, chance: 1 })),
  };
  const sites = (world, discoveries = []) => {
    const state = monsterChoices(world, '0,0', profile, { discoveries });
    return new Set(
      state.anchors[0].partners[0].pair.forms.flatMap((form) =>
        form.activities.filter((row) => row.site).map((row) => row.site),
      ),
    );
  };
  const at = (kind, variant) => bare('meadow', { pointsOfInterest: [{ kind, variant }] });
  for (const [kind, variants] of [
    ['watchtower', ['lighthouse', 'watchtower']],
    ['mystic', ['portal', 'altar', 'standing stone']],
    ['lair', ['nest', 'cave']],
    ['dungeon', ['mine', 'dungeon']],
  ]) {
    for (const variant of variants) assert.deepEqual(sites(at(kind, variant)), new Set([variant]));
  }
  assert.deepEqual(sites(at('lair')), new Set());
  assert.deepEqual(sites(at('mystic')), new Set());
  for (const kind of ['bridge', 'ferry']) {
    assert.deepEqual(sites(bare('river', { water: 'river', crossing: { kind } })), new Set([kind]));
    assert.deepEqual(sites(bare('meadow', { crossing: { kind } })), new Set());
  }
  const outside = bare();
  outside.cells.push({
    q: 1,
    r: 0,
    key: '1,0',
    terrain: 'meadow',
    pointsOfInterest: [{ kind: 'abbey' }],
  });
  assert.deepEqual(sites(outside), new Set());
  const both = bare('meadow', { pointsOfInterest: [{ kind: 'ruins' }, { kind: 'abbey' }] });
  assert.deepEqual(sites(both), new Set(['ruins', 'abbey']));
  const state = monsterChoices(both, '0,0', profile);
  const chance = state.activityGroups
    .filter((group) => [...group.weights.keys()][0].site)
    .reduce((sum, group) => sum + group.chance, 0);
  assert.ok(Math.abs(chance - 0.4) < 1e-12);
});

test('site actions require matching anatomy, diet, abilities and group size', () => {
  const world = createExplorationDemoWorld();
  const has = (id, first, second, count = 'single') => {
    const action = activity(id);
    const cell = world.cells.find((cell) =>
      monsterContext(world, cell.key).sites.includes(action.site),
    );
    const profile = {
      version: rules.version,
      pool: [first, second].map((id) => ({ id, chance: 1 })),
    };
    const form = monsterChoices(world, cell.key, profile).anchors[0]?.partners[0].pair.forms.find(
      (form) => form.number.id === count,
    );
    assert.ok(form, [id, first, second, count].join(' / '));
    return form.activities.includes(action);
  };
  for (const [action, positive, negative] of [
    ['ruins/rebuild', ['web-fingered', 'cunning'], ['shaggy', 'cunning']],
    ['encampment/borrow-shape', ['shape-shifting', 'shaggy'], ['shaggy', 'cunning']],
    ['watchtower/tower-lookout', ['winged', 'shaggy'], ['winged', 'eyeless']],
    ['lighthouse/circle', ['winged', 'shaggy'], ['owl-headed', 'shaggy']],
    ['stronghold/stronghold-tunnel', ['iron-clawed', 'shaggy'], ['cunning', 'shaggy']],
    ['abbey/midnight-bell', ['root-fingered', 'cunning'], ['root-fingered', 'shaggy']],
    ['cave/cave-young', ['wolf-bodied', 'shaggy'], ['wolf-bodied', 'rotting']],
    ['nest/nest-eggs', ['serpentine', 'shaggy'], ['owl-headed', 'winged']],
    ['nest/foster-eggs', ['spider-bodied', 'shaggy'], ['spider-bodied', 'clay-sealed']],
    ['dungeon/dungeon-contain', ['shaggy', 'ancient'], ['shaggy', 'diminutive']],
    ['mine/mine-ore', ['web-fingered', 'shaggy'], ['goat-headed', 'shaggy']],
    ['battlefield/battlefield-skulls', ['web-fingered', 'shaggy'], ['shadow-bodied', 'uncanny']],
    ['portal/portal-change', ['shape-shifting', 'shaggy'], ['winged', 'shaggy']],
    ['altar/altar-bone', ['web-fingered', 'cunning'], ['winged', 'cunning']],
    ['standing-stone/stone-secrets', ['riddle-speaking', 'shaggy'], ['cunning', 'shaggy']],
    ['bridge/bridge-memory', ['otherworldly', 'shaggy'], ['cunning', 'shaggy']],
    ['ferry/ferry-follow', ['toad-bodied', 'shaggy'], ['shaggy', 'uncanny']],
    ['ferry/drink', ['toad-bodied', 'shaggy'], ['faceless', 'shaggy']],
  ]) {
    assert.ok(has(action, ...positive), action);
    assert.ok(!has(action, ...negative), action);
  }
  assert.ok(!has('nest/nest-eggs', 'serpentine', 'shaggy', 'horde'));
  assert.ok(!has('encampment/borrow-shape', 'shape-shifting', 'shaggy', 'pair'));
});

test('site choice targets 40% alongside 60/30/10, even if only one pair can ring the bell', () => {
  const world = bare('meadow', { pointsOfInterest: [{ kind: 'abbey' }] });
  const profile = {
    version: rules.version,
    pool: ['shaggy', 'web-fingered', 'cunning', 'winged'].map((id) => ({ id, chance: 1 })),
  };
  const state = monsterChoices(world, '0,0', profile);
  const freq = [0, 0, 0, 0];
  const random = randomFor('abbey', 'test');
  for (let i = 0; i < 1000; i++) {
    // The branch roll is followed by the tier/site roll. Stratify that roll
    // to check exact shares while randomizing the compatible forms.
    const rolls = [0, (i + 0.5) / 1000];
    const entry = drawMonsterEncounter(
      state,
      profile,
      () => rolls.shift() ?? random(),
      () => String(i),
    );
    const row = activity(entry.activityId);
    freq[row.exceptional ? 2 : row.specificity === 'general' ? 0 : 1]++;
    if (row.site) freq[3]++;
    if (row.exceptional) {
      assert.equal(row.id, 'abbey/midnight-bell');
      assert.deepEqual(new Set(entry.adjectiveIds), new Set(['web-fingered', 'cunning']));
    }
  }
  assert.deepEqual(freq, [600, 300, 100, 400]);
  const seen = ['travel-through-here', 'abbey/midnight-bell'].map((activityId) => ({
    q: 0,
    r: 0,
    activityId,
    countsTowardWeight: false,
  }));
  const repeat = monsterChoices(world, '0,0', profile, { discoveries: seen });
  for (const group of repeat.activityGroups)
    for (const row of group.weights.keys())
      assert.ok(!['travel', 'abbey/travel', 'abbey/midnight-bell'].includes(row.id));
  const remote = monsterChoices(world, '0,0', profile, {
    discoveries: seen.map((row) => ({ ...row, q: 1 })),
  });
  const chance = remote.activityGroups
    .filter((group) => group.weights.has(activity('abbey/midnight-bell')))
    .reduce((n, g) => n + g.chance, 0);
  assert.ok(Math.abs(chance - 0.025) < 1e-12);
});

// A straight four-hex route with controlled vocabulary isolates trail decisions
// from map generation, campaign preferences and the forest guardian.
function trailFixture(length = 4) {
  const cells = Array.from({ length }, (_, q) => ({ q, r: 0, key: q + ',0', terrain: 'meadow' }));
  const world = { cells };
  const base = createExplorationCampaign('Valley', { random: randomFor(23, 'p') });
  const fixed = (source, ids) => ({ ...source, pool: ids.map((id) => ({ id, chance: 1 })) });
  const profile = {
    monsters: fixed(base.monsters, ['cloven-hoofed', 'cunning']),
    animals: fixed(base.animals, ['deer', 'wolf', 'hare']),
  };
  let id = 0;
  const roll = (q, discoveries = [], random = () => 0, count = 1) =>
    generateExplorationEncounters(world, cells[q].key, profile, {
      discoveries,
      random,
      count,
      nextId: () => String(++id),
    });
  return { world, profile, roll };
}

test('two clues and a reveal use one creature, three distinct results and one local Weight', () => {
  for (const type of ['animal', 'monster']) {
    const { roll, world, profile } = trailFixture();
    let firstDraw = true;
    const [sign] = roll(0, [], () => {
      if (firstDraw && type === 'animal') {
        firstDraw = false;
        return 0.99;
      }
      return 0;
    });
    assert.equal(sign.type, type);
    assert.equal(sign.mode, 'sign');
    assert.deepEqual(sign.trail.path, ['0,0', '1,0', '2,0']);
    assert.match(sign.sentence, /leads southeast\.$/);
    assert.equal(nextTrailKey(sign, [sign]), '1,0');
    assert.doesNotMatch(sign.sentence, /deer|creature|cunning|2,0/i);
    assert.equal(sign.baseSentence, undefined);
    const [second] = roll(1, [sign]);
    assert.equal(second.mode, 'sign');
    assert.equal(nextTrailKey(sign, [sign, second]), null);
    assert.equal(nextTrailKey(second, [sign, second]), '2,0');
    assert.notEqual(sign.sentence, second.sentence);
    const history = structuredClone([sign, second]);
    const [reveal, ...others] = roll(2, history, () => 0, 3);
    assert.equal(others.length, 2);
    assert.deepEqual(history, [sign, second]);
    assert.deepEqual([sign.id, second.id, reveal.id], ['1', '2', '3']);
    assert.notEqual(reveal.mode, 'sign');
    assert.equal(reveal.budgetBefore.used, 0.75 * sign.weight);
    assert.equal(others[0].budgetBefore.used, sign.weight);
    for (const field of [
      'entityId',
      'speciesId',
      'sizeId',
      'adjectiveId',
      'numberId',
      'nameId',
      'adjectiveIds',
      'weight',
    ]) {
      assert.deepEqual(second[field], sign[field]);
      assert.deepEqual(reveal[field], sign[field]);
    }
    const seen = [...history, reveal];
    assert.equal(
      explorationChoices(world, '0,0', profile, { discoveries: seen.toReversed() }).budget.used,
      sign.weight,
    );
    assert.equal(nextTrailKey(second, seen), null);
    assert.notEqual(roll(3, seen)[0].entityId, sign.entityId);
    assert.ok(others.every((row) => !row.trail));
  }
});

test('a map edit closing the end of a route also prevents its intermediate clue', () => {
  const { world, roll } = trailFixture();
  const [sign] = roll(0);
  assert.deepEqual(sign.trail.path, ['0,0', '1,0', '2,0']);
  world.cells[2].terrain = 'open water';
  assert.notEqual(roll(1, [sign])[0].entityId, sign.entityId);
});

test('one-step trails can go cold, skipped clues expire and no trail can add a fourth slot', () => {
  const { roll } = trailFixture(2);
  assert.throws(() => roll(0, [], () => 0, 4), /1–3/);
  const [sign] = roll(0);
  assert.deepEqual(sign.trail.path, ['0,0', '1,0']);
  assert.equal(roll(1, [sign], () => 0.699)[0].entityId, sign.entityId);
  const miss = roll(1, [sign], () => 0.7, 3);
  assert.deepEqual(
    miss.map((row) => row.type),
    ['location', 'animal'],
  );
  assert.ok(miss.every((entry) => entry.entityId !== sign.entityId));
  assert.equal(nextTrailKey(sign, [sign, ...miss]), null);
  assert.ok(roll(1, [sign, ...miss]).every((entry) => entry.entityId !== sign.entityId));
  const longer = trailFixture();
  const [start] = longer.roll(0);
  const [ahead] = longer.roll(2, [start], () => 0.99);
  assert.notEqual(ahead.entityId, start.entityId);
  assert.equal(nextTrailKey(start, [start, ahead]), null);
  const [later] = longer.roll(1, [start, ahead]);
  assert.notEqual(later.entityId, start.entityId);
  assert.equal(longer.roll(1, [], () => 0.99)[0].trail, undefined);
});

test('signs respect habitat, anatomy, group secrecy and two-step reachability', () => {
  const { roll, world } = trailFixture();
  world.cells[1].terrain = 'open water';
  assert.equal(roll(0)[0].trail, undefined);
  let draw = 0;
  const [source] = roll(2, [], () => (draw++ ? 0.56 : 0));
  assert.equal(source.mode, 'encounter');
  assert.notEqual(roll(0, [source])[0].entityId, source.entityId);
  world.cells[1].terrain = 'meadow';
  world.cells[1].pointOfLight = { id: 'town', type: 'town' };
  let i = 0;
  const [animal] = roll(0, [], () => (i++ < 2 ? 0.99 : 0));
  assert.equal(animal.type, 'animal');
  assert.equal(animal.trail, undefined);
  assert.equal(trailClue({ ...parent, adjectiveIds: ['shadow-bodied', 'uncanny'] }), 'shadow');
  assert.equal(trailClue({ ...parent, adjectiveIds: ['winged', 'cloven-hoofed'] }), null);
  assert.equal(trailClue({ ...parent, adjectiveIds: ['goat-headed', 'cunning'] }), null);
  const hidden = { ...parent, mode: 'sign', sentence: 'A clue.', baseSentence: undefined };
  const child = {
    ...parent,
    id: 'child',
    q: 0,
    key: '0,0',
    numberId: 'single',
    baseSentence: 'A creature.',
  };
  const [clue, small] = annotateMonsterConnections([hidden, child]);
  assert.equal(clue.sentence, 'A clue.');
  assert.equal(small.relatedGroupId, null);
  assert.equal(
    monsterChoices(world, '0,0', campaign, { discoveries: [hidden] }).connections.length,
    0,
  );
});

test('a later sign can refer back to a visible creature once without starting another trail', () => {
  const { roll } = trailFixture();
  let draw = 0;
  const [visible] = roll(0, [], () => (draw++ ? 0.56 : 0));
  assert.equal(visible.mode, 'encounter');
  const [sign] = roll(2, [visible]);
  assert.equal(sign.mode, 'sign');
  assert.equal(sign.trail.sourceId, visible.id);
  assert.equal(sign.entityId, visible.entityId);
  assert.equal(nextTrailKey(sign, [visible, sign]), null);
  assert.notEqual(roll(1, [visible, sign])[0].entityId, visible.entityId);
  assert.notEqual(roll(3, [visible])[0].entityId, visible.entityId);
});

test('a visible animal’s adjective does not suppress nearby signs of that same animal', () => {
  const { roll } = trailFixture();
  const deer = {
    type: 'animal',
    speciesId: 'deer',
    form: 'single',
    sizeId: 'single',
    scene: 'ground',
    id: 'deer',
    entityId: 'deer',
    mode: 'encounter',
    activityId: 'graze-here',
    adjectiveId: 'unusually-large',
    key: '0,0',
    q: 0,
    r: 0,
    weight: 0.03,
  };
  let draw = 0;
  const [sign] = roll(1, [deer], () => (draw++ ? 0 : 0.99));
  assert.equal(sign.trail.sourceId, deer.id);
  assert.match(sign.sentence, /deer seen in hex 0,0/);
  assert.doesNotMatch(sign.sentence, /unusually large/);
});

test('links name a real visible creature and ordinary results share a single incidental slot', () => {
  const context = monsterContext(bare(), '0,0');
  const deer = {
    id: 'd',
    entityId: 'd',
    type: 'animal',
    speciesId: 'deer',
    form: 'single',
    scene: 'ground',
    activityId: 'graze-here',
    sentence: 'A deer grazes here.',
    q: 0,
    r: 0,
    key: '0,0',
  };
  const wolf = {
    ...deer,
    id: 'w',
    entityId: 'w',
    speciesId: 'wolf',
    activityId: 'hunt-here',
    sentence: 'A wolf hunts here.',
  };
  const linked = describeCreature(wolf, context, [deer], [deer], () => 0);
  assert.deepEqual(linked.link, { kind: 'pursuit', discoveryId: deer.id });
  assert.match(linked.sentence, /closing in on the deer/);
  for (const invalid of [
    { ...deer, mode: 'sign' },
    { ...deer, key: '1,0' },
    { ...deer, scene: 'water' },
  ])
    assert.equal(describeCreature(wolf, context, [invalid], [], () => 0).link, undefined);
  const first = describeCreature(deer, context, [], [], () => 0.99);
  assert.ok(first.incidental);
  const second = describeCreature(wolf, context, [first], [first], () => 0.99);
  assert.ok(second.detailId && !second.incidental);
});

test('people use the strongest approved source, never spill from a road and stop after one hex', () => {
  const { world } = trailFixture();
  const chance = (q, history = []) =>
    peopleRules(world, monsterContext(world, world.cells[q].key), history).chance;
  const source = world.cells[0];
  const poi = (kind, variant) => ({ pointsOfInterest: [{ kind, variant }] });
  for (const [properties, here, adjacent] of [
    [{ pointOfLight: { type: 'city' } }, 1, 0.45],
    [{ pointOfLight: { type: 'town' } }, 1, 0.35],
    [{ pointOfLight: { type: 'village' } }, 1, 0.28],
    [poi('abbey'), 0.75, 0.22],
    [poi('stronghold'), 0.65, 0.22],
    [poi('watchtower', 'lighthouse'), 0.45, 0.18],
    [poi('watchtower'), 0.45, 0.18],
    [poi('encampment'), 0.8, 0.25],
    [{ terrain: 'river', water: 'river', crossing: { kind: 'ferry' } }, 0.9, 0.2],
    [poi('dungeon', 'mine'), 0.5, 0.18],
    [poi('mystic', 'portal'), 0.25, 0.12],
    [{ terrain: 'farmlands' }, 0.55, 0.2],
    [{ road: { exits: 1 } }, 0.12, 0],
    ...['lair', 'battlefield', 'dungeon', 'ruins'].map((kind) => [poi(kind), 0, 0]),
    [{ terrain: 'river', water: 'river', crossing: { kind: 'bridge' } }, 0, 0],
  ]) {
    world.cells[0] = { ...source, ...properties };
    assert.deepEqual(
      [chance(0), chance(1), chance(2)],
      [here, adjacent, 0],
      JSON.stringify(properties),
    );
  }
  world.cells[0] = { ...source, terrain: 'farmlands', ...poi('abbey'), road: { exits: 1 } };
  world.cells[1].pointOfLight = { type: 'city' };
  assert.equal(chance(0), 0.75);
  assert.equal(chance(0, [{ ...source, type: 'monster' }]), 0.75 * 0.25);
  world.cells[0].terrain = 'open water';
  assert.equal(chance(0), 0);
});

test('roads add twelve points once on ordinary hexes, before the occupancy penalty', () => {
  const { world } = trailFixture();
  const [here, nearby] = world.cells;
  const chance = (history = []) =>
    peopleRules(world, monsterContext(world, here.key), history).chance;
  here.road = { exits: 7 };
  assert.equal(chance(), 0.12);
  nearby.pointOfLight = { type: 'village' };
  assert.equal(chance(), 0.4);
  nearby.pointOfLight = { type: 'city' };
  assert.equal(chance(), 0.57);
  here.terrain = 'farmlands';
  assert.equal(chance(), 0.67);
  assert.equal(chance([{ ...here, type: 'monster' }]), 0.67 * 0.25);
  here.pointsOfInterest = [{ kind: 'ruins' }];
  assert.equal(chance(), 0.55);
  here.pointsOfInterest = [{ kind: 'encampment' }];
  assert.equal(chance(), 0.8);
  here.pointsOfInterest = [];
  here.terrain = here.water = 'river';
  here.crossing = { kind: 'bridge' };
  assert.equal(chance(), 0.45);
  here.crossing = { kind: 'ferry' };
  assert.equal(chance(), 0.9);
  delete here.crossing;
  delete here.water;
  here.terrain = 'meadow';
  here.pointOfLight = { type: 'village' };
  assert.equal(chance(), 1);
});

test('settlements guarantee people every batch, with rare extras and real activities', () => {
  const { world, roll } = trailFixture(1);
  for (const type of ['village', 'town', 'city']) {
    world.cells[0].pointOfLight = { type };
    const minimum = type === 'city' ? 2 : 1;
    const first = roll(0, [], () => 0.99, 3);
    const repeated = roll(0, first, () => 0.99, 3);
    for (const result of [first, repeated]) {
      const people = result.filter((row) => row.type === 'people');
      assert.equal(people.length, minimum);
      assert.equal(result.length, 2);
      assert.ok(people.every((row) => row.activityId && row.personId && !row.countsTowardWeight));
    }
    assert.equal(roll(0, [], () => 0, 3).filter((row) => row.type === 'people').length, 3);
    assert.equal(roll(0, [], () => 0.99, 1)[0].type, 'people');
  }
  const rules = { minimum: 1, chance: 1 };
  assert.equal(
    rollPeopleCount(rules, 3, () => 0.1),
    1,
  );
  assert.equal(
    rollPeopleCount(rules, 3, () => 0.02),
    2,
  );
  assert.equal(
    rollPeopleCount(rules, 3, () => 0.019),
    3,
  );
  world.cells[0].pointOfLight = null;
  world.cells[0].pointsOfInterest = [{ kind: 'stronghold' }];
  assert.ok(roll(0, [], () => 0.99, 3).every((row) => row.type !== 'people'));
  assert.equal(roll(0, [], () => 0.649)[0].type, 'people');
  assert.notEqual(roll(0, [], () => 0.65)[0].type, 'people');
});

test('mixed rolls suppress monsters, link real discoveries and preserve a city trail slot', () => {
  const { world, roll, profile } = trailFixture(2);
  world.cells[1].pointOfLight = { type: 'city' };
  let draws = 0;
  const [sign] = roll(0, [], () => (draws++ ? 0 : 0.99));
  assert.equal(sign.mode, 'sign');
  const results = roll(1, [sign], () => 0, 3);
  assert.deepEqual(
    results.map((row) => row.type),
    ['monster', 'people', 'people'],
  );
  assert.equal(results[0].entityId, sign.entityId);
  assert.equal(results[1].relatedDiscoveryId, results[0].id);
  assert.equal(new Set(results.map((row) => row.id)).size, 3);
  const city = (chance) => {
    let i = 0;
    return roll(1, [], () => (i++ === 0 ? 0.5 : chance), 3);
  };
  assert.deepEqual(
    city(0.4).map((row) => row.type),
    ['people', 'people', 'item'],
  );
  assert.deepEqual(
    city(0.499).map((row) => row.type),
    ['people', 'people', 'item'],
  );
  assert.deepEqual(
    city(0.5).map((row) => row.type),
    ['people', 'people'],
  );
  assert.deepEqual(
    city(0.7 * (1 - 0.18) * 0.0201).map((row) => row.type),
    ['people', 'people', 'location'],
  );
  assert.deepEqual(
    city(0.7 * (1 - 0.18) * 0.0199).map((row) => row.type),
    ['people', 'people', 'monster'],
  );
  const prior = results[1];
  const copy = structuredClone(prior);
  for (const [chance, expected] of [
    [0.799, prior.id],
    [0.8, undefined],
  ]) {
    const next = { ...results[0] };
    relatePeople([next], [prior], () => chance);
    assert.equal(next.relatedDiscoveryId, expected);
  }
  assert.deepEqual(prior, copy);
  const state = explorationChoices(world, '0,0', profile, {
    discoveries: [{ ...prior, key: '0,0', q: 0 }],
  });
  assert.ok(state.monsterChance <= 0.08);
});
