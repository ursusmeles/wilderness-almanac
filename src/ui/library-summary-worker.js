import { campaignSummary } from '../application/campaign-summary.js';
import { campaignWorld } from '../generation/campaign-world.js';

self.onmessage = ({ data }) => {
  try {
    self.postMessage(campaignSummary(campaignWorld(data)));
  } catch {
    // One unusable replay must not stop other cards or prevent an export.
    self.postMessage(null);
  }
};
