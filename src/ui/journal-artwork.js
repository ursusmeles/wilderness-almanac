import { ARCANA_MEANINGS, MAJOR_ARCANA } from '../application/party-journal.js';

export const oracleDieSrc = (face) => `/images/oracle-dice/d6-${face}.png`;

// Both surfaces read the saved answer, including modifiers and the d6 cap.
export function oracleSpan(entry) {
  const start = entry.text.lastIndexOf('Oracle:');
  if (start < 0) return;
  const match = entry.text.slice(start).match(/\(d6: \d+(?: [−+-] \d+)? = (-?\d+)(?: → (\d+))?\)$/);
  if (!match) return;
  return {
    type: 'die',
    start: start + 'Oracle: '.length,
    end: start + match.index + match[0].length,
    label: match[2] ?? match[1],
    suffix: entry.text.slice(start + 'Oracle: '.length, start + match.index).trimEnd(),
  };
}

export function journalArtwork(entry) {
  if (entry.kind === 'abstract') {
    const title = entry.text.trim().split('\n')[0].replace(/\.$/, '');
    const card = MAJOR_ARCANA.find((name) => title === `Abstract: ${name}`);
    if (card)
      return {
        title: card,
        meanings: ARCANA_MEANINGS[card],
        src: `/images/major-arcana/${card.toLowerCase().replaceAll(' ', '-')}.png`,
        className: 'hp-journal-card',
        width: 94,
        height: 194,
      };
  }
  if (entry.kind === 'oracle') {
    const result = oracleSpan(entry);
    if (result && /^[1-6]$/.test(result.label))
      return {
        title: result.suffix,
        face: result.label,
        description: entry.text.slice(0, entry.text.lastIndexOf('Oracle:')).trim(),
        src: oracleDieSrc(result.label),
        className: 'hp-journal-die',
        width: 64,
        height: 64,
      };
  }
}
