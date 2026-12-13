import rules from '../data/animal-rules.json' with { type: 'json' };
import { distance } from './hex.js';
import { canonicalExplorationActivity, nearbyActivityFactors } from './exploration-activities.js';
import { freezeExplorationData, freshDiscoveryId } from './exploration-common.js';
import {
  animalContext,
  animalWeightBudget,
  animalWeightChance,
  matchesAnimalTerrain,
} from './animal-context.js';

export const ANIMAL_RULES = freezeExplorationData(rules);
const byId = new Map(rules.animals.map((animal) => [animal.id, animal]));
const traits = new Map(rules.animals.map((animal) => [animal.id, new Set(animal.tags)]));
const has = (animal, tag) => traits.get(animal.id).has(tag);
const requires = (row, animal) =>
  row.required.every((tag) => has(animal, tag)) && !row.forbidden.some((tag) => has(animal, tag));
const isMythical = (animal) => has(animal, 'mythical');
const slug = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
const themes = {
  wet: [
    'flooded',
    'flood',
    'wet',
    'mire',
    'marsh',
    'bog',
    'swamp',
    'lake',
    'river',
    'drowned',
    'rain',
    'reed',
    'reeds',
  ],
  sea: ['sea', 'ocean', 'tide', 'tides', 'coast', 'salt', 'isles', 'islands', 'shore'],
  forest: ['forest', 'wood', 'woods', 'woodland', 'grove', 'green', 'verdant', 'thorn', 'thorns'],
  mountain: ['mountain', 'mountains', 'peak', 'peaks', 'crag', 'crags', 'stone', 'iron', 'high'],
  cold: [
    'frozen',
    'frost',
    'frosted',
    'ice',
    'icy',
    'snow',
    'snowy',
    'winter',
    'cold',
    'polar',
    'white',
  ],
  warm: ['sun', 'burning', 'fire', 'ember', 'embers', 'ash', 'ashen', 'scorched', 'summer'],
  settled: [
    'kingdom',
    'kingdoms',
    'crown',
    'crowns',
    'road',
    'roads',
    'golden',
    'harvest',
    'fields',
    'pasture',
  ],
  strange: [
    'weird',
    'strange',
    'haunted',
    'hollow',
    'forgotten',
    'lost',
    'black',
    'dark',
    'cursed',
    'timeless',
  ],
};

export function animalNameThemes(name) {
  const words = new Set(slug(String(name)));
  return Object.fromEntries(
    Object.entries(themes).map(([theme, vocabulary]) => [
      theme,
      Math.min(2, vocabulary.filter((word) => words.has(word)).length),
    ]),
  );
}

function themeAffinity(animal, theme) {
  const matches = {
    wet: has(animal, 'aquatic') || has(animal, 'wetlands') || has(animal, 'freshwater'),
    sea: has(animal, 'coast') || has(animal, 'openwater'),
    forest: has(animal, 'lightforest') || has(animal, 'denseforest'),
    mountain: has(animal, 'mountains'),
    cold: has(animal, 'cold'),
    warm: has(animal, 'warm') || animal.id === 'phoenix',
    settled: has(animal, 'domestic') || has(animal, 'farmlands'),
    strange: isMythical(animal),
  };
  const score = Object.entries(matches).reduce(
    (sum, [key, match]) => sum + (match ? theme[key] * 0.65 : 0),
    0,
  );
  return Math.min(3.5, 1 + score);
}

function pick(values, weights, random) {
  if (!values.length || weights.some((weight) => !Number.isFinite(weight) || weight < 0))
    throw new RangeError('No valid animal choices.');
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!(total > 0)) throw new RangeError('Animal choice probabilities are empty.');
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw new RangeError('Random must return a value in [0, 1).');
  let roll = value * total;
  return values.find((_, i) => (roll -= weights[i]) < 0) ?? values.at(-1);
}

function sample(values, count, score, random) {
  const available = [...values],
    result = [];
  while (result.length < count && available.length) {
    const chosen = pick(available, available.map(score), random);
    result.push(chosen);
    available.splice(available.indexOf(chosen), 1);
  }
  return result;
}

