import test from 'node:test';
import assert from 'node:assert/strict';
import names from '../src/data/world-rules.json' with { type: 'json' };
import rules from '../src/data/people-rules.js';
import { createExplorationDemoWorld } from '../src/generation/exploration-demo-world.js';
import {
  createExplorationCampaign,
  generateExplorationEncounters,
} from '../src/generation/hex-exploration.js';
import { monsterContext } from '../src/generation/monster-exploration.js';
import {
  createPeopleProfile,
  drawPeopleScene,
  peopleSceneContext,
} from '../src/generation/people-scenes.js';
import { linkedPeopleAction } from '../src/generation/people-links.js';
import { randomFor } from '../src/generation/seed.js';

const world = createExplorationDemoWorld();
const sceneAt = (key) => peopleSceneContext(world, monsterContext(world, key));
const town = sceneAt('-1,2');
const rng = (name) => randomFor('people', name);
const draw = (profile, scene, random, history = []) =>
  drawPeopleScene(profile, scene, history, undefined, random);

test('all generated map words activate whole-word themes, without changing role or action tier shares', () => {
  for (const { word } of [...names.adjectives, ...names.nouns])
    assert.ok(createPeopleProfile(word).themes.length, word);
  assert.equal(createPeopleProfile('The Marchesa of Crownsville').themes.length, 0);
  const profile = createPeopleProfile('The SHATTERED-Marches');
  assert.deepEqual(profile.themes.map((t) => t.name).sort(), ['marches', 'shattered']);
  const random = rng('tiers');
  const results = Array.from({ length: 6000 }, () => draw(profile, town, random));
  const share = (match) => results.filter(match).length / results.length;
  for (const [tier, roles, actions] of [
    ['mundane', 0.5, 0.65],
    ['distinctive', 0.4, 0.3],
    ['exceptional', 0.1, 0.05],
  ]) {
    assert.ok(Math.abs(share((row) => row.personTier === tier) - roles) < 0.02, tier);
    assert.ok(Math.abs(share((row) => row.activityTier === tier) - actions) < 0.02, tier);
  }
  assert.ok(Math.abs(share((row) => row.descriptors.length > 0) - 0.65) < 0.025);
  assert.ok(share((row) => row.descriptors.length === 2) > 0.02);
  assert.ok(
    results.every(
      (row) =>
        row.descriptors.length <= 2 &&
        !(row.personTier === 'exceptional' && row.activityTier === 'exceptional'),
    ),
  );
  assert.ok(share((row) => row.theme || row.descriptorTheme) > 0.45);
  assert.ok(results.some((row) => row.subject === 'Dame Isel of the North Gate'));
  assert.ok(results.some((row) => row.subject === 'Lady Mara of the Broken Seal'));
  assert.ok(
    results.some((row) => row.descriptors.includes('with a border pass sewn into a sleeve')),
  );
  const neutral = createPeopleProfile('Lakeview');
  for (let i = 0; i < 100; i++) {
    const row = draw(neutral, town, random);
    assert.ok(!row.theme && !row.descriptorTheme);
  }
});

