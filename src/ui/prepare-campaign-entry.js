// @ts-check
import { prepareCampaignMap } from '../application/prepare-campaign-map.js';
import { prepareMap } from '../generation/presentation.js';
import { GENERATOR_VERSION } from '../generation/world.js';
import { PREFERENCE_NAMES, worldPreferences } from '../generation/world-preferences.js';

/** @typedef {import('../application/prepare-campaign-map.js').CampaignMapInput} CampaignMapInput */

/**
 * Keep the draft's plain data together. Neither the preview renderer nor its
 * camera is transferred to the campaign.
 * @param {string} seed
 * @param {CampaignMapInput['preferences']} preferences
 */
export function prepareCampaignPreview(seed, preferences) {
  const prepared = prepareCampaignMap({
    seed,
    preferences,
    generatorVersion: GENERATOR_VERSION,
    variant: 0,
  });
  const layout = prepareMap(prepared.world, prepared.dressing, { deferRiverSurfaces: true });
  return { ...prepared, layout };
}

/**
 * @param {CampaignMapInput} campaign
 * @param {ReturnType<typeof prepareCampaignPreview>} preview
 */
function matchesPreview(campaign, { world, dressing }) {
  if (
    campaign.hexEdits ||
    campaign.generatorVersion !== GENERATOR_VERSION ||
    campaign.generatorVersion !== world.generatorVersion ||
    campaign.seed !== world.seed ||
    campaign.variant !== dressing.variant
  )
    return false;
  const preferences = worldPreferences(campaign.preferences);
  return PREFERENCE_NAMES.every((name) => preferences[name] === world.preferences[name]);
}

/**
 * Start the renderer import before synchronous data preparation. Call only after
 * the workspace has had a paint opportunity. Import fetching can overlap CPU
 * work; this does not move generation off the main thread.
 *
 * Observe both failures immediately and leave session commit to the caller, so
 * a failed import or disposed entry cannot save a half-open campaign.
 * @param {CampaignMapInput} campaign
 * @param {() => Promise<unknown>} loadView
 * @param {{baseWorld?: ReturnType<typeof import('../generation/world.js').generateWorld>, preview?: ReturnType<typeof prepareCampaignPreview>, active?: () => boolean}} [options]
 * @returns {Promise<(ReturnType<typeof prepareCampaignMap> & {layout?: ReturnType<typeof prepareMap>}) | undefined>}
 */
export async function prepareCampaignEntry(
  campaign,
  loadView,
  { baseWorld, preview, active = () => true } = {},
) {
  if (!active()) return undefined;
  const [, prepared] = await Promise.all([
    loadView(),
    Promise.resolve().then(() => {
      if (!active()) return undefined;
      if (preview && matchesPreview(campaign, preview)) return preview;
      return prepareCampaignMap(campaign, baseWorld);
    }),
  ]);
  return active() ? prepared : undefined;
}
