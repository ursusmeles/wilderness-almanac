import test from 'node:test';
import assert from 'node:assert/strict';
import { monsterContext } from '../src/generation/monster-exploration.js';
import { drawLocation, locationRules } from '../src/generation/location-exploration.js';
import { itemSetting } from '../src/generation/item-settings.js';
import { createPeopleProfile } from '../src/generation/people-scenes.js';

const profile = createPeopleProfile('Dales');
function inspect(here, next, wilderness) {
  const cells = [here, next].filter(Boolean).map((cell, q) => ({
    key: q + ',0',
    q,
    r: 0,
    terrain: 'meadow',
    elevation: 0,
    ...cell,
  }));
  const world = { cells };
  const context = monsterContext(world, '0,0');
  if (wilderness !== undefined) context.wilderness = wilderness;
  return locationRules(world, context, profile);
}
const has = (rules, id) => rules.choices.some((row) => row.place.id === id);

test('remote locations approach 20% without reducing shore or landmark chances', () => {
  const forest = { terrain: 'dense forest' };
  for (const [wilderness, expected] of [
    [0.79, 0.1],
    [0.8, 0.1],
    [0.9, 0.15],
    [1, 0.2],
  ]) {
    assert.ok(Math.abs(inspect(forest, null, wilderness).chance - expected) < 1e-10);
  }
  assert.equal(inspect(forest, { terrain: 'open water', water: 'lake' }).chance, 0.22);
  assert.equal(inspect({ ...forest, pointsOfInterest: [{ kind: 'ruins' }] }).chance, 0.25);
});

test('elevation changes places within a tier and distinguishes each side of a cliff', () => {
  const low = { elevation: 1 };
  const high = { elevation: 3 };
  const foot = inspect(low, high);
  const rim = inspect(high, low);
  const plateau = inspect(high, high);
  assert.equal(foot.chance, rim.chance);
  assert.equal(rim.chance, plateau.chance);
  for (const id of ['still-pool', 'rocky-recess', 'high-nest']) {
    assert.ok(has(foot, id) && !has(rim, id), id);
  }
  assert.ok(has(rim, 'cliff-lookout') && !has(foot, 'cliff-lookout'));
  assert.ok(has(rim, 'cliff-path') && has(foot, 'cliff-path') && !has(plateau, 'cliff-path'));
  assert.ok(has(plateau, 'upland-campsite') && !has(foot, 'upland-campsite'));
  assert.ok(!has(plateau, 'echoing-cleft'));
  assert.ok(has(inspect({ terrain: 'mountains', elevation: 4 }), 'echoing-cleft'));
  assert.ok(!has(inspect({ terrain: 'mountains', elevation: 3 }), 'echoing-cleft'));
});

test('new locations preserve access restrictions for items and require their local terrain', () => {
  const lake = { terrain: 'open water', water: 'lake' };
  const farm = { terrain: 'farmlands' };
  const low = inspect(farm, lake);
  assert.ok(!has(inspect(farm), 'fishing-boat'));
  assert.ok(!has(inspect({ ...farm, elevation: 2 }, lake), 'flooded-root-cellar'));
  for (const [rules, id, setting] of [
    [low, 'flooded-root-cellar', undefined],
    [low, 'fishing-boat', '@wreck'],
    [inspect({ elevation: 2 }), 'wind-chime-shrine', '@shrine'],
  ]) {
    const choices = rules.choices.filter((row) => row.place.id === id);
    assert.ok(choices.length, id);
    const place = drawLocation(
      { ...rules, choices },
      { key: '0,0', q: 0, r: 0 },
      {},
      false,
      () => 0.99,
      () => id,
    );
    assert.equal(itemSetting(place), setting);
  }
});
