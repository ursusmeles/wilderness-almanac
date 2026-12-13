import test from 'node:test';
import assert from 'node:assert/strict';
import items from '../src/data/item-catalogue.js';
import { describeItem } from '../src/generation/item-descriptions.js';
import { drawItem } from '../src/generation/item-exploration.js';
import { itemPlacement } from '../src/generation/item-settings.js';
import { drawLocation, locationRules } from '../src/generation/location-exploration.js';
import { monsterContext } from '../src/generation/monster-exploration.js';
import { createPeopleProfile } from '../src/generation/people-scenes.js';

const profile = createPeopleProfile('Dales');

test('clues tied to a physical position keep it without unrelated wrapping or extra effects', () => {
  const placed = items.filter((row) => row.placement && !row.placement.includes('#'));
  assert.ok(placed.some((row) => row.noun.includes('rope disappearing')));
  for (const item of placed) {
    for (const source of item.sources) {
      for (const random of [() => 0, () => 0.99]) {
        assert.equal(itemPlacement(source, null, item, random), item.placement);
        const { description, suffixes } = describeItem(item, profile, new Set(), random);
        assert.ok(description.endsWith(item.noun), description);
        assert.deepEqual(suffixes, []);
      }
    }
  }
});

test('the line of bells belongs to a discovered ford, not a generic riverbank', () => {
  const cell = { key: '0,0', q: 0, r: 0, terrain: 'river', water: 'river', elevation: 0 };
  const world = { cells: [cell] };
  const context = monsterContext(world, cell.key);
  const rules = locationRules(world, context, profile);
  const choices = rules.choices.filter((row) => row.place.id === 'shallow-ford');
  const ford = drawLocation(
    { ...rules, choices },
    context,
    {},
    false,
    () => 0.99,
    () => 'ford',
  );
  const find = (history) =>
    drawItem(context, rules.features, profile, history, ford.id, () => 0, 'distinctive');
  const bells = find([ford]);
  assert.equal(bells.settingId, ford.id);
  assert.match(bells.sentence, /below the surface at the shallow ford .*line of little bells/);
  assert.doesNotMatch(find([]).sentence, /line of little bells/);
  assert.deepEqual(items.find((row) => row.noun === bells.itemName).sources, ['@ford']);
});
