import { isVineyard } from './farmland-patches.js';
import { createExplorationCampaign, generateExplorationEncounters } from './hex-exploration.js';
import { distance } from './hex.js';
import { locationRules } from './location-exploration.js';
import { monsterContext } from './monster-exploration.js';
import { randomFor } from './seed.js';

// Only the campaign's initial preferences replay. Every visit draws fresh
// randomness and does not advance any of the geography or dressing streams.
export function makeProfile(name, random = Math.random) {
  return Object.freeze({ name: name.trim(), entropy: Math.floor(random() * 2 ** 32) });
}

// The library keeps saved profiles alive even when their campaign is closed.
// Tie the larger derived vocabulary and habitat caches to the live world.
const profiles = new WeakMap();
const redrawAttempts = 4;
function encounterPools(world, profile) {
  const { name, entropy } = profile;
  const cached = profiles.get(world);
  if (cached?.entropy === entropy && cached.name === name) return cached.pools;
  const pools = createExplorationCampaign(name, {
    random: randomFor(entropy, 'exploration-profile-v1'),
  });
  profiles.set(world, { name, entropy, pools });
  return pools;
}

// The edited map supplies the geography. Read actual crop props, including
// locked scenery, without writing cosmetic state back to the world.
function withCrops(world, dressing) {
  const props = new Map(dressing.cells.map((cell) => [cell.key, cell.props]));
  return {
    ...world,
    cells: world.cells.map((cell) =>
      cell.terrain === 'farmlands'
        ? { ...cell, cropStyle: isVineyard(cell, props.get(cell.key)) ? 'vineyard' : 'grain' }
        : cell,
    ),
  };
}

// A location retains its old prose in the Journal after an edit, but a
// demolished abbey, for instance, cannot supply a room for a new discovery.
function activeHistory(world, key, campaign, discoveries, exploredKeys) {
  const here = world.cells.find((cell) => cell.key === key);
  if (!here) throw new RangeError('Choose a hex on this map.');
  if (['ocean', 'lake'].includes(here.water))
    throw new RangeError('Open water cannot be explored. Select a shore hex.');
  const actors = discoveries.filter((row) => row.type === 'monster');
  const active = discoveries.map((row) => {
    if (row.type !== 'location' || distance(here, row) > 2) return row;
    const context = monsterContext(world, row.key);
    const rules = locationRules(world, context, campaign.people, actors);
    const compatible = rules.choices.some(
      ({ source, place }) => source === row.source && place.id === row.placeId,
    );
    if (compatible) return row;
    // Preserve the slot for the mundane allowance during a neighbouring redraw.
    const { key, q, r, locationTier } = row;
    return { key, q, r, locationTier, countsTowardWeight: false };
  });
  // Hidden or emptied visits still close trail routes. Supply only positions
  // to the engine so these hexes cannot influence Weight, cues or links.
  const closed = new Set(exploredKeys);
  closed.delete(key);
  for (const row of active) closed.delete(row.key);
  const markers = world.cells
    .filter((cell) => closed.has(cell.key))
    .map(({ key, q, r }) => ({ key, q, r, countsTowardWeight: false }));
  return [...markers, ...active];
}

export function rollHex({
  world,
  dressing,
  key,
  profile,
  discoveries = [],
  exploredKeys = [],
  random = Math.random,
  replace,
  previous = replace ? [replace] : [],
}) {
  const campaign = encounterPools(world, profile);
  const map = withCrops(world, dressing);
  const history = activeHistory(map, key, campaign, discoveries, exploredKeys);
  const draw = () =>
    generateExplorationEncounters(map, key, campaign, {
      discoveries: history,
      random,
      redrawType: replace?.type,
    });
  if (!previous.length) return draw();
  // Avoid a visibly unchanged reroll even in small, highly constrained pools.
  const sentences = previous.map((row) => row.sentence);
  for (let attempt = 0; attempt < redrawAttempts; attempt++) {
    const results = draw();
    if (
      results.length !== previous.length ||
      results.some((row) => !sentences.includes(row.sentence))
    )
      return results;
  }
  throw new RangeError('No different discovery was drawn. Try again or edit the description.');
}
