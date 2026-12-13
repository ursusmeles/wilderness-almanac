import { animalWeightBudget } from './animal-context.js';
import {
  visitAnimalChoicesForContext,
  createAnimalCampaign,
  drawVisitAnimal,
} from './animal-exploration.js';
import { freshDiscoveryId } from './exploration-common.js';
import { visitTiers } from './exploration-tiers.js';
import { additionalFinds, sceneOptions, visitChances } from './exploration-probabilities.js';
import { drawItem, itemChance } from './item-exploration.js';
import { itemSetting } from './item-settings.js';
import { distance } from './hex.js';
import { drawLocation, locationRules } from './location-exploration.js';
import { describeCreature } from './exploration-scenes.js';
import { peopleRules, rollPeopleCount, relatePeople } from './people-exploration.js';
import { createPeopleProfile, drawPeopleScene, peopleSceneContext } from './people-scenes.js';
import { discoverSign, followTrail } from './exploration-trails.js';
import {
  annotateMonsterConnections,
  createMonsterCampaign,
  drawMonsterEncounter,
  monsterChoicesForContext,
  monsterContext,
  monsterPick,
  monsterProbability,
} from './monster-exploration.js';

export function createExplorationCampaign(
  name,
  { random = Math.random, monsterTheme = 'auto' } = {},
) {
  return Object.freeze({
    name: String(name).trim(),
    people: createPeopleProfile(name),
    animals: createAnimalCampaign(name, { random }),
    monsters: createMonsterCampaign(name, { random, theme: monsterTheme }),
  });
}

function validateCount(count) {
  if (!Number.isInteger(count) || count < 1 || count > 3)
    throw new RangeError('Roll 1–3 discoveries at a time.');
}

export function explorationChoices(
  world,
  key,
  campaign,
  { discoveries = [], weightThreshold = 0.6, count = 3 } = {},
) {
  validateCount(count);
  const context = monsterContext(world, key);
  const state = choicesForContext(context, campaign, discoveries, weightThreshold);
  const people = peopleRules(world, context, discoveries);
  if (state.exhausted && !people.minimum) people.chance = 0;
  const profile = campaign.people ?? createPeopleProfile(campaign.name ?? world.name);
  const location = locationRules(world, context, profile, discoveries);
  if (state.exhausted && !people.minimum) location.chance = 0;
  const item = state.exhausted && !people.minimum ? 0 : itemChance(context);
  return {
    ...state,
    itemChance: item,
    people,
    locationChance: location.chance,
    ...visitChances(state, { location: location.chance, item }, people, count),
    available: state.available || !!people.minimum,
    exhausted: state.exhausted && !people.minimum,
    reason: people.minimum ? null : state.reason,
  };
}

function choicesForContext(context, campaign, discoveries, weightThreshold) {
  const budget = animalWeightBudget(context, discoveries, weightThreshold);
  const animals = visitAnimalChoicesForContext(context, budget, campaign.animals, discoveries);
  const monsters = monsterChoicesForContext(context, budget, campaign.monsters, discoveries);
  const { baseline } = monsterProbability(context, budget);
  const occupied = discoveries.some((row) => row.type === 'people' && distance(row, context) === 0);
  const available = animals.available || monsters.available;
  const exhausted = !available && context.terrain !== 'openwater';
  return {
    animals,
    monsters,
    context,
    budget,
    peoplePresent: occupied,
    baselineMonsterChance: baseline,
    available,
    exhausted,
    reason: available
      ? null
      : exhausted
        ? 'No unused compatible discoveries remain in this hex. Clear discoveries to reset the demo.'
        : 'Open water cannot be explored. Select a shore hex.',
  };
}

function reserveSlot(type, { key, q, r }, budget, nextId) {
  const id = nextId();
  return {
    id,
    entityId: id,
    type,
    key,
    q,
    r,
    weight: 0,
    countsTowardWeight: false,
    budgetBefore: { ...budget },
  };
}