test('every role can act at its own site, every specialist has goods, and restrictions survive composition', () => {
  const random = rng('roles');
  const scenes = new Map(world.cells.map((c) => [c.key, sceneAt(c.key)]));
  const tierDraw = { mundane: 0, distinctive: 0.65, exceptional: 0.95 };
  const roles = [...rules.roster, ...rules.themes.flatMap((t) => t.roles)];
  for (const role of roles) {
    const profile = { roles: [role], themes: [] };
    for (const site of role.places) {
      const scene = [...scenes.values()].find(
        (s) => s.local.has(site) && (!role.requires || s.features.has(role.requires)),
      );
      // Some locations in the fixture have no shore. Add only the required feature.
      const base = scene ?? [...scenes.values()].find((s) => s.local.has(site));
      assert.ok(base, site);
      const features = new Set(base.features);
      if (role.requires) features.add(role.requires);
      for (let i = 0; i < 5; i++) {
        let first = true;
        const row = draw(profile, { ...base, features }, () => {
          if (!first) return random();
          first = false;
          return tierDraw[role.tier];
        });
        assert.ok(
          row.sentence.endsWith(
            (role.tags.includes('plural') ? ' are ' : ' is ') + row.activity + '.',
          ),
          row.sentence,
        );
        assert.doesNotMatch(
          row.sentence,
          /undefined|\bnull\b|\bA (?!one\b)[aeio]|\bAn (?:one\b|[bcdfghjklmnpqrstvwxyz])/,
          row.sentence,
        );
        if (role.tags.some((tag) => ['specialist', 'seller', 'curious', 'merchant'].includes(tag)))
          assert.ok(row.tradeId, row.sentence);
        if (role.tags.includes('child'))
          assert.doesNotMatch(row.sentence, /drunk|elderly|bearded|heavily armed|grey-haired/);
        if (role.tags.includes('silent'))
          assert.doesNotMatch(
            row.sentence,
            /singing|talking|asking|speaking|arguing|shouting|talkative/,
          );
        if (role.tags.includes('captive'))
          assert.match(row.activity, /meal|guard|hearing|note|survivors/);
        if (row.personTags.includes('livestock'))
          assert.doesNotMatch(row.activity, /crate|displaying wares/);
        if (row.personTags.includes('group'))
          assert.doesNotMatch(row.sentence, /with a missing ear|bearded|a straw hat|one-eyed/);
        if (row.tradeId)
          assert.ok(
            rules.trades.some(
              (g) =>
                g.key === row.tradeId &&
                g.subject === row.subject &&
                g.places.includes(row.originSite),
            ),
          );
      }
    }
  }
});

test('local features govern work, even when a neighbour supplies the role', () => {
  const profile = createPeopleProfile('Hallowed Marches');
  const random = rng('adjacent');
  const context = (cell, nearby) => {
    const cells = [
      { q: 0, r: 0, key: '0,0', terrain: 'meadow', ...cell },
      { q: 1, r: 0, key: '1,0', terrain: 'meadow', ...nearby },
    ];
    return peopleSceneContext({ cells }, monsterContext({ cells }, '0,0'));
  };
  for (const near of [
    { pointsOfInterest: [{ kind: 'abbey' }] },
    { pointsOfInterest: [{ kind: 'dungeon', variant: 'mine' }] },
    { pointsOfInterest: [{ kind: 'watchtower', variant: 'lighthouse' }] },
    { pointsOfInterest: [{ kind: 'mystic', variant: 'portal' }] },
    { pointsOfInterest: [{ kind: 'mystic' }] },
    { pointOfLight: { type: 'town' } },
    { water: 'river', terrain: 'river', crossing: { kind: 'ferry' } },
    { terrain: 'farmlands', cropStyle: 'vineyard' },
  ]) {
    const scene = context({}, near);
    assert.equal(scene.local.size, 0);
    for (let i = 0; i < 70; i++) {
      const row = draw(profile, scene, random);
      assert.ok(row.personTags.includes('mobile'));
      assert.ok(scene.nearby.has(row.originSite));
      assert.doesNotMatch(
        row.sentence,
        /ferryman|ferry|collecting fares|loading a boat|attending evening prayers|vine grower|pruning vines|harvesting grain|lighthouse keeper|the beacon|reinforcing a tunnel|the mine entrance|visiting the market|the portal|road dust|crossroads|sheltering from the weather/,
      );
    }
  }
  const ordinary = sceneAt('-1,3');
  const vineyard = sceneAt('0,3');
  assert.ok(ordinary.features.has('grain') && !ordinary.features.has('vineyard'));
  assert.ok(vineyard.features.has('vineyard') && !vineyard.features.has('grain'));
  assert.ok(context({ road: { exits: 7 } }).features.has('crossroads'));
  assert.ok(!context({ road: { exits: 5 } }).features.has('crossroads'));
  assert.ok(context({ weather: 'rain' }).features.has('badWeather'));
});

