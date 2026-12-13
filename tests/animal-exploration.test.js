import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMAL_RULES,
  animalNameThemes,
  createAnimalCampaign,
  eligibleAnimalAdjectives,
  eligibleAnimalDetails,
  eligibleAnimals,
  animalChoices,
  generateAnimalEncounters,
} from '../src/generation/animal-exploration.js';
import {
  animalContext,
  animalWeightBudget,
  animalWeightChance,
  nearbyAnimalWeight,
} from '../src/generation/animal-context.js';
import { createAnimalDemoWorld } from '../src/generation/animal-demo-world.js';
import { directionTo, distance } from '../src/generation/hex.js';
import { randomFor } from '../src/generation/seed.js';
import { generateWorld, generateDressing } from '../src/generation/world.js';
import { createHash } from 'node:crypto';
import replayFixtures from './fixtures/generation-v10.json' with { type: 'json' };

const byId = new Map(ANIMAL_RULES.animals.map((animal) => [animal.id, animal]));
const all = {
  version: ANIMAL_RULES.version,
  themes: {},
  pool: ANIMAL_RULES.animals.map((animal) => ({ id: animal.id, chance: 1 })),
};
const bare = (terrain = 'meadow', extra = {}) => ({
  cells: [{ key: '0,0', q: 0, r: 0, terrain, ...extra }],
});
const makeCell = (q, r, extra) => ({ q, r, key: `${q},${r}`, terrain: 'meadow', ...extra });
const chanceOf = (state, filter) =>
  state.choices.filter((row) => filter(row.animal)).reduce((sum, row) => sum + row.chance, 0) /
  state.choices.reduce((sum, row) => sum + row.chance, 0);
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('animal snapshot has unique names, valid tags, full helper forms and positive narrative Weight', () => {
  assert.equal(ANIMAL_RULES.animals.length, 70);
  assert.equal(byId.size, 70);
  for (const id of [
    'roe',
    'sparrow',
    'hawk',
    'griffon',
    'wyvern',
    'wyrm',
    'phoenix',
    'basilisk',
    'polar-bear',
  ])
    assert.ok(byId.has(id));
  for (const animal of ANIMAL_RULES.animals) {
    assert.ok(animal.weight > 0 && animal.weight < 0.5);
    assert.ok([0.5, 1, 3].includes(animal.prominence));
    if (animal.tags.includes('domestic')) assert.equal(animal.prominence, 1);
    assert.ok(['A', 'An'].includes(animal.article));
    assert.ok(!/european|arctic|scandinavian/i.test(animal.name));
    assert.ok(new Set(animal.tags).size === animal.tags.length);
  }
  assert.equal(byId.get('wolf').weight, 0.08);
  for (const row of ANIMAL_RULES.adjectives) {
    assert.ok(row.chance > 0);
    assert.ok(row.sizes.length && row.sizes.every((id) => ['single', 'pair'].includes(id)));
    assert.ok(!row.required.includes('single'), 'Form permissions are separate from anatomy');
  }
  assert.ok(Object.isFrozen(ANIMAL_RULES.animals[0].tags));
});

test('demo covers every terrain, real salt/fresh water, three POLs and remote wilderness', () => {
  const world = createAnimalDemoWorld();
  assert.equal(world.cells.length, 61);
  assert.equal(new Set(world.cells.map((cell) => cell.terrain)).size, 8);
  assert.deepEqual(
    new Set(world.cells.map((cell) => cell.water).filter(Boolean)),
    new Set(['ocean', 'lake', 'river']),
  );
  assert.deepEqual(
    new Set(world.settlements.map((pol) => pol.type)),
    new Set(['village', 'town', 'city']),
  );
  for (const cell of world.cells.filter((cell) => cell.road))
    for (const other of world.cells.filter((other) => distance(cell, other) === 1)) {
      const side = directionTo(cell, other);
      assert.equal(
        !!(cell.road.exits & (1 << side)),
        !!((other.road?.exits ?? 0) & (1 << ((side + 3) % 6))),
      );
    }
  assert.ok(animalContext(world, '4,-2').wilderness > 0.9);
  assert.ok(animalContext(world, '3,-2').polDistance > 2);
  assert.equal(animalContext(world, '-3,2').wilderness, 0);
});

