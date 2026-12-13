import { worldPreferences, PREFERENCE_NAMES } from '../generation/world-preferences.js';
import {
  GENERATOR_VERSION,
  SUPPORTED_GENERATOR_VERSIONS,
} from '../generation/generator-version.js';
import { MAP_ART_STYLES } from '../application/map-art-style.js';

const validColors = (colors) =>
  colors?.length === 3 && colors.every((c) => /^#[0-9a-f]{6}$/i.test(c));

export function readMapLink(href) {
  const params = new URL(href).searchParams;
  const seed = params.get('seed')?.trim();
  const variant =
    params.has('variant') && /^\d+$/.test(params.get('variant'))
      ? Number(params.get('variant'))
      : undefined;
  const colors = params
    .get('colors')
    ?.split('-')
    .map((color) => `#${color}`);
  const version = params.has('generator') ? Number(params.get('generator')) : undefined;
  const artStyle = params.get('art');
  if (artStyle !== null && !MAP_ART_STYLES.includes(artStyle)) return {};
  if (!SUPPORTED_GENERATOR_VERSIONS.includes(version))
    return params.has('seed')
      ? {
          error: `This map link uses an unsupported generator version. Only version ${GENERATOR_VERSION} is supported.`,
        }
      : {};
  let preferences;
  if (params.has('world')) {
    const values = params.get('world').split(',');
    if (
      values.length !== PREFERENCE_NAMES.length ||
      values.some((value) => !/^-?[0-2]$/.test(value))
    )
      return {};
    preferences = worldPreferences(
      Object.fromEntries(PREFERENCE_NAMES.map((name, index) => [name, Number(values[index])])),
    );
  }
  return {
    ...(artStyle !== null ? { artStyle } : {}),
    ...(params.has('generator') ? { generatorVersion: version } : {}),
    ...(preferences ? { preferences } : {}),
    seed: seed && seed.length <= 128 ? seed : undefined,
    variant: Number.isSafeInteger(variant) ? variant : undefined,
    colors: validColors(colors) ? colors : undefined,
  };
}

export function mapLink(href, { seed, variant, colors, generatorVersion, preferences, artStyle }) {
  const url = new URL(href);
  url.searchParams.delete('generator');
  url.searchParams.delete('world');
  url.searchParams.delete('art');
  if (artStyle === 'pixelart') url.searchParams.set('art', artStyle);
  url.searchParams.set('generator', String(generatorVersion ?? GENERATOR_VERSION));
  if (preferences !== undefined) {
    const values = worldPreferences(preferences);
    url.searchParams.set('world', PREFERENCE_NAMES.map((name) => values[name]).join(','));
  }
  url.searchParams.set('seed', seed);
  url.searchParams.set('variant', String(variant));
  url.searchParams.set('colors', colors.map((color) => color.slice(1)).join('-'));
  return url.href;
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const input = document.createElement('textarea');
  input.value = text;
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.append(input);
  const focused = document.activeElement;
  try {
    input.select();
    if (!document.execCommand('copy')) throw new Error('Clipboard unavailable');
  } finally {
    input.remove();
    focused?.focus();
  }
}

export function shortCoordinates(cell) {
  return cell ? `${cell.regionId}/${cell.x},${cell.y}` : '';
}

export { describeHex } from '../application/hex-description.js';
