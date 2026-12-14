import snapshot from '../data/monster-rules.json' with { type: 'json' };
import { monsterSiteActivities } from '../data/monster-site-activities.js';
import { animalContext, animalWeightBudget } from './animal-context.js';
import { animalNameThemes } from './animal-exploration.js';
import { distance } from './hex.js';
import { canonicalExplorationActivity, nearbyActivityFactors } from './exploration-activities.js';
import { freezeExplorationData, freshDiscoveryId } from './exploration-common.js';

export const MONSTER_RULES = freezeExplorationData({
  ...freezeExplorationData(snapshot),
  activities: [...snapshot.activities, ...monsterSiteActivities],
});
const activitiesBySite = new Map();
for (const row of monsterSiteActivities) {
  if (!activitiesBySite.has(row.site)) activitiesBySite.set(row.site, []);
  activitiesBySite.get(row.site).push(row);
}
const settings = snapshot.settings;
const adjectives = new Map(snapshot.adjectives.map((row) => [row.id, row]));
const names = new Map(snapshot.names.map((row) => [row.id, row]));
const numbers = new Map(snapshot.numbers.map((row) => [row.id, row]));
// Geography is checked later for each hex. Prepare the anatomy checks once
// instead of cloning an activity for every pair and group size.
const anatomyRules = snapshot.activities.map((row) => ({
  ...row,
  required: row.required.filter((tag) => !['road', 'inhabited', 'cliff'].includes(tag)),
}));
const formsByPair = new Map();
const campaignContexts = new WeakMap();
// A single terrain/site combination can have thousands of compatible forms.
// Bound the derived cache even on long journeys over the full campaign map.
const contextCacheLimit = 12;
const pools = Object.keys(settings.quotas);
const permits = (allowed, id) => !allowed || allowed.includes(id);
function fits(row, tags) {
  if (row.required) for (const tag of row.required) if (!tags.has(tag)) return false;
  if (row.forbidden) for (const tag of row.forbidden) if (tags.has(tag)) return false;
  if (!row.any?.length) return true;
  for (const tag of row.any) if (tags.has(tag)) return true;
  return false;
}
const pairKey = (ids) => [...ids].sort().join('|');

export function monsterPick(rows, score, random) {
  if (!rows.length) throw new RangeError('No compatible monster choices.');
  const weights = rows.map(score);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!(total > 0) || weights.some((weight) => !Number.isFinite(weight) || weight < 0))
    throw new RangeError('Invalid monster probabilities.');
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw new RangeError('Random must return a value in [0, 1).');
  let roll = value * total;
  return rows.find((_, i) => (roll -= weights[i]) < 0) ?? rows.at(-1);
}

function sample(rows, count, score, random) {
  const available = [...rows],
    result = [];
  while (result.length < count && available.length) {
    const row = monsterPick(available, score, random);
    result.push(row);
    available.splice(available.indexOf(row), 1);
  }
  return result;
}

export function monsterNameThemes(name) {
  const words = new Set(
    String(name)
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(Boolean),
  );
  const themes = { ...animalNameThemes(name) };
  for (const [key, vocabulary] of Object.entries({
    fey: ['fey', 'faerie', 'fairy', 'enchanted', 'moon', 'moonwood', 'thorn', 'dancing'],
    fungal: [
      'fungal',
      'fungi',
      'mycelium',
      'mycelial',
      'mushroom',
      'spore',
      'spores',
      'mould',
      'mold',
    ],
    undead: ['grave', 'graves', 'crypt', 'dead', 'death', 'tomb', 'haunted', 'bone'],
    'animal likeness': ['beast', 'beasts', 'wolf', 'wolves', 'goat', 'stag', 'serpent'],
    classical: ['eldritch', 'dread', 'baleful', 'forsaken', 'forgotten'],
    elemental: [
      'wind',
      'storm',
      'gale',
      'tide',
      'salt',
      'clay',
      'ash',
      'ember',
      'furnace',
      'alchemy',
      'alchemical',
      'elemental',
      'air',
      'water',
      'earth',
      'fire',
    ],
  }))
    themes[key] = Math.min(2, vocabulary.filter((word) => words.has(word)).length);
  return themes;
}

function themeScore(row, theme) {
  const tags = new Set(row.grants),
    prefs = new Set(row.preferences);
  const affinity = {
    wet: prefs.has('wetlands') || prefs.has('water'),
    sea: prefs.has('water'),
    forest: prefs.has('lightforest') || prefs.has('denseforest'),
    mountain: prefs.has('mountains'),
    cold: prefs.has('cold'),
    warm: tags.has('firebreather') || row.id === 'smoke-wreathed',
    settled: prefs.has('POL') || prefs.has('roads') || prefs.has('farmlands'),
    strange: prefs.has('strange'),
  };
  return Math.min(
    3.5,
    1 +
      Object.entries(affinity).reduce(
        (sum, [key, match]) => sum + (match ? 0.65 * (theme[key] ?? 0) : 0),
        0,
      ),
  );
}