test('single and group permissions are deliberate, and anatomy restricts adjectives', () => {
  const context = animalContext(bare('light forest'), '0,0');
  const details = (id) => eligibleAnimalDetails(byId.get(id), context);
  assert.ok(!details('sparrow').sizes.some((size) => size.form === 'single'));
  assert.ok(details('sparrow').sizes.every((size) => size.name.includes('flock')));
  assert.ok(details('roe').sizes.some((size) => size.form === 'single'));
  assert.ok(!details('roe').sizes.some((size) => size.name.includes('herd')));
  assert.ok(!details('lynx').sizes.some((size) => size.id === 'pair'));
  assert.ok(details('wolf').sizes.some((size) => size.id === 'pack'));
  assert.ok(details('phoenix').sizes.every((size) => size.form === 'single'));
  assert.ok(!details('wyrm').adjectives.some((word) => word.id === 'limping'));
  assert.ok(!details('giant-beetle').adjectives.some((word) => word.id === 'one-eyed'));
});

test('open water is unavailable, and fish/marine animals are observed only from compatible shores', () => {
  const world = createAnimalDemoWorld();
  for (const cell of world.cells) {
    const context = animalContext(world, cell.key),
      animals = eligibleAnimals(context, all);
    if (context.terrain === 'openwater') {
      assert.equal(animalChoices(world, cell.key, all).available, false);
      assert.deepEqual(animals, []);
      assert.throws(
        () => generateAnimalEncounters(world, cell.key, all),
        /Open water cannot be explored/,
      );
      continue;
    }
    for (const animal of animals) {
      if (animal.tags.includes('fish')) assert.ok(context.waterDistance.fresh <= 1);
      if (animal.tags.includes('marine')) assert.ok(context.waterDistance.sea <= 1);
    }
    if (context.terrain === 'mountains')
      assert.ok(
        !animals.some((animal) =>
          ['beaver', 'otter', 'toad', 'duck', 'heron', 'swan'].includes(animal.id),
        ),
      );
  }
  const coast = {
    cells: [makeCell(0, 0), makeCell(1, 0, { terrain: 'open water', water: 'ocean' })],
  };
  const lake = {
    cells: [makeCell(0, 0), makeCell(1, 0, { terrain: 'open water', water: 'lake' })],
  };
  const distant = {
    cells: [makeCell(0, 0), makeCell(2, 0, { terrain: 'open water', water: 'lake' })],
  };
  const ids = (world) => eligibleAnimals(animalContext(world, '0,0'), all).map((a) => a.id);
  assert.ok(ids(coast).includes('dolphin') && !ids(coast).includes('pike'));
  assert.ok(ids(lake).includes('pike') && !ids(lake).includes('dolphin'));
  assert.ok(!ids(distant).includes('pike'));
  const mountainShore = structuredClone(lake);
  mountainShore.cells[0].terrain = 'mountains';
  assert.ok(
    ids(mountainShore).includes('pike'),
    'The fish lives in the adjacent lake, not on the mountain',
  );
  for (const [world, id] of [
    [coast, 'dolphin'],
    [lake, 'pike'],
    [mountainShore, 'pike'],
  ]) {
    const campaign = { ...all, pool: [{ id, chance: 1 }] };
    const [result] = generateAnimalEncounters(world, '0,0', campaign, {
      random: randomFor(id, 'shore'),
    });
    assert.equal(result.scene, 'water');
    const location = ANIMAL_RULES.locations.find((row) => row.id === result.locationId);
    assert.ok(location.waterKind);
    assert.ok(!/here|bushes|forest|slope/.test(result.sentence));
  }
});

