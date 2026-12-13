import { worldPreferences } from './world-preferences.js';

export const structural = [
  'terrain',
  'elevation',
  'settlement',
  'settlementGroup',
  'poi',
  'crossing',
  'road',
  'removedRoadLinks',
];

// Only these inputs affect campaignWorld. Exclude visits, locked dressing,
// party details and journals from background replays and their cache keys.
export function campaignWorldInput({ generatorVersion, seed, preferences, hexEdits }) {
  const cells = {};
  for (const key of Object.keys(hexEdits?.cells ?? {}).sort()) {
    const edit = hexEdits.cells[key];
    for (const field of structural) {
      if (Object.hasOwn(edit, field)) (cells[key] ??= {})[field] = edit[field];
    }
  }
  return {
    generatorVersion,
    seed,
    preferences: worldPreferences(preferences),
    hexEdits: { cells },
  };
}
