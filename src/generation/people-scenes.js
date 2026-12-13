import { discoveryTier } from './exploration-tiers.js';
import data from '../data/people-rules.js';
import { animalTerrain } from './animal-context.js';
import { freezeExplorationData, indefiniteArticle } from './exploration-common.js';
import { isVineyard } from './farmland-patches.js';
import { distance } from './hex.js';
import { monsterPick, monsterSite } from './monster-exploration.js';
import { peopleSetting } from './location-settings.js';
import { linkedPeopleAction } from './people-links.js';

const { roster, themes, trades, activities, descriptors } = freezeExplorationData(data);
const sites = new Set(roster.flatMap((role) => role.places));
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/^(a|an|the) /, '')
    .replace(/[^a-z0-9]+/g, '-');
const matches = (list, tags) => !list || list.split(' ').some((tag) => tags.has(tag));
const allowed = (row, tags) => !row.exclude || !matches(row.exclude, tags);

export function createPeopleProfile(name) {
  const words = new Set(
    String(name)
      .toLowerCase()
      .split(/[^a-z]+/),
  );
  const active = themes.filter((theme) => theme.words.some((word) => words.has(word)));
  return Object.freeze({
    words: Object.freeze([...words]),
    themes: Object.freeze(active),
    roles: Object.freeze([...roster, ...active.flatMap((theme) => theme.roles)]),
  });
}

function origins(cell) {
  const kinds = (cell.pointsOfInterest ?? []).map(
    (poi) => monsterSite(poi) ?? (poi.kind === 'mystic' ? 'mystic' : null),
  );
  if (cell.crossing?.kind === 'ferry') kinds.push('ferry');
  if (animalTerrain(cell) === 'farmlands') kinds.push('farmlands');
  kinds.push(cell.pointOfLight?.type);
  return kinds
    .map((site) => (site === 'standing stone' ? 'stones' : site))
    .filter((site) => sites.has(site) || site === 'mystic');
}

// A nearby abbey supplies itinerant monks, never an abbey garden. Keep the
// source of a role separate from the features used by actions and clothing.
export function peopleSceneContext(world, context) {
  const cell = world.cells.find((row) => row.key === context.key);
  const local = new Set(origins(cell));
  const nearby = new Set();
  if (!local.size) {
    for (const other of world.cells) {
      if (distance(cell, other) !== 1 || animalTerrain(other) === 'openwater') continue;
      for (const site of origins(other)) nearby.add(site);
    }
  }
  if (context.roadDistance === 0 && !context.pois.length && !context.settlementType)
    local.add('road');
  const features = new Set(local);
  if (context.roadDistance === 0) {
    features.add('road');
    if (cell.road.exits.toString(2).replaceAll('0', '').length >= 3) features.add('crossroads');
  }
  if (context.settlementType) features.add('settled');
  else if (
    !['abbey', 'mine', 'stronghold', 'lighthouse', 'watchtower', 'ferry'].some((site) =>
      features.has(site),
    )
  )
    features.add('outside');
  if (context.sites.length) features.add('landmark');
  if (features.has('encampment')) features.add('camp');
  if (context.woodland) features.add('woodland');
  if (context.waterKinds.length) features.add('water');
  if (context.waterKinds.some((kind) => ['lake', 'river'].includes(kind))) features.add('fresh');
  if (features.has('farmlands')) {
    const vineyard = cell.cropStyle === 'vineyard' || isVineyard(cell);
    features.add(vineyard ? 'vineyard' : 'grain');
  }
  if (['rain', 'snow', 'storm', 'fog'].includes(cell.weather ?? world.weather))
    features.add('badWeather');
  return { local, nearby, features, key: context.key, q: context.q, r: context.r };
}

// Prefer unused choices. In a settlement with unlimited revisits, recycle
// the least recently seen choice only when the entire eligible tier ran out.
function fresh(rows, history, field, id) {
  const recent = new Map(history.map((row, i) => [row[field], i + 1]));
  const age = (row) => recent.get(id(row)) ?? 0;
  const oldest = Math.min(...rows.map(age));
  return rows.filter((row) => age(row) === oldest);
}

// A custom mystic site without a variant can draw only visitors and goods
// shared by all three variants. It never grants any of their local actions.
function serves(places, site) {
  return site === 'mystic'
    ? ['altar', 'portal', 'stones'].every((key) => places.includes(key))
    : places.includes(site);
}