test('every compatible activity stays plausible on 61 hexes, including sea depth, plants and dams', () => {
  const world = createAnimalDemoWorld();
  const reached = new Set();
  let combinations = 0;
  for (const cell of world.cells) {
    const context = animalContext(world, cell.key);
    for (const animal of eligibleAnimals(context, all)) {
      const details = eligibleAnimalDetails(animal, context);
      assert.ok(details.sizes.length && details.activities.length, `${cell.key}/${animal.id}`);
      for (const activity of details.activities) {
        reached.add(activity.id);
        if (['preen', 'stretch-wings', 'sun-wings'].includes(activity.id))
          assert.ok(animal.tags.includes('bird'));
        if (activity.id === 'chew-cud') assert.ok(animal.tags.includes('ruminant'));
        if (activity.id === 'tongue')
          assert.ok(['adder', 'grass-snake', 'giant-serpent'].includes(animal.id));
        if (activity.id === 'skim-bottom') assert.ok(animal.tags.includes('fish'));
        if (activity.id === 'tread-water') assert.ok(['duck', 'swan'].includes(animal.id));
        if (activity.id === 'dive') {
          assert.ok(context.waterKinds.length && animal.tags.includes('diver'));
          assert.ok(
            !activity.locations.some((row) => ['nearby-shallows', 'water-reeds'].includes(row.id)),
          );
        }
        if (animal.tags.includes('flying')) {
          assert.notEqual(activity.id, 'leave-tracks');
          assert.ok(!activity.locations.some((row) => row.id === 'nearby-trail'));
        }
        if (animal.tags.includes('herbivore'))
          assert.ok(!['hunt-here', 'feed-on-a-carcass-here'].includes(activity.id));
        if (activity.id === 'graze-here')
          assert.ok(
            animal.tags.includes('grazer') &&
              ['meadow', 'farmlands', 'mountains'].includes(cell.terrain),
          );
        if (
          activity.id.includes('between-the-branches') ||
          activity.id === 'sing-from-the-branches'
        )
          assert.ok(['light forest', 'dense forest'].includes(cell.terrain));
        if (activity.id === 'swim-in-the-shallows')
          assert.ok(
            animal.tags.includes('swimmer') &&
              (Math.min(context.waterDistance.fresh, context.waterDistance.sea) <= 1 ||
                cell.terrain === 'wetlands'),
          );
        if (activity.id === 'wade-in-the-shallows') assert.equal(animal.id, 'heron');
        if (activity.id === 'build-a-dam-nearby')
          assert.ok(
            context.waterDistance.river <= 1 && context.dryGround && animal.id === 'beaver',
          );
      }
      for (const activity of details.activities) {
        assert.ok(activity.locations.length);
        for (const location of activity.locations) {
          if (location.id === 'deep-forest')
            assert.ok(context.terrain === 'denseforest' && context.wilderness >= 0.6);
          if (activity.scene === 'water')
            assert.ok(location.waterKind, `${animal.id}/${location.id}`);
          assert.equal((activity.singular.match(/\{place\}/g) ?? []).length, 1);
        }
      }
      for (const activity of details.activities)
        for (const size of details.sizes) {
          const words = eligibleAnimalAdjectives(details, size, activity);
          if (activity.id === 'rest-here') assert.ok(!words.some((row) => row.id === 'restless'));
          combinations += activity.locations.length * (1 + words.length);
        }
    }
  }
  assert.ok(combinations > 100000);
  assert.deepEqual(reached, new Set(ANIMAL_RULES.activities.map((row) => row.id)));
});

test('bank actions use only suitable water even where a river, lake and sea meet', () => {
  const shore = bare();
  shore.cells.push(makeCell(1, 0, { terrain: 'open water', water: 'ocean' }));
  const locations = (id, action) =>
    eligibleAnimalDetails(byId.get(id), animalContext(shore, '0,0'))
      .activities.find((row) => row.id === action)
      ?.locations.map((row) => row.id) ?? [];
  assert.deepEqual(locations('deer', 'drink'), []);
  shore.cells.push(
    makeCell(0, 1, { terrain: 'open water', water: 'lake' }),
    makeCell(-1, 0, { terrain: 'river', water: 'river' }),
  );
  assert.deepEqual(locations('deer', 'drink'), ['water-edge', 'river-edge', 'lake-edge']);
  assert.deepEqual(locations('beaver', 'build-a-dam-nearby'), ['water-edge', 'river-edge']);
  assert.deepEqual(locations('horse', 'chew-cud'), []);
  assert.ok(locations('deer', 'chew-cud').length);
});

test('nearby distinctive actions lose weight without suppressing ordinary animal travel', () => {
  const world = bare('dense forest');
  const scores = (q) => {
    const discoveries = ['feed-on-a-carcass-here', 'travel'].map((activityId) => ({
      q,
      r: 0,
      activityId,
      countsTowardWeight: false,
    }));
    const { details } = animalChoices(world, '0,0', all, { discoveries }).choices.find(
      ({ animal }) => animal.id === 'wolf',
    );
    return Object.fromEntries(details.activities.map(({ id, chance }) => [id, chance]));
  };
  const ordinary = scores(3);
  for (const [q, factor] of [
    [1, 0.25],
    [2, 0.5],
  ]) {
    assert.equal(scores(q)['feed-on-a-carcass-here'], ordinary['feed-on-a-carcass-here'] * factor);
    assert.equal(scores(q)['travel-through-here'], ordinary['travel-through-here']);
  }
  assert.equal(scores(0)['travel-through-here'], undefined);
  assert.equal(scores(0)['feed-on-a-carcass-here'], undefined);
});

