import assert from 'node:assert/strict';
import test from 'node:test';
import { animalWeightChance } from '../src/generation/animal-context.js';
import { makeProfile, rollHex } from '../src/generation/campaign-exploration.js';
import { visitTiers } from '../src/generation/exploration-tiers.js';
import { additionalFinds, sceneOptions } from '../src/generation/exploration-probabilities.js';
import {
  createExplorationCampaign,
  explorationChoices,
  generateExplorationEncounters,
} from '../src/generation/hex-exploration.js';
import { itemSetting } from '../src/generation/item-settings.js';
import { drawLocation, locationRules } from '../src/generation/location-exploration.js';
import { monsterContext } from '../src/generation/monster-exploration.js';
import { randomFor } from '../src/generation/seed.js';

const campaign = createExplorationCampaign('Dales', { random: randomFor(1, 'profile') });
const key = '0,0';
const world = (extra = {}) => ({ cells: [{ key, q: 0, r: 0, terrain: 'meadow', ...extra }] });
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} vs ${expected}`);

test('one redraw respects the retained tier and no longer uses a removed landmark', () => {
  const map = world({ pointsOfInterest: [{ kind: 'abbey' }] });
  const request = {
    key,
    world: map,
    dressing: { cells: [] },
    profile: makeProfile('The Marches', () => 0.1),
    random: () => 0,
  };
  const [place] = rollHex({ ...request, replace: { type: 'location' } });
  assert.equal(place.locationTier, 'mundane');
  const redraw = () => rollHex({ ...request, discoveries: [place], replace: { type: 'item' } });
  const [before] = redraw();
  assert.equal(before.settingId, place.id);
  assert.equal(before.itemTier, 'distinctive');
  map.cells[0].pointsOfInterest = [];
  const [after] = redraw();
  assert.equal(after.settingId, undefined);
  assert.equal(after.itemTier, 'distinctive');
  assert.throws(() => rollHex({ ...request, replace: { type: 'people' } }), /no longer available/);
});

test('one presence check, paired finds and animal support share the three slots', () => {
  const ruins = world({ pointsOfInterest: [{ kind: 'ruins' }] });
  const state = explorationChoices(ruins, key, campaign);
  const finds = { location: state.locationChance, item: state.itemChance };
  const plans = sceneOptions(state, finds, 3, 0);
  const chance = (matches) => plans.filter(matches).reduce((sum, p) => sum + p.chance, 0);
  close(
    chance(() => true),
    1,
  );
  close(
    chance((p) => p.location && p.item),
    0.09,
  );
  close(chance((p) => !p.location && p.item) / 0.75, 0.12);
  close(
    chance((p) => p.item),
    0.18,
  );
  close(
    chance((p) => p.location),
    0.25,
  );
  assert.ok(state.categoryChances.location > 0.25 && state.categoryChances.item > 0.18);
  close(
    state.categoryChances.animal,
    plans.reduce((sum, p) => sum + p.chance * p.animalChance, 0),
  );
  close(state.categoryChances.monster, 0.65);
  for (const p of plans) {
    const n = [p.location, p.item, p.monster].filter(Boolean).length;
    assert.equal(p.animalChance, [1, 0.35, 0.15, 0][n]);
  }
  for (const trail of ['monster', 'animal']) {
    for (const p of sceneOptions(state, finds, 3, 1, trail)) {
      assert.ok([p.location, p.item, p.monster, p.animalChance].filter(Boolean).length <= 1);
      if (trail === 'monster') assert.ok(!p.monster);
      else assert.equal(p.animalChance, 0);
    }
  }
});

test('settlement guarantees, optional occupation and Weight affect the final visit odds once', () => {
  const city = world({ pointOfLight: { type: 'city' } });
  const { categoryChances: rates, expectedDiscoveries } = explorationChoices(city, key, campaign);
  close(rates.people, 1);
  close(rates.animal, 0);
  const extra = 0.9 * 0.7 * 0.82 * 0.98 * 0.6;
  close(rates.location, 0.9 * 0.3 + extra * 0.7);
  close(rates.item, 0.9 * 0.7 * 0.18 + extra * 0.3);
  close(rates.monster, 0.9 * 0.7 * 0.82 * 0.02);
  close(expectedDiscoveries, 2.1 + rates.location + rates.item + rates.monster);
  assert.deepEqual(explorationChoices(city, key, campaign, { count: 2 }).categoryChances, {
    people: 1,
    animal: 0,
    monster: 0,
    item: 0,
    location: 0,
  });
  const woods = world({ terrain: 'dense forest' });
  const discoveries = [
    { type: 'people', q: 0, r: 0, key, weight: 0 },
    { q: 0, r: 0, weight: 0.78 },
  ];
  const crowded = explorationChoices(woods, key, campaign, { discoveries });
  close(crowded.categoryChances.monster, 0.08 / 1.25);
  close(crowded.locationChance, 0.2);
  close(crowded.itemChance, 0.18);
  close(animalWeightChance(0.2, crowded.budget), 0.25);
});

test('a visit can end on one routine animal, with a cue and no additional Weight', () => {
  const deer = { ...campaign, animals: { ...campaign.animals, pool: [{ id: 'deer', chance: 1 }] } };
  let id = 0;
  const rolls = [0.99, 0.99, 0];
  const results = generateExplorationEncounters(world(), key, deer, {
    random: () => rolls.shift() ?? 0.99,
    nextId: () => String(++id),
  });
  assert.equal(id, 1);
  assert.equal(results[0].speciesId, 'deer');
  assert.equal(results[0].animalTier, 'mundane');
  assert.ok(results[0].detailId && !results[0].incidental);
  close(
    explorationChoices(world(), key, campaign, { discoveries: results }).budget.used,
    results[0].weight,
  );
});

test('matching a new place to an item preserves the original source, tier and ID', () => {
  const town = world({ pointOfLight: { type: 'town' } });
  const context = monsterContext(town, key);
  const rules = locationRules(town, context, campaign.people);
  const base = rules.choices.find((row) => row.primary);
  const choice = (id, tags, source = 'town', tier = 'mundane') => ({
    ...base,
    source,
    place: { ...base.place, id, name: id, noun: id, tags, tier },
  });
  const choices = [
    choice('empty', ['path']),
    choice('wrong-tier', ['inn'], 'town', 'exceptional'),
    choice('wrong-source', ['inn'], 'village'),
    choice('tavern', ['inn']),
  ];
  let id = 0;
  const draw = (pool) =>
    drawLocation(
      { ...rules, choices: pool },
      context,
      {},
      true,
      () => 0,
      () => String(++id),
      itemSetting,
    );
  const place = draw(choices);
  assert.equal(place.placeId, 'tavern');
  assert.equal(place.id, '1');
  assert.equal(draw(choices.slice(0, -1)).placeId, 'empty');
  assert.equal(id, 2);
});

test('extra discoveries favour local landmarks, never duplicate a category or displace a creature', () => {
  const finds = { location: 0.1, item: 0.18 };
  for (const [extra, second, third] of [
    [{ terrain: 'meadow' }, 0.4, 0.2],
    [{ terrain: 'farmlands' }, 0.4, 0.2],
    [{ terrain: 'mountains', road: { exits: 2 } }, 0.4, 0.2],
    [{ terrain: 'wetlands' }, 0.65, 0.45],
    [{ terrain: 'light forest' }, 0.65, 0.45],
    [{ road: { exits: 2 }, pointsOfInterest: [{ kind: 'watchtower' }] }, 0.85, 0.6],
    [{ pointOfLight: { type: 'village' } }, 0.85, 0.6],
  ]) {
    const context = monsterContext(world(extra), key);
    const plans = additionalFinds(context, finds, { animal: true }, 0, 3);
    const chance = (matches) => plans.filter(matches).reduce((sum, p) => sum + p.chance, 0);
    assert.ok(plans.every((p) => p.animal && !p.monster));
    close(
      chance((p) => p.location || p.item),
      second,
    );
    close(
      chance((p) => p.location && p.item),
      second * third,
    );
    close(
      chance((p) => p.location && !p.item),
      second * (1 - third) * 0.7,
    );
    close(
      chance((p) => !p.location && !p.item),
      1 - second,
    );
    const two = additionalFinds(context, finds, { animal: true, monster: true }, 0, 3);
    assert.ok(two.every((p) => p.animal && p.monster && !(p.location && p.item)));
    close(two.find((p) => p.location).chance, third * 0.7);
    const paired = additionalFinds(context, finds, { item: true }, 1, 3);
    close(paired.find((p) => p.location).chance, third);
    assert.ok(paired.every((p) => p.item));
    const depleted = additionalFinds(context, { ...finds, location: 0 }, {}, 1, 3);
    assert.ok(depleted.every((p) => !p.location));
    close(depleted.find((p) => p.item).chance, second);
    assert.equal(additionalFinds(context, finds, { animal: true }, 1, 2).length, 1);
  }
});

test('one shared mundane allowance covers people, animals and finds even when local places run out', () => {
  const places = (...tiers) => ({ choices: tiers.map((tier) => ({ place: { tier } })) });
  const all = places('mundane', 'distinctive', 'exceptional');
  const random = randomFor(322, 'visit-quality');
  for (const [plan, groups, locations] of [
    [{}, 3],
    [{ location: true }, 2, all],
    [{ animal: true, item: true }, 1],
    [{ animal: true, location: true, item: true }, 0, all],
    [{ animal: true, location: true }, 1, places('mundane')],
    [{ item: true, location: true }, 1, places('distinctive')],
  ]) {
    for (let i = 0; i < 200; i++) {
      const tiers = visitTiers(plan, groups, null, 3, locations, random);
      assert.equal(tiers.people.length, groups);
      const mundane = [...tiers.people, tiers.item, tiers.location].filter(
        (t) => t === 'mundane',
      ).length;
      assert.ok(mundane + (tiers.animalMundaneChance ?? 0) <= 1);
      if (plan.location) assert.ok(locations.choices.some((c) => c.place.tier === tiers.location));
    }
  }
});

test('competition for mundane slots leaves exceptional finds at their ordinary rates', () => {
  const random = randomFor(21, 'rare finds');
  const locations = {
    choices: ['mundane', 'distinctive', 'exceptional'].map((tier) => ({ place: { tier } })),
  };
  const rolls = Array.from({ length: 6000 }, () =>
    visitTiers({ item: true, location: true }, 1, null, 3, locations, random),
  );
  for (const [read, expected] of [
    [(r) => r.item, 0.05],
    [(r) => r.location, 0.1],
    [(r) => r.people[0], 0.1],
  ]) {
    const share = rolls.filter((r) => read(r) === 'exceptional').length / rolls.length;
    assert.ok(Math.abs(share - expected) < 0.015);
  }
});

test('a visit starting with one animal can gain a connected place and item without spending more Weight', () => {
  const profile = {
    ...campaign,
    animals: { ...campaign.animals, pool: [{ id: 'deer', chance: 1 }] },
  };
  function roll(second) {
    const rolls = [0.99, second];
    let id = 0;
    return generateExplorationEncounters(world(), key, profile, {
      random: () => rolls.shift() ?? 0,
      nextId: () => String(++id),
    });
  }
  assert.deepEqual(
    roll(0.9).map((r) => r.type),
    ['animal'],
  );
  assert.deepEqual(
    roll(0.1).map((r) => r.type),
    ['location', 'animal'],
  );
  const rows = roll(0);
  assert.deepEqual(
    rows.map((r) => r.type),
    ['location', 'item', 'animal'],
  );
  assert.deepEqual(
    rows.map((r) => r.id),
    ['1', '2', '3'],
  );
  const [place, item, animal] = rows;
  assert.equal(item.settingId, place.id);
  assert.equal(animal.settingId, place.id);
  assert.equal(place.locationTier, 'mundane');
  assert.equal(animal.animalTier, 'distinctive');
  assert.equal(item.itemTier, 'distinctive');
  close(
    explorationChoices(world(), key, profile, { discoveries: rows }).budget.used,
    animal.weight,
  );
});