function chooseRole(profile, scene, tier, history, random) {
  const choices = [];
  for (const role of profile.roles) {
    if (role.tier !== tier || (role.requires && !scene.features.has(role.requires))) continue;
    const personId = slug(role.subject);
    if (role.theme && tier === 'exceptional' && history.some((row) => row.personId === personId))
      continue;
    const from = (sources) => [...sources].find((site) => serves(role.places, site));
    const local = from(scene.local);
    const origin = local || (role.tags.includes('mobile') && from(scene.nearby));
    if (!local && role.tags.includes('sea') && !scene.features.has('water')) continue;
    if (!origin) continue;
    const affinity = profile.themes.some((theme) =>
      role.tags.some((tag) => theme.affinity.includes(tag)),
    );
    const repeated = history.some((row) => row.personId === personId && distance(row, scene) <= 2);
    const locationWeight = !local
      ? 0.5
      : local === 'road' && scene.local.has('farmlands')
        ? 0.3
        : 1;
    const weight = (role.theme ? 8 : affinity ? 3 : 1) * locationWeight * (repeated ? 0.15 : 1);
    choices.push({ role, personId, origin, weight });
  }
  const localHistory = history.filter((row) => row.key === scene.key);
  return monsterPick(
    fresh(choices, localHistory, 'personId', (row) => row.personId),
    (row) => row.weight,
    random,
  );
}

function chooseGoods(profile, role, origin, local, random) {
  const goods = trades.filter((row) => role.tags.includes(row.role) && serves(row.places, origin));
  if (!goods.length || (role.tags.includes('herbalist') && random() < 0.5)) return;
  return monsterPick(
    fresh(goods, local, 'tradeId', (row) => row.key),
    (row) => (profile.themes.some((theme) => theme.goods.includes(row.key)) ? 6 : 1),
    random,
  );
}

function actionTier(tier, random) {
  // Divide exceptional roles 2:1 between ordinary and distinctive actions.
  // Reserve the entire 5% exceptional action share for the other 90%.
  const roll = random();
  if (tier === 'exceptional') return roll < 2 / 3 ? 'mundane' : 'distinctive';
  if (roll < (0.65 - (0.1 * 2) / 3) / 0.9) return 'mundane';
  return roll < 1 - 0.05 / 0.9 ? 'distinctive' : 'exceptional';
}

function chooseAction(tags, features, tier, local, near, random) {
  const actions = activities.filter((row) => {
    if (
      row.tier !== tier ||
      !matches(row.roles, tags) ||
      !matches(row.places, features) ||
      !allowed(row, tags)
    )
      return false;
    if (tags.has('captive')) return row.roles === 'captive';
    if (tags.has('mourning')) return ['mourning', 'procession'].includes(row.roles);
    return true;
  });
  return monsterPick(
    fresh(actions, local, 'activityId', (row) => slug(row.text)),
    (row) => {
      const repeated = near.some((other) => other.activityId === slug(row.text));
      return (row.roles ? 6 : 1) * (row.places ? 3 : 1) * (repeated ? 0.2 : 1);
    },
    random,
  );
}

function themeDetails(profile, tags, group) {
  if (tags.has('captive') || tags.has('child')) return [];
  const official = matches(
    'noble royal soldier guard official diplomat court knight messenger guild',
    tags,
  );
  const themed = [];
  for (const theme of profile.themes) {
    if (matches('outlaw deserter smuggler', tags)) {
      themed.push({ theme: theme.name, text: 'with ' + theme.emblem + ' scratched off a badge' });
      continue;
    }
    if (!group && (official || !['kingdom', 'dominion', 'realm', 'frontier'].includes(theme.name)))
      themed.push({ theme: theme.name, text: theme.mark });
    const text = group
      ? (official ? 'under a banner bearing ' : 'wearing pins shaped like ') + theme.emblem
      : 'with ' + theme.emblem + ' stitched on a sleeve';
    themed.push({ theme: theme.name, text });
  }
  return themed;
}