test('full catalogues retain habitat coverage while frozen preferences differ', () => {
  const world = createAnimalDemoWorld(),
    signatures = new Set();
  for (let i = 0; i < 60; i++) {
    const campaign = createAnimalCampaign(i % 2 ? 'Flooded mire' : 'Frozen crags', {
      random: randomFor(i, 'pool'),
    });
    signatures.add(JSON.stringify(campaign.pool));
    assert.equal(new Set(campaign.pool.map((entry) => entry.id)).size, campaign.pool.length);
    assert.equal(campaign.pool.length, ANIMAL_RULES.animals.length);
    assert.equal(campaign.preferred.length, 5);
    assert.ok(campaign.preferred.includes(campaign.signature));
    assert.deepEqual(campaign, JSON.parse(JSON.stringify(campaign)));
    for (const key of ['-3,-1', '1,-2', '-3,0', '3,-2']) {
      assert.ok(eligibleAnimals(animalContext(world, key), campaign).length >= 3);
      const before = JSON.stringify(campaign),
        beforeWorld = JSON.stringify(world);
      const results = generateAnimalEncounters(world, key, campaign, { random: randomFor(i, key) });
      assert.equal(results.length, 3);
      assert.equal(new Set(results.map((entry) => entry.speciesId)).size, 3);
      assert.equal(JSON.stringify(campaign), before);
      assert.equal(JSON.stringify(world), beforeWorld);
      assert.ok(
        results.every((entry) =>
          campaign.pool.some((candidate) => candidate.id === entry.speciesId),
        ),
      );
    }
  }
  assert.equal(signatures.size, 60);
});

test('names bias fauna without substring accidents or turning themes into habitat permissions', () => {
  assert.equal(animalNameThemes('The sunlightless end').warm, 0);
  assert.equal(animalNameThemes('Flooded mire').wet, 2);
  assert.equal(animalNameThemes('The frozen crags').cold, 1);
  let wet = 0,
    neutral = 0;
  for (let i = 0; i < 100; i++) {
    for (const [name, add] of [
      ['Flooded mire', (n) => (wet += n)],
      ['Quiet realm', (n) => (neutral += n)],
    ]) {
      const campaign = createAnimalCampaign(name, { random: randomFor(i, 'theme') });
      add(
        campaign.pool.reduce(
          (sum, entry) =>
            sum +
            (byId
              .get(entry.id)
              .tags.some((tag) => ['aquatic', 'wetlands', 'freshwater'].includes(tag))
              ? entry.chance
              : 0),
          0,
        ) / campaign.pool.reduce((sum, entry) => sum + entry.chance, 0),
      );
    }
  }
  assert.ok(wet > neutral * 1.3, `${wet}/${neutral}`);
});

test('POL size and roads shift civilization and fauna; wilderness is different from combat danger', () => {
  const control = bare(),
    road = bare(),
    village = bare(),
    town = bare(),
    city = bare();
  road.cells[0].road = { exits: 1 };
  for (const [world, type] of [
    [village, 'village'],
    [town, 'town'],
    [city, 'city'],
  ])
    world.cells[0].pointOfLight = { id: type, type };
  const contexts = [control, road, village, town, city].map((world) => animalContext(world, '0,0'));
  assert.ok(
    contexts.every((context, i) => i === 0 || context.civilization > contexts[i - 1].civilization),
  );
  assert.ok(contexts[0].wilderness > contexts[1].wilderness);
  const domestic = (world) =>
    chanceOf(animalChoices(world, '0,0', all), (animal) => animal.tags.includes('domestic'));
  assert.ok(domestic(road) > domestic(control) * 2);
  assert.ok(Math.abs(domestic(village) - 0.75) < 1e-10);
  assert.ok(domestic(village) > domestic(road));
  const cityTwoHex = bare();
  cityTwoHex.cells.push(
    makeCell(1, 0, { pointOfLight: { id: 'same-city', type: 'city' } }),
    makeCell(1, -1, { pointOfLight: { id: 'same-city', type: 'city' } }),
  );
  assert.equal(animalContext(cityTwoHex, '0,0').pols, 1);
});

