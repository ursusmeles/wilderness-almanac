import assert from 'node:assert/strict';
import { distance } from '../src/generation/hex.js';
import { itemLinks } from '../src/generation/item-links.js';
import {
  createExplorationCampaign,
  generateExplorationEncounters,
  explorationChoices,
} from '../src/generation/hex-exploration.js';
import {
  MONSTER_RULES,
  createMonsterCampaign,
  drawMonsterEncounter,
  monsterChoices,
  monsterContext,
} from '../src/generation/monster-exploration.js';
import { createExplorationDemoWorld } from '../src/generation/exploration-demo-world.js';
import { randomFor } from '../src/generation/seed.js';

const world = createExplorationDemoWorld();
const campaign = createExplorationCampaign('Enchanted mycelium woods', {
  random: randomFor('audit-encounters', 'pool'),
});
const controls = {},
  samples = [];
// Single-slot controls check the first category before any other discoveries.
const peopleScenes = { roles: {}, actions: {}, described: 0, twoDetails: 0, thematic: 0 };
const singleSlot = {
  total: 0,
  people: 0,
  locations: 0,
  items: 0,
  incidental: 0,
  details: 0,
  signs: 0,
};
for (const [label, key] of [
  ['Village', '-3,0'],
  ['Farmland', '-1,3'],
  ['Road', '1,1'],
  ['Wild woods', '3,-4'],
  ['Mountains', '4,-2'],
  ['Ruins', '2,-3'],
  ['Abbey', '-2,1'],
  ['Town', '-1,2'],
]) {
  const random = randomFor('audit-encounters', label),
    state = explorationChoices(world, key, campaign, { count: 1 });
  let locations = 0,
    itemCount = 0,
    monsters = 0,
    people = 0;
  for (let i = 0; i < 500; i++) {
    const [entry] = generateExplorationEncounters(world, key, campaign, { count: 1, random });
    singleSlot.total++;
    if (entry.type === 'item') {
      singleSlot.items++;
      itemCount++;
    }
    if (entry.type === 'location') {
      singleSlot.locations++;
      locations++;
    }
    if (entry.type === 'people') {
      singleSlot.people++;
      const { roles, actions } = peopleScenes;
      roles[entry.personTier] = (roles[entry.personTier] ?? 0) + 1;
      actions[entry.activityTier] = (actions[entry.activityTier] ?? 0) + 1;
      if (entry.descriptors.length) peopleScenes.described++;
      if (entry.descriptors.length === 2) peopleScenes.twoDetails++;
      if (entry.theme || entry.descriptorTheme) peopleScenes.thematic++;
      assert.ok(entry.personId && entry.activityId && entry.descriptors.length <= 2);
      assert.ok(entry.personTier !== 'exceptional' || entry.activityTier !== 'exceptional');
      people++;
    }
    if (entry.type === 'animal') assert.ok(!entry.incidental);
    if (entry.incidental) singleSlot.incidental++;
    if (entry.detailId) singleSlot.details++;
    if (entry.mode === 'sign') singleSlot.signs++;
    monsters += entry.type === 'monster';
    if (i < 2) samples.push({ scene: label, text: entry.sentence });
  }
  const observed = monsters / 500;
  assert.ok(Math.abs(observed - state.monsterChance) < 0.07, `${label}: type frequency drift`);
  assert.ok(Math.abs(people / 500 - state.people.chance) < 0.07, label + ' people frequency drift');
  const expectedLocation = (1 - state.people.chance) * state.locationChance;
  assert.ok(
    Math.abs(locations / 500 - expectedLocation) < 0.07,
    label + ' location frequency drift',
  );
  const expectedItem = (1 - state.people.chance) * (1 - state.locationChance) * state.itemChance;
  assert.ok(Math.abs(itemCount / 500 - expectedItem) < 0.07, label + ' item frequency drift');
  controls[label] = {
    expectedItem,
    observedItem: itemCount / 500,
    expectedLocation,
    observedLocation: locations / 500,
    expected: +state.monsterChance.toFixed(4),
    observed,
    expectedPeople: state.people.chance,
    observedPeople: people / 500,
  };
}