export function createMonsterCampaign(name, { random = Math.random, theme = 'auto' } = {}) {
  name = String(name).trim();
  if (!name || name.length > 128) throw new RangeError('Use a map name of 1–128 characters.');
  if (theme !== 'auto' && !settings.campaignThemes.includes(theme))
    throw new RangeError('Choose a supported monster theme.');
  const themes = monsterNameThemes(name),
    selected = [];
  if (theme === 'auto') {
    const matches = settings.campaignThemes.filter((id) => themes[id] > 0);
    theme = monsterPick(
      matches.length ? matches : settings.campaignThemes,
      (id) => (matches.length ? themes[id] : 1),
      random,
    );
  }
  const score = (row) =>
    row.chance *
    themeScore(row, themes) *
    (theme !== 'none' && row.theme === theme ? settings.themeMultiplier : 1);
  for (const pool of pools) {
    const candidates = snapshot.adjectives.filter((row) => row.pool === pool);
    // Preserve a small-creature option, so the campaign can generate swarms.
    const mandatory = pool === 'original' ? [adjectives.get('diminutive')] : [];
    if (pool === 'original') {
      // Site preferences and elemental terrain affinities must have vocabulary
      // to work with, even when a small thematic family misses the random draw.
      for (const tags of [
        ['fey'],
        ['fungal'],
        ['undead'],
        ...Object.keys(settings.elementAffinities).map((element) => [`element-${element}`]),
      ]) {
        if (mandatory.some((row) => row.grants.some((tag) => tags.includes(tag)))) continue;
        mandatory.push(
          ...sample(
            candidates.filter(
              (row) => !mandatory.includes(row) && row.grants.some((tag) => tags.includes(tag)),
            ),
            1,
            score,
            random,
          ),
        );
      }
    }
    const chosen = [
      ...mandatory,
      ...sample(
        candidates.filter((row) => !mandatory.includes(row)),
        settings.quotas[pool] - mandatory.length,
        score,
        random,
      ),
    ];
    selected.push(...chosen);
  }
  return freezeExplorationData({
    version: snapshot.version,
    name,
    themes,
    theme,
    pool: selected.map((row) => ({
      id: row.id,
      chance: score(row),
    })),
  });
}

function validateCampaign(campaign) {
  if (
    campaign?.version !== snapshot.version ||
    !Array.isArray(campaign.pool) ||
    !campaign.pool.length
  )
    throw new TypeError('Unsupported monster campaign.');
  const seen = new Set();
  for (const row of campaign.pool) {
    if (
      !adjectives.has(row.id) ||
      seen.has(row.id) ||
      !Number.isFinite(row.chance) ||
      row.chance <= 0
    )
      throw new TypeError('Invalid monster campaign vocabulary.');
    seen.add(row.id);
  }
}

// Only known variants get their own activities. Unknown lairs and mystic sites stay generic.
export function monsterSite({ kind, variant }) {
  if (kind === 'watchtower') return variant === 'lighthouse' ? variant : kind;
  if (kind === 'dungeon') return variant === 'mine' ? variant : kind;
  if (kind === 'lair') return ['nest', 'cave'].includes(variant) ? variant : null;
  if (kind === 'mystic')
    return ['standing stone', 'altar', 'portal'].includes(variant) ? variant : null;
  return activitiesBySite.has(kind) ? kind : null;
}

export function monsterContext(world, key) {
  const base = animalContext(world, key),
    cell = world.cells.find((entry) => entry.key === key);
  const pois = (cell.pointsOfInterest ?? []).map((poi) =>
    poi.kind === 'dungeon' && poi.variant === 'mine' ? 'mine' : poi.kind,
  );
  if (cell.crossing) pois.push('crossing');
  const sites = new Set((cell.pointsOfInterest ?? []).map(monsterSite).filter(Boolean));
  if (cell.crossing && ['bridge', 'ferry'].includes(cell.crossing.kind))
    sites.add(cell.crossing.kind);
  if (cell.water !== 'river') {
    sites.delete('bridge');
    sites.delete('ferry');
  }
  const hasCliff = world.cells.some(
    (other) =>
      distance(cell, other) === 1 && Math.abs((cell.elevation ?? 0) - (other.elevation ?? 0)) >= 2,
  );
  return {
    ...base,
    canRollMonsters: base.terrain !== 'openwater',
    pois,
    sites: [...sites].sort(),
    hasCliff,
    dangerousSite: pois.some((kind) =>
      ['ruins', 'mystic', 'battlefield', 'dungeon'].includes(kind),
    ),
    minorSite: pois.some((kind) =>
      ['mine', 'watchtower', 'tower', 'stronghold', 'abbey'].includes(kind),
    ),
    undeadSite: pois.some((kind) => ['abbey', 'battlefield'].includes(kind)),
    mysticSite: pois.includes('mystic'),
    transientOnly:
      !!base.settlementType ||
      base.terrain === 'farmlands' ||
      base.polDistance <= 1 ||
      base.roadDistance === 0,
    inhabited: !!base.settlementType || base.terrain === 'farmlands' || base.polDistance <= 1,
  };
}