test('water proximity changes fauna preference while POI, lighting and dressing have no influence', () => {
  const dry = bare('light forest'),
    wet = bare('light forest');
  wet.cells.push(makeCell(1, 0, { water: 'river', terrain: 'river' }));
  const waterRate = (world) =>
    chanceOf(animalChoices(world, '0,0', all), (animal) => animal.tags.includes('freshwater'));
  assert.ok(waterRate(wet) > waterRate(dry) * 2);
  const decorated = structuredClone(wet);
  decorated.cells[0].pointsOfInterest = [{ kind: 'lair', variant: 'cave' }, { kind: 'mystic' }];
  decorated.cells[0].props = [{ kind: 'tree' }];
  decorated.lighting = 'night';
  decorated.name = 'Display-only rename';
  const roll = (world) => {
    let id = 0;
    return generateAnimalEncounters(world, '0,0', all, {
      random: randomFor('same', 'roll'),
      nextId: () => String(++id),
    });
  };
  assert.deepEqual(roll(wet), roll(decorated));
});

test('domestic animals require a village, one-hex POL range, farmlands or a road on the selected hex', () => {
  const cases = [
    ['remote meadow', bare(), false],
    ['remote farmland', bare('farmlands'), true],
    ['road here', bare('farmlands', { road: { exits: 1 } }), true],
    ['road next door', { cells: [makeCell(0, 0), makeCell(1, 0, { road: { exits: 1 } })] }, false],
  ];
  for (const type of ['village', 'town', 'city'])
    for (const steps of [1, 2])
      cases.push([
        `${steps} from ${type}`,
        { cells: [makeCell(0, 0), makeCell(steps, 0, { pointOfLight: { id: type, type } })] },
        steps === 1,
      ]);
  for (const [name, world, expected] of cases) {
    const animals = eligibleAnimals(animalContext(world, '0,0'), all);
    assert.equal(
      animals.some((animal) => animal.tags.includes('domestic')),
      expected,
      name,
    );
    const results = generateAnimalEncounters(world, '0,0', all, {
      random: randomFor(name, 'domestic'),
    });
    if (!expected)
      assert.ok(
        results.every((entry) => !byId.get(entry.speciesId).tags.includes('domestic')),
        name,
      );
  }
});

test('towns and cities never roll animals, while villages still return three', () => {
  for (const type of ['town', 'city']) {
    const world = bare('meadow', { pointOfLight: { id: type, type }, road: { exits: 3 } });
    assert.equal(animalChoices(world, '0,0', all).available, false);
    assert.deepEqual(eligibleAnimals(animalContext(world, '0,0'), all), []);
    assert.throws(
      () => generateAnimalEncounters(world, '0,0', all),
      /unavailable in towns and cities/,
    );
  }
  const village = bare('meadow', { pointOfLight: { id: 'village', type: 'village' } });
  assert.equal(generateAnimalEncounters(village, '0,0', all).length, 3);
});

test('domestic mixture is 75% in villages/farmland and 50% on roads/POL approaches', () => {
  const settings = [
    bare('farmlands'),
    bare('dense forest', { road: { exits: 3 } }),
    {
      cells: [
        makeCell(0, 0, { terrain: 'dense forest' }),
        makeCell(1, 0, { pointOfLight: { id: 'town', type: 'town' } }),
      ],
    },
    bare('meadow', { pointOfLight: { id: 'village', type: 'village' } }),
    bare('farmlands', { road: { exits: 3 } }),
  ];
  for (const [index, world] of settings.entries()) {
    const history = [{ q: 0, r: 0, weight: 1 }],
      state = animalChoices(world, '0,0', all, { discoveries: history });
    const expected = [0.75, 0.5, 0.5, 0.75, 0.75][index];
    assert.ok(
      Math.abs(chanceOf(state, (animal) => animal.tags.includes('domestic')) - expected) < 1e-10,
    );
    const random = randomFor(index, 'domestic-priority');
    let domestic = 0;
    for (let i = 0; i < 200; i++)
      domestic += generateAnimalEncounters(world, '0,0', all, {
        discoveries: history,
        random,
      }).filter((row) => byId.get(row.speciesId).tags.includes('domestic')).length;
    assert.ok(Math.abs(domestic / 600 - expected) < 0.075, `${index}: ${domestic}/600`);
  }
});

