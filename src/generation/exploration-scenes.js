import { ANIMAL_RULES } from './animal-exploration.js';
import { MONSTER_RULES, monsterPick, monsterTags } from './monster-exploration.js';
import { creatureSetting } from './location-settings.js';
import { distance } from './hex.js';

const index = (rows) => new Map(rows.map((row) => [row.id, row]));
const animals = index(ANIMAL_RULES.animals);
const animalActions = index(ANIMAL_RULES.activities);
const monsterActions = index(MONSTER_RULES.activities);
const traits = index(MONSTER_RULES.adjectives);
const names = index(MONSTER_RULES.names);

export function creatureTags(entry) {
  if (entry.type === 'animal') return new Set(animals.get(entry.speciesId).tags);
  return monsterTags(entry);
}

export function creatureLabel(entry) {
  if (entry.type === 'animal') {
    const species = animals.get(entry.speciesId);
    return entry.form === 'single' ? species.name : species.plural;
  }
  const name = names.get(entry.nameId);
  return (
    traits.get(entry.adjectiveIds[0]).name +
    ' ' +
    (entry.numberId === 'single' ? name.name : name.plural)
  );
}

export function routineActivity(entry) {
  if (entry.type === 'monster')
    return (
      entry.origin === 'ordinary' &&
      !entry.site &&
      monsterActions.get(entry.activityId).specificity === 'general'
    );
  return (
    !['magical', 'limping', 'emaciated', 'one-eyed', 'scarred'].includes(entry.adjectiveId) &&
    !animalActions.get(entry.activityId).distinctive &&
    !animals.get(entry.speciesId).tags.includes('mythical')
  );
}

const smallPrey = new Set(['hare', 'mountain-hare', 'marmot', 'grouse', 'ptarmigan']);
const largePrey = new Set(['deer', 'roe', 'chamois', 'ibex', 'sheep', 'goat', 'mouflon']);
const largeHunters = new Set([
  'wolf',
  'direwolf',
  'bear',
  'polar-bear',
  'lynx',
  'giant-eagle',
  'griffon',
  'wyvern',
]);
const smallHunters = new Set(['fox', 'white-fox', 'eagle', 'giant-owl', 'wolverine']);
function hunts(predator, prey) {
  if (prey.scene !== 'ground' || prey.type !== 'animal' || predator.scene === 'water') return false;
  const small = smallPrey.has(prey.speciesId);
  if (!small && !largePrey.has(prey.speciesId)) return false;
  if (predator.type === 'animal')
    return largeHunters.has(predator.speciesId) || (small && smallHunters.has(predator.speciesId));
  const tags = creatureTags(predator);
  return (
    tags.has('living') &&
    tags.has('corporeal') &&
    tags.has('carnivore') &&
    (small || !tags.has('small'))
  );
}

const attentive = new Set([
  'travel',
  'travel-through-here',
  'woodland-trail',
  'search',
  'hunt-here',
  'sniff-air',
  'circle-overhead',
  'circle',
]);
function interaction(actor, other) {
  if (
    actor.scene === 'water' ||
    other.scene === 'water' ||
    ['underwater', 'draw-under', 'silver-ripples', 'stolen-dreams'].includes(other.activityId)
  )
    return null;
  const subject = actor.form === 'single' || actor.numberId === 'single' ? 'It' : 'They';
  const verb = (singular, plural) => (subject === 'It' ? singular : plural);
  const target = 'the ' + creatureLabel(other);
  if (attentive.has(actor.activityId) && hunts(actor, other))
    return ['pursuit', `${subject} ${verb('is', 'are')} closing in on ${target}.`];
  if (hunts(other, actor)) return ['prey', `A shift in the wind could give away ${target} nearby.`];
  if (
    actor.type === 'animal' &&
    ['raven', 'vulture', 'giant-raven'].includes(actor.speciesId) &&
    attentive.has(actor.activityId) &&
    other.activityId === 'hunt-here'
  )
    return [
      'scavenger',
      `${subject} ${verb('keeps', 'keep')} pace with ${target}, waiting for scraps.`,
    ];
  if (
    actor.type === 'animal' &&
    other.type === 'animal' &&
    actor.scene === 'ground' &&
    other.scene === 'ground'
  ) {
    const here = creatureTags(actor),
      there = creatureTags(other);
    if (here.has('grazer') && there.has('grazer') && actor.activityId === 'graze-here')
      return ['graze', `${subject} ${verb('shares', 'share')} the best grazing with ${target}.`];
    if (
      here.has('scavenger') &&
      attentive.has(actor.activityId) &&
      other.activityId === 'feed-on-a-carcass-here'
    )
      return ['scavenge', `${subject} ${verb('waits', 'wait')} for ${target} to finish feeding.`];
  }
  if (['reside', 'live-around-here'].includes(actor.activityId)) return null;
  const tags = creatureTags(actor);
  if (actor.type === 'monster' && actor.activityId !== 'keep-watch' && tags.has('vision'))
    return ['watch', `${subject} ${verb('watches', 'watch')} ${target} closely.`];
  if (actor.type === 'animal' && other.type === 'monster') {
    if (tags.has('bird'))
      return ['alarm', `${subject} ${verb('falls', 'fall')} silent whenever ${target} moves.`];
    if (tags.has('mammal'))
      return ['avoid', `${subject} ${verb('keeps', 'keep')} well clear of ${target}.`];
  }
  return null;
}