const settlementChance = { village: 0.05, town: 0.03, city: 0.02 };

// One presence check per visit. Settlement rates already include occupation.
export function monsterProbability(context, budget, occupied = false) {
  if (!context.canRollMonsters) return { baseline: 0, chance: 0 };
  let baseline = settlementChance[context.settlementType];
  if (!context.settlementType) {
    baseline = 0.2 + 0.45 * context.wilderness;
    if (context.terrain === 'farmlands' || context.polDistance <= 1)
      baseline = Math.min(baseline, 0.18);
    if (context.roadDistance === 0) baseline = Math.min(baseline, 0.25);
    // The strongest landmark sets a floor even on a road. Crossings alone
    // do not make a river more dangerous.
    if (context.minorSite) baseline = Math.max(baseline, 0.4);
    if (context.dangerousSite) baseline = Math.max(baseline, 0.7);
    if (context.pois.includes('lair')) baseline = Math.max(baseline, 0.8);
  }
  const presence = occupied && !context.settlementType ? Math.min(0.08, baseline * 0.25) : baseline;
  const chance = presence / (1 + 0.25 * Math.sqrt(budget.used / budget.cap));
  return { baseline, chance };
}

export function monsterWeight(pair, number) {
  return Number(
    (
      (settings.baseWeight + pair.reduce((sum, row) => sum + row.weight, 0)) *
      settings.growth ** number.tier *
      number.massFactor
    ).toFixed(4),
  );
}

export function monsterWeightChance(weight, budget) {
  const ratio = weight / budget.cap,
    excess = Math.max(0, ratio - 1);
  return Math.max(
    1e-100,
    (1 / (1 + 6 * excess ** 2)) * Math.exp(-2 * ratio * Math.log1p(budget.used / budget.cap)),
  );
}

function tagsFor(pair, grouped = false) {
  const tags = new Set(['living', 'corporeal', 'vision', ...(grouped ? ['group'] : [])]);
  for (const row of pair) for (const tag of row.grants) tags.add(tag);
  for (const row of pair) for (const tag of row.removes) tags.delete(tag);
  return tags;
}

export function monsterTags(entry) {
  return tagsFor(
    entry.adjectiveIds.map((id) => adjectives.get(id)),
    entry.numberId !== 'single',
  );
}

const animalRoot = (row) =>
  row.id === 'serpentine'
    ? 'serpent'
    : row.pool === 'animal likeness'
      ? row.id.split('-')[0]
      : null;

export function compatibleMonsterTraits(a, b) {
  return (
    a.id !== b.id &&
    (a.slot === 'none' || a.slot !== b.slot) &&
    !(a.pool === 'supporting' && b.pool === 'supporting') &&
    !(a.element && b.element && a.element !== b.element) &&
    !(animalRoot(a) && animalRoot(a) === animalRoot(b))
  );
}

function anatomy(pair, grouped) {
  const tags = tagsFor(pair, grouped);
  return {
    tags,
    names: snapshot.names.filter(
      (name) => fits(name, tags) && pair.every((row) => permits(row.names, name.id)),
    ),
    activities: snapshot.activities.filter((_, index) => fits(anatomyRules[index], tags)),
  };
}

function pairTemplate(a, b) {
  const id = pairKey([a.id, b.id]);
  // Compatibility is symmetric. Anchor order and copied parent traits must
  // follow this caller, even if another campaign cached the reverse pair.
  const pair = Object.freeze([a, b]);
  if (formsByPair.has(id)) return { id, pair, forms: formsByPair.get(id) };
  const forms = [];
  if (compatibleMonsterTraits(a, b)) {
    // All group sizes share anatomy. Only the quantity restrictions differ.
    const single = anatomy(pair, false);
    const group = anatomy(pair, true);
    for (const number of snapshot.numbers) {
      const { tags, names, activities } = number.id === 'single' ? single : group;
      if (
        !pair.every((row) => fits(row, tags) && permits(row.numbers, number.id)) ||
        !fits(number, tags)
      )
        continue;
      const validNames = names.filter((name) => permits(number.names, name.id));
      const validActivities = activities.filter((row) => permits(row.numbers, number.id));
      if (validNames.length && validActivities.length)
        forms.push({
          number,
          names: Object.freeze(validNames),
          activities: validActivities,
          tags: Object.freeze([...tags]),
          weight: monsterWeight(pair, number),
        });
    }
  }
  formsByPair.set(id, forms);
  return { id, pair, forms };
}

