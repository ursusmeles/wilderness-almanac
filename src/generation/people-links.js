import { creatureLabel, creatureTags } from './exploration-scenes.js';

// A trail is public evidence. Its future encounter and species are still hidden.
const signs = {
  hoof: 'the hoofprints',
  paw: 'the paw prints',
  claw: 'the claw marks',
  fur: 'the tufts of hair',
  scale: 'the loose scales',
  slime: 'the trail of slime',
  spores: 'the spores',
  ember: 'the scorch marks',
  shadow: 'the moving shadow',
  earth: 'the ridge of earth',
  wind: 'the strange current of air',
  voice: 'the strange cries',
};

function response(tags, target, tier) {
  const has = (...keys) => keys.some((key) => tags.has(key));
  const ordinary = tier === 'mundane';
  if (
    target.type === 'monster' &&
    tier === 'exceptional' &&
    !has('silent', 'captive', 'mourning')
  ) {
    if (target.mode === 'sign') return 'claiming to have dreamt of ' + signs[target.trail.clue];
    return 'claiming to have seen the ' + creatureLabel(target) + ' in a dream';
  }
  if (target.mode === 'sign') {
    const clue = signs[target.trail.clue];
    if (!clue) return;
    if (has('captive', 'mourning'))
      return (target.trail.clue === 'voice' ? 'listening to ' : 'watching ') + clue + ' in silence';
    if (target.trail.clue === 'voice')
      return ordinary
        ? 'listening to the strange cries'
        : 'following the sound of the strange cries';
    if (has('scholar', 'mage', 'hunter', 'scout', 'adventurer')) return 'studying ' + clue;
    return (ordinary ? 'taking a closer look at ' : 'keeping well away from ') + clue;
  }
  if (target.type === 'people') {
    const other = target.personTags ?? [];
    if (other.includes('caravan') && has('outlaw', 'smuggler'))
      return 'watching the merchant caravan from hiding';
    if (other.includes('royal') && !has('royal', 'captive', 'mourning'))
      return 'waiting for a glimpse of royalty';
    return;
  }
  const subject = 'the ' + creatureLabel(target);
  const traits = creatureTags(target);
  if (target.type === 'animal') {
    if (has('shepherd', 'farmer') && ['wolf', 'direwolf', 'bear'].includes(target.speciesId))
      return (
        (has('shepherd') ? 'moving the flock away from ' : 'keeping a nervous eye on ') + subject
      );
    if (has('hunter', 'noble', 'royal') && ['deer', 'roe', 'elk'].includes(target.speciesId))
      return 'following ' + subject + ' at a distance';
    if (
      has('scholar', 'mage', 'witch') &&
      (target.adjectiveId === 'magical' || traits.has('mythical'))
    )
      return 'sketching ' + subject;
    if (has('fisher') && traits.has('fish')) return 'watching the movements of ' + subject;
    if (has('child') && ['hare', 'squirrel', 'goat', 'lamb'].includes(target.speciesId))
      return 'trying to get closer to ' + subject;
    if (has('scout', 'hunter') && target.adjectiveId === 'limping') return 'tracking ' + subject;
    return;
  }
  if (has('silent', 'mourning', 'captive')) return 'watching ' + subject + ' in silence';
  if (has('priest', 'faith') && (traits.has('incorporeal') || traits.has('undead')))
    return 'whispering a prayer for protection from ' + subject;
  if (has('scholar', 'mage', 'witch')) return 'taking notes on ' + subject;
  if (has('hunter', 'scout', 'adventurer')) return 'following ' + subject + ' at a distance';
  if (has('guard', 'soldier', 'knight'))
    return (ordinary ? 'keeping watch over ' : 'clearing a path away from ') + subject;
  if (has('family', 'child', 'poor')) return 'hiding from ' + subject;

  return (ordinary ? 'keeping an eye on ' : 'looking for a way past ') + subject;
}

export function linkedPeopleAction(tags, tier, relatedId, local, random) {
  // Monster links already have their own 80% roll. Never retry a miss.
  if (!relatedId && (tier === 'exceptional' || tags.has('mourning') || tags.has('captive'))) return;
  const targets = relatedId
    ? local.filter((row) => row.id === relatedId)
    : local
        .filter((row) => (row.type === 'animal' || row.type === 'people') && row.mode !== 'sign')
        .reverse();
  for (const target of targets) {
    const text = response(tags, target, tier);
    if (text) {
      if (!relatedId && local.some((row) => row.activity === text)) continue;
      if (!relatedId && random() >= 0.5) return;
      return { text, tier, relatedDiscoveryId: target.id };
    }
  }
}
