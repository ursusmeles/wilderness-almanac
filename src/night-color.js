// @ts-check

export const NIGHT_TINT = '#c8ddff';

/**
 * Cool the shared background and materials in linear RGB. Leave most of
 * the darkening to the moonlight so palette differences remain visible.
 * @template {{r: number, g: number, b: number}} T
 * @param {T} color
 * @param {{r: number, g: number, b: number}} tint
 * @returns {T}
 */
export function applyNightTint(color, tint) {
  const gray = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
  for (const channel of /** @type {const} */ (['r', 'g', 'b'])) {
    color[channel] += (gray - color[channel]) * 0.36;
    color[channel] *= tint[channel];
    color[channel] *= 0.85;
  }
  return color;
}
