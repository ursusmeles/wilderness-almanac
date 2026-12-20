import { TOP_RADIUS } from '../generation/math.js';
import { MAP_CAMERA_POSITION, MAP_LOOK_AT_HEIGHT } from '../map-framing.js';
import { createMapPalette } from '../map-palette.js';
import { hexToOklch, paletteTheme } from '../palette.js';

// Project a bare tile in the same orthographic view as the finished preview.
// The placeholder must be available before the WebGL preview queue can run.
const [x, y, z] = MAP_CAMERA_POSITION;
const horizontal = Math.hypot(x, z);
const pitch = Math.atan2(y - MAP_LOOK_AT_HEIGHT, horizontal);
const outline = Array.from({ length: 6 }, (_, index) => {
  const angle = (index * Math.PI) / 3 - Math.atan2(x, z);
  return [Math.sin(angle), Math.cos(angle) * Math.sin(pitch)];
});
const previewPadding = 1.08; // Match fitPreviewCamera's square framing.
const polygon = (points, color) => `<polygon points="${points.join(' ')}" fill="${color}"/>`;

function blankTile(top, surface, color) {
  const height = top * Math.cos(pitch);
  const water = surface === 'water';
  // Match the raised rim in terrain-meshes.js without loading the mesh builder.
  const radius = water ? 0.976 : TOP_RADIUS;
  const bevel = (water ? 0.025 : 0.075) * Math.cos(pitch);
  const half =
    previewPadding *
    Math.max(...outline.map(([u, v]) => Math.max(Math.abs(u), Math.abs(v) + height / 2)));
  const rim = outline.map(([u, v]) => [u, v + bevel]);
  const bottom = outline.map(([u, v]) => [u, v + height]);
  // Approximate the still renderer's overhead light and deeply shaded sides.
  const shade = (role, shadow) => `color-mix(in srgb,${color(role)},black ${shadow}%)`;
  const faces = outline.map(([u, v], i) => {
    const next = (i + 1) % outline.length;
    const [right, end] = outline[next];
    if (right < u) return '';
    const side = shade('side', end > v ? 40 : 50);
    return polygon([rim[i], rim[next], bottom[next], bottom[i]], side);
  });
  const crown = outline.map(([u, v]) => [u * radius, v * radius]);
  const lit = `color-mix(in srgb,${color(surface)},white 10%)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-half} ${height / 2 - half} ${half * 2} ${half * 2}">
    ${faces.join('')}
    ${polygon(rim, shade(water ? 'waterDeep' : 'bevel', 22))}
    ${polygon(crown, lit)}
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Retain only the active palette's small set of elevation and surface variants.
let active;
export function setBlankTile(frame, tile, colors) {
  const signature = colors.join(',');
  if (active?.signature !== signature)
    active = {
      signature,
      palette: createMapPalette(colors),
      theme: paletteTheme(colors),
      images: new Map(),
    };
  // Match the map's unknown shells and grayscale land while the preview decodes.
  const hidden = tile.fogState === 'undiscovered';
  const grayscale = tile.fogState === 'unvisited' && tile.type !== 'Open water';
  const surface = tile.water ? 'water' : tile.tone ? 'groundLight' : 'ground';
  const key = [tile.fogState, surface, tile.top].join(':');
  if (!active.images.has(key)) {
    const color = (role) => {
      if (hidden) return role === 'bevel' ? active.theme.line : active.theme.bg;
      const base = active.palette.role(role);
      return grayscale ? `oklch(${hexToOklch(base)[0]} 0 0)` : base;
    };
    active.images.set(key, blankTile(tile.top, surface, color));
  }
  frame.style.setProperty('--blank-tile', active.images.get(key));
}