function linkToDiscovery(entry, local, random) {
  if (['leave-tracks', 'sighting', 'sleep'].includes(entry.activityId)) return null;
  const options = [];
  const used = new Set(local.map((row) => row.link?.kind));
  for (const other of local) {
    if (
      !other.entityId ||
      other.mode === 'sign' ||
      other.entityId === entry.entityId ||
      !['animal', 'monster'].includes(other.type) ||
      ['sighting', 'leave-tracks'].includes(other.activityId)
    )
      continue;
    const match = interaction(entry, other);
    if (match && !used.has(match[0]))
      options.push({ kind: match[0], text: match[1], discoveryId: other.id });
  }
  const chance = entry.animalTier === 'distinctive' ? 0.9 : 0.65;
  return options.length && random() < chance ? monsterPick(options, () => 1, random) : null;
}

// Give ordinary activity a consequence for the party without introducing
// another encounter, object or location. Terrain-specific cues take priority.
const details = {
  wind: 'The wind carries your scent ahead of you.',
  alarm: 'Every head turns at the first sound of your approach.',
  balk: 'Even the faintest sound brings a sudden pause.',
  patch: 'One patch of lush grass has been left completely untouched.',
  tether: 'A piece of frayed rope still hangs from a loose collar.',
  birds: 'A burst of alarm calls could give you away.',
  scatter: 'The smaller ones keep to the centre of the group.',
  dive: 'Ripples on the surface betray movement below.',
  splash: 'Even a small splash sends ripples all the way to shore.',
  route: 'The prints mark a way across the soft ground.',
  spoor: 'The prints circle back towards you.',
  pass: 'There’s room to pass quietly downwind.',
  blind: 'The light is behind you. Your outline stands out clearly.',
  awake: 'A sudden noise could wake the sleeper.',
  dark: 'Even here the shadows move against the light.',
  smoke: 'The smell of smoke reaches you first.',
  wake: 'The ground trembles under your feet.',
  detour: 'Keeping out of sight means taking the long way round.',
  noise: 'The ground here gives away every footstep.',
  high: 'Higher ground offers a clear view of the way ahead.',
  cover: 'A shallow dip offers cover for a closer look.',
  exposed: 'There’s little cover between you and the far side.',
  trees: 'The trees are thick enough to conceal a detour.',
  branches: 'A screen of branches hides you for now.',
  fields: 'A field margin gives you a way past unseen.',
  reeds: 'The reeds hide movement in both directions.',
  soft: 'The soft ground will hold your tracks for hours.',
  rocks: 'Loose stones make a quiet approach difficult.',
  ledge: 'A rocky ledge offers a lookout above the trail.',
  current: 'The sound of running water masks your approach.',
  road: 'You would have to leave the road to slip past unseen.',
  shore: 'A closer look would take you right to the water’s edge.',
  dry: 'The grass on a low rise is dry enough to sleep on.',
  bent: 'A narrow strip of bent grass offers an easy way through.',
  grass: 'The grass is tall enough to hide a crawling traveller.',
  deadfall: 'A fallen trunk hides a dry patch of ground on its far side.',
  tinder: 'The lowest branches are dead and still dry underneath.',
  moss: 'A strip of deep moss would muffle even heavy boots.',
  hollow: 'The ground sounds hollow under the reeds. The darker patches sag underfoot.',
  hummocks: 'A line of grassy hummocks offers a dry way through the mud.',
  scree: 'Even a pebble knocked loose here could start a rockslide.',
  shelter: 'A split in the rock offers shelter from the wind.',
  furrows: 'The soft earth between the rows would show exactly how many passed this way.',
  hedge: 'A gap in the hedge is just wide enough for a pack animal.',
  flood: 'Twigs caught high in the bushes mark how far the river can rise.',
  gravel: 'A strip of gravel lets you follow the bank without leaving clear prints.',
  rut: 'Rain has washed the soil out from under one edge of the road.',
  verge: 'The verge is firm enough to take a cart past the ruts.',
  drop: 'A dark line marks a sudden drop just beyond the shallows.',
  mud: 'The mud at the water’s edge could swallow a boot.',
  bottom: 'The ripples reveal a row of sharp stones just below the surface.',
  glare: 'From a little farther along the shore, you can see past the glare to the bottom.',
  tide: 'Seaweed caught above your head marks the reach of the tide.',
  eddy: 'Leaves spin in a tight circle above a submerged rock.',
  landing: 'A sandy stretch of the lakeshore offers an easy landing.',
  gusts: 'A strong wind keeps pushing the circle sideways. It would carry smoke for miles.',
  sky: 'A stretch of open ground ahead would leave you in full view from above.',
  pasture: 'There is enough fresh grazing left here for a night’s stop.',
  passage: 'A well-worn animal path offers a way through in single file.',
  bank: 'A hard shelf of earth reaches the water, a good spot to fill your waterskins.',
  holes: 'The earth is riddled with shallow holes, a danger to a horse at speed.',
  roots: 'The freshly turned earth exposes a bed of edible roots.',
  listening: 'Even a low voice carries a surprising distance.',
  stride: 'The prints spread twice as far apart where another trail cuts across them.',
  crossing:
    'A line of bare human footprints crosses the tracks and follows them for a dozen paces.',
  doubles: 'A line of much smaller prints runs alongside the tracks.',
  steps: 'The ripples reveal what looks like a flight of steps beneath the water.',
  channel: 'A flash of movement traces a deep channel through the shallows.',
  silt: 'Clouds of silt rise in a straight line from the bottom.',
  bubbles: 'A steady stream of bubbles rises where two currents meet.',
  pool: 'A patch of water the size of a cart stays perfectly still among the ripples.',
  stones: 'Pale stones on the bottom form a rough arrow pointing straight at you.',
  ring: 'With every turn the circle closes around the same point ahead.',
  drift: 'On every turn, a sudden updraft lifts the wings at exactly the same spot.',
  sweep: 'Each turn brings the sweep of wings a little closer to the ground.',
  dyed: '# bears a blue handprint on its flank.',
  bell: '# wears a little brass bell stuffed with wool to keep it silent.',
  rider: 'A line of boot prints runs alongside the hoofprints, then stops abruptly.',
  herd: 'A dozen trails of different ages meet here, all worn smooth by hooves.',
  split: 'The hoofprints avoid a strip of ground that looks firm enough.',
  predator: 'Small tracks end in a deep scrape. The soil beside it is still damp with blood.',
  den: 'Gnawed bones lie in heaps where the ground dips out of sight.',
  paws: 'Paw prints trace a half circle around the best place to camp.',
  molt: 'A trail of loose feathers leads to a patch of trampled ground.',
  cut: 'Every fallen feather here has been cut neatly in half.',
  band: '# has a glint of silver around one leg.',
  fur: 'Tufts of coarse fur mark a narrow passage you could easily have missed.',
  bed: 'Something much larger has been sleeping here. The ground still holds its shape.',
  hide: 'Several small paths end at a hole with a steady draught coming out of it.',
  graze: 'The grass has been cropped down to the roots in a perfect ring.',
  salt: 'A slab of rock salt nearby has been licked as smooth as glass.',
  spring: 'A trickle of clear water wells up through the mud at the very spot.',
  shed: 'A shed skin nearby is long enough to stretch across a wagon.',
  close: 'The insects fall silent all at once, then start up again one by one.',
  warmth: 'The ground here stays warm well beyond the reach of the sun.',
  watch: 'A faint tapping sound comes from beneath the ground.',
  formation: 'Every head turns the same way whenever the wind drops.',
  circle: 'A broad gap keeps opening in the middle of the herd. Nothing steps into it.',
  run: 'Every game trail passes within a pounce of the same low hollow.',
  loops: 'Three parallel trails wind around the same patch of bare earth.',
  tuft: 'A strip of wool tied in a knot marks the start of a faint trail.',
  scrape: 'Deep scrapes expose a line of flat stones just beneath the soil.',
};