test('prominence favours substantial wildlife without changing domestic or mythical proportions', () => {
  const neutral = {
    ...all,
    pool: all.pool.map((entry) => ({
      ...entry,
      chance: byId.get(entry.id).tags.includes('domestic') ? 1 : 1 / byId.get(entry.id).prominence,
    })),
  };
  for (const terrain of ['meadow', 'light forest', 'dense forest', 'mountains']) {
    const world = bare(terrain);
    const biased = animalChoices(world, '0,0', all);
    const baseline = animalChoices(world, '0,0', neutral);
    const substantial = (animal) => animal.prominence === 3 && !animal.tags.includes('mythical');
    const atmosphere = (animal) => animal.prominence === 0.5;
    const ratio = (state) => chanceOf(state, substantial) / chanceOf(state, atmosphere);
    assert.ok(ratio(biased) > ratio(baseline) * 4, terrain);
    assert.ok(chanceOf(biased, atmosphere) > 0, 'Atmosphere remains possible');
    assert.ok(
      Math.abs(
        chanceOf(biased, (animal) => animal.tags.includes('mythical')) -
          chanceOf(baseline, (animal) => animal.tags.includes('mythical')),
      ) < 1e-10,
      'Prominence retains the independently balanced mythical rarity',
    );
  }
  for (const world of [
    bare('farmlands'),
    bare('dense forest', { road: { exits: 1 } }),
    bare('meadow', { pointOfLight: { id: 'village', type: 'village' } }),
    { cells: [makeCell(0, 0), makeCell(1, 0, { pointOfLight: { id: 'town', type: 'town' } })] },
  ])
    for (const discoveries of [[], [{ q: 0, r: 0, weight: 1 }]]) {
      const biased = animalChoices(world, '0,0', all, { discoveries });
      const baseline = animalChoices(world, '0,0', neutral, { discoveries });
      for (const choice of biased.choices.filter((row) => row.animal.tags.includes('domestic')))
        assert.ok(
          Math.abs(
            choice.chance -
              baseline.choices.find((row) => row.animal.id === choice.animal.id).chance,
          ) < 1e-10,
          'Every domestic species retains its existing probability',
        );
    }
});

test('expanded adjectives decorate pairs with plural grammar and leave other groups plain', () => {
  const world = bare('meadow'),
    random = randomFor('pair-traits', 'rolls'),
    campaign = { ...all, pool: [{ id: 'deer', chance: 1 }] };
  let pairs = 0,
    decoratedPairs = 0,
    singles = 0,
    decoratedSingles = 0;
  const seen = new Set();
  for (let i = 0; i < 2500; i++) {
    const [result] = generateAnimalEncounters(world, '0,0', campaign, { count: 1, random });
    const adjective = ANIMAL_RULES.adjectives.find((row) => row.id === result.adjectiveId);
    if (result.sizeId === 'pair') {
      pairs++;
      if (adjective) {
        decoratedPairs++;
        seen.add(adjective.id);
        assert.ok(result.sentence.startsWith(`A pair of ${adjective.name} deer `));
        assert.ok(adjective.sizes.includes('pair'));
      }
      assert.ok(!/\b(grazes|lives|travels|rests)\b/.test(result.sentence));
    } else if (result.form === 'single') {
      singles++;
      if (adjective) decoratedSingles++;
    } else assert.equal(adjective, undefined, 'Herds and other groups remain plain');
  }
  assert.ok(decoratedPairs / pairs > 0.2 && decoratedPairs / pairs < 0.4);
  assert.ok(decoratedSingles / singles > 0.4 && decoratedSingles / singles < 0.5);
  assert.ok(seen.has('young') && seen.has('unusually-large') && seen.has('breathtaking'));
  assert.ok(!seen.has('limping') && !seen.has('one-eyed') && !seen.has('emaciated'));
  const chance = (id) => ANIMAL_RULES.adjectives.find((row) => row.id === id).chance;
  assert.equal(chance('magical'), chance('breathtaking'));
  assert.ok(chance('magical') < chance('young'), 'Special traits are somewhat less common');
});

