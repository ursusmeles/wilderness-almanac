import { discoveryTier, locationTiers } from './exploration-tiers.js';
import data from '../data/location-rules.js';
import { freezeExplorationData, indefiniteArticle } from './exploration-common.js';
import { isVineyard } from './farmland-patches.js';
import { distance } from './hex.js';
import { monsterPick, monsterTags } from './monster-exploration.js';

const { places, descriptors, themes } = freezeExplorationData(data);
const rates = {
  city: 30,
  town: 28,
  village: 25,
  lake: 22,
  river: 18,
  sea: 16,
  mountains: 13,
  wetlands: 12,
  denseforest: 10,
  lightforest: 8,
  meadow: 6,
  farmlands: 5,
  road: 4,
};

const matches = (list, set) => list.split(' ').some((key) => set.has(key));
const sources = new Map();
for (const row of places) {
  for (const key of row.source === 'standing stone' ? [row.source] : row.source.split(' ')) {
    const source = key.replace('standing-stone', 'standing stone');
    if (!sources.has(source)) sources.set(source, []);
    sources.get(source).push(row);
  }
}

// Only the selected hex contributes map landmarks. A bank is accessible from
// land bordering water. Neither discovery nor inspection rolls a map seed.
function geography(world, context, history) {
  const cell = world.cells.find((row) => row.key === context.key);
  const local = world.cells.filter((row) => distance(cell, row) <= 1);
  const features = new Set([context.terrain, ...context.sites]);
  // Neighbours can influence the odds of lost gear without supplying a
  // landmark, a placement or a reference to a potentially hidden site.
  if (
    local.some(
      (row) =>
        row !== cell &&
        row.pointsOfInterest?.some((poi) => ['battlefield', 'stronghold'].includes(poi.kind)),
    )
  )
    features.add('nearMilitarySite');
  if (context.settlementType) features.add('settlement');
  if (context.woodland) features.add('woodland');
  if (context.woodland || ['meadow', 'farmlands', 'wetlands'].includes(context.terrain))
    features.add('green');
  // Elevation constrains local finds. Both sides of a cliff can reach a
  // narrow path, but only the upper side has a lookout over the drop.
  if (cell.elevation <= 1) features.add('lowland');
  if (cell.elevation >= 2) features.add('upland');
  if (cell.elevation === 4 && context.terrain === 'mountains') features.add('summit');
  if (context.hasCliff) {
    features.add('cliff');
    if (local.some((row) => cell.elevation - row.elevation >= 2)) features.add('cliffRim');
    if (local.some((row) => row.elevation - cell.elevation >= 2)) features.add('cliffFoot');
  }
  if (
    context.hasCliff ||
    context.terrain === 'mountains' ||
    local.some((row) => row.elevation !== cell.elevation)
  )
    features.add('relief');
  if (context.waterKinds.length) features.add('water');
  if (context.waterKinds.includes('ocean')) features.add('sea');
  if (!cell.crossing && cell.water === 'river') features.add('uncrossed');
  if (cell.hasIsland && cell.water === 'river') features.add('riverIsland');
  if (cell.islandId || cell.hasIsland) features.add('island');
  if (
    context.waterKinds.includes('lake') &&
    world.cells.some(
      (row) =>
        (row.islandId || (row.hasIsland && row.water === 'lake')) &&
        distance(cell, row) <= 2 &&
        local.some((water) => water.water === 'lake' && distance(row, water) <= 1),
    )
  )
    features.add('lakeIsland');
  // A tributary can tumble down a high bank into a level river. On a
  // gentler bank the river itself must drop along its course.
  if (
    local.some(
      (river) =>
        river.water === 'river' &&
        world.cells.some(
          (next) =>
            distance(next, river) === 1 &&
            ((!next.water && next.elevation - river.elevation >= 2) ||
              (next.water &&
                ((river.downstream === next.key && river.elevation > next.elevation) ||
                  (river.upstream?.includes(next.key) && next.elevation > river.elevation)))),
        ),
    )
  )
    features.add('falls');
  if (context.terrain === 'farmlands' && (cell.cropStyle === 'vineyard' || isVineyard(cell)))
    features.add('vineyard');

  const owner = visibleNestOwner(context, history);
  const traits = owner && monsterTags(owner);
  if (!traits || traits.has('carnivore') || traits.has('scavenger')) features.add('meat');
  if (!owner || owner.numberId !== 'single') features.add('social');
  return features;
}

export function visibleNestOwner(context, history) {
  // Never identify a nest's owner from a sign or an unrelated nearby animal.
  return history.findLast(
    (row) =>
      row.key === context.key &&
      row.mode !== 'sign' &&
      row.type === 'monster' &&
      row.site === 'nest' &&
      ['nest/nest-lining', 'nest/nest-feed', 'nest/nest-eggs', 'nest/foster-eggs'].includes(
        row.activityId,
      ),
  );
}