// Keep the activity itself ordinary. A distinctive observation can reveal a
// route, a danger, or just a small mystery without creating another discovery.
function animalObservations(entry) {
  if (entry.activityId === 'leave-tracks') return ['stride', 'crossing', 'doubles'];
  if (entry.scene === 'water') {
    const water = ['channel', 'silt', 'pool', 'stones'];
    if (entry.locationId === 'river-waters') water.push('bubbles');
    if (entry.locationId === 'lake-waters') water.push('steps');
    return water;
  }
  if (entry.scene === 'air') return ['ring', 'drift', 'sweep'];
  const tags = creatureTags(entry);
  const options = [];
  const close =
    entry.mode === 'encounter' &&
    entry.locationId !== 'low-rise' &&
    entry.activityId !== 'hide-in-the-undergrowth-here';
  if (tags.has('domestic')) options.push('tuft');
  if (tags.has('domestic') && close) {
    options.push('dyed');
    if (['goat', 'cow', 'sheep', 'dog'].includes(entry.speciesId)) options.push('bell');
  }
  if (tags.has('herd')) {
    options.push('herd', 'split', 'scrape', 'loops');
    if (tags.has('domestic')) options.push('rider');
    if (close && ['herd', 'large-herd'].includes(entry.sizeId)) options.push('circle');
  }
  if (tags.has('mammal') && tags.has('hunter') && tags.has('walker'))
    options.push('predator', 'den', 'paws', 'run', 'scrape');
  if (tags.has('bird')) {
    options.push('molt', 'cut', 'close');
    if (close) options.push('band');
  }
  if (tags.has('mammal') && tags.has('walker')) {
    if (!tags.has('herd')) options.push('fur');
    if (!tags.has('hunter')) options.push('bed');
  }
  if (tags.has('burrower') || ['hare', 'mountain-hare'].includes(entry.speciesId))
    options.push('hide');
  if (entry.activityId === 'graze-here') options.push('graze');
  if (tags.has('ruminant')) options.push('salt');
  if (entry.activityId === 'drink' && !entry.settingId) options.push('spring');
  if (['adder', 'grass-snake'].includes(entry.speciesId)) options.push('shed');
  if (close && entry.form === 'group') options.push('formation');
  if (options.length < 3) options.push('close', 'warmth', 'watch');
  return options;
}

