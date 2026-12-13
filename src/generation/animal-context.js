import { distance } from './hex.js';

export const ANIMAL_TERRAINS = [
  'meadow',
  'farmlands',
  'lightforest',
  'denseforest',
  'wetlands',
  'mountains',
  'river',
  'openwater',
];
const terrainNames = {
  'light forest': 'lightforest',
  'dense forest': 'denseforest',
  'open water': 'openwater',
};
const wildTerrain = {
  meadow: 0.4,
  farmlands: 0.12,
  lightforest: 0.6,
  denseforest: 0.9,
  wetlands: 0.8,
  mountains: 1,
  river: 0.6,
  openwater: 0.7,
};
const polStrength = { village: 0.65, town: 0.85, city: 1 };
// POL influence belongs exclusively to settlements. POIs (including towers)
// must never grant domestic eligibility or settled monster activities.
const polType = (cell) =>
  Object.hasOwn(polStrength, cell.pointOfLight?.type) ? cell.pointOfLight.type : null;
const clamp = (n) => Math.max(0, Math.min(1, n));
export const animalTerrain = (cell) => terrainNames[cell.terrain] ?? cell.terrain;

// Terrain aliases come from world data, never from POIs or decorative props.
export function matchesAnimalTerrain(allowed, terrain) {
  return (
    !allowed.length ||
    allowed.some(
      (tag) =>
        tag === terrain ||
        (tag === 'land' && ANIMAL_TERRAINS.slice(0, 6).includes(terrain)) ||
        (tag === 'water' && ['river', 'openwater'].includes(terrain)),
    )
  );
}

export function animalContext(world, key) {
  const cell = world.cells.find((entry) => entry.key === key);
  if (!cell) throw new RangeError(`Unknown animal exploration hex: ${key}`);
  const terrain = animalTerrain(cell);
  const settlementType = polType(cell);
  if (!ANIMAL_TERRAINS.includes(terrain))
    throw new RangeError(`Unsupported animal terrain: ${terrain}`);
  const near = world.cells.map((entry) => ({ cell: entry, distance: distance(cell, entry) }));
  const nearest = (predicate) =>
    Math.min(
      Infinity,
      ...near.filter(({ cell }) => predicate(cell)).map((entry) => entry.distance),
    );
  const polDistance = nearest((entry) => polType(entry) !== null);
  // A multi-hex city is one settlement. Use its strongest footprint influence,
  // rather than counting every city cell as another city.
  const pols = new Map();
  for (const entry of near.filter((entry) => polType(entry.cell) !== null && entry.distance <= 2)) {
    const pol = entry.cell.pointOfLight;
    const id = pol.id ?? entry.cell.key;
    const strength = polStrength[pol.type] * [1, 0.6, 0.3][entry.distance];
    pols.set(id, Math.max(pols.get(id) ?? 0, strength));
  }
  const settlement =
    1 - [...pols.values()].reduce((remaining, strength) => remaining * (1 - strength), 1);
  const roadDistance = nearest((entry) => (entry.road?.exits ?? 0) > 0);
  const roads = [0.25, 0.12, 0.05][roadDistance] ?? 0;
  const civilization = clamp(settlement + roads * (1 - settlement));
  const habitatWilderness = clamp(
    (0.35 * wildTerrain[terrain] + 0.65 * Math.min(1, polDistance / 5)) * (1 - civilization),
  );
  // Remote dense forest uses the full shared budget. Retain the continuous
  // habitat score for animal preferences, including the mythical share.
  const wilderness =
    terrain === 'denseforest' && polDistance >= 5 && roadDistance > 2 ? 1 : habitatWilderness;
  const waterDistance = {
    fresh: nearest((entry) => ['lake', 'river'].includes(entry.water)),
    sea: nearest((entry) => entry.water === 'ocean'),
    river: nearest((entry) => entry.water === 'river'),
    lake: nearest((entry) => entry.water === 'lake'),
  };
  const waterKinds = [
    ...new Set(
      near
        .filter((entry) => entry.distance <= 1 && entry.cell.water)
        .map((entry) => entry.cell.water),
    ),
  ];
  const unavailableReason = ['town', 'city'].includes(settlementType)
    ? 'Animal rolls are unavailable in towns and cities.'
    : terrain === 'openwater'
      ? 'Open water cannot be explored. Explore a shore hex to discover animals in the nearby waters.'
      : null;
  const landDistance = nearest((entry) => !entry.water || entry.water === 'river');
  const domesticChance =
    terrain === 'farmlands' || settlementType === 'village'
      ? 0.75
      : polDistance <= 1 || roadDistance === 0
        ? 0.5
        : 0;
  const localTerrains = {};
  for (const entry of near.filter((entry) => entry.distance <= 2)) {
    const type = animalTerrain(entry.cell);
    localTerrains[type] = (localTerrains[type] ?? 0) + [1, 0.5, 0.2][entry.distance];
  }
  return {
    key,
    q: cell.q,
    r: cell.r,
    terrain,
    water: cell.water ?? null,
    polDistance,
    settlementType,
    canRollAnimals: !unavailableReason,
    unavailableReason,
    domesticAllowed: domesticChance > 0,
    domesticChance,
    pols: pols.size,
    roadDistance,
    waterDistance,
    waterKinds,
    landDistance,
    civilization,
    habitatWilderness,
    wilderness,
    localTerrains,
    // A river has traversable banks. Open water is a water scene, not dry land.
    dryGround: terrain !== 'openwater',
    freshwater: ['lake', 'river'].includes(cell.water),
    seawater: cell.water === 'ocean',
    woodland: ['lightforest', 'denseforest'].includes(terrain),
  };
}