function chooseDetails(profile, subject, tags, features, action, tier, near, random) {
  if (random() >= 0.65) return [];
  const group = tags.has('group');
  const used = new Set(near.flatMap((row) => row.descriptors ?? []));
  // These cues apply to both catalogue actions and reactions to discoveries.
  const cues = new Set(tags);
  if (/sleeping/.test(action.text)) cues.add('asleep');
  if (/in silence|silent/.test(action.text)) cues.add('still');
  if (/resting|waiting|break/.test(action.text)) cues.add('idle');
  if (
    /singing|talking|asking|speaking|shouting|arguing|bargaining|telling|questioning|claiming|praying/.test(
      action.text,
    )
  )
    cues.add('speaking');
  if (/hiding|mourning|fleeing|injured|missing/.test(action.text)) cues.add('distress');
  const details = descriptors.filter((row) => {
    if (row.position === 'prefix' && (group || !/^An? /.test(subject))) return false;
    if (row.position === 'group' && !group) return false;
    if (row.position === 'rare' && (tier === 'exceptional' || action.tier === 'exceptional'))
      return false;
    if (!matches(row.any, cues) || !allowed(row, cues) || !matches(row.place, features))
      return false;
    return !subject.toLowerCase().includes(row.text);
  });
  const themed = themeDetails(profile, tags, group);
  const unused = themed.filter((row) => !used.has(row.text));
  const pool = unused.length && random() < 0.5 ? unused : details;
  const first = monsterPick(
    pool,
    (row) => (row.position === 'rare' ? 0.12 : 1) * (used.has(row.text) ? 0.1 : 1),
    random,
  );
  if (!group && random() < 0.15) {
    const seconds = details.filter((row) =>
      first.position === 'prefix'
        ? row.position === 'suffix' && /^(wearing|with|in a |carrying)/.test(row.text)
        : row.position === 'prefix' &&
          /^(tall|short|thin|stout|pale|freckled|broad-shouldered)$/.test(row.text),
    );
    if (seconds.length) return [first, monsterPick(seconds, () => 1, random)];
  }
  return [first];
}

function describe(subject, details) {
  for (const { position, text } of details) {
    if (position === 'prefix')
      subject = subject.replace(
        /^An? /,
        (indefiniteArticle(text) === 'an' ? 'An ' : 'A ') + text + ' ',
      );
    else if (
      /^(with |in |wearing |under |bearing |accompanied |carrying |followed |all wearing )/.test(
        text,
      )
    )
      subject += ' ' + text;
    else subject += ', ' + text + ',';
  }
  return subject;
}

// Resolve a reserved slot only after all visible creatures in this batch
// are known. Nothing below participates in rolling the number of people.
export function drawPeopleScene(
  profile,
  scene,
  history,
  relatedId,
  random,
  tier = discoveryTier('people', random),
) {
  const near = history.filter((row) => distance(scene, row) <= 2);
  const local = near.filter((row) => row.key === scene.key);
  const { role, origin, personId } = chooseRole(profile, scene, tier, history, random);
  const goods = chooseGoods(profile, role, origin, local, random);
  const subject = goods?.subject ?? role.subject;
  const tags = new Set(role.tags);
  if (!tags.has('group')) tags.add('solo');
  if (goods?.tag) tags.add(goods.tag);
  if (goods && !(goods.role === 'herbalist' && goods.key === 'mushroom')) tags.add('trader');
  const level = actionTier(tier, random);
  const action =
    linkedPeopleAction(tags, level, relatedId, local, random) ??
    peopleSetting(tags, level, local, scene.newPlaces ?? new Set(), random) ??
    chooseAction(tags, scene.features, level, local, near, random);
  const features = new Set(scene.features);
  if (
    action.relatedDiscoveryId &&
    local.some(
      (row) =>
        row.id === action.relatedDiscoveryId &&
        row.mode !== 'sign' &&
        row.type === 'monster' &&
        ['swarm', 'horde'].includes(row.numberId),
    )
  )
    features.add('danger');
  const details = chooseDetails(profile, subject, tags, features, action, tier, near, random);
  return {
    personId,
    personTier: tier,
    personTags: [...tags],
    originSite: origin,
    subject,
    tradeId: goods?.key,
    theme: role.theme,
    descriptorTheme: details.find((row) => row.theme)?.theme,
    descriptors: details.map((row) => row.text),
    activityId: slug(action.text),
    activityTier: action.tier,
    settingId: action.settingId,
    activity: action.text,
    relatedDiscoveryId: action.relatedDiscoveryId,
    sentence:
      describe(subject, details) + (tags.has('plural') ? ' are ' : ' is ') + action.text + '.',
  };
}
