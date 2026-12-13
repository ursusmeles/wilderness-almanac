import { ANIMAL_RULES, animalFitsWater } from './animal-exploration.js';
import { monsterTags, MONSTER_RULES, composeMonster } from './monster-exploration.js';

// Try the newly discovered site first, then the most recent suitable one.
// Keep a single setting per person/creature, without changing earlier results.
function setting(local, fresh, random, describe) {
  for (const place of local.filter((row) => row.type === 'location').reverse()) {
    const tags = new Set(place.placeTags);
    if (tags.has('sealed') || tags.has('submerged') || tags.has('floating')) continue;
    const phrase = describe(place, tags);
    if (!phrase) continue;
    if (random() >= (fresh.has(place.id) ? 0.8 : 0.4)) return;
    return { settingId: place.id, text: phrase };
  }
}
const any = (tags, list) => list.split(' ').some((key) => tags.has(key));

export function peopleSetting(tags, tier, local, fresh, random) {
  if (tier === 'exceptional' || tags.has('captive')) return;
  const is = (roles) => any(tags, roles);
  const everyday = tier === 'mundane';
  const match = setting(local, fresh, random, (place, site) => {
    const at = (kinds) => any(site, kinds);
    const name = 'the ' + place.placeName;
    if (
      at('empty ruin') ||
      place.descriptors.some((detail) =>
        /abandoned|deserted|boarded|collapsed|burnt|flooded|closed to strangers|hurried departure/.test(
          detail,
        ),
      )
    ) {
      if (is('mourning')) return;
      if (is('adventurer scout scholar hunter outlaw traveller'))
        return (everyday ? 'resting near ' : 'searching for tracks near ') + name;
      return;
    }
    if (is('mourning')) return at('grave temple') ? 'leaving flowers at ' + name : undefined;
    if (at('grave') && !at('room house') && is('monk priest faith villager worker'))
      return (everyday ? 'tending ' : 'looking for a missing headstone in ') + name;
    if (at('inn') && is('trader merchant traveller pilgrim performer'))
      return (everyday ? 'staying at ' : 'looking for a missing guest at ') + name;
    if (at('market trade') && is('trader seller merchant guild'))
      return (everyday ? 'bargaining at ' : 'disputing a payment at ') + name;
    if (at('temple shrine') && is('monk faith pilgrim priest knight'))
      return (everyday ? 'praying at ' : 'leaving a secret offering at ') + name;
    if (at('study') && is('scholar mage book monk') && !at('shelter'))
      return (everyday ? 'copying a manuscript in ' : 'searching for a missing page in ') + name;
    if (at('garden') && is('healer herbalist monk farmer druid') && !at('underground'))
      return (everyday ? 'gathering herbs in ' : 'examining a blighted plant in ') + name;
    if (at('guard gate prison') && is('guard soldier knight'))
      return (everyday ? 'reporting for duty at ' : 'searching for a fugitive near ') + name;
    if (at('stage fair square') && is('performer'))
      return (everyday ? 'performing at ' : 'seeking a missing performer at ') + name;
    if (
      at('stable pen') &&
      is('horse livestock shepherd driver') &&
      !at('prison poultry') &&
      !place.descriptors.some((detail) => detail.includes('no animal'))
    )
      return 'checking on the animals at ' + name;
    if (at('dock beach bank') && is('sea fisher ferryman river'))
      return (everyday ? 'sorting ropes at ' : 'searching for a missing boat near ') + name;
    if (at('shaft tunnel') && is('miner rescue') && place.source === 'mine')
      return (everyday ? 'hauling supplies to ' : 'calling for survivors inside ') + name;
    if (at('clearing grove path') && is('hunter scout woods'))
      return (everyday ? 'resting near ' : 'examining tracks near ') + name;
    if (at('secret') && !is('adventurer outlaw scholar mage scout')) return;
    if (at('underground prison') || is('silent')) return;
    if (at('inn'))
      return (everyday ? 'having a meal at ' : 'asking about a locked room at ') + name;
    if (at('market trade'))
      return (everyday ? 'buying provisions at ' : 'searching for stolen goods at ') + name;
    if (at('workshop craft'))
      return (
        (everyday ? 'collecting an order from ' : 'asking about a strange maker’s mark at ') + name
      );
    if (at('shrine temple'))
      return (everyday ? 'leaving flowers at ' : 'examining a broken offering at ') + name;
    if (at('well') && !place.placeName.includes('fountain'))
      return (everyday ? 'drawing water from ' : 'peering into the water at ') + name;
    if (at('well'))
      return (everyday ? 'washing dusty hands at ' : 'collecting strange coins from ') + name;
    if (at('food'))
      return (everyday ? 'sharing bread in ' : 'asking why the meal was left untouched in ') + name;
    if (at('square yard'))
      return (everyday ? 'watching passers-by in ' : 'searching for a missing child in ') + name;
    if (at('garden'))
      return (everyday ? 'walking through ' : 'examining a trail of footprints in ') + name;
    if (at('dock'))
      return (
        (everyday ? 'waiting for a boat at ' : 'looking for a boat that never reached ') + name
      );
    if (at('hall') && is('noble official royal diplomat court'))
      return (everyday ? 'meeting a clerk at ' : 'arranging a private audience at ') + name;
    if (at('shelter fire camp'))
      return (everyday ? 'sharing a meal near ' : 'examining an abandoned pack near ') + name;
    if (at('building'))
      return (
        (everyday ? 'waiting for someone outside ' : 'searching for a missing companion near ') +
        name
      );
  });
  if (match && !local.some((row) => row.activity === match.text)) return { ...match, tier };
}

