import { eligibleAnimals, trailAnimalDraw } from './animal-exploration.js';
import { monsterContext, monsterPick, trailMonsterDraw } from './monster-exploration.js';
import { creatureLabel, creatureTags, routineActivity } from './exploration-scenes.js';
import { directionTo, distance, neighbours } from './hex.js';

// DIRECTIONS indices in the app's fixed isometric view (road and party compass).
const directions = ['southeast', 'south', 'southwest', 'northwest', 'north', 'northeast'];
// Each clue needs a first impression and a recognisable second observation.
// Do not infer feet or movement from the shape of a monster's head.
const clues = {
  hoof: [
    'Fresh hoofprints cut deep into the ground.',
    'The same hoofprints draw closer together here.',
  ],
  paw: [
    'A line of paw prints crosses your path.',
    'The same paw prints double back before turning away.',
  ],
  claw: ['Parallel claw marks score the ground.', 'Another set of gouges cuts deeper here.'],
  fur: [
    'Tufts of hair lie scattered on the ground.',
    'More of the same hair marks a resting spot.',
  ],
  scale: [
    'Loose scales glint in a narrow strip.',
    'The scattered scales give way to a patch of shed skin.',
  ],
  slime: ['A slick ribbon of slime runs across the ground.', 'The slime is still wet here.'],
  spores: [
    'Patches of fine spores dust the ground.',
    'A fresh cloud of the same spores hangs in the air.',
  ],
  ember: ['A line of scorch marks is still warm.', 'The newest scorch marks are still smoking.'],
  shadow: [
    'A strip of shadow moves against the light.',
    'The shadow briefly takes shape, then slips away.',
  ],
  earth: [
    'A low ridge of churned earth snakes away.',
    'The ridge ends at a fresh mound, then starts again.',
  ],
  wind: [
    'A narrow current of air runs against the wind.',
    'The strange current picks up speed here.',
  ],
  voice: [
    'The same cry rings out in two different voices.',
    'A third voice repeats the very same cry.',
  ],
};
const hooves = new Set([
  'deer',
  'elk',
  'reindeer',
  'bison',
  'wild-boar',
  'chamois',
  'roe',
  'ibex',
  'mouflon',
  'horse',
  'sheep',
  'goat',
  'cow',
  'pig',
  'donkey',
]);
const paws = new Set([
  'wolf',
  'fox',
  'white-fox',
  'bear',
  'polar-bear',
  'lynx',
  'wolverine',
  'badger',
  'dog',
  'hare',
  'mountain-hare',
  'marmot',
]);

export function trailClue(entry) {
  if (entry.type === 'animal') {
    if (entry.scene !== 'ground') return null;
    if (hooves.has(entry.speciesId)) return 'hoof';
    if (paws.has(entry.speciesId)) return 'paw';
    return null;
  }
  const tags = creatureTags(entry);
  if (tags.has('incorporeal')) return 'shadow';
  if (tags.has('aquatic') || entry.activityId === 'swim-in-the-shallows') return null;
  if (tags.has('mimic')) return 'voice';
  if (tags.has('spores')) return 'spores';
  if (tags.has('element-wind')) return 'wind';
  if (tags.has('flying')) return null;
  if (tags.has('hooved')) return 'hoof';
  if (entry.adjectiveIds.includes('iron-clawed')) return 'claw';
  if (entry.adjectiveIds.includes('slimy')) return 'slime';
  if (tags.has('furred')) return 'fur';
  if (tags.has('scaled')) return 'scale';
  if (tags.has('burrower')) return 'earth';
  if (tags.has('firebreather')) return 'ember';
  return null;
}

function passableFor(world, campaign, entry, key) {
  const context = monsterContext(world, key);
  return entry.type === 'monster'
    ? context.canRollMonsters
    : eligibleAnimals(context, campaign.animals).some((row) => row.id === entry.speciesId);
}

// Enumerate only shortest walks. A second step must end on ring two.
// Traversability matters even when the middle hex isn't shown to the party.
function routes(world, campaign, entry, blocked) {
  const cells = new Map(world.cells.map((cell) => [cell.key, cell]));
  const allowed = new Map();
  function passable(cell) {
    if (blocked.has(cell.key)) return false;
    if (!allowed.has(cell.key))
      allowed.set(cell.key, passableFor(world, campaign, entry, cell.key));
    return allowed.get(cell.key);
  }
  const paths = [];
  for (const via of neighbours(entry, cells).filter(passable)) {
    paths.push([entry.key, via.key]);
    for (const end of neighbours(via, cells))
      if (distance(entry, end) === 2 && passable(end)) paths.push([entry.key, via.key, end.key]);
  }
  return paths;
}

function sign(source, id, context, budget, trail, sentence) {
  const identity =
    source.type === 'animal'
      ? {
          animalTier: 'distinctive',
          speciesId: source.speciesId,
          sizeId: source.sizeId,
          form: source.form,
          adjectiveId: source.adjectiveId,
        }
      : { adjectiveIds: source.adjectiveIds, nameId: source.nameId, numberId: source.numberId };
  return {
    id,
    entityId: source.entityId,
    type: source.type,
    ...identity,
    key: context.key,
    q: context.q,
    r: context.r,
    activityId: 'sign-' + trail.clue,
    mode: 'sign',
    sentence,
    trail,
    weight: source.weight,
    countsTowardWeight: source.countsTowardWeight,
    budgetBefore: { ...budget },
  };
}

