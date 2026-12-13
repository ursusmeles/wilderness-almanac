// These are discovery tiers, separate from a person's or monster's activity.
// Mythical fauna keep their own habitat-dependent probability.
const rates = {
  people: { mundane: 0.5, exceptional: 0.1 },
  location: { mundane: 0.35, exceptional: 0.1 },
  item: { mundane: 0.3, exceptional: 0.05 },
};

export function discoveryTier(type, random, available) {
  const { mundane, exceptional } = rates[type];
  const weights = { mundane, distinctive: 1 - mundane - exceptional, exceptional };
  const tiers = available ?? Object.keys(weights);
  let roll = random() * tiers.reduce((sum, tier) => sum + weights[tier], 0);
  return tiers.find((tier) => (roll -= weights[tier]) < 0) ?? tiers.at(-1);
}

export function locationTiers(rules) {
  const available = new Set(rules.choices.map(({ place }) => place.tier));
  return ['mundane', 'distinctive', 'exceptional'].filter((tier) => available.has(tier));
}

// On the full travel roll, keep room for quiet stretches between busy
// scenes. The single-slot control uses the category's unmodified rate.
export function visitTiers(plan, groups, trail, count, locations, random, retained = []) {
  const tiers = { people: [] };
  const size =
    retained.length +
    groups +
    [trail, plan.monster, plan.animal, plan.location, plan.item].filter(Boolean).length;
  if (count === 1) return tiers;
  // On a single redraw another discovery can already hold the mundane slot.
  const quietTaken = retained.some((row) =>
    [row.animalTier, row.personTier, row.locationTier, row.itemTier].includes('mundane'),
  );
  const quietShare = size === 1 && count === 3 ? 0.8 : null;
  const tickets = [];
  function reserve(type, index, available) {
    // At local exhaustion the last available place may force a tier.
    if (available && available.length < 3) {
      const options = quietTaken ? available.filter((tier) => tier !== 'mundane') : available;
      if (!options.length) throw new RangeError('No compatible locations remain here.');
      tiers.location = discoveryTier(type, random, options);
      return;
    }
    const { mundane, exceptional } = rates[type];
    const rare = random() >= 1 - exceptional;
    const tier = rare ? 'exceptional' : 'distinctive';
    if (type === 'people') tiers.people[index] = tier;
    else tiers[type] = tier;
    if (rare) return;
    // A small correction for people offsets competition between multiple
    // settlement groups. Never promote a blocked mundane roll to exceptional.
    const share = quietShare ?? (type === 'people' ? 0.55 : mundane);
    tickets.push({ type, index, weight: share / (1 - exceptional) });
  }
  if (plan.location) reserve('location', 0, locationTiers(locations));
  if (plan.item) reserve('item');
  for (let i = 0; i < groups; i++) reserve('people', i);
  if (plan.animal) {
    tiers.animalMundaneChance = 0;
    // Some eligible animals will turn into signs or mythical encounters.
    tickets.push({ type: 'animal', weight: quietShare ?? 0.27 });
  }
  if (quietTaken || !tickets.length || tiers.location === 'mundane') return tiers;

  // Disjoint intervals on one shared roll give each candidate a chance
  // without allowing two mundane results. Unused probability stays empty.
  const total = tickets.reduce((sum, row) => sum + row.weight, 0);
  let roll = random() * Math.max(1, total);
  const selected = tickets.find((row) => (roll -= row.weight) < 0);
  if (selected?.type === 'people') tiers.people[selected.index] = 'mundane';
  else if (selected?.type === 'animal') tiers.animalMundaneChance = 1;
  else if (selected) tiers[selected.type] = 'mundane';
  return tiers;
}
