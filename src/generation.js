// Public world-generation and campaign-editing API.
export { generateWorld, generateDressing } from './generation/world.js';
export { settlementJoin, joinSettlements } from './generation/settlement-edits.js';
export {
  campaignWorld,
  campaignDressing,
  updateHex,
  updateHexes,
  lockHex,
  inspectDistances,
} from './generation/campaign-world.js';

export { worldPreferences, DEFAULT_WORLD_PREFERENCES } from './generation/world-preferences.js';
export {
  createAnimalCampaign,
  generateAnimalEncounters,
  animalChoices,
} from './generation/animal-exploration.js';
export {
  createMonsterCampaign,
  generateMonsterEncounters,
  monsterChoices,
} from './generation/monster-exploration.js';
export {
  createExplorationCampaign,
  generateExplorationEncounters,
  explorationChoices,
} from './generation/hex-exploration.js';
