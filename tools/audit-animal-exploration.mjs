import assert from 'node:assert/strict';
import {
  ANIMAL_RULES,
  createAnimalCampaign,
  generateAnimalEncounters,
  eligibleAnimals,
  eligibleAnimalDetails,
  eligibleAnimalAdjectives,
  animalChoices,
} from '../src/generation/animal-exploration.js';
import { animalContext } from '../src/generation/animal-context.js';
import { createAnimalDemoWorld } from '../src/generation/animal-demo-world.js';
import { distance } from '../src/generation/hex.js';
import { randomFor } from '../src/generation/seed.js';

const quick = process.argv.includes('--quick');
const walksToRun = quick ? 12 : 60;
const controlsToRun = quick ? 150 : 700;
const crowdRolls = quick ? 300 : 1500;
const world = createAnimalDemoWorld();
const species = new Map(ANIMAL_RULES.animals.map((row) => [row.id, row]));
const is = (result, tag) => species.get(result.speciesId).tags.includes(tag);
const generic = new Set(['live-around-here', 'rest-here', 'travel-through-here']);
const distinctive = new Set(
  ANIMAL_RULES.activities.filter((row) => row.distinctive).map((row) => row.id),
);
const percent = (n, total) => Number(((100 * n) / total).toFixed(2));
const mean = (values) => values.reduce((sum, n) => sum + n, 0) / values.length;

function summarize(results) {
  const count = results.length,
    frequencies = {};
  for (const result of results)
    frequencies[result.speciesId] = (frequencies[result.speciesId] ?? 0) + 1;
  const wild = results.filter((result) => !is(result, 'domestic'));
  const pairs = results.filter((result) => result.sizeId === 'pair');
  return {
    rolls: count,
    species: Object.keys(frequencies).length,
    domesticPercent: percent(results.filter((result) => is(result, 'domestic')).length, count),
    mythicalPercent: percent(results.filter((result) => is(result, 'mythical')).length, count),
    notableWildPercent: percent(
      wild.filter((result) => species.get(result.speciesId).prominence === 3).length,
      wild.length,
    ),
    atmosphericWildPercent: percent(
      wild.filter((result) => species.get(result.speciesId).prominence === 0.5).length,
      wild.length,
    ),
    decoratedPairPercent: pairs.length
      ? percent(pairs.filter((result) => result.adjectiveId).length, pairs.length)
      : 0,
    magicalAdjectivePercent: percent(
      results.filter((result) => result.adjectiveId === 'magical').length,
      count,
    ),
    breathtakingAdjectivePercent: percent(
      results.filter((result) => result.adjectiveId === 'breathtaking').length,
      count,
    ),
    everydayActivityPercent: percent(
      results.filter((result) => !distinctive.has(result.activityId)).length,
      count,
    ),
    nonGenericActivityPercent: percent(
      results.filter((result) => !generic.has(result.activityId)).length,
      count,
    ),
    afflictedPercent: percent(
      results.filter((result) => ['limping', 'one-eyed'].includes(result.adjectiveId)).length,
      count,
    ),
    herePercent: percent(
      results.filter((result) => /\bhere\b/.test(result.sentence)).length,
      count,
    ),
    locations: new Set(results.map((result) => result.locationId)).size,
    meanWeight: Number(mean(results.map((result) => result.weight)).toFixed(4)),
    mostCommon: Object.entries(frequencies)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, n]) => [id, percent(n, count)]),
  };
}

// Single-scene controls share the same frozen catalogue. State is deliberately
// reset between rolls here to measure environment rather than accumulation.
const controlCampaign = createAnimalCampaign('Quiet realm', {
  random: randomFor('audit', 'control-pool'),
});
const scenes = [
  ['city', '-3,2'],
  ['village', '-3,0'],
  ['road', '2,1'],
  ['wetland', '0,0'],
  ['lake', '0,-1'],
  ['sea', '-4,0'],
  ['lake shore', '1,-2'],
  ['sea shore', '-3,-1'],
  ['river', '0,-3'],
  ['remote mountains', '4,-2'],
  ['remote woodland', '1,-3'],
];
const controlMetrics = {};
for (const [label, key] of scenes) {
  if (!animalContext(world, key).canRollAnimals) {
    controlMetrics[label] = { available: false, rolls: 0 };
    continue;
  }
  const random = randomFor('audit', label),
    results = [];
  for (let i = 0; i < controlsToRun; i++)
    results.push(...generateAnimalEncounters(world, key, controlCampaign, { random }));
  controlMetrics[label] = summarize(results);
}