// Every animal remains available. Freeze preferences once; name edits must not
// silently redraw an established campaign's signature fauna.
export function createAnimalCampaign(name, { random = Math.random } = {}) {
  name = String(name).trim();
  if (!name || name.length > 128) throw new RangeError('Use a map name of 1–128 characters.');
  const theme = animalNameThemes(name);
  const preferred = sample(
    rules.animals.filter((animal) => !isMythical(animal) && !has(animal, 'domestic')),
    5,
    (animal) => themeAffinity(animal, theme),
    random,
  ).map((animal) => animal.id);
  const signature = preferred[0];
  return freezeExplorationData({
    version: rules.version,
    name,
    themes: theme,
    signature,
    preferred,
    pool: rules.animals.map((animal) => ({
      id: animal.id,
      chance:
        (0.75 + random() * 0.5) *
        themeAffinity(animal, theme) *
        (animal.id === signature ? 1.65 : preferred.includes(animal.id) ? 1.25 : 1),
    })),
  });
}

function validateCampaign(campaign) {
  if (campaign?.version !== rules.version || !Array.isArray(campaign.pool) || !campaign.pool.length)
    throw new TypeError('Unsupported animal campaign.');
  const ids = new Set();
  for (const entry of campaign.pool) {
    if (
      !byId.has(entry.id) ||
      ids.has(entry.id) ||
      !Number.isFinite(entry.chance) ||
      entry.chance <= 0
    )
      throw new TypeError('Invalid animal campaign pool.');
    ids.add(entry.id);
  }
}

const waterOnly = (animal) => !matchesAnimalTerrain(animal.allowedTerrain, 'meadow');

function accessibleWater(animal, context) {
  let kinds = context.waterKinds;
  if (has(animal, 'marine') && !has(animal, 'freshwater'))
    kinds = kinds.filter((kind) => kind === 'ocean');
  if (has(animal, 'freshwater') && !has(animal, 'marine'))
    kinds = kinds.filter((kind) => kind !== 'ocean');
  if (context.terrain === 'wetlands' && !has(animal, 'marine') && !waterOnly(animal))
    kinds = [...kinds, 'wetland'];
  return kinds;
}

function matchesWater(kind, available) {
  if (!kind) return true;
  if (kind === 'any') return available.length > 0;
  if (kind === 'deep') return available.some((water) => water !== 'wetland');
  if (kind === 'fresh') return available.some((water) => water !== 'ocean');
  if (kind === 'open') return available.some((water) => ['lake', 'ocean'].includes(water));
  return available.includes(kind === 'sea' ? 'ocean' : kind);
}

// A discovery may border both fresh and salt water. Replacing the original
// wording must keep the same species, activity and water restrictions.
export function animalFitsWater(entry, kind) {
  const animal = byId.get(entry.speciesId);
  if (!animal || !accessibleWater(animal, { waterKinds: [kind] }).length) return false;
  const activity = rules.activities.find((row) => row.id === entry.activityId);
  const location = rules.locations.find((row) => row.id === entry.locationId);
  return (
    activity &&
    location &&
    matchesWater(activity.waterKind, [kind]) &&
    matchesWater(location.waterKind, [kind])
  );
}

export function eligibleAnimals(context, campaign) {
  validateCampaign(campaign);
  if (!context.canRollAnimals) return [];
  return campaign.pool
    .map((entry) => byId.get(entry.id))
    .filter((animal) => {
      if (has(animal, 'domestic') && !context.domesticAllowed) return false;
      const waters = accessibleWater(animal, context);
      if (waterOnly(animal))
        return waters.some((kind) =>
          matchesAnimalTerrain(animal.allowedTerrain, kind === 'river' ? 'river' : 'openwater'),
        );
      if (has(animal, 'marine') && !waters.length) return false;
      if (
        (has(animal, 'aquatic') || has(animal, 'amphibian')) &&
        (!waters.length || context.terrain === 'mountains')
      )
        return false;
      const terrain = context.terrain === 'river' ? 'meadow' : context.terrain;
      return matchesAnimalTerrain(animal.allowedTerrain, terrain);
    });
}

export function eligibleAnimalLocations(animal, activity, context) {
  const kind = waterOnly(animal) ? 'water' : activity.locationKind;
  const available = accessibleWater(animal, context);
  const waters = activity.waterKind
    ? available.filter((water) => matchesWater(activity.waterKind, [water]))
    : available;
  return rules.locations.filter(
    (location) =>
      location.kinds.includes(kind) &&
      !location.forbiddenActivities?.includes(activity.id) &&
      requires(location, animal) &&
      matchesAnimalTerrain(location.allowedTerrain, context.terrain) &&
      matchesWater(location.waterKind, waters) &&
      context.wilderness >= location.minWilderness,
  );
}

