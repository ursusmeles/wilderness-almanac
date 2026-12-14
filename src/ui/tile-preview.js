import { createMapRenderer } from '../rendering/map-renderer.js';

let host;
let renderer;
// A projection under fog has a distinct tile object, even at the same coordinate.
// Keep only the last matching appearance per tile and let old layouts collect.
const images = new WeakMap();

// The menu and inspectors share a single, serially used offscreen renderer.
function prepareRenderer(size = 384) {
  if (!host) {
    host = document.createElement('div');
    host.className = 'campaign-preview';
    host.setAttribute('aria-hidden', 'true');
    document.body.append(host);
    renderer = createMapRenderer(host, {
      motion: false,
      transparent: true,
      groundShadow: false,
      snapshotOnly: true,
    });
  }
  host.style.width = host.style.height = `${size}px`;
  return renderer;
}

async function encode(signal) {
  const blob = await renderer.previewBlob(signal);
  if (!blob || signal.aborted) return '';
  // Keep the existing PNG data URL cache and export format.
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(signal.aborted ? '' : (reader.result ?? ''));
    reader.readAsDataURL(blob);
  });
}

export async function partyPreview(party, colors, color, artStyle, { signal, size }) {
  if (!prepareRenderer(size)) return '';
  renderer.setPartyPiece(party.style, color, artStyle);
  renderer.setPalette(colors);
  return encode(signal);
}

export function cachedTilePreview(tile, colors, artStyle = 'low-poly') {
  const cached = images.get(tile);
  return cached?.signature === JSON.stringify([colors, artStyle]) ? cached.image : '';
}

export async function tilePreview(tile, colors, { artStyle = 'low-poly', signal }) {
  if (!tile) return '';
  const cached = cachedTilePreview(tile, colors, artStyle);
  if (cached) return cached;
  if (!prepareRenderer()) return '';
  renderer.setMap([{ ...tile, q: 0, r: 0 }], { resetView: true, fitContent: true, artStyle });
  renderer.setPalette(colors);
  const image = await encode(signal);
  if (image) images.set(tile, { signature: JSON.stringify([colors, artStyle]), image });
  return image;
}

export function disposeTilePreview() {
  renderer?.dispose();
  host?.remove();
  renderer = host = undefined;
}