export function eligibleMonsterActivities(form, context) {
  const tags = new Set(form.tags);
  if (context.roadDistance === 0) tags.add('road');
  if (context.inhabited) tags.add('inhabited');
  if (context.hasCliff) tags.add('cliff');
  const fresh =
    context.terrain === 'wetlands' ||
    context.waterKinds.some((kind) => ['river', 'lake'].includes(kind));
  const water = {
    fresh,
    sea: context.waterKinds.includes('ocean'),
    river: context.waterKinds.includes('river'),
    deep: context.waterKinds.length > 0,
    any: fresh || context.waterKinds.includes('ocean'),
  };
  const allowed = (row) =>
    fits(row, tags) &&
    (!context.transientOnly || row.mode !== 'resident') &&
    (!row.terrains.length || row.terrains.includes(context.terrain)) &&
    (!row.water || water[row.water]);
  const activities = form.activities.filter(allowed);
  // Add only this hex's rows after the global pair cache. Site actions
  // never accumulate on a reusable form or change the campaign trait pool.
  for (const site of context.sites)
    for (const row of activitiesBySite.get(site))
      if (permits(row.numbers, form.number.id) && allowed(row)) activities.push(row);
  return activities;
}

function contextualTemplate(template, context) {
  return {
    ...template,
    forms: template.forms
      .map((form) => ({
        ...form,
        activities: Object.freeze(eligibleMonsterActivities(form, context)),
      }))
      .filter((form) => form.activities.length),
  };
}

function* campaignPairs(campaign, context) {
  // JSON round-trips and caller-supplied profiles can still be mutable.
  // Only ordered membership affects cached forms. Chances are read per roll.
  const rows = campaign.pool.map((row) => adjectives.get(row.id));
  let cache = campaignContexts.get(campaign);
  if (!cache || cache.rows.length !== rows.length || rows.some((row, i) => row !== cache.rows[i])) {
    cache = { rows, contexts: new Map() };
    campaignContexts.set(campaign, cache);
  }
  const contextKey = JSON.stringify([
    context.terrain,
    context.transientOnly,
    context.roadDistance === 0,
    context.inhabited,
    context.hasCliff,
    context.sites,
    [...context.waterKinds].sort(),
  ]);
  let pairs = cache.contexts.get(contextKey);
  if (pairs) {
    cache.contexts.delete(contextKey);
    cache.contexts.set(contextKey, pairs);
    yield* pairs;
    return;
  }
  // A visit only needs the first viable pair to roll presence. Cache complete
  // contexts only when a monster draw or the inspector consumes every pair.
  pairs = [];
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const template = contextualTemplate(pairTemplate(rows[i], rows[j]), context);
      if (!template.forms.length) continue;
      pairs.push(template);
      yield template;
    }
  if (!cache.contexts.has(contextKey) && cache.contexts.size >= contextCacheLimit)
    cache.contexts.delete(cache.contexts.keys().next().value);
  cache.contexts.set(contextKey, pairs);
}

const monsterEntries = (discoveries) => discoveries.filter((entry) => entry.type === 'monster');

function traitContextScore(row, context) {
  let score = 1;
  if (row.preferences.includes(context.terrain)) score += 2;
  for (const terrain of ['lightforest', 'denseforest', 'mountains', 'wetlands'])
    if (row.preferences.includes(terrain))
      score += Math.min(0.6, (context.localTerrains[terrain] ?? 0) * 0.1);
  if (
    row.preferences.includes('water') &&
    (context.waterKinds.length || context.terrain === 'wetlands')
  )
    score += 1.5;
  if (row.preferences.includes('POL')) score *= 0.6 + context.civilization * 1.4;
  if (row.preferences.includes('roads') && context.roadDistance === 0) score *= 1.6;
  if (row.preferences.includes('wilderness')) score *= 0.5 + context.wilderness;
  if (context.undeadSite && row.grants.some((tag) => ['undead', 'incorporeal'].includes(tag)))
    score *= settings.undeadSiteMultiplier;
  if (context.mysticSite && row.grants.some((tag) => ['fey', 'fungal'].includes(tag)))
    score *= settings.mysticSiteMultiplier;
  const element = settings.elementAffinities[row.element];
  if (
    element &&
    (element.terrains.includes(context.terrain) ||
      (element.cliff && context.hasCliff) ||
      (element.water && context.waterKinds.length > 0))
  )
    score *= settings.elementTerrainMultiplier;
  return score;
}