export function eligibleAnimalDetails(animal, context) {
  const activityAllowed = (activity) => {
    if (!requires(activity, animal)) return false;
    if (['water', 'shallows'].includes(activity.locationKind))
      return accessibleWater(animal, context).length > 0;
    if (activity.id === 'build-a-dam-nearby')
      return context.waterDistance.river <= 1 && context.dryGround;
    if (activity.id === 'gnaw-on-fallen-branches-here')
      return (
        context.woodland ||
        (context.terrain === 'river' &&
          (context.localTerrains.lightforest ?? 0) + (context.localTerrains.denseforest ?? 0) > 0)
      );
    const terrain = waterOnly(animal) ? 'openwater' : context.terrain;
    return matchesAnimalTerrain(activity.allowedTerrain, terrain);
  };
  return {
    sizes: rules.sizes.filter((size) => requires(size, animal)),
    activities: rules.activities
      .filter(activityAllowed)
      .map((activity) => ({
        ...activity,
        scene:
          waterOnly(animal) || ['water', 'shallows'].includes(activity.locationKind)
            ? 'water'
            : activity.locationKind === 'air'
              ? 'air'
              : 'ground',
        locations: eligibleAnimalLocations(animal, activity, context),
      }))
      .filter((activity) => activity.locations.length),
    adjectives: rules.adjectives.filter((adjective) => requires(adjective, animal)),
  };
}

function habitatChance(animal, context) {
  let score = waterOnly(animal) ? 2 : has(animal, context.terrain) ? 4 : 0.1;
  // A nearby forest can host a roaming deer on the meadow edge, while the
  // underlying terrain still decides what the animal can do in that hex.
  const nearby = Object.entries(context.localTerrains).reduce(
    (sum, [terrain, count]) => sum + (has(animal, terrain) ? count : 0),
    0,
  );
  score += Math.min(1.2, nearby * 0.12);
  if (context.freshwater && has(animal, 'freshwater')) score *= 4;
  if (context.seawater && (has(animal, 'coast') || has(animal, 'openwater'))) score *= 4;
  if (has(animal, 'aquatic'))
    score *= 0.7 + 1.8 / (1 + Math.min(context.waterDistance.fresh, context.waterDistance.sea));
  if (has(animal, 'freshwater')) score *= 0.55 + 1.6 / (1 + context.waterDistance.fresh);
  if (has(animal, 'coast')) score *= 0.3 + 1.5 / (1 + context.waterDistance.sea);
  if (has(animal, 'domestic'))
    score *= 0.08 + 8 * context.civilization + (context.terrain === 'farmlands' ? 2 : 0);
  else score *= 0.35 + 1.65 * context.habitatWilderness;
  if (
    context.settlementType &&
    !has(animal, 'domestic') &&
    !['sparrow', 'raven', 'fox', 'hawk'].includes(animal.id)
  )
    score *= 0.025;
  // Cold/warm fauna can still exist in a fantasy world, but a white bear is
  // exceptional without a matching campaign theme. Climate is not inferred
  // from palette, elevation or decorative lighting.
  return score;
}

function sizeChance(size, context) {
  if (size.form === 'single') return 1;
  if (size.name.startsWith('large')) return 0.4 + context.habitatWilderness * 0.5;
  if (size.name.startsWith('small')) return 1.6;
  return 1;
}

function balanceMythical(choices, context, campaign, budget) {
  const mythical = choices.filter((choice) => isMythical(choice.animal));
  const natural = choices.filter(
    (choice) => !isMythical(choice.animal) && !has(choice.animal, 'domestic'),
  );
  const mythTotal = mythical.reduce((sum, choice) => sum + choice.chance, 0);
  const naturalTotal = natural.reduce((sum, choice) => sum + choice.chance, 0);
  if (!mythTotal || !naturalTotal) return;
  // Mythical rarity is independent of catalogue size. Weight ranks species and
  // forms within that category; this additional pressure term lowers the whole
  // category as the neighbourhood fills, without erasing it from a full map.
  const target =
    Math.min(
      0.5,
      (0.1 + 0.3 * context.habitatWilderness ** 2) * (1 + 0.12 * (campaign.themes?.strange ?? 0)),
    ) /
    (1 + 0.3 * Math.sqrt(budget.used / budget.cap));
  for (const choice of mythical)
    choice.chance *= (target * naturalTotal) / ((1 - target) * mythTotal);
}