const special = {},
  traitMap = new Map(MONSTER_RULES.adjectives.map((row) => [row.id, row]));
for (const [label, key, tags] of [
  ['Mystic', '1,-4', ['fey', 'fungal']],
  ['Battlefield', '-2,0', ['undead', 'incorporeal']],
  ['Abbey', '-2,1', ['undead', 'incorporeal']],
]) {
  const ordinary = structuredClone(world);
  ordinary.cells.find((cell) => cell.key === key).pointsOfInterest = [];
  const rates = [];
  for (const [i, scene] of [ordinary, world].entries()) {
    const random = randomFor('audit-traits', `${label}-${i}`);
    const state = monsterChoices(scene, key, campaign.monsters);
    let matching = 0;
    for (let n = 0; n < 500; n++) {
      const entry = drawMonsterEncounter(state, campaign.monsters, random, () => String(n));
      matching += entry.adjectiveIds.some((id) =>
        traitMap.get(id).grants.some((tag) => tags.includes(tag)),
      );
    }
    rates.push(matching / 500);
  }
  assert.ok(
    rates[1] > rates[0] + 0.07,
    `${label}: thematic bias did not reach outcomes (${rates[0]} without POI; ${rates[1]} with POI)`,
  );
  special[label] = { withoutPOI: rates[0], withPOI: rates[1] };
}

const profile = createMonsterCampaign('Forgotten woods', {
  random: randomFor('audit-special', 'pool'),
});
let guardians = 0,
  connections = 0,
  packs = 0;
const guardianRandom = randomFor('audit-special', 'guardian'),
  groupRandom = randomFor('audit-special', 'groups');
const parent = {
  id: 'audit-parent',
  type: 'monster',
  key: '4,-1',
  q: 4,
  r: -1,
  adjectiveIds: ['goat-headed', 'blood-sucking'],
  numberId: 'pack',
  nameId: 'creature',
  activityId: 'travel',
  weight: 1,
  countsTowardWeight: false,
  origin: 'ordinary',
  baseSentence: 'Parent group.',
};
const guardianState = monsterChoices(world, '3,-4', profile);
const connectedState = monsterChoices(world, '4,-2', profile, { discoveries: [parent] });
const groupState = monsterChoices(world, '4,-2', profile, { weightThreshold: 2 });
for (let i = 0; i < 600; i++) {
  const guardian = drawMonsterEncounter(guardianState, profile, guardianRandom, () => String(i));
  guardians += guardian.origin === 'forest-guardian';
  const connected = drawMonsterEncounter(connectedState, profile, groupRandom, () => String(i));
  connections += connected.origin === 'connection';
  const group = drawMonsterEncounter(groupState, profile, groupRandom, () => String(i));
  packs += ['pack', 'party', 'brood', 'horde'].includes(group.numberId);
}
assert.ok(guardians / 600 > 0.1 && guardians / 600 < 0.2);
assert.ok(connections / 600 > 0.1 && connections / 600 < 0.2);
assert.ok(packs > 0, 'Larger groups should remain discoverable');

const activityMap = new Map(MONSTER_RULES.activities.map((row) => [row.id, row]));
const activityRandom = randomFor('audit-special', 'activity');
const activityState = monsterChoices(world, '4,-2', profile);
let generalActivities = 0;
for (let i = 0; i < 500; i++) {
  const entry = drawMonsterEncounter(activityState, profile, activityRandom, () => String(i));
  generalActivities += activityMap.get(entry.activityId).specificity === 'general';
}
assert.ok(generalActivities / 500 > 0.53 && generalActivities / 500 < 0.67);