function scorePair(template, budget) {
  const total = template.forms.reduce((sum, form) => sum + form.number.chance, 0);
  const forms = template.forms.map((form) => ({
    ...form,
    chance: form.number.chance * monsterWeightChance(form.weight, budget),
  }));
  return {
    ...template,
    forms,
    expectedWeight: forms.reduce((sum, form) => sum + form.chance, 0) / total,
  };
}

function unusedActivities(template, used) {
  if (!used.size) return template;
  return {
    ...template,
    forms: template.forms
      .map((form) => ({
        ...form,
        activities: form.activities.filter(
          (activity) => !used.has(canonicalExplorationActivity(activity.id)),
        ),
      }))
      // Exhaustion must never turn a rare hook into a guaranteed result.
      .filter((form) => form.activities.some((activity) => !activity.exceptional)),
  };
}

export function monsterChoices(
  world,
  key,
  campaign,
  { discoveries = [], weightThreshold = 0.6 } = {},
) {
  const context = monsterContext(world, key),
    budget = animalWeightBudget(context, discoveries, weightThreshold);
  return monsterChoicesForContext(context, budget, campaign, discoveries);
}

export function monsterChoicesForContext(context, budget, campaign, discoveries) {
  validateCampaign(campaign);
  const entries = monsterEntries(discoveries);
  const local = entries.filter((entry) => distance(context, entry) === 0);
  const used = new Set(local.flatMap((entry) => entry.adjectiveIds));
  const usedActivities = new Set(
    discoveries
      .filter((entry) => distance(context, entry) === 0)
      .map((entry) => canonicalExplorationActivity(entry.activityId)),
  );
  if (!context.canRollMonsters)
    return {
      context,
      budget,
      available: false,
      exhausted: false,
      reason: 'Open water cannot be explored. Select a shore hex.',
      anchors: [],
      pairs: [],
      activityGroups: [],
      connections: [],
      guardian: null,
    };
  const traitScores = new Map(
    campaign.pool.map((entry) => {
      let uses = 0;
      for (const other of entries) {
        const steps = distance(context, other);
        if (steps >= 1 && steps <= 2 && other.adjectiveIds.includes(entry.id))
          uses += steps === 1 ? 1 : settings.ring2Strength;
      }
      return [
        entry.id,
        entry.chance *
          traitContextScore(adjectives.get(entry.id), context) *
          Math.max(1e-100, settings.nearbyDecay ** uses),
      ];
    }),
  );
  const nearbyActivities = nearbyActivityFactors(context, discoveries);
  function* viablePairs() {
    // The returned context and budget are public. Keep delayed pairs and
    // cached habitat choices independent of edits to that inspection data.
    const habitat = { ...context, sites: [...context.sites], waterKinds: [...context.waterKinds] };
    const weightBudget = { ...budget };
    for (const template of campaignPairs(campaign, habitat)) {
      if (template.pair.some((row) => used.has(row.id))) continue;
      const entry = unusedActivities(template, usedActivities);
      if (entry.forms.length) yield scorePair(entry, weightBudget);
    }
  }
  const candidates = viablePairs();
  const first = candidates.next().value;
  let pairs;
  const allPairs = () => (pairs ??= first ? [first, ...candidates] : []);
  let anchors;
  let activityGroups;
  const connections = [];
  for (const parent of entries) {
    const steps = distance(context, parent),
      number = numbers.get(parent.numberId);
    if (
      steps < 1 ||
      steps > 2 ||
      parent.mode === 'sign' ||
      !parent.id ||
      parent.origin === 'connection' ||
      !number ||
      number.minMembers < 3 ||
      parent.adjectiveIds.some((id) => used.has(id))
    )
      continue;
    const pair = parent.adjectiveIds.map((id) => adjectives.get(id));
    if (pair.some((row) => !row)) continue;
    const template = unusedActivities(
      contextualTemplate(pairTemplate(...pair), context),
      usedActivities,
    );
    template.forms = template.forms.filter(
      (form) =>
        ['single', 'pair'].includes(form.number.id) &&
        form.names.some((name) => name.id === parent.nameId),
    );
    if (template.forms.length) connections.push({ parent, template: scorePair(template, budget) });
  }
  let guardian = null;
  if (
    context.terrain === 'denseforest' &&
    context.wilderness === 1 &&
    !used.has('stag-headed') &&
    !used.has('moss-grown') &&
    !usedActivities.has('bark')
  ) {
    const pair = ['stag-headed', 'moss-grown'].map((id) => adjectives.get(id));
    const template = contextualTemplate(pairTemplate(...pair), context);
    const form = template.forms.find(
      (form) => form.number.id === 'single' && form.names.some((name) => name.id === 'beast'),
    );
    const activity = form?.activities.find((row) => row.id === 'bark');
    if (activity) guardian = { pair, form, activity };
  }
  const available = !!(first || connections.length || guardian);
  return {
    context,
    budget,
    traitScores,
    get pairs() {
      return allPairs();
    },
    get anchors() {
      return (anchors ??= scoreAnchors(allPairs(), traitScores, campaign));
    },
    get activityGroups() {
      return (activityGroups ??= ordinaryActivityGroups(allPairs(), context, nearbyActivities));
    },
    connections,
    guardian,
    nearbyActivities,
    usedActivities: new Set(usedActivities),
    available,
    exhausted: !available,
    reason: available
      ? null
      : 'No unused compatible monster traits and activities remain in this hex. Clear discoveries to reset the demo.',
  };
}