export function locationRules(world, context, profile, history = []) {
  if (!context.dryGround) return { chance: 0, choices: [] };
  const features = geography(world, context, history);
  const primary = new Set(context.sites);
  if (context.settlementType) primary.add(context.settlementType);
  const urban = ['city', 'town'].includes(context.settlementType);
  const terrain = new Set(urban ? [] : [context.terrain]);
  if (!urban && features.has('vineyard')) terrain.add('vineyard');
  if (context.waterDistance.lake <= 1) terrain.add('lake');
  if (context.waterDistance.river <= 1) terrain.add('river');
  if (context.waterDistance.sea <= 1) terrain.add('sea');
  if (context.roadDistance === 0 && !primary.size) terrain.add('road');
  if (context.settlementType && features.has('water')) primary.add('waterfront');
  let percent = Math.max(0, ...[...terrain].map((source) => rates[source] ?? 0));
  if (terrain.has('road') && !primary.size && !features.has('water'))
    percent = Math.max(rates.road, percent - 2);
  if (context.sites.length || context.pois.some((kind) => kind !== 'crossing'))
    percent = Math.max(percent, 25);
  percent = Math.max(percent, rates[context.settlementType] ?? 0);
  // The last fifth of wilderness closes the gap to 20%. Stronger settings
  // such as lake shores and landmarks keep their full chance.
  percent += Math.max(0, 20 - percent) * Math.max(0, (context.wilderness - 0.8) / 0.2);

  const active = new Set(profile.themes.map((theme) => theme.name));
  if (profile.words?.includes('crimson')) active.add('crimson');
  const favoured = themes.filter((row) => matches(row.keys, active));
  const recent = new Map();
  const recentDetails = new Set();
  for (const row of history) {
    if (row.type !== 'location') continue;
    const steps = distance(row, context);
    if (steps <= 2) {
      recent.set(row.placeId, Math.min(steps, recent.get(row.placeId) ?? Infinity));
      for (const detail of row.descriptors ?? []) recentDetails.add(detail);
    }
  }
  const choices = [];
  for (const source of new Set([...primary, ...terrain])) {
    for (const place of sources.get(source) ?? []) {
      if (place.requires && !features.has(place.requires)) continue;
      if (
        urban &&
        !primary.has(source) &&
        !place.tags.some((tag) => ['bank', 'dock', 'beach', 'wreck', 'path'].includes(tag))
      )
        continue;
      if (place.theme && !matches(place.theme, active)) continue;
      const steps = recent.get(place.id);
      if (steps === 0) continue;
      const tags = new Set([...place.tags, source]);
      const affinity = favoured.some((row) => matches(row.affinity, tags));
      const weight =
        (place.theme ? 7 : affinity ? 3 : 1) * (steps === 1 ? 0.15 : steps === 2 ? 0.45 : 1);
      choices.push({ source, place, primary: primary.has(source), weight });
    }
  }
  return { chance: choices.length ? percent / 100 : 0, choices, features, active, recentDetails };
}