export function generateExplorationEncounters(
  world,
  key,
  campaign,
  {
    discoveries = [],
    weightThreshold = 0.6,
    count = 3,
    random = Math.random,
    nextId = freshDiscoveryId,
    redrawType,
  } = {},
) {
  validateCount(count);
  const context = monsterContext(world, key);
  const initial = choicesForContext(context, campaign, discoveries, weightThreshold);
  const results = [];
  let people = peopleRules(world, context, discoveries);
  if (!redrawType && !initial.available && !people.minimum) {
    if (initial.exhausted) return [];
    throw new RangeError(initial.reason);
  }
  // Preserve the first slot for an active trail whenever the settlement
  // minimum fits. In a normal three-result batch there is always room.
  if (!redrawType && count > people.minimum) {
    const follow = followTrail(world, campaign, initial, discoveries, random, nextId);
    if (follow) {
      results.push(
        follow.mode === 'sign'
          ? follow
          : describeCreature(follow, context, discoveries, results, random),
      );
      if (follow.type === 'monster') people = peopleRules(world, context, [...discoveries, follow]);
    }
  }
  const trail = results[0];
  const groups = redrawType
    ? Number(redrawType === 'people')
    : rollPeopleCount(people, count - results.length, random);
  const state = trail
    ? choicesForContext(context, campaign, [...discoveries, trail], weightThreshold)
    : initial;
  for (let i = 0; i < groups; i++)
    results.push(reserveSlot('people', context, state.budget, nextId));
  const profile = campaign.people ?? createPeopleProfile(campaign.name ?? world.name);
  let locations;
  let plan = {};
  if (redrawType) {
    // Keep the chosen slot's category, checking the edited map first.
    locations = locationRules(world, context, profile, discoveries);
    const eligible = {
      people: people.chance,
      item: itemChance(context),
      location: locations.chance,
      monster: state.monsters.available,
      animal: state.animals.available,
    };
    if (!Object.hasOwn(eligible, redrawType) || !eligible[redrawType])
      throw new RangeError('That kind of discovery is no longer available here.');
    plan = { [redrawType]: true };
  } else if (results.length < count) {
    locations = locationRules(world, context, profile, [...discoveries, ...results]);
    const finds = { location: locations.chance, item: itemChance(context) };
    const options = sceneOptions(state, finds, count, groups, trail?.type);
    const base = monsterPick(options, (row) => row.chance, random);
    const animal =
      base.animalChance === 1 || (base.animalChance > 0 && random() < base.animalChance);
    const expanded = additionalFinds(context, finds, { ...base, animal }, results.length, count);
    plan = expanded.length === 1 ? expanded[0] : monsterPick(expanded, (row) => row.chance, random);
  }
  const retained = redrawType ? discoveries.filter((row) => row.key === key) : [];
  const tiers = visitTiers(plan, groups, trail, count, locations, random, retained);
  if (plan.location)
    results.push(
      drawLocation(
        locations,
        context,
        state.budget,
        state.peoplePresent || groups > 0,
        random,
        nextId,
        plan.item ? itemSetting : null,
        tiers.location,
      ),
    );
  if (plan.item) results.push(reserveSlot('item', context, state.budget, nextId));

  if (plan.monster) {
    const entry = drawMonsterEncounter(state.monsters, campaign.monsters, random, nextId);
    addCreature(entry, state);
  }
  if (plan.animal) {
    // Only a new monster changes Weight and shared activity exclusions.
    // Keep the monster pool out of this second, animal-only selection.
    let animalState = state;
    if (plan.monster) {
      const history = [...discoveries, ...results];
      const budget = animalWeightBudget(context, history, weightThreshold);
      const animals = visitAnimalChoicesForContext(context, budget, campaign.animals, history);
      animalState = { ...state, budget, animals };
    }
    if (animalState.animals.available)
      addCreature(
        drawVisitAnimal(animalState.animals, random, nextId, tiers.animalMundaneChance),
        animalState,
      );
    else if (results.length === 1) {
      // On a repeat visit the monster can take the last animal activity.
      // A lone monster leaves the item slot and mundane allowance free.
      results.push(reserveSlot('item', context, animalState.budget, nextId));
    }
  }

  function addCreature(entry, choices) {
    const history = [...discoveries, ...results];
    entry.entityId = entry.id;
    results.push(
      discoverSign(world, campaign, choices, entry, history, random) ??
        describeCreature(
          entry,
          context,
          history,
          results,
          random,
          entry.type === 'animal' && !results.length,
        ),
    );
  }
  relatePeople(results, discoveries, random);
  if (groups) {
    const scene = peopleSceneContext(world, context);
    scene.newPlaces = new Set(
      results.filter((row) => row.type === 'location').map((row) => row.id),
    );
    const history = [...discoveries, ...results.filter((row) => row.type !== 'people')];
    let group = 0;
    for (const row of results) {
      if (row.type !== 'people') continue;
      Object.assign(
        row,
        drawPeopleScene(
          profile,
          scene,
          history,
          row.relatedDiscoveryId,
          random,
          tiers.people[group++],
        ),
      );
      history.push(row);
    }
  }
  // Resolve the object last so a visible nest owner, a missing delivery
  // or another discovery in this batch can constrain the find.
  const slot = results.find((row) => row.type === 'item');
  if (slot) {
    const history = [...discoveries, ...results.filter((row) => row !== slot)];
    const place = results.find((row) => row.type === 'location');
    Object.assign(
      slot,
      drawItem(context, locations.features, profile, history, place?.id, random, tiers.item),
    );
  }
  return annotateMonsterConnections(results, discoveries);
}