function scoreAnchors(pairs, traitScores, campaign) {
  const anchorMap = new Map();
  for (const pair of pairs)
    for (const row of pair.pair)
      if (row.pool !== 'supporting') {
        if (!anchorMap.has(row.id)) anchorMap.set(row.id, { row, partners: [] });
        anchorMap
          .get(row.id)
          .partners.push({ row: pair.pair.find((other) => other !== row), pair });
      }
  return [...anchorMap.values()].map((anchor) => {
    const groups = pools
      .map((pool) => ({
        pool,
        share: settings.secondShares[pool] * poolThemeScore(pool, campaign),
        partners: anchor.partners.filter((partner) => partner.row.pool === pool),
      }))
      .filter((group) => group.partners.length);
    const totalShare = groups.reduce((sum, group) => sum + group.share, 0);
    const expected = groups.reduce((sum, group) => {
      const total = group.partners.reduce((n, partner) => n + traitScores.get(partner.row.id), 0);
      return (
        sum +
        (group.share / totalShare) *
          group.partners.reduce(
            (n, partner) =>
              n + (traitScores.get(partner.row.id) / total) * partner.pair.expectedWeight,
            0,
          )
      );
    }, 0);
    return { ...anchor, groups, chance: traitScores.get(anchor.row.id) * expected };
  });
}

function activityScore(activity, context) {
  let score = activity.chance;
  if (
    context.transientOnly &&
    ['search', 'travel', 'pillage', 'raid-fields', 'ambush-road'].includes(activity.id)
  )
    score *= 4;
  return score;
}

// Likeness occupies a separate grammatical pool: boosting all its rows alone
// would cancel out during normalization, so its pool shares need the same bias.
function poolThemeScore(pool, campaign) {
  return campaign.theme === 'animal likeness' && pool === 'animal likeness'
    ? settings.themeMultiplier
    : 1;
}

// Balance tiers first. When a tier has only site actions (or only ordinary
// ones), use the other tiers to meet the site target as closely as possible.
function activityGroups(activities, context, nearby) {
  const tier = () => ({ normal: [], site: [], strongest: 0, share: 0 });
  const general = tier(),
    distinctive = tier(),
    exceptional = tier();
  for (const activity of activities) {
    const group = activity.exceptional
      ? exceptional
      : activity.specificity === 'general'
        ? general
        : distinctive;
    const factor = group === general ? 1 : (nearby.get(activity.id) ?? 1);
    const base = activityScore(activity, context);
    group.strongest = Math.max(group.strongest, factor);
    group[activity.site ? 'site' : 'normal'].push({ activity, base, weight: base * factor });
  }
  if (!general.strongest && !distinctive.strongest) return [];
  // A missing or entirely repeated tier yields its unused share to everyday
  // actions. Exhaustion can never promote an exceptional to a certainty.
  exceptional.share = settings.exceptionalActivityChance * exceptional.strongest;
  distinctive.share = general.strongest
    ? (1 - settings.generalActivityChance - settings.exceptionalActivityChance) *
      distinctive.strongest
    : 1 - exceptional.share;
  general.share = general.strongest ? 1 - exceptional.share - distinctive.share : 0;

  const groups = [general, distinctive, exceptional];
  let siteOnly = 0,
    flexible = 0;
  for (const group of groups) {
    if (!group.site.length) continue;
    if (group.normal.length) flexible += group.share;
    else siteOnly += group.share;
  }
  const siteFraction = flexible
    ? Math.max(0, Math.min(1, (settings.siteActivityChance - siteOnly) / flexible))
    : 0;
  const choices = [];
  for (const { normal, site, share } of groups) {
    if (share <= 0) continue;
    // Divide the original weights before nearby decay. A lone repeated site
    // action must still lose odds against fresh non-site options in its tier.
    const fraction = !normal.length ? 1 : !site.length ? 0 : siteFraction;
    const options = [];
    for (const [rows, portion] of [
      [normal, 1 - fraction],
      [site, fraction],
    ]) {
      if (!portion) continue;
      const base = rows.reduce((sum, row) => sum + row.base, 0);
      const total = rows.reduce((sum, row) => sum + row.weight, 0);
      options.push({
        weights: new Map(rows.map((row) => [row.activity, row.weight])),
        total,
        chance: (portion * total) / base,
      });
    }
    const sum = options.reduce((n, option) => n + option.chance, 0);
    for (const option of options) {
      option.chance *= share / sum;
      choices.push(option);
    }
  }
  return choices;
}