// Each draw starts with the same empty history. Reuse the inspected state,
// just as the map walks below exercise rebuilding it after each discovery.
const siteControls = {};
const totals = { mundane: 0, distinctive: 0, exceptional: 0, landmark: 0 };
for (const cell of world.cells) {
  if (!cell.pointsOfInterest.length && !cell.crossing) continue;
  const state = monsterChoices(world, cell.key, profile);
  const [site] = state.context.sites;
  const random = randomFor('landmark', cell.key);
  const counts = { mundane: 0, distinctive: 0, exceptional: 0, landmark: 0 };
  for (let i = 0; i < 1000; i++) {
    const entry = drawMonsterEncounter(state, profile, random, () => String(i));
    const action = activityMap.get(entry.activityId);
    if (action.site) {
      assert.equal(action.site, site);
      assert.equal(entry.site, site);
      counts.landmark++;
    }
    counts[
      action.exceptional
        ? 'exceptional'
        : action.specificity === 'general'
          ? 'mundane'
          : 'distinctive'
    ]++;
  }
  assert.ok(Math.abs(counts.landmark / 1000 - 0.4) < 0.07, site);
  siteControls[site] = counts;
  for (const key of Object.keys(totals)) totals[key] += counts[key];
}
assert.equal(Object.keys(siteControls).length, 16);
for (const [key, expected] of Object.entries({
  mundane: 0.6,
  distinctive: 0.3,
  exceptional: 0.1,
  landmark: 0.4,
}))
  assert.ok(Math.abs(totals[key] / 16000 - expected) < 0.02, key);

const items = {
  total: 0,
  settings: 0,
  eligible: 0,
  related: 0,
  tiers: { mundane: 0, distinctive: 0, exceptional: 0 },
  samples: [],
};
const locations = { total: 0, settings: 0 };
const population = { people: 0, populated: 0, mixed: 0, linked: 0 };
const visits = {
  total: 0,
  sizes: [0, 0, 0],
  noteworthy: 0,
  tiers: { animal: {}, people: {}, location: {}, item: {} },
  animal: 0,
  monster: 0,
  closeMonster: 0,
  animalOnly: 0,
  soloAnimalDetails: 0,
  placeAndItem: 0,
};
const scenes = {
  sign: 0,
  sighting: 0,
  encounter: 0,
  trails: 0,
  secondClues: 0,
  followed: 0,
  past: 0,
  links: 0,
  details: 0,
  incidental: 0,
};
let total = 0,
  monsterTotal = 0,
  exceptional = 0;
const groupCounts = {},
  activityCounts = {},
  traitCounts = {};