test('soft Weight cap includes same-batch results, honours radius and opt-outs, never excludes importance', () => {
  const world = bare('dense forest'),
    context = animalContext(world, '0,0');
  const discoveries = [
    { q: 0, r: 0, weight: 0.1 },
    { q: 1, r: 0, weight: 0.1 },
    { q: 2, r: 0, weight: 0.1 },
    { q: 3, r: 0, weight: 100 },
    { q: 0, r: 0, weight: 100, countsTowardWeight: false },
  ];
  assert.ok(Math.abs(nearbyAnimalWeight(context, discoveries) - 0.225) < 1e-10);
  const crowded = animalWeightBudget(context, discoveries);
  assert.ok(animalWeightChance(0.4, crowded) > 0);
  assert.ok(animalWeightChance(0.4, crowded) < animalWeightChance(0.02, crowded));
  let previousRatio = Infinity;
  for (const used of [0, 0.1, 0.3, 1, 10]) {
    const budget = { used, cap: 0.18 };
    const ratio = animalWeightChance(0.4, budget) / animalWeightChance(0.03, budget);
    assert.ok(ratio < previousRatio, 'Crowding must never improve heavy/light encounter odds');
    previousRatio = ratio;
  }
  const heavy = (history) =>
    chanceOf(
      animalChoices(world, '0,0', all, { discoveries: history }),
      (animal) => animal.weight >= 0.25,
    );
  const odds = (p) => p / (1 - p);
  assert.ok(odds(heavy([{ q: 0, r: 0, weight: 1 }])) < odds(heavy([])) * 0.2);
  assert.equal(heavy([{ q: 3, r: 0, weight: 10 }]), heavy([]));
  const results = generateAnimalEncounters(world, '0,0', all, {
    random: randomFor('budget', 'roll'),
  });
  assert.equal(results[0].budgetBefore.used, 0);
  assert.equal(results[1].budgetBefore.used, results[0].weight);
  assert.equal(results[2].budgetBefore.used, results[0].weight + results[1].weight);
});