const index = (rows) => new Map(rows.map((row) => [row.id, row]));
const animalPlaces = index(ANIMAL_RULES.locations);
const monsterTraits = index(MONSTER_RULES.adjectives);
const monsterNames = index(MONSTER_RULES.names);
const monsterNumbers = index(MONSTER_RULES.numbers);
const verbs = {
  sleep: ['sleeps', 'sleep'],
  'rest-here': ['rests', 'rest'],
  shelter: ['takes shelter', 'take shelter'],
  linger: ['lingers', 'linger'],
  travel: ['passes', 'pass'],
  listen: ['pauses to listen', 'pause to listen'],
  search: ['searches for something', 'search for something'],
  'hunt-here': ['hunts', 'hunt'],
  reside: ['lives', 'live'],
};

// Retain the rolled verb and the species/trait/number grammar. Specific POI
// actions and clues already have their own physical setting.
export function creatureSetting(entry, local, batch, random) {
  if (entry.mode === 'sign' || entry.site || entry.trail || entry.activityId === 'leave-tracks')
    return;
  const monster = entry.type === 'monster';
  const verb = verbs[entry.activityId];
  if (monster && !verb) return;
  const fresh = new Set(batch.filter((row) => row.type === 'location').map((row) => row.id));
  const result = setting(local, fresh, random, (place, tags) => {
    const has = (list) => any(tags, list);
    if (place.descriptors.some((detail) => /no animal|crowded|heavily guarded|busy/.test(detail)))
      return;
    const name = 'the ' + place.placeName;
    if (monster) {
      if (
        entry.activityId !== 'travel' &&
        has('cavern hollow shelter house mill ruin') &&
        (has('empty ruin cavern hollow shelter') || place.descriptors.includes('abandoned')) &&
        entry.numberId === 'single' &&
        !monsterTags(entry).has('towering') &&
        !place.descriptors.some((text) => /boarded|collapsed|flooded/.test(text))
      )
        return 'in ' + name;
      if (has('room underground secret')) return;
      if (entry.activityId === 'shelter' && !has('tree ledge')) return;
      if (has('area tree ruin shelter ledge stone house mill shrine grave bank path dock falls'))
        return (entry.activityId === 'travel' ? 'by ' : 'beside ') + name;
      return;
    }
    if (has('room underground secret')) return;
    if (entry.scene === 'air')
      return has('tree clearing field hill grove ruin beach') ? 'above ' + name : undefined;
    if (entry.scene === 'water') {
      const kind = {
        sea: 'ocean',
        lake: 'lake',
        river: 'river',
        ferry: 'river',
        bridge: 'river',
        lighthouse: 'ocean',
      }[place.source];
      if (!kind || !has('beach bank dock reeds') || !animalFitsWater(entry, kind)) return;
      return 'in the water near ' + name;
    }
    if (entry.activityId === 'drink')
      return has('spring pool') && !has('salt') ? 'from ' + name : undefined;
    if (entry.activityId === 'graze-here')
      return has('field clearing orchard hill') && !has('strange')
        ? 'in the grass near ' + name
        : undefined;
    if (
      [
        'gnaw-on-fallen-branches-here',
        'spin-webs-between-the-branches',
        'sing-from-the-branches',
      ].includes(entry.activityId)
    )
      return has('tree grove orchard') && !has('petrified') ? 'near ' + name : undefined;
    if (entry.activityId === 'browse-the-undergrowth-here')
      return has('grove thicket tree clearing') ? 'near ' + name : undefined;
    if (entry.activityId === 'hide-in-the-undergrowth-here')
      return has('grove thicket tree clearing') ? 'in the undergrowth near ' + name : undefined;
    if (
      ['swim-in-the-shallows', 'wade-in-the-shallows', 'build-a-dam-nearby'].includes(
        entry.activityId,
      )
    )
      return;
    if (has('field clearing grove orchard valley')) return 'in ' + name;
    if (
      has('tree ledge shelter stone pool hill spring path grave house mill ruin dock shrine bank')
    )
      return 'near ' + name;
  });
  if (!result) return;
  let sentence;
  if (monster) {
    const [singular, plural] = verb.map((text) => text + ' ' + result.text);
    sentence = composeMonster(
      entry.adjectiveIds.map((id) => monsterTraits.get(id)),
      monsterNumbers.get(entry.numberId),
      monsterNames.get(entry.nameId),
      { singular, plural },
    );
  } else {
    const original = animalPlaces.get(entry.locationId)?.text;
    if (!original || !entry.sentence.endsWith(' ' + original + '.')) return;
    sentence = entry.sentence.slice(0, -original.length - 1) + result.text + '.';
  }
  return { sentence, settingId: result.settingId, ...(monster ? { baseSentence: sentence } : {}) };
}