test('map words bias real professions and goods as well as unlocking exclusive names', () => {
  const random = rng('weights');
  const marches = createPeopleProfile('Marches');
  const neutral = createPeopleProfile('Dales');
  const candidates = rules.roster.filter((role) =>
    ['A messenger', 'A potter'].includes(role.subject),
  );
  const count = (profile, roles, match) => {
    const chosen = { ...profile, roles };
    let n = 0;
    for (let i = 0; i < 900; i++) {
      let first = true;
      const row = draw(chosen, town, () => {
        if (!first) return random();
        first = false;
        return 0;
      });
      if (match(row)) n++;
    }
    return n;
  };
  const courier = (row) => row.subject === 'A messenger';
  assert.ok(count(marches, candidates, courier) > count(neutral, candidates, courier) + 120);
  const merchants = rules.roster.filter((role) => role.subject === 'A travelling merchant');
  const localTrade = (row) => ['horse', 'iron', 'leather', 'wool'].includes(row.tradeId);
  assert.ok(count(marches, merchants, localTrade) > count(neutral, merchants, localTrade) * 2);
  const goods = new Set();
  count(createPeopleProfile('Crossroads'), merchants, (row) => goods.add(row.tradeId));
  assert.ok(goods.has('spice') && goods.has('silk'));
});

test('people respond to visible evidence and compatible encounters without leaking a hidden monster', () => {
  const link = (tags, target, tier = 'mundane') =>
    linkedPeopleAction(
      new Set(tags),
      tier,
      target.type === 'monster' ? 'target' : undefined,
      [target],
      () => 0,
    );
  const sign = {
    id: 'target',
    type: 'monster',
    mode: 'sign',
    trail: { clue: 'paw' },
    get nameId() {
      throw Error('hidden identity');
    },
  };
  assert.deepEqual(link(['scout'], sign), {
    tier: 'mundane',
    text: 'studying the paw prints',
    relatedDiscoveryId: 'target',
  });
  const wolf = { id: 'wolf', type: 'animal', form: 'single', speciesId: 'wolf' };
  assert.match(link(['shepherd'], wolf).text, /flock away from the wolf/);
  assert.equal(link(['scribe'], wolf), undefined);
  assert.equal(link(['shepherd'], { ...wolf, mode: 'sign' }), undefined);
  assert.match(
    link(['outlaw'], { id: 'caravan', type: 'people', personTags: ['caravan'] }).text,
    /caravan/,
  );
  assert.match(link(['noble'], { ...wolf, speciesId: 'deer' }).text, /deer/);
});

test('city batches rotate people and actions on revisits without consuming Weight or binding rolls to the map seed', () => {
  const campaign = createExplorationCampaign('The Hallowed Crownlands', { random: rng('profile') });
  const first = generateExplorationEncounters(world, '-3,2', campaign, { random: () => 0 });
  assert.equal(first.length, 3);
  assert.equal(new Set(first.map((row) => row.personId)).size, 3);
  assert.equal(new Set(first.map((row) => row.activityId)).size, 3);
  assert.ok(first.every((row) => row.weight === 0 && row.countsTowardWeight === false));
  const copy = structuredClone(first);
  const next = generateExplorationEncounters(world, '-3,2', campaign, {
    discoveries: first,
    random: () => 0,
  });
  assert.equal(new Set([...first, ...next].map((row) => row.personId)).size, 6);
  assert.deepEqual(first, copy);
  const other = generateExplorationEncounters(world, '-3,2', campaign, {
    random: () => 0.95,
    count: 2,
  });
  assert.ok(other.every((row) => row.personTier === 'exceptional'));
  assert.notEqual(other[0].sentence, first[0].sentence);
});
