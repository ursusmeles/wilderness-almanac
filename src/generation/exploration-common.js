// Only freeze owned data (the rule snapshots and newly drawn profiles).
export function freezeExplorationData(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeExplorationData);
    Object.freeze(value);
  }
  return value;
}

// Keep identity independent of the random draws that select encounter content.
let fallbackId = 0;
export function freshDiscoveryId() {
  return globalThis.crypto?.randomUUID?.() ?? `discovery-${Date.now()}-${++fallbackId}`;
}

// Articles for generated noun phrases in the discovery catalogues.
export function indefiniteArticle(phrase) {
  if (/^(?:one\b|uni[ctv])/.test(phrase)) return 'a';
  return /^[aeiou]/.test(phrase) ? 'an' : 'a';
}
