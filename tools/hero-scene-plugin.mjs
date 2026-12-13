import { generateWorld, generateDressing } from '../src/generation/world.js';
import { prepareMap } from '../src/generation/presentation.js';
import { hexName } from '../src/application/hex-description.js';
import { palettes } from '../src/palette.js';
import { worldPosition } from '../src/generation/hex.js';
import { footerScene } from './footer-scene.mjs';

import { treeContext } from '../src/rendering/pixel-nature-props.js';
import { evergreenSpecies, evergreenKey } from '../src/rendering/pixel-evergreens.js';
import { deciduousShape } from '../src/rendering/pixel-deciduous.js';

function serialize(scene) {
  const evergreen = new Set(),
    deciduous = new Set();
  for (const cell of scene.layout) {
    const context = treeContext(cell);
    for (const prop of cell.props) {
      if (prop.kind !== 'tree') continue;
      if (prop.variant === 1) deciduous.add(deciduousShape(prop, cell.forest, context).key);
      else evergreen.add(evergreenKey(prop, evergreenSpecies(prop, cell.forest)));
    }
  }
  return `export default ${JSON.stringify({ ...scene, foliageKeys: { evergreen: [...evergreen], deciduous: [...deciduous] } })};`;
}

// Prepare the fixed scene in Node, keeping the world generator out of the embed.
export function heroScenePlugin() {
  const id = '\0virtual:hero-scene';
  const footerId = '\0virtual:footer-scene';
  return {
    name: 'wilderness-hero-scene',
    resolveId(source) {
      if (source === 'virtual:hero-scene') return id;
      if (source === 'virtual:footer-scene') return footerId;
    },
    load(source) {
      if (source === footerId) return serialize(footerScene());
      if (source !== id) return;
      const world = generateWorld('heliotest');
      const town = world.cells.find((cell) => cell.key === '0,0');
      const meadow = world.cells.find((cell) => cell.key === '-1,1');
      world.cells.find((cell) => cell.key === '1,-1').forestType = 'spruce';
      town.road ??= { exits: 0, banks: {} };
      town.road.exits |= 1 << 2;
      meadow.road = { exits: (1 << 5) | (1 << 2), banks: {} };
      // An off-map neighbour supplies the normal road port at the SW boundary.
      // It participates only in dressing, never in the seven visible hexes.
      const exit = {
        ...meadow,
        key: '-2,2',
        q: -2,
        r: 2,
        ...worldPosition({ q: -2, r: 2 }),
        road: { exits: 1 << 5, banks: {} },
      };
      const dressing = generateDressing({ ...world, cells: [...world.cells, exit] }, 0);
      const layout = prepareMap(world, dressing);
      return serialize({
        layout,
        palette: palettes.thronefall,
        hexes: layout.map((cell) => ({
          key: cell.key,
          label: cell.key === '0,0' ? 'Town of Far-Nahar' : hexName(cell),
        })),
      });
    },
  };
}