// A routine animal on its own should reveal something the party can use.
// Water scenes may be offshore even when the party stands on a forest hex.
function soloAnimalDetails(entry, context) {
  if (entry.scene === 'water') {
    const bank = ['drop', 'mud', 'bottom', 'glare', 'splash'];
    if (entry.locationId === 'coastal-waters') bank.push('tide');
    if (entry.locationId === 'river-waters') bank.push('eddy', 'current');
    if (entry.locationId === 'lake-waters') bank.push('landing');
    return bank;
  }
  const options = [];
  if (context.terrain === 'meadow') options.push('dry', 'bent', 'grass');
  if (context.woodland) options.push('trees', 'deadfall', 'tinder', 'moss');
  if (context.terrain === 'wetlands') options.push('reeds', 'soft', 'hollow', 'hummocks');
  if (context.terrain === 'mountains') options.push('rocks', 'scree', 'shelter');
  if (context.terrain === 'farmlands') options.push('fields', 'furrows', 'hedge');
  if (context.terrain === 'river') options.push('current', 'flood', 'gravel');
  if (context.roadDistance === 0) options.push('rut', 'verge');
  if (entry.scene === 'air') return [...options, 'gusts', 'sky'];
  const tags = creatureTags(entry);
  if (tags.has('mammal') && tags.has('walker')) options.push('wind', 'pass');
  if (tags.has('bird')) options.push('birds');
  if (entry.activityId === 'graze-here') options.push('pasture');
  if (entry.activityId === 'drink') options.push('bank');
  if (entry.activityId === 'burrow-into-the-earth-here') options.push('holes');
  if (entry.activityId === 'root-through-the-soil-here') options.push('roots');
  if (entry.activityId === 'listen') options.push('listening');
  if (entry.activityId === 'leave-tracks' && context.terrain === 'wetlands') options.push('route');
  if (entry.activityId === 'travel-through-here' && tags.has('herd')) options.push('passage');
  return options;
}

