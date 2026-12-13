// @ts-check
import { surfaceHeight } from '../generation/math.js';
import { resolveRiverSurface } from '../generation/river-surface-cache.js';

/** @typedef {import('./map-renderer-types.js').ControlCell} ControlCell */
/** @typedef {{positions: Float32Array, x: number, z: number}} Outline */

const hexCorners = Array.from({ length: 6 }, (_, k) => [
  Math.sin((k * Math.PI) / 3),
  Math.cos((k * Math.PI) / 3),
]);

/**
 * A river ring samples hundreds of points. Bin triangles in local hex space
 * once, retaining their order so shared edges use the same first matching face.
 * The temporary bins are discarded as soon as the outline is complete.
 * @param {import('./map-renderer-types.js').Surface} surface
 */
function indexSurface(surface) {
  const { vertices, triangles } = surface;
  const size = 16;
  /** @param {number} value */
  const bin = (value) => Math.max(0, Math.min(size - 1, Math.floor(((value + 1) * size) / 2)));
  /** @type {number[][][]} */
  const bins = Array.from({ length: size * size }, () => []);
  // Cover surfaceHeight's -1e-7 barycentric tolerance on a two-unit hex.
  const pad = 1e-6;
  for (const triangle of triangles) {
    const a = vertices[triangle[0]],
      b = vertices[triangle[1]],
      c = vertices[triangle[2]];
    const left = bin(Math.min(a[0], b[0], c[0]) - pad);
    const right = bin(Math.max(a[0], b[0], c[0]) + pad);
    const bottom = bin(Math.min(a[2], b[2], c[2]) - pad);
    const top = bin(Math.max(a[2], b[2], c[2]) + pad);
    for (let row = bottom; row <= top; row++)
      for (let col = left; col <= right; col++) bins[row * size + col].push(triangle);
  }
  /** @param {number} x @param {number} z */
  return (x, z) => surfaceHeight({ vertices, triangles: bins[bin(z) * size + bin(x)] }, x, z);
}

/** @param {ControlCell} cell */
function outlinePositions(cell) {
  const surface = cell.surface || resolveRiverSurface(cell.riverSurface);
  const height = surface && indexSurface(surface);
  const corners = cell.riverCorners || cell.corners || hexCorners;
  const n = cell.riverSurface ? 28 : surface ? 8 : 1;
  const inner = surface ? 0.966 : 0.932,
    outer = surface ? 0.996 : 0.977;
  const positions = new Float32Array(6 * n * 18);
  let offset = 0;
  for (let k = 0; k < 6; k++) {
    const a = corners[k],
      b = corners[(k + 1) % 6];
    /** @param {number} t @param {number} factor */
    function point(t, factor) {
      const x = (a[0] + (b[0] - a[0]) * t) * factor,
        z = (a[1] + (b[1] - a[1]) * t) * factor;
      return [x, cell.top + (height ? Math.max(0, height(x, z)) : 0) + 0.018, z];
    }
    let start = point(0, inner),
      end = point(0, outer);
    for (let j = 1; j <= n; j++) {
      const nextEnd = point(j / n, outer),
        nextStart = point(j / n, inner);
      for (const vertex of [start, end, nextEnd, start, nextEnd, nextStart]) {
        positions.set(vertex, offset);
        offset += 3;
      }
      start = nextStart;
      end = nextEnd;
    }
  }
  return positions;
}

// Cache only numeric data. Each ring still owns its own disposable geometry.
export function createOutlineCache() {
  /** @type {WeakMap<ControlCell, Pick<ControlCell, 'top' | 'surface' | 'riverSurface' | 'corners'> & {outline: Outline}>} */
  const cache = new WeakMap();
  /** @param {ControlCell} cell */
  return (cell) => {
    const { top, surface, riverSurface } = cell;
    const corners = cell.riverCorners || cell.corners;
    const { x, z } = cell.g.position;
    const previous = cache.get(cell);
    if (
      previous &&
      previous.top === top &&
      previous.surface === surface &&
      previous.riverSurface === riverSurface &&
      previous.corners === corners &&
      previous.outline.x === x &&
      previous.outline.z === z
    )
      return previous.outline;
    const outline = { positions: outlinePositions(cell), x, z };
    cache.set(cell, { top, surface, riverSurface, corners, outline });
    return outline;
  };
}

/** @param {Outline[]} outlines */
export function combineOutlines(outlines) {
  const points = new Float32Array(outlines.reduce((sum, item) => sum + item.positions.length, 0));
  let offset = 0;
  for (const { positions, x, z } of outlines) {
    for (let i = 0; i < positions.length; i += 3) {
      points[offset++] = positions[i] + x;
      points[offset++] = positions[i + 1];
      points[offset++] = positions[i + 2] + z;
    }
  }
  return points;
}
