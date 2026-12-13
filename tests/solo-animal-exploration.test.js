import test from 'node:test';
import assert from 'node:assert/strict';
import { animalContext } from '../src/generation/animal-context.js';
import {
  ANIMAL_RULES,
  animalChoicesForContext,
  drawAnimalEncounter,
  drawVisitAnimal,
  visitAnimalChoicesForContext,
} from '../src/generation/animal-exploration.js';
import { describeCreature } from '../src/generation/exploration-scenes.js';
import { randomFor } from '../src/generation/seed.js';

const hex = { key: '0,0', q: 0, r: 0 };
const deer = {
  ...hex,
  id: 'd',
  entityId: 'd',
  type: 'animal',
  speciesId: 'deer',
  scene: 'ground',
  form: 'single',
  activityId: 'travel-through-here',
  locationId: 'through-here',
  sentence: 'A deer travels through here.',
  weight: 0.03,
};

function solo(entry, terrain, history = [], roll = 0.99) {
  const context = animalContext({ cells: [{ ...hex, terrain }] }, hex.key);
  return describeCreature(entry, context, history, [], () => roll, true);
}

test('ordinary lone animals keep their action and add a useful detail even on a high roll', () => {
  const visit = solo(deer, 'meadow');
  assert.equal(visit.activityId, deer.activityId);
  assert.equal(visit.weight, deer.weight);
  assert.equal(visit.entityId, deer.id);
  assert.ok(visit.sentence.startsWith(deer.sentence));
  assert.match(visit.sentence, /animal path/);
  assert.ok(!visit.incidental && visit.detailId && !visit.trail);

  for (const terrain of [
    'meadow',
    'light forest',
    'dense forest',
    'wetlands',
    'farmlands',
    'mountains',
    'river',
  ]) {
    const history = [];
    for (let i = 0; i < 10; i++) {
      const next = solo(deer, terrain, history);
      assert.ok(next.detailId && !next.sentence.includes('undefined'), terrain);
      assert.ok(!history.slice(-2).some((entry) => entry.detailId === next.detailId), terrain);
      history.push(next);
    }
  }
});

test('water and air observations exclude traces or behaviour of land mammals', () => {
  const fish = {
    ...deer,
    speciesId: 'trout',
    scene: 'water',
    locationId: 'lake-waters',
    sentence: 'A trout travels in the lake nearby.',
  };
  const bird = {
    ...deer,
    speciesId: 'hawk',
    scene: 'air',
    activityId: 'circle-overhead',
    locationId: 'overhead',
    sentence: 'A hawk circles overhead.',
  };
  for (let i = 0; i < 20; i++) {
    const water = solo(fish, 'dense forest', [], i / 20);
    assert.match(water.detailId, /^(drop|mud|bottom|glare|splash|landing)$/);
    const sky = solo(bird, 'meadow', [], i / 20);
    assert.equal(sky.mode, 'sighting');
    assert.doesNotMatch(sky.detailId, /^(wind|pass|passage|route|pasture)$/);
  }
});

test('a solo result with an existing link, setting or trail needs no second cue', () => {
  const wolf = {
    ...deer,
    id: 'w',
    entityId: 'w',
    speciesId: 'wolf',
    activityId: 'hunt-here',
    sentence: 'A wolf hunts here.',
  };
  const pursuit = solo(wolf, 'meadow', [deer], 0);
  assert.equal(pursuit.link.discoveryId, deer.id);
  const location = {
    ...hex,
    id: 'c',
    type: 'location',
    placeName: 'clearing',
    placeTags: ['clearing'],
    descriptors: [],
  };
  const atPlace = solo(deer, 'meadow', [location], 0);
  assert.equal(atPlace.settingId, location.id);
  const followed = solo({ ...deer, trail: { path: ['1,0', '0,0'] } }, 'meadow');
  assert.match(followed.sentence, /trail from hex 1,0/);
  for (const visit of [pursuit, atPlace, followed]) assert.equal(visit.detailId, undefined);
});

const budget = { used: 0, cap: 0.6 };
const pool = (ids) => ({
  version: ANIMAL_RULES.version,
  pool: ids.map((id) => ({ id, chance: 1 })),
});

