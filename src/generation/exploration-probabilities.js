import { monsterProbability } from './monster-exploration.js';
import { peopleCountChances } from './people-exploration.js';

// Joint probabilities keep the item rate constant when two slots remain.
// At a 25% site this gives 36% with a place, 12% without, and 18% overall.
function findOptions(location, item, room) {
  const both = room >= 2 ? Math.min(location * 2 * item, item) : 0;
  const itemOnly = room >= 2 ? item - both : (1 - location) * item;
  return [
    { location: true, item: true, chance: both },
    { location: true, item: false, chance: location - both },
    { location: false, item: true, chance: itemOnly },
    { location: false, item: false, chance: 1 - location - itemOnly },
  ].filter((option) => option.chance > 0);
}

// Trails and people have already claimed their slots. A monster is one
// presence (including a sign or group), regardless of the remaining space.
export function sceneOptions(state, finds, count, groups, trailType) {
  const taken = groups + (trailType ? 1 : 0);
  const room = count - taken;
  if (!room) return [{ chance: 1, animalChance: 0 }];
  const occupied = state.peoplePresent || groups > 0;
  const canAddMonster = state.monsters.available && trailType !== 'monster';
  const canAddAnimal = state.animals.available && trailType !== 'animal';
  const monsterRate = canAddMonster
    ? monsterProbability(state.context, state.budget, occupied).chance
    : 0;
  const withMonster = [];
  const withoutMonster = [];
  for (const find of findOptions(finds.location, finds.item, room)) {
    const used = taken + Number(find.location) + Number(find.item);
    // On repeated demo visits the local places can run out. An item
    // alone then needs a creature to reach the two-discovery minimum.
    const needsCreature = !used || (!taken && count > 1 && !finds.location);
    const lastChoice = needsCreature && !canAddAnimal && canAddMonster;
    const presence = used === count ? 0 : lastChoice ? 1 : monsterRate;
    const animalChance = (size) => (canAddAnimal && size < count ? [1, 0.35, 0.15][size] : 0);
    if (presence > 0)
      withMonster.push({
        ...find,
        monster: true,
        chance: find.chance * presence,
        animalChance: animalChance(used + 1),
      });
    if (presence < 1)
      withoutMonster.push({
        ...find,
        monster: false,
        chance: find.chance * (1 - presence),
        animalChance: needsCreature && canAddAnimal ? 1 : animalChance(used),
      });
  }
  return [...withMonster, ...withoutMonster];
}

// These are conditional chances. The first pass can already fill three
// slots, or use both the location and item and leave no more finds.
function thirdFindChance(context) {
  if (context.settlementType || context.pois.length) return 0.5;
  if (context.roadDistance === 0 || ['farmlands', 'meadow'].includes(context.terrain)) return 0.35;
  return 0.45;
}

export function additionalFinds(context, finds, plan, taken, count) {
  const size = taken + [plan.location, plan.item, plan.monster, plan.animal].filter(Boolean).length;
  const place = !plan.location && finds.location > 0;
  const item = !plan.item && finds.item > 0;
  if (!size || size >= count || (!place && !item)) return [{ ...plan, chance: 1 }];

  const third = thirdFindChance(context);
  const add = size === 1 ? 1 : third;
  const both = place && item && size + 2 <= count ? third : 0;
  const placeOnly = place ? (add - both) * (item ? 0.7 : 1) : 0;
  return [
    { ...plan, location: true, item: true, chance: both },
    { ...plan, location: true, chance: placeOnly },
    { ...plan, item: true, chance: item ? add - both - placeOnly : 0 },
    { ...plan, chance: 1 - add },
  ].filter((option) => option.chance > 0);
}

// The same outcomes drive live draws and the preview. Outside a trail, each
// category can occur at most once except people, whose groups share one rate.
export function visitChances(state, finds, people, count) {
  const odds = { people: people.chance, location: 0, item: 0, monster: 0, animal: 0 };
  let firstMonster = 0;
  let expectedGroups = 0;
  for (const [groups, probability] of peopleCountChances(people, count).entries()) {
    if (!probability) continue;
    expectedGroups += probability * groups;
    for (const option of sceneOptions(state, finds, count, groups)) {
      for (const animal of [false, true]) {
        const share = animal ? option.animalChance : 1 - option.animalChance;
        if (!share) continue;
        const plans = additionalFinds(state.context, finds, { ...option, animal }, groups, count);
        for (const plan of plans) {
          const chance = probability * option.chance * share * plan.chance;
          if (plan.location) odds.location += chance;
          if (plan.item) odds.item += chance;
          if (plan.animal) odds.animal += chance;
          if (plan.monster) {
            odds.monster += chance;
            if (!groups && !plan.location && !plan.item) firstMonster += chance;
          }
        }
      }
    }
  }
  const expectedDiscoveries =
    expectedGroups + odds.location + odds.item + odds.monster + odds.animal;
  return { categoryChances: odds, monsterChance: firstMonster, expectedDiscoveries };
}
