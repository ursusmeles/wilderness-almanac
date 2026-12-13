import { discoveryTier } from './exploration-tiers.js';
import data from '../data/item-rules.js';
import { freezeExplorationData } from './exploration-common.js';
import { distance } from './hex.js';
import { visibleNestOwner } from './location-exploration.js';
import { monsterPick, monsterTags } from './monster-exploration.js';
import { describeItem } from './item-descriptions.js';
import { itemPlacement, itemSetting } from './item-settings.js';
import { linkedItem } from './item-links.js';

const { items, oddities, affinities } = freezeExplorationData(data);
const catalogue = new Map();
for (const item of [...items, ...oddities])
  for (const source of item.sources) {
    if (!catalogue.has(source)) catalogue.set(source, []);
    catalogue.get(source).push(item);
  }

export const itemChance = (context) => (context.dryGround ? 0.18 : 0);

function sources(context, features) {
  const local = [...context.sites];
  if (context.settlementType) {
    local.push(context.settlementType);
    if (features.has('water')) local.push('waterfront');
  }
  const terrain = new Set([context.terrain]);
  for (const shore of ['river', 'lake', 'sea'])
    if (context.waterDistance[shore] <= 1) terrain.add(shore);
  if (features.has('vineyard')) terrain.add('vineyard');
  if (context.wilderness === 1) terrain.add('wilderness');
  if (!local.length && context.roadDistance === 0) terrain.add('road');
  return { local, terrain: [...terrain] };
}

function nestFits(item, owner) {
  if (!owner) return true;
  const traits = monsterTags(owner);
  if (item.tags.includes('prey')) return traits.has('carnivore') || traits.has('scavenger');
  if (item.tags.includes('eggs')) return traits.has('egg-layer');
  if (item.tags.includes('claw')) return owner.adjectiveIds.includes('iron-clawed');
  if (item.tags.includes('plumage')) return false;
  return ['scaled', 'furred'].every((tag) => !item.tags.includes(tag) || traits.has(tag));
}

// Select the source before its contents, so long common terrain lists never
// overwhelm a small landmark. Reuse an ordinary item only once the local
// tier runs dry. Unique curiosities stay unique across the entire campaign.
export function itemPool(source, tier, context, history, profile) {
  const active = new Set(profile.themes.map((theme) => theme.name));
  const owner = source === 'nest' ? visibleNestOwner(context, history) : null;
  const rows = catalogue
    .get(source)
    .filter(
      (item) =>
        item.tier === tier &&
        (!item.theme || active.has(item.theme)) &&
        nestFits(item, owner) &&
        !(item.effect && history.some((row) => row.itemName === item.noun)),
    );
  const nearby = history.filter((row) => row.type === 'item' && distance(row, context) <= 2);
  const local = new Set(nearby.filter((row) => row.key === context.key).map((row) => row.itemName));
  const unique = rows.filter((item) => item.effect);
  const regular = rows.filter((item) => !item.effect);
  const fresh = regular.filter((item) => !local.has(item.noun));
  const choices = (fresh.length ? fresh : regular).map((item) => {
    const affinity = profile.themes.some((theme) =>
      affinities[theme.name].split(' ').some((tag) => item.tags.includes(tag)),
    );
    const repeat = nearby.some((row) => row.itemName === item.noun);
    return { item, weight: (item.theme ? 7 : affinity ? 3 : 1) * (repeat ? 0.15 : 1) };
  });
  return { choices, unique };
}

function selectSource(context, features, history, newPlace, random) {
  const place = history.findLast(
    (row) => row.type === 'location' && row.key === context.key && itemSetting(row),
  );
  if (place && random() < (place.id === newPlace ? 0.85 : 0.5))
    return { source: itemSetting(place), place };
  const { local, terrain } = sources(context, features);
  const pool =
    local.length && (['city', 'town'].includes(context.settlementType) || random() < 0.8)
      ? local
      : terrain;
  return {
    source: monsterPick(
      pool,
      (key) => (['road', 'vineyard'].includes(key) ? 2 : key === 'waterfront' ? 0.4 : 1),
      random,
    ),
  };
}

export function drawItem(
  context,
  features,
  profile,
  history,
  newPlace,
  random,
  itemTier = discoveryTier('item', random),
) {
  const { source, place } = selectSource(context, features, history, newPlace, random);
  const link = linkedItem(context, history, source, itemTier, random);
  let item = link?.item;
  if (!item) {
    const { choices, unique } = itemPool(source, itemTier, context, history, profile);
    item =
      unique.length && random() < 0.25
        ? monsterPick(unique, () => 1, random)
        : monsterPick(choices, (row) => row.weight, random).item;
  }
  const used = new Set(
    history
      .filter((row) => row.type === 'item' && distance(row, context) <= 2)
      .flatMap((row) => [...(row.prefixes ?? []), ...(row.suffixes ?? [])]),
  );
  // The clue already supplies the identifying detail on a linked find.
  const description = describeItem(item, profile, used, random, !!link);
  const placement = itemPlacement(source, place, item, random);
  const body = item.effect
    ? description.description.replace(/^The /, 'the ')
    : description.description;
  const extra = link?.text ?? item.effect;
  return {
    ...description,
    source,
    itemTier,
    itemName: item.noun,
    itemTags: [...item.tags],
    itemTheme: item.theme,
    settingId: place?.id,
    placement,
    relatedDiscoveryId: link?.target.id,
    relatedKey: link?.target.key,
    sentence: placement + ' ' + body + '.' + (extra ? ' ' + extra : ''),
  };
}