test('grammar has correct articles, complete activities, positive weights and no malformed placeholders', () => {
  const world = createAnimalDemoWorld(),
    random = randomFor('grammar', 'all');
  let pack = false,
    plain = false,
    adjectives = false,
    travel = false;
  for (let i = 0; i < 1500; i++) {
    const key = world.cells[i % world.cells.length].key;
    if (!animalContext(world, key).canRollAnimals) continue;
    for (const result of generateAnimalEncounters(world, key, all, { random })) {
      const animal = byId.get(result.speciesId),
        size = ANIMAL_RULES.sizes.find((row) => row.id === result.sizeId);
      assert.equal(result.weight, Number((animal.weight * size.multiplier).toFixed(4)));
      assert.ok(/^An? [A-Za-z][a-z ’-]+\.$/.test(result.sentence), result.sentence);
      assert.ok(!/here here|undefined|\{|\[|single of/.test(result.sentence), result.sentence);
      if (result.form === 'single' && result.adjectiveId) {
        const adjective = ANIMAL_RULES.adjectives.find((row) => row.id === result.adjectiveId);
        assert.ok(result.sentence.startsWith(`${adjective.article} ${adjective.name} `));
      }
      if (result.speciesId === 'wolf' && result.sizeId === 'pack') {
        assert.equal(result.weight, 0.16);
        pack = true;
      }
      if (result.form === 'single' && !result.adjectiveId) {
        assert.ok(result.sentence.startsWith(`${animal.article} `));
        plain = true;
      }
      if (result.adjectiveId) adjectives = true;
      if (result.activityId === 'travel-through-here') {
        assert.ok(result.sentence.includes(result.form === 'single' ? ' travels ' : ' travel '));
        travel = true;
      }
    }
  }
  assert.ok(pack && plain && adjectives && travel);
});

test('bad inputs fail explicitly, and full or tiny Weight budgets still yield three animals', () => {
  assert.throws(() => createAnimalCampaign(''), RangeError);
  assert.throws(() => generateAnimalEncounters(bare(), 'missing', all), RangeError);
  assert.throws(
    () => generateAnimalEncounters(bare(), '0,0', all, { weightThreshold: 0 }),
    RangeError,
  );
  assert.throws(() => generateAnimalEncounters(bare(), '0,0', all, { count: 0 }), RangeError);
  assert.throws(
    () => generateAnimalEncounters(bare(), '0,0', all, { random: () => 1 }),
    RangeError,
  );
  assert.throws(
    () => generateAnimalEncounters(bare(), '0,0', { ...all, pool: [{ id: 'missing', chance: 1 }] }),
    TypeError,
  );
  assert.throws(
    () =>
      generateAnimalEncounters(bare(), '0,0', all, { discoveries: [{ weight: -1, q: 0, r: 0 }] }),
    TypeError,
  );
  assert.throws(
    () =>
      generateAnimalEncounters(bare('open water', { water: 'lake' }), '0,0', {
        ...all,
        pool: [{ id: 'wolf', chance: 1 }],
      }),
    RangeError,
  );
  const discoveries = [{ q: 0, r: 0, weight: 1000 }];
  assert.equal(
    generateAnimalEncounters(bare(), '0,0', all, { discoveries, weightThreshold: 0.001 }).length,
    3,
  );
});

test('animal modules do not alter generator-10 replay fixtures', () => {
  for (const fixture of replayFixtures) {
    const world = generateWorld(fixture.seed, { preferences: fixture.preferences });
    assert.equal(hash(world), fixture.world, `world ${fixture.seed}`);
    assert.equal(hash(generateDressing(world, 2)), fixture.dressing, `dressing ${fixture.seed}`);
  }
});

test('species and activities never repeat across explorations, and exhaustion never forces a duplicate', () => {
  const world = bare('mountains');
  const campaign = createAnimalCampaign('Frozen crags', {
    random: randomFor('repeats', 'campaign'),
  });
  const history = [],
    random = randomFor('repeats', 'rolls');
  for (let i = 0; i < 50; i++) {
    const results = generateAnimalEncounters(world, '0,0', campaign, {
      discoveries: history,
      random,
    });
    if (!results.length) break;
    history.push(...results);
    assert.equal(new Set(history.map((row) => row.speciesId)).size, history.length);
    assert.equal(new Set(history.map((row) => row.activityId)).size, history.length);
  }
  assert.ok(history.length >= 9 && history.length <= ANIMAL_RULES.activities.length);
  assert.equal(animalChoices(world, '0,0', campaign, { discoveries: history }).exhausted, true);
  const tiny = { ...all, pool: [{ id: 'wolf', chance: 1 }] };
  const results = generateAnimalEncounters(world, '0,0', tiny, { random });
  assert.equal(results.length, 1);
  assert.deepEqual(
    generateAnimalEncounters(world, '0,0', tiny, { discoveries: results, random }),
    [],
  );
  assert.equal(
    generateAnimalEncounters(world, '0,0', tiny, { random }).length,
    1,
    'Clearing history resets eligibility',
  );
});

test('traits on singles and pairs cannot repeat nearby, including Weight opt-outs', () => {
  const world = bare('dense forest');
  for (const steps of [0, 1, 2]) {
    const discoveries = [
      {
        q: steps,
        r: 0,
        weight: 0,
        adjectiveId: 'young',
        sizeId: 'pair',
        countsTowardWeight: false,
      },
    ];
    const state = animalChoices(world, '0,0', all, { discoveries });
    const wolf = state.choices.find((choice) => choice.animal.id === 'wolf');
    assert.equal(
      wolf.details.adjectives.some((row) => row.id === 'young'),
      steps === 2,
    );
  }
  const history = ANIMAL_RULES.adjectives.map((row) => ({
    q: 1,
    r: 0,
    weight: 0,
    adjectiveId: row.id,
  }));
  const results = generateAnimalEncounters(world, '0,0', all, {
    discoveries: history,
    random: randomFor('traits', 'none'),
  });
  assert.equal(results.length, 3);
  assert.ok(
    results.every((row) => !row.adjectiveId),
    'Plain singles remain available when every trait is occupied',
  );
});

test('a dominant campaign preference is capped without breaking domestic quotas', () => {
  const campaign = {
    ...all,
    pool: all.pool.map((entry) => ({
      ...entry,
      chance: entry.id === 'giant-raven' || entry.id === 'goat' ? 1e9 : 1,
    })),
  };
  for (const world of [
    bare('mountains'),
    bare('farmlands'),
    bare('dense forest', { road: { exits: 1 } }),
  ]) {
    const state = animalChoices(world, '0,0', campaign);
    assert.ok(Math.abs(state.choices.reduce((sum, choice) => sum + choice.chance, 0) - 1) < 1e-10);
    assert.ok(state.choices.every((choice) => choice.chance <= 0.25 + 1e-10 && choice.chance > 0));
    if (state.context.domesticAllowed)
      assert.ok(
        Math.abs(
          chanceOf(state, (animal) => animal.tags.includes('domestic')) -
            state.context.domesticChance,
        ) < 1e-10,
      );
  }
  const few = animalChoices(bare('mountains'), '0,0', {
    ...all,
    pool: all.pool.filter((row) => ['wolf', 'bear', 'chamois'].includes(row.id)),
  });
  assert.equal(few.probabilityCap, 1 / 3);
  assert.ok(few.choices.every((choice) => Math.abs(choice.chance - 1 / 3) < 1e-10));
});
