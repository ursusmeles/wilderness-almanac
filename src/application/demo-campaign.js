import { findCampaignReplay, validateCampaign } from './campaign-records.js';

// Keep the generator off the library's main thread. The cover and first visit
// come from opening the original generator-10 share link.
const map = {
  generatorVersion: 10,
  seed: '0b714c40-af61c879',
  preferences: { water: 2, elevation: 2, forests: 2, settlements: 0 },
  variant: 0,
  colors: ['#351923', '#248e93', '#ff8928'],
  paletteName: 'Copperwood',
  timeOfDay: 'dawn',
  artStyle: 'pixelart',
  iconKey: '-4,-3',
};

export function createDemoCampaign() {
  return validateCampaign({
    ...map,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    name: 'Demo campaign',
    nameEdited: true,
    partyToken: { key: '1,0', style: 'warden', name: 'The Mighty Five' },
    hexEdits: { version: 1, cells: { '1,0': { visited: true } } },
  });
}

export function hasDemoCover(campaign) {
  return (
    campaign.seed === map.seed &&
    campaign.iconKey === map.iconKey &&
    Boolean(findCampaignReplay([campaign], map)) &&
    Object.values(campaign.hexEdits?.cells ?? {}).every((edit) =>
      Object.keys(edit).every((key) => key === 'visited'),
    )
  );
}
