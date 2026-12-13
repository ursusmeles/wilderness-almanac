import { createTopology } from '../map-data.js';
import { directionTo } from './hex.js';

// A hand-authored test fixture, deliberately outside generateWorld and its
// generator-10 replay contract. This map never enters campaign persistence.
export function createAnimalDemoWorld(name = 'Flooded mire') {
  const world = {
    ...createTopology({ radius: 4, sites: [[0, 0]] }),
    name,
    seed: 'animal-exploration-demo',
    stages: { props: true, mountains: true },
    geography: { coastEdges: [], islands: [], archipelagos: [], waterFraction: 0 },
    hydrology: { lakes: [], sources: ['0,-4'], riverKeys: [], meanderBends: [] },
    elevation: { ranges: [], features: [] },
    terrain: { counts: {} },
    settlements: [],
    pointsOfInterest: [],
    crossings: [],
    roads: { links: [], edges: [] },
  };
  const byKey = new Map(world.cells.map((cell) => [cell.key, cell]));
  for (const cell of world.cells) {
    cell.terrain =
      cell.q >= 2 && cell.r <= 0
        ? 'mountains'
        : cell.q >= 1 || cell.r <= -2
          ? 'dense forest'
          : cell.q >= -1 && cell.r <= 1
            ? 'light forest'
            : cell.r >= 1 && cell.q <= 0
              ? 'farmlands'
              : 'meadow';
    cell.elevation = cell.terrain === 'mountains' ? 4 : cell.q >= 1 ? 2 : 0;
    cell.treeVariant = cell.q >= 1 ? 0 : 1;
    if (cell.q === -4 || cell.r === 4 || (cell.r === 3 && cell.q <= -2)) {
      cell.water = 'ocean';
      cell.terrain = 'open water';
      cell.elevation = 0;
    }
    if (['-1,0', '0,0', '1,0'].includes(cell.key)) {
      cell.terrain = 'wetlands';
      cell.elevation = 0;
    }
  }
  const lakeKeys = ['0,-1', '1,-1'];
  for (const key of lakeKeys)
    Object.assign(byKey.get(key), {
      terrain: 'open water',
      water: 'lake',
      lakeId: 'demo-lake',
      elevation: 0,
    });
  world.hydrology.lakes = [{ id: 'demo-lake', hexKeys: lakeKeys }];
  const riverKeys = ['0,-4', '0,-3', '-1,-2', '-1,-1'];
  riverKeys.forEach((key, i) =>
    Object.assign(byKey.get(key), {
      terrain: 'river',
      water: 'river',
      elevation: 0,
      upstream: i ? [riverKeys[i - 1]] : [],
      downstream: riverKeys[i + 1] ?? '0,-1',
      riverWidth: 0.12 + i * 0.025,
      flow: i + 1,
    }),
  );
  world.hydrology.riverKeys = riverKeys;
  byKey.get('0,-1').upstream = [riverKeys.at(-1)];
  for (const [key, type, name] of [
    ['-3,2', 'city', 'Reedgate'],
    ['-1,2', 'town', 'Lowbridge'],
    ['-3,0', 'village', 'Willow End'],
  ]) {
    const id = `demo-${type}`;
    Object.assign(byKey.get(key), {
      terrain: 'meadow',
      elevation: 0,
      pointOfLight: { id, type, size: 1, centre: true },
    });
    world.settlements.push({ id, type, name, regionId: 1, anchorKey: key, hexKeys: [key] });
  }
  Object.assign(byKey.get('-2,2'), { terrain: 'meadow' });
  Object.assign(byKey.get('1,1'), { terrain: 'light forest', elevation: 1 });
  Object.assign(byKey.get('2,1'), { terrain: 'light forest', elevation: 2 });
  for (const route of [['-3,0', '-3,1', '-3,2', '-2,2', '-1,2', '0,2', '1,1', '2,1']]) {
    for (let i = 1; i < route.length; i++) {
      const a = byKey.get(route[i - 1]),
        b = byKey.get(route[i]);
      for (const [start, end] of [
        [a, b],
        [b, a],
      ]) {
        start.road ??= { exits: 0, banks: {} };
        start.road.exits |= 1 << directionTo(start, end);
      }
    }
  }
  const mountains = world.cells.filter((cell) => cell.terrain === 'mountains');
  world.elevation.ranges = [{ id: 'demo-range', hexKeys: mountains.map((cell) => cell.key) }];
  for (const cell of mountains) cell.mountainRangeId = 'demo-range';
  world.geography.waterFraction =
    world.cells.filter((cell) => cell.water === 'ocean').length / world.cells.length;
  for (const cell of world.cells)
    world.terrain.counts[cell.terrain] = (world.terrain.counts[cell.terrain] ?? 0) + 1;
  return world;
}