export function monsterActivityProbabilities(activities, context, nearby = new Map()) {
  return activityGroups(activities, context, nearby).flatMap(({ weights, total, chance }) =>
    [...weights].map(([activity, weight]) => ({ activity, chance: (chance * weight) / total })),
  );
}

// Determine the tier and landmark share from what the whole campaign can
// perform here. Choosing the monster first would starve uncommon actions.
function ordinaryActivityGroups(pairs, context, nearby) {
  const actions = new Set();
  for (const pair of pairs)
    for (const form of pair.forms) for (const activity of form.activities) actions.add(activity);
  return activityGroups(actions, context, nearby);
}

function compatibleAnchors(state, campaign, group) {
  const compatible = [];
  for (const pair of state.pairs) {
    const forms = [];
    for (const form of pair.forms) {
      const activities = form.activities.filter((row) => group.weights.has(row));
      if (!activities.length) continue;
      // Preserve nearby penalties even if this monster only knows one action.
      const base = activities.reduce((n, row) => n + activityScore(row, state.context), 0);
      const score = activities.reduce((n, row) => n + group.weights.get(row), 0);
      forms.push({ ...form, activities, chance: (form.chance * score) / base });
    }
    if (!forms.length) continue;
    // Keep the original quantity prior and Weight cost. A pair eligible
    // only as a horde should not compete as if a single would also fit.
    const total = pair.forms.reduce((sum, form) => sum + form.number.chance, 0);
    const expectedWeight = forms.reduce((sum, form) => sum + form.chance, 0) / total;
    compatible.push({ ...pair, forms, expectedWeight });
  }
  return scoreAnchors(compatible, state.traitScores, campaign);
}

export function composeMonster(pair, number, name, activity) {
  const sorted = [...pair].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  const single = number.id === 'single',
    join = sorted.every((row) => row.rank >= 50) ? ', ' : ' ';
  return `${single ? sorted[0].article : number.article} ${number.phrase ? number.phrase + ' ' : ''}${sorted[0].name}${join}${sorted[1].name} ${single ? name.name : name.plural} ${single ? activity.singular : activity.plural}.`;
}

export const MONSTER_CONNECTION_SENTENCE = 'They look like a part of a bigger group.';

