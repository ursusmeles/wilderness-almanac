import { campaignWorld, campaignDressing } from '../generation/campaign-world.js';
import { MAX_CAMPAIGN_BYTES, validateCampaign } from './campaign-records.js';

// File imports additionally replay structural edits and validate their dressing.
export * from './campaign-records.js';

export function importCampaign(source) {
  if (new TextEncoder().encode(source).length > MAX_CAMPAIGN_BYTES)
    throw new Error('Choose a campaign JSON file smaller than 16 MB.');
  let data;
  try {
    data = JSON.parse(source);
  } catch {
    throw new Error('This file is not valid JSON. Choose a Wilderness Almanac campaign export.');
  }
  // Earlier product namespaces used the same versioned campaign envelope.
  // The full replay record and dressing remain subject to validation below.
  if (
    typeof data?.format !== 'string' ||
    !/^[a-z][a-z0-9-]{0,63}-campaign$/.test(data.format) ||
    ![1, 2, 3, 4].includes(data.version)
  )
    throw new Error('Choose a supported Wilderness Almanac campaign export.');
  const campaign = validateCampaign(data.campaign);
  if (campaign.hexEdits) campaignDressing(campaign, campaignWorld(campaign));
  return campaign;
}
