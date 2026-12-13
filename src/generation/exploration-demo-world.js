import { createAnimalDemoWorld } from './animal-demo-world.js';
import { crossingSite } from './crossings.js';
import { DIRECTIONS } from './hex.js';
import { prepareRiverGeometry, riverFieldFor } from './presentation.js';

// An isolated encounter fixture; never part of generator-10 or saved campaigns.
export function createExplorationDemoWorld(name = 'Flooded mire') {
  const world = createAnimalDemoWorld(name);
  world.stages.pointsOfInterest = true;
  const cells = new Map(world.cells.map((cell) => [cell.key, cell]));
  cells.get('0,3').cropStyle = 'vineyard';
  for (const key of ['2,-4', '3,-4']) {
    Object.assign(cells.get(key), { terrain: 'dense forest', elevation: 2 });
    delete cells.get(key).mountainRangeId;
  }
  world.elevation.ranges[0].hexKeys = world.elevation.ranges[0].hexKeys.filter(
    (key) => cells.get(key).terrain === 'mountains',
  );
  world.terrain.counts.mountains -= 2;
  world.terrain.counts['dense forest'] += 2;
  for (const [key, kind, variant] of [
    ['2,-3', 'ruins', 0],
    ['1,-4', 'mystic', 'standing stone'],
    ['-2,0', 'battlefield', 0],
    ['4,-3', 'dungeon', 'dungeon'],
    ['3,0', 'dungeon', 'mine'],
    ['3,1', 'watchtower', 'watchtower'],
    ['-2,1', 'abbey', 0],
    ['-2,-1', 'encampment', 0],
    ['2,0', 'stronghold', 0],
    ['1,3', 'watchtower', 'lighthouse'],
    ['4,0', 'lair', 'cave'],
    ['2,2', 'lair', 'nest'],
    ['2,-2', 'mystic', 'portal'],
    ['1,0', 'mystic', 'altar'],
  ]) {
    const cell = cells.get(key);
    const poi = {
      id: `demo-${kind}-${key}`,
      key,
      regionId: cell.regionId,
      kind,
      variant,
      temperature: ['abbey', 'encampment'].includes(kind) ? 1 : -1,
      detailSeed: 3107,
      bonus: false,
    };
    cell.pointsOfInterest.push(poi);
    world.pointsOfInterest.push(poi);
  }
  const fields = prepareRiverGeometry(world);
  for (const cell of world.cells) {
    if (cell.water === 'river') {
      cell.hasIsland = fields.allIslands.some(
        ([[x, z]]) => Math.hypot(x - cell.wx, z - cell.wz) < 0.8,
      );
    }
  }
  for (const [key, kind] of [
    ['0,-3', 'bridge'],
    ['-1,-1', 'ferry'],
  ]) {
    const river = cells.get(key);
    const site = crossingSite({
      ...river,
      riverCorners: Array.from({ length: 6 }, (_, k) => [
        Math.sin((k * Math.PI) / 3),
        Math.cos((k * Math.PI) / 3),
      ]),
      river: riverFieldFor(river, fields),
      riverCurve: fields.curves.get(river.key),
      riverLandSides: DIRECTIONS.map(([q, r]) => {
        const other = cells.get(`${river.q + q},${river.r + r}`);
        return !!other && !other.water;
      }),
    });
    if (!site) throw new Error('Exploration demo crossing has no dry banks.');
    river.crossing = {
      ...site,
      kind,
      networkId: 'demo-river',
      material: 'wood',
      settlementId: 'demo-village',
      boatPosition: 0.5,
    };
    world.crossings.push({ key: river.key, ...river.crossing });
  }
  return world;
}