// Only annotate the requested entries. Previous discoveries can supply parents
// without having to reconstruct every historical sentence for each new roll.
export function annotateMonsterConnections(discoveries, previous = []) {
  const groups = new Map();
  const identity = (entry) => entry.nameId + '|' + pairKey(entry.adjectiveIds);
  for (const entry of [...previous, ...discoveries]) {
    if (
      entry.type !== 'monster' ||
      entry.mode === 'sign' ||
      numbers.get(entry.numberId)?.minMembers <= 1
    )
      continue;
    const key = identity(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return discoveries.map((entry) => {
    if (entry.type !== 'monster' || entry.mode === 'sign') return entry;
    const number = numbers.get(entry.numberId);
    const parents = (groups.get(identity(entry)) ?? []).filter((other) => {
      const steps = distance(entry, other);
      return (
        steps >= 1 && steps <= 2 && numbers.get(other.numberId)?.minMembers > number.maxMembers
      );
    });
    const parent = parents.find((other) => other.id === entry.connectionParentId) ?? parents[0];
    return {
      ...entry,
      relatedGroupId: parent?.id ?? null,
      sentence: entry.baseSentence + (parent ? ` ${MONSTER_CONNECTION_SENTENCE}` : ''),
    };
  });
}

export function generateMonsterEncounters(
  world,
  key,
  campaign,
  {
    discoveries = [],
    weightThreshold = 0.6,
    count = 3,
    random = Math.random,
    nextId = freshDiscoveryId,
  } = {},
) {
  if (!Number.isInteger(count) || count < 1 || count > 20)
    throw new RangeError('Roll 1–20 monsters at a time.');
  const results = [];
  for (let i = 0; i < count; i++) {
    const state = monsterChoices(world, key, campaign, {
      discoveries: [...discoveries, ...results],
      weightThreshold,
    });
    if (!state.available) {
      if (state.exhausted) break;
      throw new RangeError(state.reason);
    }
    results.push(drawMonsterEncounter(state, campaign, random, nextId));
  }
  return annotateMonsterConnections(results, discoveries);
}

export function drawMonsterEncounter(state, campaign, random, nextId) {
  let pair,
    form,
    name,
    activity,
    parent,
    origin = 'ordinary';
  const guardianChance = state.guardian
    ? settings.guardianChance * (state.nearbyActivities.get('bark') ?? 1)
    : 0;
  const connectionChance = state.connections.length ? settings.connectionChance : 0;
  const branches = [
    { id: 'guardian', chance: guardianChance, available: !!state.guardian },
    {
      id: 'connection',
      chance: (1 - guardianChance) * connectionChance,
      available: !!state.connections.length,
    },
    {
      id: 'ordinary',
      chance: (1 - guardianChance) * (1 - connectionChance),
      available: !!state.pairs.length,
    },
  ].filter((branch) => branch.available);
  const branch = monsterPick(branches, (row) => row.chance, random).id;
  if (branch === 'guardian') {
    ({ pair, form, activity } = state.guardian);
    name = names.get('beast');
    origin = 'forest-guardian';
  } else if (branch === 'connection') {
    const connected = monsterPick(state.connections, () => 1, random);
    parent = connected.parent;
    pair = connected.template.pair;
    form = monsterPick(connected.template.forms, (row) => row.chance, random);
    name = names.get(parent.nameId);
    origin = 'connection';
  } else {
    const bucket = monsterPick(state.activityGroups, (row) => row.chance, random);
    // Sampling an inspected state repeatedly can reuse these options. They
    // belong to this draw state only, never to the shared campaign cache.
    bucket.anchors ??= compatibleAnchors(state, campaign, bucket);
    const availablePools = Object.entries(settings.anchorShares)
      .map(([pool, chance]) => ({
        chance: chance * poolThemeScore(pool, campaign),
        anchors: bucket.anchors.filter((anchor) => anchor.row.pool === pool),
      }))
      .filter((group) => group.anchors.length);
    const group = monsterPick(availablePools, (group) => group.chance, random);
    const anchor = monsterPick(group.anchors, (row) => row.chance, random);
    const secondGroup = monsterPick(anchor.groups, (group) => group.share, random);
    const partner = monsterPick(
      secondGroup.partners,
      (row) => state.traitScores.get(row.row.id) * row.pair.expectedWeight,
      random,
    );
    pair = partner.pair.pair;
    form = monsterPick(partner.pair.forms, (row) => row.chance, random);
    name = monsterPick(form.names, (row) => row.chance, random);
    activity = monsterPick(form.activities, (row) => bucket.weights.get(row), random);
  }
  return finishMonsterEncounter(
    state,
    { pair, form, name, activity, origin, parent },
    random,
    nextId,
  );
}

export function trailMonsterDraw(state, source) {
  const id = pairKey(source.adjectiveIds);
  const template = state.pairs.find((row) => row.id === id);
  const form = template?.forms.find((row) => row.number.id === source.numberId);
  const name = form?.names.find((row) => row.id === source.nameId);
  if (!name) return null;
  const pair = source.adjectiveIds.map((id) => adjectives.get(id));
  const activities = form.activities.filter(
    (row) => !['sighting', 'leave-tracks'].includes(row.id),
  );
  if (!activities.length) return null;
  return (random, nextId) =>
    finishMonsterEncounter(
      state,
      { pair, form: { ...form, activities }, name, origin: 'trail' },
      random,
      nextId,
    );
}

function finishMonsterEncounter(
  state,
  { pair, form, name, activity, origin, parent },
  random,
  nextId,
) {
  activity ??= monsterPick(
    monsterActivityProbabilities(form.activities, state.context, state.nearbyActivities),
    (row) => row.chance,
    random,
  ).activity;
  const baseSentence = composeMonster(pair, form.number, name, activity);
  return {
    id: nextId(),
    type: 'monster',
    key: state.context.key,
    q: state.context.q,
    r: state.context.r,
    adjectiveIds: pair.map((row) => row.id),
    numberId: form.number.id,
    nameId: name.id,
    activityId: activity.id,
    ...(activity.site ? { site: activity.site } : {}),
    origin,
    connectionParentId: parent?.id ?? null,
    baseSentence,
    sentence: baseSentence,
    weight: monsterWeight(pair, form.number),
    countsTowardWeight: true,
    budgetBefore: { ...state.budget },
  };
}