const classes = {
  building: 'house hall inn workshop bath prison temple mill stable',
  structure: 'store dock platform shelter gate oven well',
  area: 'clearing field meadow garden grove hill hollow beach bank valley camp yard square market path orchard island isle arena',
  public: 'market hall inn square bath arena fair',
  room: 'hall cellar',
};
function placeTags(place, source) {
  const tags = new Set(place.tags);
  for (const [tag, kinds] of Object.entries(classes)) if (matches(kinds, tags)) tags.add(tag);
  if (
    ['dungeon', 'cave'].includes(source) ||
    matches('tunnel cellar shaft cavern', tags) ||
    (source === 'mine' && tags.has('pool'))
  )
    tags.add('underground');
  if (!matches('room underground', tags)) tags.add('surface');
  if (matches('submerged sealed ruin unfinished', tags)) tags.add('damaged');
  if (
    matches('room tunnel cellar', tags) &&
    ['stronghold', 'abbey', 'ruins', 'dungeon', 'watchtower', 'city', 'town'].includes(source)
  )
    tags.add('masonry');
  if (place.noun.startsWith('ancient')) tags.add('ancient');
  if (place.noun.startsWith('working')) tags.add('working');
  return tags;
}
function detailsFor(place, tags, rules, occupied, random) {
  if (tags.has('complete')) return [];
  if (random() >= 0.75) return [];
  const context = new Set([...tags, ...rules.features]);
  if (occupied && !matches('submerged sealed empty ruin unfinished', tags)) context.add('occupied');
  const choices = descriptors.filter(
    (row) =>
      !(
        tags.has('damaged') &&
        /well maintained|recently repaired|welcoming|newly occupied|renovation|visitors|celebration|heavily guarded/.test(
          row.text,
        )
      ) &&
      !(
        tags.has('sealed') && /hurried|habitation|inside|collapsed|painted|neglected/.test(row.text)
      ) &&
      !(
        tags.has('submerged') &&
        /insects|fire|ashes|faded|soot|woodsmoke|hot|cold|mist|moss|ribbons|religious/.test(
          row.text,
        )
      ) &&
      !(tags.has('intact') && /well preserved|well maintained|untouched/.test(row.text)) &&
      !(tags.has('quiet') && /quiet|silent|peaceful/.test(row.text)) &&
      (!row.any || matches(row.any, tags)) &&
      (!row.needs || row.needs.split(' ').every((tag) => context.has(tag))) &&
      (!row.exclude || !matches(row.exclude, tags)) &&
      (!row.theme || matches(row.theme, rules.active)) &&
      !place.noun.includes(row.text) &&
      !(row.position === 'prefix' && place.noun.startsWith('small ')) &&
      !(
        row.position === 'prefix' &&
        /^(abandoned|overgrown|hidden|deserted|secluded|flooded|sealed|collapsed|ruined|sheltered|drowned|burnt|ancient|half-sunken|submerged|perfectly|broken|secret|intact) /.test(
          place.noun,
        )
      ),
  );
  const score = (row) => (row.theme ? 9 : 1) * (rules.recentDetails.has(row.text) ? 0.12 : 1);
  const rare = choices.filter((row) => row.position === 'rare');
  if (place.tier !== 'exceptional' && rare.length && random() < 0.05)
    return [monsterPick(rare, score, random)];
  const ordinary = choices.filter((row) => row.position !== 'rare');
  if (!ordinary.length) return [];

  const first = monsterPick(ordinary, score, random);
  if (first.position === 'prefix' && random() < 0.15) {
    // Add a physical detail only. Never combine different occupancy or mood rolls.
    const extra = ordinary.filter(
      (row) =>
        row.position === 'suffix' &&
        /^(bearing|decorated with|covered in|shaded by|overlooking|built of|surrounded by|perched on)/.test(
          row.text,
        ),
    );
    if (extra.length) return [first, monsterPick(extra, score, random)];
  }
  return [first];
}
function anchor(source, tags) {
  if (tags.has('self')) return '';
  if (['altar', 'standing stone', 'portal', 'ferry', 'nest', 'bridge'].includes(source))
    return ' near the ' + source;
  if (
    [
      'lighthouse',
      'watchtower',
      'encampment',
      'abbey',
      'stronghold',
      'battlefield',
      'mine',
      'cave',
      'dungeon',
      'ruins',
    ].includes(source)
  ) {
    const preposition =
      source === 'battlefield'
        ? 'on'
        : source === 'ruins'
          ? 'among'
          : matches('room underground hall', tags) || source === 'encampment'
            ? 'in'
            : 'at';
    return ' ' + preposition + ' the ' + source;
  }
  return '';
}

export function drawLocation(
  rules,
  context,
  budget,
  occupied,
  random,
  nextId,
  preferSetting,
  tier = discoveryTier('location', random, locationTiers(rules)),
) {
  const { choices } = rules;
  const available = choices.filter((row) => row.place.tier === tier);
  const local = available.filter((row) => row.primary);
  const surroundings = available.filter((row) => !row.primary);
  const pool = local.length && (!surroundings.length || random() < 0.8) ? local : surroundings;
  const pick = (rows) => monsterPick(rows, (row) => row.weight, random);
  const first = pick(pool);
  let description = describeLocation(first, rules, occupied, random);
  // When the scene also has an item, try up to three other settings from
  // this exact source and tier. Keep the original if none fit. Only the
  // accepted location gets a discovery ID.
  if (preferSetting && !preferSetting(description)) {
    const alternatives = pool.filter((row) => row.source === first.source && row !== first);
    for (let i = 0; i < 3 && alternatives.length; i++) {
      const other = pick(alternatives);
      alternatives.splice(alternatives.indexOf(other), 1);
      const candidate = describeLocation(other, rules, occupied, random);
      if (preferSetting(candidate)) {
        description = candidate;
        break;
      }
    }
  }
  const id = nextId();
  return {
    id,
    entityId: id,
    type: 'location',
    key: context.key,
    q: context.q,
    r: context.r,
    ...description,
    weight: 0,
    countsTowardWeight: false,
    budgetBefore: { ...budget },
  };
}

function describeLocation({ place, source }, rules, occupied, random) {
  const tags = placeTags(place, source);
  const details = detailsFor(place, tags, rules, occupied, random);
  const prefix = details.find((row) => row.position === 'prefix')?.text;
  const ending = details.find((row) => row.position !== 'prefix')?.text;
  const phrase = (prefix ? prefix + ' ' : '') + place.noun;
  const article = tags.has('plural') ? '' : indefiniteArticle(phrase) + ' ';
  const where = anchor(source, tags).trim();
  const description = (where ? where + ', ' : '') + article + phrase + (ending ? ' ' + ending : '');
  return {
    placeId: place.id,
    placeName: place.name,
    locationTier: place.tier,
    source,
    placeTags: [...tags],
    descriptors: details.map((row) => row.text),
    exceptionalDescriptor: details.some((row) => row.position === 'rare'),
    themed: !!place.theme || details.some((row) => row.theme),
    sentence: description[0].toUpperCase() + description.slice(1) + '.',
  };
}