function distributeCapped(choices, mass, cap) {
  let remaining = [...choices];
  while (remaining.length) {
    const total = remaining.reduce((sum, choice) => sum + choice.chance, 0);
    const saturated = remaining.filter((choice) => (choice.chance / total) * mass > cap + 1e-12);
    if (!saturated.length) {
      for (const choice of remaining) choice.chance = (choice.chance / total) * mass;
      break;
    }
    for (const choice of saturated) choice.chance = cap;
    mass = Math.max(0, mass - saturated.length * cap);
    remaining = remaining.filter((choice) => !saturated.includes(choice));
  }
}

function balanceProbabilities(choices, context) {
  const cap = Math.max(0.25, 1 / choices.length);
  const domestic = choices.filter((choice) => has(choice.animal, 'domestic'));
  const other = choices.filter((choice) => !has(choice.animal, 'domestic'));
  if (domestic.length && other.length) {
    // Preserve 75/50% while enough fresh species remain. On exhaustion the
    // species cap wins over an impossible domestic quota; never add repeats.
    const mass = Math.max(
      1 - other.length * cap,
      Math.min(domestic.length * cap, context.domesticChance),
    );
    distributeCapped(domestic, mass, cap);
    distributeCapped(other, 1 - mass, cap);
  } else distributeCapped(choices, 1, cap);
  return cap;
}

function repetitionFilters(context, discoveries) {
  const local = discoveries.filter(
    (entry) => entry.key === context.key || (entry.q === context.q && entry.r === context.r),
  );
  return {
    species: new Set(local.map((entry) => entry.speciesId)),
    locations: new Set(local.map((entry) => entry.locationId)),
    activities: new Set(local.map((entry) => canonicalExplorationActivity(entry.activityId))),
    adjectives: new Set(
      discoveries
        .filter(
          (entry) =>
            entry.mode !== 'sign' &&
            Number.isFinite(entry.q) &&
            Number.isFinite(entry.r) &&
            distance(context, entry) <= 1,
        )
        .map((entry) => entry.adjectiveId)
        .filter(Boolean),
    ),
  };
}

export function animalChoices(
  world,
  key,
  campaign,
  { discoveries = [], weightThreshold = 0.18 } = {},
) {
  const context = animalContext(world, key),
    budget = animalWeightBudget(context, discoveries, weightThreshold);
  return animalChoicesForContext(context, budget, campaign, discoveries);
}

export function animalChoicesForContext(context, budget, campaign, discoveries) {
  const eligible = eligibleAnimals(context, campaign);
  const used = repetitionFilters(context, discoveries);
  const nearby = nearbyActivityFactors(context, discoveries);
  if (!context.canRollAnimals)
    return {
      context,
      budget,
      choices: [],
      available: false,
      reason: context.unavailableReason,
      exhausted: false,
    };
  const choices = eligible
    .filter((animal) => !used.species.has(animal.id))
    .map((animal) => {
      const details = eligibleAnimalDetails(animal, context);
      details.activities = details.activities.filter(
        (activity) => !used.activities.has(canonicalExplorationActivity(activity.id)),
      );
      for (const activity of details.activities)
        if (activity.distinctive) activity.chance *= nearby.get(activity.id) ?? 1;
      details.adjectives = details.adjectives.filter(
        (adjective) => !used.adjectives.has(adjective.id),
      );
      const forms = ['single', 'group'].filter((form) =>
        details.sizes.some((size) => size.form === form),
      );
      const formPrior = (form) => (forms.length === 1 ? 1 : form === 'single' ? 0.6 : 0.4);
      const sizeScores = details.sizes.map((size) => sizeChance(size, context));
      const expectedWeightFactor = forms.reduce((sum, form) => {
        const total = details.sizes.reduce(
          (n, size, i) => n + (size.form === form ? sizeScores[i] : 0),
          0,
        );
        return (
          sum +
          formPrior(form) *
            details.sizes.reduce(
              (n, size, i) =>
                n +
                (size.form === form
                  ? (sizeScores[i] / total) *
                    animalWeightChance(animal.weight * size.multiplier, budget)
                  : 0),
              0,
            )
        );
      }, 0);
      let chance =
        campaign.pool.find((entry) => entry.id === animal.id).chance *
        habitatChance(animal, context);
      // Encounter prominence is independent of narrative Weight. Domestic
      // species retain their existing relative chances and 50/75% category share.
      if (!has(animal, 'domestic')) chance *= animal.prominence;
      if (has(animal, 'cold') && !campaign.themes?.cold)
        chance *= animal.id === 'polar-bear' ? 0.005 : 0.45;
      return { animal, details, chance, forms, formPrior, sizeScores, expectedWeightFactor };
    })
    .filter((choice) => choice.details.activities.length && choice.details.sizes.length);
  if (!eligible.length)
    throw new RangeError('The campaign animal pool does not cover this habitat.');
  if (!choices.length)
    return {
      context,
      budget,
      choices,
      available: false,
      exhausted: true,
      reason:
        'No unused animal and activity combinations remain in this hex. Clear discoveries to reset the demo.',
    };
  for (const choice of choices) choice.chance *= choice.expectedWeightFactor;
  balanceMythical(choices, context, campaign, budget);
  const probabilityCap = balanceProbabilities(choices, context);
  return {
    context,
    budget,
    choices,
    usedLocations: used.locations,
    probabilityCap,
    available: true,
    exhausted: false,
  };
}