function ordinaryDetails(entry, context) {
  const tags = creatureTags(entry);
  const options = ['detour', 'noise', 'high', 'cover', 'exposed'];
  if (entry.type === 'animal') {
    if (entry.scene === 'water') options.push('splash', 'shore');
    if (tags.has('fish')) options.push('dive');
    if (tags.has('bird')) options.push('birds');
    if (entry.scene === 'ground' && tags.has('mammal')) {
      options.push('wind', 'pass', 'balk');
      if (entry.form === 'group') options.push('alarm');
      if (['herd', 'large-herd', 'pack'].includes(entry.sizeId)) options.push('scatter');
      if (entry.activityId === 'graze-here') options.push('patch');
      if (['goat', 'cow', 'sheep', 'dog'].includes(entry.speciesId)) options.push('tether');
    }
    if (entry.activityId === 'leave-tracks') options.push('spoor');
    if (entry.activityId === 'leave-tracks' && context.terrain === 'wetlands')
      options.push('route');
  } else {
    if (tags.has('incorporeal')) options.push('dark');
    if (tags.has('firebreather') && tags.has('corporeal')) options.push('smoke');
    if (
      tags.has('burrower') &&
      !tags.has('flying') &&
      tags.has('corporeal') &&
      entry.activityId === 'travel'
    )
      options.push('wake');
    if (entry.activityId === 'sleep' && entry.numberId === 'single') options.push('awake');
  }
  if (tags.has('vision') && entry.activityId !== 'sleep') options.push('blind');
  if (context.woodland) options.push('trees', 'branches');
  if (context.terrain === 'mountains') options.push('rocks', 'ledge');
  if (context.terrain === 'farmlands') options.push('fields');
  if (context.terrain === 'wetlands') options.push('reeds', 'soft');
  if (context.water === 'river' || context.terrain === 'river') options.push('current');
  if (context.roadDistance === 0) options.push('road');
  return options;
}

function chooseDetail(entry, context, history, random, soloAnimal) {
  const distinctive = entry.animalTier === 'distinctive';
  const options = distinctive
    ? animalObservations(entry)
    : soloAnimal
      ? soloAnimalDetails(entry, context)
      : ordinaryDetails(entry, context);
  const scores = new Map(
    options.map((id, i) => [id, !distinctive && !soloAnimal && i < 5 ? 1 : 5]),
  );
  for (const other of history) {
    if (!scores.has(other.detailId)) continue;
    const steps = distance(other, context);
    if (!steps) scores.delete(other.detailId);
    else if (steps <= 2) scores.set(other.detailId, scores.get(other.detailId) * 0.1);
  }
  if (!scores.size) {
    // Repeated clicks may exhaust the local cues. Keep a single batch varied.
    const recent = history.slice(-2).map((row) => row.detailId);
    return monsterPick(
      options.filter((id) => !recent.includes(id)),
      () => 1,
      random,
    );
  }
  return monsterPick([...scores.keys()], (id) => scores.get(id), random);
}

export function describeCreature(entry, context, history, batch, random, soloAnimal = false) {
  const distant =
    entry.scene === 'air' ||
    ['edge-of-sight', 'offshore', 'somewhere-around'].includes(entry.locationId) ||
    ['sighting', 'circle', 'follow-caravan', 'cliff-roost', 'leave-tracks'].includes(
      entry.activityId,
    ) ||
    (entry.type === 'monster' && entry.activityId === 'keep-watch');
  const direct = ['promise', 'riddle', 'unnamed-price'].includes(entry.activityId);
  const mode = distant || (!direct && random() < 0.35) ? 'sighting' : 'encounter';
  const result = { ...entry, mode };
  const routine = !entry.trail && routineActivity(entry);
  const distinctive = entry.animalTier === 'distinctive';
  const local = history.filter((other) => other.key === entry.key);
  const setting = creatureSetting(result, local, batch, random);
  if (setting) {
    Object.assign(result, setting);
    if (!distinctive) return result;
  }
  let extra;
  if (entry.trail) extra = `The trail from hex ${entry.trail.path[0]} ends here.`;
  else if (routine || distinctive) {
    const link = !setting && linkToDiscovery(entry, local, random);
    if (link) {
      result.link = { kind: link.kind, discoveryId: link.discoveryId };
      extra = link.text;
    } else if (distinctive || soloAnimal || batch.some((row) => row.incidental) || random() < 0.7) {
      result.detailId = chooseDetail(result, context, history, random, soloAnimal);
      extra = details[result.detailId].replace('#', entry.form === 'group' ? 'One of them' : 'It');
    }
    if (!extra) result.incidental = true;
  }
  if (extra) {
    result.sentence += ' ' + extra;
    if (entry.type === 'monster') result.baseSentence = result.sentence;
  }
  return result;
}