export const localWeightFactor = (steps) => [1, 0.75, 0.5][steps] ?? 0;

// Discoveries can later include NPCs, monsters or treasure; only narrative
// Weight and position matter. Explicit manual rolls may opt out.
export function nearbyAnimalWeight(context, discoveries) {
  let sum = 0;
  const contributions = new Map();
  for (const entry of discoveries) {
    if (entry.countsTowardWeight === false) continue;
    if (
      !Number.isFinite(entry.weight) ||
      entry.weight < 0 ||
      !Number.isFinite(entry.q) ||
      !Number.isFinite(entry.r)
    )
      throw new TypeError('A weighted discovery needs finite coordinates and nonnegative Weight.');
    const contribution = entry.weight * localWeightFactor(distance(context, entry));
    // A track, a second clue and the creature itself represent one presence.
    // Use its closest observation, regardless of which one came first.
    if (entry.entityId == null) sum += contribution;
    else
      contributions.set(
        entry.entityId,
        Math.max(contributions.get(entry.entityId) ?? 0, contribution),
      );
  }
  for (const contribution of contributions.values()) sum += contribution;
  return sum;
}

export function animalWeightBudget(context, discoveries, threshold = 0.18) {
  if (!Number.isFinite(threshold) || threshold <= 0)
    throw new RangeError('Weight threshold must be positive.');
  return {
    used: nearbyAnimalWeight(context, discoveries),
    cap: threshold * (0.8 + 0.5 * context.wilderness),
  };
}

export function animalWeightChance(weight, budget) {
  const oversized = Math.max(0, (weight - budget.cap) / budget.cap);
  const initial = 1 / (1 + 6 * oversized * (weight / 0.08) ** 2);
  // Separate an oversized encounter from neighbourhood pressure. The former
  // combined denominator could increase heavy/light odds after both passed
  // the cap. This power law has a monotonically decreasing heavy/light ratio.
  // Crowding discourages substantial wildlife more gently than the penalty
  // for an individual encounter that already exceeds the entire local budget.
  const crowding = Math.exp(-2 * (weight / 0.2) * Math.log1p(budget.used / budget.cap));
  return Math.max(Number.MIN_VALUE, initial * crowding);
}