// The combined visit has one animal slot. Give the larger wild species a
// stronger showing within their existing share. The returned state drives
// both the inspector and the actual draw; standalone fauna remain unchanged.
export function visitAnimalChoicesForContext(context, budget, campaign, discoveries) {
  const state = animalChoicesForContext(context, budget, campaign, discoveries);
  const wildlife = state.choices.filter(
    ({ animal }) => !has(animal, 'domestic') && !isMythical(animal),
  );
  const mass = wildlife.reduce((sum, choice) => sum + choice.chance, 0);
  if (!mass) return state;
  for (const choice of wildlife) {
    const { animal } = choice;
    const large = animal.prominence >= 3 || ['eagle', 'vulture'].includes(animal.id);
    const danger = has(animal, 'dangerous') || has(animal, 'venomous');
    const predator = has(animal, 'hunter') && animal.prominence >= 1;
    choice.chance *= 1 + (large ? 0.8 : 0) + (danger ? 0.8 : 0) + (predator ? 0.7 : 0);
  }
  distributeCapped(wildlife, mass, state.probabilityCap);
  return state;
}

export function generateAnimalEncounters(
  world,
  key,
  campaign,
  {
    discoveries = [],
    weightThreshold = 0.18,
    count = 3,
    random = Math.random,
    nextId = freshDiscoveryId,
  } = {},
) {
  if (!Number.isInteger(count) || count < 1 || count > 20)
    throw new RangeError('Roll 1–20 animals at a time.');
  const results = [];
  for (let index = 0; index < count; index++) {
    const state = animalChoices(world, key, campaign, {
      discoveries: [...discoveries, ...results],
      weightThreshold,
    });
    if (!state.available) {
      if (state.exhausted) break;
      throw new RangeError(state.reason);
    }
    results.push(drawAnimalEncounter(state, random, nextId));
  }
  return results;
}

export function eligibleAnimalAdjectives(details, size, activity) {
  return details.adjectives.filter(
    (row) => row.sizes.includes(size.id) && !activity.forbiddenAdjectives?.includes(row.id),
  );
}

export function drawAnimalEncounter(state, random, nextId) {
  return drawAnimal(state, random, nextId);
}

export function drawVisitAnimal(state, random, nextId, mundaneChance = 0.3) {
  return drawAnimal(state, random, nextId, mundaneChance);
}

function visitAppearance(tier, animal, activity, id) {
  if (activity.id === 'leave-tracks') return id === 'unusually-large' && tier !== 'mundane';
  if (tier === 'mundane')
    return ['old', 'young', 'watchful', 'sleek', 'restless', 'skittish'].includes(id);
  if (['scarred', 'one-eyed', 'emaciated'].includes(id))
    return activity.scene === 'ground' && activity.id !== 'hide-in-the-undergrowth-here';
  if (['breathtaking', 'majestic', 'imposing'].includes(id))
    return (
      animal.prominence >= 3 ||
      isMythical(animal) ||
      ['horse', 'swan', 'eagle', 'hawk'].includes(animal.id)
    );
  return true;
}

