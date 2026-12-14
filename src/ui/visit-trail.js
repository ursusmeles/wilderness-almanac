import { DIRECTIONS, keyOf } from '../generation/hex.js';

// Each pair of moves halves the extra brightness above the permanent outline.
const halfLifeMoves = 2;

function visitRecency({ partyToken, journal = [] }) {
  const recent = new Map([[partyToken.key, 1]]);
  let moves = 0;
  for (let i = journal.length - 1; i >= 0; i--) {
    const entry = journal[i];
    if (entry.kind !== 'move') continue;
    const key = entry.mentions.find((mention) => mention.type === 'hex')?.key;
    if (key && !recent.has(key)) recent.set(key, 2 ** (-moves / halfLifeMoves));
    moves++;
  }
  return recent;
}

export function visitPaths({ campaign, visibleLayout }, corners, project) {
  const recent = visitRecency(campaign);
  const visited = new Map();
  for (const tile of visibleLayout) {
    if (tile.fogState === 'visited') visited.set(tile.key, tile);
  }
  const paths = [];
  for (const tile of visited.values()) {
    // The corner loop starts at +Z and runs opposite to the axial directions.
    const neighbours = corners.map((_, k) => {
      const [q, r] = DIRECTIONS[(7 - k) % 6];
      return visited.get(keyOf(tile.q + q, tile.r + r));
    });
    const vertex = (k, top = tile.top) => {
      const [x, z] = corners[k];
      return project(tile.wx + x, top, tile.wz + z);
    };
    let d = '';
    for (let k = 0; k < corners.length; k++) {
      if (neighbours[k]) continue;
      const end = (k + 1) % 6;
      const before = neighbours[(k + 5) % 6];
      const after = neighbours[end];
      // Join the perimeter across a cliff only at its exposed corners.
      d += before?.top < tile.top ? 'M' + vertex(k, before.top) + 'L' : 'M';
      d += vertex(k) + 'L' + vertex(end);
      if (after?.top < tile.top) d += 'L' + vertex(end, after.top);
    }
    if (!d) continue;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.dataset.key = tile.key;
    path.style.setProperty('--recency', recent.get(tile.key) ?? 0);
    path.setAttribute('d', d);
    paths.push(path);
  }
  return paths;
}