for (let run = 0; run < 4; run++) {
  const profile = createExplorationCampaign(
    run % 2 ? 'Haunted graves' : 'Enchanted mycelium woods',
    { random: randomFor(`walk-${run}`, 'pool') },
  );
  const random = randomFor(`walk-${run}`, 'roll'),
    history = [];
  const cells = run % 2 ? [...world.cells].reverse() : world.cells;
  for (const cell of cells) {
    if (!monsterContext(world, cell.key).canRollMonsters) continue;
    const entries = generateExplorationEncounters(world, cell.key, profile, {
      discoveries: history,
      random,
    });
    const people = entries.filter((row) => row.type === 'people').length;
    const type = cell.pointOfLight?.type;
    assert.ok(entries.length > 0 && entries.length <= 3);
    if (type) assert.ok(people >= (type === 'city' ? 2 : 1));
    visits.total++;
    visits.sizes[entries.length - 1]++;
    let mundane = 0;
    for (const row of entries) {
      if (row.type === 'monster') continue;
      const tier = row.animalTier ?? row.personTier ?? row.locationTier ?? row.itemTier;
      assert.ok(['mundane', 'distinctive', 'exceptional'].includes(tier), row.sentence);
      const totals = visits.tiers[row.type];
      totals[tier] = (totals[tier] ?? 0) + 1;
      if (tier === 'mundane') mundane++;
    }
    assert.ok(mundane <= 1, 'Only one mundane discovery may use a slot');
    if (entries.length > mundane) visits.noteworthy++;
    const categories = entries.filter((row) => row.type !== 'people').map((row) => row.type);
    assert.equal(new Set(categories).size, categories.length);
    if (categories.includes('monster')) visits.monster++;
    if (entries.some((row) => row.type === 'monster' && row.mode === 'encounter'))
      visits.closeMonster++;
    if (categories.includes('animal')) visits.animal++;
    if (categories.includes('item') && categories.includes('location')) visits.placeAndItem++;
    if (entries.length === 1 && entries[0].type === 'animal') {
      visits.animalOnly++;
      assert.ok(!entries[0].incidental);
      if (entries[0].detailId) visits.soloAnimalDetails++;
    }
    population.people += people;
    if (people) {
      population.populated++;
      if (entries.some((row) => row.type === 'monster')) {
        population.mixed++;
        if (
          entries.some(
            (row) =>
              row.type === 'people' &&
              entries.some(
                (other) => other.type === 'monster' && other.id === row.relatedDiscoveryId,
              ),
          )
        )
          population.linked++;
      }
    }
    assert.ok(entries.filter((entry) => entry.incidental).length <= 1);
    assert.ok(entries.filter((entry) => entry.trail).length <= 1);
    history.push(...entries);
    for (const entry of entries) {
      total++;
      if (entry.type === 'location') {
        locations.total++;
        assert.equal(entry.weight, 0);
        continue;
      }
      if (entry.settingId) {
        if (entry.type === 'item') items.settings++;
        else locations.settings++;
        assert.ok(
          history.some(
            (place) =>
              place.type === 'location' && place.id === entry.settingId && place.key === entry.key,
          ),
        );
      }
      if (entry.type === 'item') {
        items.total++;
        items.tiers[entry.itemTier]++;
        assert.ok(!entry.countsTowardWeight && !entry.weight && entry.placement);
        const links = itemLinks(
          entry,
          history.filter((row) => row !== entry),
          entry.source,
          entry.itemTier,
        );
        if (links.length) items.eligible++;
        if (entry.relatedDiscoveryId) {
          const target = history.find((row) => row.id === entry.relatedDiscoveryId);
          assert.ok(target && target.mode !== 'sign' && distance(entry, target) <= 2);
          assert.ok(
            links.some((link) => link.target === target && link.item.noun === entry.itemName),
          );
          items.related++;
        }
        if (items.samples.length < 5 || entry.relatedDiscoveryId)
          items.samples.push(entry.sentence);
        continue;
      }
      if (entry.type === 'people') continue;
      scenes[entry.mode]++;
      if (entry.link) scenes.links++;
      if (entry.detailId) scenes.details++;
      if (entry.incidental) scenes.incidental++;
      if (entry.trail) {
        if (entry.mode !== 'sign') scenes.followed++;
        else if (entry.trail.sourceId) scenes.past++;
        else if (entry.trail.step) scenes.secondClues++;
        else scenes.trails++;
      }
      if (entry.type !== 'monster') continue;
      monsterTotal++;
      if (entry.mode === 'sign') continue;
      if (activityMap.get(entry.activityId).exceptional) exceptional++;
      groupCounts[entry.numberId] = (groupCounts[entry.numberId] ?? 0) + 1;
      activityCounts[entry.activityId] = (activityCounts[entry.activityId] ?? 0) + 1;
      for (const id of entry.adjectiveIds) traitCounts[id] = (traitCounts[id] ?? 0) + 1;
    }
  }
}
console.log(
  JSON.stringify(
    {
      independentControls: controls,
      singleSlot,
      peopleScenes,
      thematicTraitControls: special,
      guardianBranch: guardians / 600,
      connectionBranch: connections / 600,
      largerGroupsAtThreshold2: packs / 600,
      generalActivityShare: generalActivities / 500,
      siteControls,
      totals,
      fullMap: {
        total,
        visits: {
          ...visits,
          mean: total / visits.total,
          noteworthyShare: visits.noteworthy / visits.total,
        },
        scenes,
        population,
        locations,
        items,
        monsters: monsterTotal,
        monsterShare: monsterTotal / total,
        groupCounts,
        distinctTraits: Object.keys(traitCounts).length,
        distinctActivities: Object.keys(activityCounts).length,
        exceptional,
        activityCounts,
      },
      samples,
    },
    null,
    2,
  ),
);
