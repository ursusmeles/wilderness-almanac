import { animalTerrain } from './animal-context.js';
import { distance } from './hex.js';

// Percent chance of at least one people result, on site and one step away.
// Only the strongest source applies before the road bonus.
const sources = new Map([
  ['city', [100, 45]],
  ['town', [100, 35]],
  ['village', [100, 28]],
  ['ferry', [90, 20]],
  ['encampment', [80, 25]],
  ['abbey', [75, 22]],
  ['stronghold', [65, 22]],
  ['farmlands', [55, 20]],
  ['mine', [50, 18]],
  ['watchtower', [45, 18]],
  ['mystic', [25, 12]],
]);

export function peopleRules(world, context, discoveries) {
  if (context.terrain === 'openwater') return { minimum: 0, chance: 0 };
  const minimum = context.settlementType === 'city' ? 2 : context.settlementType ? 1 : 0;
  if (minimum) return { minimum, chance: 1 };

  let basePercent = 0;
  for (const cell of world.cells) {
    const steps = distance(cell, context);
    if (steps > 1 || animalTerrain(cell) === 'openwater') continue;
    const include = (kind) => {
      basePercent = Math.max(basePercent, sources.get(kind)?.[steps] ?? 0);
    };
    if (steps) include(cell.pointOfLight?.type);
    if (animalTerrain(cell) === 'farmlands') include('farmlands');
    if (cell.crossing?.kind === 'ferry') include('ferry');
    for (const poi of cell.pointsOfInterest ?? []) {
      include(poi.kind === 'dungeon' && poi.variant === 'mine' ? 'mine' : poi.kind);
    }
  }
  // Settlement minimums returned above. All local POIs, including crossings
  // and sites that offer no people rolls themselves, block the road bonus.
  const roadBonus = context.roadDistance === 0 && !context.pois.length ? 12 : 0;
  const chance = (basePercent + roadBonus) / 100;
  // Existing people make another group unusual. Monsters and their signs
  // also discourage new arrivals, even across separate visits.
  const occupied = discoveries.some(
    (row) => distance(row, context) === 0 && (row.type === 'monster' || row.type === 'people'),
  );
  return { minimum, chance: occupied ? chance * 0.25 : chance };
}

// Conditional chances for each additional group, including the first one
// outside settlements. The inspector and the live roll use the same sequence.
function groupChecks({ minimum, chance }, slots) {
  const checks = minimum ? [0.1, 0.02] : [chance, 0.1, 0.02];
  return checks.slice(0, Math.max(0, slots - minimum));
}

export function rollPeopleCount(rules, slots, random) {
  let count = Math.min(slots, rules.minimum);
  for (const chance of groupChecks(rules, slots)) {
    if (!chance || random() >= chance) break;
    count++;
  }
  return count;
}

export function peopleCountChances(rules, slots) {
  const chances = Array(slots + 1).fill(0);
  let count = Math.min(slots, rules.minimum);
  chances[count] = 1;
  for (const chance of groupChecks(rules, slots)) {
    chances[count + 1] = chances[count] * chance;
    chances[count] -= chances[count + 1];
    count++;
  }
  return chances;
}

// Link a new result to a concrete discovery in this hex.
export function relatePeople(results, discoveries, random) {
  const people = results.find((row) => row.type === 'people');
  const monster = results.find((row) => row.type === 'monster');
  if (!people && !monster) return;
  const source = people ?? monster;
  const target =
    (people && monster) ||
    discoveries.findLast(
      (row) => row.key === source.key && row.type === (people ? 'monster' : 'people'),
    );
  if (target && random() < 0.8) source.relatedDiscoveryId = target.id;
}