function drawAnimal(state, random, nextId, mundaneChance) {
  const choices = state.choices;
  // Average over valid sizes before choosing a species: species with more
  // helper combinations must not gain extra probability by accident.
  const choice = pick(
    choices,
    choices.map((entry) => entry.chance),
    random,
  );
  const { animal, details, forms, formPrior, sizeScores } = choice;
  let tier;
  if (mundaneChance !== undefined) {
    if (isMythical(animal)) tier = 'exceptional';
    else if (random() < mundaneChance && details.activities.some((a) => !a.distinctive))
      tier = 'mundane';
    else tier = 'distinctive';
  }
  const prominent = tier === 'distinctive' || tier === 'exceptional';
  const scores = prominent
    ? details.sizes.map((size, i) => sizeScores[i] * size.multiplier)
    : sizeScores;
  const sizeFactors = details.sizes.map((size) =>
    animalWeightChance(animal.weight * size.multiplier, state.budget),
  );
  const formWeights = forms.map((form) => {
    const total = details.sizes.reduce(
      (sum, size, i) => sum + (size.form === form ? scores[i] : 0),
      0,
    );
    return (
      formPrior(form) *
      (prominent && form === 'group' ? 2 : 1) *
      details.sizes.reduce(
        (sum, size, i) => sum + (size.form === form ? (scores[i] / total) * sizeFactors[i] : 0),
        0,
      )
    );
  });
  const form = pick(forms, formWeights, random);
  const sizes = details.sizes.filter((size) => size.form === form);
  const size = pick(
    sizes,
    sizes.map((size) => {
      const i = details.sizes.indexOf(size);
      return scores[i] * sizeFactors[i];
    }),
    random,
  );
  const activities =
    tier === 'mundane' ? details.activities.filter((a) => !a.distinctive) : details.activities;
  const activity = pick(
    activities,
    activities.map((row) => row.chance * (prominent && row.distinctive ? 2 : 1)),
    random,
  );
  const adjectives = eligibleAnimalAdjectives(details, size, activity).filter(
    (row) => !tier || visitAppearance(tier, animal, activity, row.id),
  );
  const chance = prominent ? 0.8 : tier === 'mundane' ? 0.2 : size.id === 'pair' ? 0.3 : 0.45;
  const adjective =
    adjectives.length && random() < chance
      ? pick(
          adjectives,
          adjectives.map((row) => row.chance),
          random,
        )
      : null;
  const needsCloseLook =
    activity.id === 'leave-tracks' || ['scarred', 'one-eyed', 'emaciated'].includes(adjective?.id);
  const close =
    tier &&
    needsCloseLook &&
    activity.locations.filter(
      (row) => !['edge-of-sight', 'somewhere-around', 'low-rise'].includes(row.id),
    );
  const entry = finishAnimalEncounter(
    state,
    animal,
    form,
    size,
    close?.length ? { ...activity, locations: close } : activity,
    adjective,
    random,
    nextId,
  );
  if (tier) entry.animalTier = tier;
  return entry;
}

// A trail fixes the animal's appearance, but the activity and location belong
// to the hex in which the party actually sees it.
export function trailAnimalDraw(state, source) {
  const choice = state.choices.find(({ animal }) => animal.id === source.speciesId);
  if (!choice) return null;
  const { animal, details } = choice;
  const size = details.sizes.find((row) => row.id === source.sizeId);
  if (!size) return null;
  const adjective = details.adjectives.find((row) => row.id === source.adjectiveId);
  const activities = details.activities.filter(
    (row) =>
      row.id !== 'leave-tracks' &&
      (!source.adjectiveId || eligibleAnimalAdjectives(details, size, row).includes(adjective)),
  );
  if (!activities.length) return null;
  return (random, nextId) => {
    const activity = pick(
      activities,
      activities.map((row) => row.chance),
      random,
    );
    return finishAnimalEncounter(
      state,
      animal,
      size.form,
      size,
      activity,
      adjective,
      random,
      nextId,
    );
  };
}

function finishAnimalEncounter(state, animal, form, size, activity, adjective, random, nextId) {
  const freshLocations = activity.locations.filter(
    (location) => !state.usedLocations.has(location.id),
  );
  const locations = freshLocations.length ? freshLocations : activity.locations;
  const location = pick(
    locations,
    locations.map((row) => row.chance),
    random,
  );
  const phrase = (form === 'group' ? activity.plural : activity.singular).replace(
    '{place}',
    location.text,
  );
  const sentence =
    form === 'group'
      ? `${size.article} ${size.name} of ${adjective ? adjective.name + ' ' : ''}${animal.plural} ${phrase}.`
      : `${adjective?.article ?? animal.article} ${adjective ? adjective.name + ' ' : ''}${animal.name} ${phrase}.`;
  return {
    id: nextId(),
    type: 'animal',
    key: state.context.key,
    q: state.context.q,
    r: state.context.r,
    speciesId: animal.id,
    form,
    sizeId: size.id,
    adjectiveId: adjective?.id ?? null,
    activityId: activity.id,
    locationId: location.id,
    scene: activity.scene,
    sentence,
    weight: Number((animal.weight * size.multiplier).toFixed(4)),
    countsTowardWeight: true,
    budgetBefore: { ...state.budget },
  };
}