test('visit pools favour dangerous wildlife while preserving local eligibility, domestic and mythical odds', () => {
  const campaign = pool(ANIMAL_RULES.animals.map((species) => species.id));
  for (const terrain of ['meadow', 'dense forest', 'farmlands', 'mountains']) {
    const context = animalContext({ cells: [{ ...hex, terrain }] }, hex.key);
    const base = animalChoicesForContext(context, budget, campaign, [deer]);
    const visit = visitAnimalChoicesForContext(context, budget, campaign, [deer]);
    const species = (state) => state.choices.map(({ animal }) => animal.id);
    assert.deepEqual(species(visit), species(base));
    assert.ok(!species(visit).includes('deer'));
    for (const [i, { animal, chance }] of visit.choices.entries()) {
      assert.ok(chance > 0 && chance <= visit.probabilityCap + 1e-12);
      if (animal.tags.includes('mythical') || animal.tags.includes('domestic')) {
        assert.equal(chance, base.choices[i].chance);
      }
    }
    assert.ok(Math.abs(visit.choices.reduce((sum, row) => sum + row.chance, 0) - 1) < 1e-12);
    for (const tag of ['dangerous', 'hunter']) {
      const share = (state) =>
        state.choices
          .filter(({ animal }) => animal.tags.includes(tag) && !animal.tags.includes('mythical'))
          .reduce((sum, row) => sum + row.chance, 0);
      assert.ok(share(visit) > share(base), terrain + ' ' + tag);
    }
  }
});

test('the mundane allowance changes the presentation of a visit, keeping the draw and its Weight intact', () => {
  const context = animalContext({ cells: [{ ...hex, terrain: 'dense forest' }] }, hex.key);
  const state = visitAnimalChoicesForContext(context, budget, pool(['deer']), []);
  const myth = visitAnimalChoicesForContext(context, budget, pool(['direwolf']), []);
  let ids = 0;
  const nextId = () => ++ids;
  assert.equal(drawVisitAnimal(myth, () => 0, nextId, 1).animalTier, 'exceptional');
  assert.equal(drawVisitAnimal(state, () => 0, nextId, 1).animalTier, 'mundane');
  assert.equal(drawVisitAnimal(state, () => 0, nextId, 0).animalTier, 'distinctive');
  assert.equal(drawAnimalEncounter(state, () => 0, nextId).animalTier, undefined);
  assert.equal(ids, 4);

  const sample = (draw) => {
    const random = randomFor(842, 'visit deer');
    let large = 0,
      marked = 0;
    for (let i = 0; i < 1000; i++) {
      const entry = draw(state, random, nextId, 0);
      const size = ANIMAL_RULES.sizes.find((row) => row.id === entry.sizeId);
      assert.equal(entry.weight, size.multiplier * deer.weight);
      if (size.multiplier > 1) large++;
      if (entry.adjectiveId) marked++;
    }
    return { large, marked };
  };
  const plain = sample(drawAnimalEncounter);
  const featured = sample(drawVisitAnimal);
  assert.ok(featured.large > plain.large && featured.marked > plain.marked);
});

test('distinctive animals get a concrete observation or interact with a known discovery', () => {
  const context = animalContext({ cells: [{ ...hex, terrain: 'meadow' }] }, hex.key);
  const featured = { ...deer, animalTier: 'distinctive' };
  const wolf = {
    ...featured,
    id: 'w',
    entityId: 'w',
    speciesId: 'wolf',
    activityId: 'hunt-here',
    sentence: 'A wolf hunts here.',
  };
  const chase = describeCreature(wolf, context, [deer], [], () => 0.8);
  assert.equal(chase.link.discoveryId, deer.id);
  assert.equal(chase.detailId, undefined);
  const location = {
    ...hex,
    id: 'c',
    type: 'location',
    placeName: 'clearing',
    placeTags: ['clearing'],
    descriptors: [],
  };
  const atPlace = describeCreature(featured, context, [location], [location], () => 0);
  assert.equal(atPlace.settingId, location.id);
  assert.ok(atPlace.detailId);

  const bird = {
    ...featured,
    speciesId: 'hawk',
    scene: 'air',
    activityId: 'circle-overhead',
    locationId: 'overhead',
    sentence: 'A hawk circles overhead.',
  };
  const fish = {
    ...featured,
    speciesId: 'trout',
    scene: 'water',
    locationId: 'lake-waters',
    sentence: 'A trout travels in the lake nearby.',
  };
  for (const [actor, allowed] of [
    [bird, /^(ring|drift|sweep)$/],
    [fish, /^(channel|silt|pool|stones|steps)$/],
  ]) {
    const history = [];
    for (let i = 0; i < 12; i++) {
      const next = describeCreature(actor, context, history, [], () => i / 12);
      assert.match(next.detailId, allowed);
      assert.doesNotMatch(next.sentence, /undefined|#/);
      assert.ok(!next.incidental && next.sentence.startsWith(actor.sentence));
      assert.ok(!history.slice(-2).some((entry) => entry.detailId === next.detailId));
      history.push(next);
    }
  }
});