// A full walk keeps discoveries across neighbouring hexes. Alternate the order
// so habitat checks and soft caps are exercised both before and after crowding.
const walks = [],
  pools = new Set(),
  samples = [],
  perWalkDiversity = [];
let combinations = 0,
  highestSpeciesChance = 0,
  maximumGiantRavenChance = 0;
for (let i = 0; i < walksToRun; i++) {
  const name = ['Flooded mire', 'Frozen crags', 'Forgotten woods', 'Golden kingdom'][i % 4];
  const campaign = createAnimalCampaign(name, { random: randomFor(i, 'campaign') });
  pools.add(JSON.stringify(campaign.pool));
  const random = randomFor(i, 'walk'),
    history = [];
  const cells = i % 2 ? [...world.cells].reverse() : world.cells;
  for (const cell of cells) {
    const context = animalContext(world, cell.key);
    if (!context.canRollAnimals) continue;
    const state = animalChoices(world, cell.key, campaign, { discoveries: history });
    highestSpeciesChance = Math.max(
      highestSpeciesChance,
      ...state.choices.map((choice) => choice.chance),
    );
    maximumGiantRavenChance = Math.max(
      maximumGiantRavenChance,
      state.choices.find((choice) => choice.animal.id === 'giant-raven')?.chance ?? 0,
    );
    for (const animal of eligibleAnimals(context, campaign)) {
      const details = eligibleAnimalDetails(animal, context);
      for (const activity of details.activities)
        for (const size of details.sizes)
          combinations +=
            activity.locations.length *
            (1 + eligibleAnimalAdjectives(details, size, activity).length);
    }
    const results = generateAnimalEncounters(world, cell.key, campaign, {
      discoveries: history,
      random,
    });
    assert.equal(results.length, 3);
    assert.equal(new Set(results.map((row) => row.speciesId)).size, 3);
    assert.equal(new Set(results.map((row) => row.activityId)).size, 3);
    for (const row of results) {
      assert.ok(
        ![...history, ...results].some(
          (other) =>
            other !== row &&
            other.adjectiveId &&
            row.adjectiveId === other.adjectiveId &&
            distance(row, other) <= 1,
        ),
      );
      if (
        species.get(row.speciesId).tags.includes('fish') ||
        ['seal', 'dolphin'].includes(row.speciesId)
      )
        assert.equal(row.scene, 'water');
    }
    assert.ok(results.every((row) => Number.isFinite(row.weight) && row.weight > 0));
    assert.ok(
      results.every(
        (row) =>
          !is(row, 'domestic') ||
          cell.terrain === 'farmlands' ||
          cell.pointOfLight?.type === 'village' ||
          world.cells.some(
            (pol) =>
              pol.pointOfLight &&
              Math.max(
                Math.abs(pol.q - cell.q),
                Math.abs(pol.r - cell.r),
                Math.abs(pol.q + pol.r - cell.q - cell.r),
              ) <= 1,
          ) ||
          (cell.road?.exits ?? 0) > 0,
      ),
    );
    if (i < 4 && scenes.some(([, key]) => key === cell.key))
      samples.push({
        name,
        hex: cell.key,
        terrain: cell.terrain,
        wilderness: Number(context.wilderness.toFixed(2)),
        sentences: results.map((row) => row.sentence),
      });
    history.push(...results);
  }
  perWalkDiversity.push(new Set(history.map((row) => row.speciesId)).size);
  walks.push(...history);
}

const repeated = [],
  repeatRandom = randomFor('audit', 'repeat');
