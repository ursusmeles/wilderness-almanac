import { distance } from './hex.js';

// Shared actions keep their own wording/eligibility tables but cannot repeat
// merely by switching from an animal to a monster (or the other way round).
const aliases = {
  reside: 'live-around-here',
  travel: 'travel-through-here',
  circle: 'circle-overhead',
  burrow: 'burrow-into-the-earth-here',
  'woodland-trail': 'travel-through-here',
  'follow-caravan': 'travel-through-here',
  'flatten-grass': 'rest-here',
  'sun-wings': 'stretch-wings',
  'marked-prey': 'hunt-here',
};
export function canonicalExplorationActivity(id) {
  // Landmark wording (e.g. bridge/travel) still describes the same action.
  const action = id?.split('/').pop();
  return aliases[action] ?? action;
}

// Only distinctive actions consult these factors. Same-hex exclusions stay
// separate, and opting out of narrative Weight does not erase a sighting.
export function nearbyActivityFactors(context, discoveries) {
  const factors = new Map();
  for (const entry of discoveries) {
    if (!entry.activityId) continue;
    const steps = distance(context, entry);
    if (steps !== 1 && steps !== 2) continue;
    // Broader aliases only govern same-hex bans. Passing through a neighbouring
    // hex does not count as having already seen a caravan there.
    const id = entry.activityId;
    factors.set(id, (factors.get(id) ?? 1) * (steps === 1 ? 0.25 : 0.5));
  }
  return factors;
}
