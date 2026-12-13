// Stable gallery: four settlements, four distinct POIs, then spare landmarks.
export function campaignIconCandidates(world) {
  const eligible = world.cells.filter(
    (cell) =>
      cell.water !== 'ocean' &&
      cell.water !== 'lake' &&
      (cell.terrain !== 'meadow' ||
        cell.pointOfLight ||
        cell.pointsOfInterest?.length ||
        cell.crossing),
  );
  const settlements = eligible.filter((cell) => cell.pointOfLight);
  const first = settlements.slice(0, 4);
  const pois = eligible.filter((cell) => cell.pointsOfInterest?.length);
  const selected = new Set(first.map((cell) => cell.key));
  const pool = [
    ...first,
    ...pois.filter((cell) => !selected.has(cell.key)).slice(0, 4),
    ...settlements,
    ...pois,
  ];
  const landmarks = [...new Map(pool.map((cell) => [cell.key, cell])).values()];
  return (landmarks.length ? landmarks : eligible).slice(0, 8);
}

export function chooseCampaignIcon(world) {
  return campaignIconCandidates(world)[0]?.key;
}

export function campaignStats(world) {
  const openWater = world.cells.filter((cell) => ['ocean', 'lake'].includes(cell.water)).length;
  const land = world.cells.filter((cell) => !cell.water).length;
  const waterPercent = Math.round((openWater / (openWater + land)) * 100);
  return {
    settlements: world.settlements.length,
    pois: world.pointsOfInterest.length,
    openWater,
    land,
    waterPercent,
    landPercent: 100 - waterPercent,
  };
}

// Keep the library independent of full world and dressing lifetimes.
export function campaignSummary(world) {
  return {
    waterPercent: campaignStats(world).waterPercent,
    defaultIcon: chooseCampaignIcon(world),
    radius: world.radius,
  };
}