for (let i = 0; i < 100; i++) {
  const results = generateAnimalEncounters(world, '4,-2', controlCampaign, {
    discoveries: repeated,
    random: repeatRandom,
  });
  if (!results.length) break;
  repeated.push(...results);
}
assert.equal(new Set(repeated.map((row) => row.speciesId)).size, repeated.length);
assert.equal(new Set(repeated.map((row) => row.activityId)).size, repeated.length);
const crowding = [
  ['empty', []],
  ['crowded', [{ q: 4, r: -2, key: '4,-2', weight: 0.6 }]],
];
const crowdMetrics = {};
for (const [label, discoveries] of crowding) {
  const results = [],
    random = randomFor('audit', 'crowding');
  for (let i = 0; i < crowdRolls; i++)
    results.push(
      ...generateAnimalEncounters(world, '4,-2', controlCampaign, { discoveries, random }),
    );
  crowdMetrics[label] = summarize(results);
}

const summary = summarize(walks);
const repeatedSummary = summarize(repeated);
const checks = {
  'all campaign preferences distinct': pools.size === walksToRun,
  'open water is not explored':
    controlMetrics.lake.available === false && controlMetrics.sea.available === false,
  'ordinary first-roll species chances bounded': highestSpeciesChance <= 0.25 + 1e-10,
  'cities do not generate animal rolls':
    controlMetrics.city.available === false && controlMetrics.city.rolls === 0,
  'village fauna approximately 75% domestic':
    Math.abs(controlMetrics.village.domesticPercent - 75) < 6,
  'road fauna approximately 50% domestic': Math.abs(controlMetrics.road.domesticPercent - 50) < 6,
  'wild mountains mostly wild': controlMetrics['remote mountains'].domesticPercent < 8,
  'woodland behaviours vary beyond live/rest/travel':
    controlMetrics['remote woodland'].nonGenericActivityPercent > 55,
  'world behaviours vary beyond live/rest/travel': summary.nonGenericActivityPercent > 55,
  'animals lean towards everyday activities': summary.everydayActivityPercent > 70,
  'here does not dominate wording': summary.herePercent < 15,
  'afflictions uncommon': summary.afflictedPercent < 8,
  'mythical fauna near fifteen percent overall':
    summary.mythicalPercent >= 12 && summary.mythicalPercent <= 18,
  'notable wildlife outweighs atmospheric discoveries':
    summary.notableWildPercent > summary.atmosphericWildPercent * 2,
  'atmospheric wildlife remains represented': summary.atmosphericWildPercent >= 5,
  'pairs can receive traits': summary.decoratedPairPercent > 10,
  'magical traits near 1.5 percent overall':
    summary.magicalAdjectivePercent >= 0.75 && summary.magicalAdjectivePercent <= 2.25,
  'breathtaking traits near 1.5 percent overall':
    summary.breathtakingAdjectivePercent >= 0.75 && summary.breathtakingAdjectivePercent <= 2.25,
  'crowding reduces narrative importance':
    crowdMetrics.crowded.meanWeight < crowdMetrics.empty.meanWeight * 0.8,
  'full walks retain varied fauna': Math.min(...perWalkDiversity) >= 22,
  'repeated exploration exhausts without duplicates': !animalChoices(
    world,
    '4,-2',
    controlCampaign,
    { discoveries: repeated },
  ).available,
};
const report = {
  totalGenerated:
    walks.length +
    Object.values(controlMetrics).reduce((sum, scene) => sum + scene.rolls, 0) +
    repeated.length +
    crowdRolls * 6,
  enumeratedCombinations: combinations,
  uniqueCampaignPreferences: pools.size,
  highestSpeciesChance,
  maximumGiantRavenChance,
  fullWalks: summary,
  minimumSpeciesPerWalk: Math.min(...perWalkDiversity),
  controls: controlMetrics,
  crowding: crowdMetrics,
  repeatedHex: repeatedSummary,
  checks,
  samples,
};
console.log(JSON.stringify(report, null, 2));
for (const [label, passed] of Object.entries(checks)) assert.ok(passed, label);