function forwardSign(world, source, id, state, trail) {
  const { path, step, clue } = trail;
  const next = world.cells.find((cell) => cell.key === path[step + 1]);
  const direction = directions[directionTo(state.context, next)];
  return sign(
    source,
    id,
    state.context,
    state.budget,
    trail,
    `${clues[clue][step]} The trail leads ${direction}.`,
  );
}

// History alone owns the trail. Skipping the middle and exploring the end
// first closes it, as does a failed attempt. No rerolls or hidden map writes.
export function nextTrailKey(entry, discoveries) {
  if (entry.mode !== 'sign' || !entry.trail?.path) return null;
  const { path, step } = entry.trail;
  const remaining = path.slice(step + 1);
  if (path.length > 3 || discoveries.some((row) => remaining.includes(row.key))) return null;
  return remaining[0] ?? null;
}

function matchingDraw(state, source) {
  return source.type === 'animal'
    ? trailAnimalDraw(state.animals, source)
    : trailMonsterDraw(state.monsters, source);
}

export function followTrail(world, campaign, state, discoveries, random, nextId) {
  const source = discoveries.find((row) => nextTrailKey(row, discoveries) === state.context.key);
  if (!source) return null;
  const { path, step, clue } = source.trail;
  // Map edits can close the route after the first clue was recorded.
  if (!path.every((key) => passableFor(world, campaign, source, key))) return null;
  const trail = { path, step: step + 1, clue, previousId: source.id };
  if (step + 1 < path.length - 1) return forwardSign(world, source, nextId(), state, trail);
  const draw = matchingDraw(state, source);
  if (!draw || random() >= 0.7) return null;
  return {
    ...draw(random, nextId),
    ...(source.type === 'animal' ? { animalTier: 'distinctive' } : {}),
    entityId: source.entityId,
    trail,
  };
}

function pastSign(world, campaign, state, entry, history, random) {
  const linked = new Set(history.filter((row) => row.trail).map((row) => row.entityId));
  // A past sign doesn't repeat the visible adjective, so a nearby animal's
  // own adjective cooldown must not suppress evidence of its passage.
  const eligible = (row) =>
    row.type === 'animal'
      ? state.animals.choices.some(({ animal }) => animal.id === row.speciesId)
      : trailMonsterDraw(state.monsters, row);
  const sources = history.filter(
    (row) =>
      row.type === entry.type &&
      row.entityId &&
      !linked.has(row.entityId) &&
      distance(row, entry) >= 1 &&
      distance(row, entry) <= 2 &&
      routineActivity(row) &&
      !creatureTags(row).has('domestic') &&
      trailClue(row) &&
      eligible(row) &&
      routes(world, campaign, row, new Set()).some((path) => path.at(-1) === entry.key),
  );
  if (!sources.length) return null;
  const source = monsterPick(sources, () => 1, random);
  const clue = trailClue(source);
  return sign(
    source,
    entry.id,
    state.context,
    state.budget,
    { clue, sourceId: source.id },
    `${clues[clue][0]} The signs match the ${creatureLabel(source)} seen in hex ${source.key}.`,
  );
}

export function discoverSign(world, campaign, state, entry, history, random) {
  if (!routineActivity(entry) || history.some((row) => row.key === entry.key && row.trail))
    return null;
  // Keep promising activities intact. A track-leaving action should normally
  // be actionable when the map has space for it.
  const roll = random();
  if (roll < 0.08) {
    const past = pastSign(world, campaign, state, entry, history, random);
    if (past) return past;
  }
  // A stray farm animal can be a lead, but should seldom draw the party
  // two hexes from their route. Make stranger signs more prominent.
  const chance =
    entry.type === 'monster' ? 0.55 : creatureTags(entry).has('domestic') ? 0.08 : 0.32;
  if (roll >= chance && entry.activityId !== 'leave-tracks') return null;
  const clue = trailClue(entry);
  if (!clue) return null;
  // Don't fill neighbouring results with identical tracks. The second
  // clue on an active trail is deliberately exempt.
  const repeated = history.some((row) => row.trail?.clue === clue && distance(row, entry) <= 2);
  if (repeated && random() < 0.8) return null;
  const blocked = new Set(history.map((row) => row.key));
  for (const row of history)
    if (nextTrailKey(row, history)) for (const key of row.trail.path) blocked.add(key);
  const paths = routes(world, campaign, entry, blocked);
  if (!paths.length) return null;
  const steps =
    !creatureTags(entry).has('domestic') &&
    paths.some((path) => path.length === 3) &&
    random() < 0.4
      ? 2
      : 1;
  const path = monsterPick(
    paths.filter((path) => path.length === steps + 1),
    () => 1,
    random,
  );
  return forwardSign(world, entry, entry.id, state, { path, step: 0, clue });
}
