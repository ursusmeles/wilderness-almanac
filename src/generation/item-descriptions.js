import { indefiniteArticle } from './exploration-common.js';
import data from '../data/item-rules.js';
import { monsterPick } from './monster-exploration.js';

const { prefixes, suffixes } = data;
const order = ['quality', 'size', 'feel', 'state', 'age', 'colour', 'origin', 'material'];
const wear = [
  'broken',
  'cracked',
  'tarnished',
  'rusty',
  'worn',
  'battered',
  'half-burnt',
  'bloodstained',
];
const any = (tags, list) => !!list && list.split(' ').some((tag) => tags.has(tag));
const strange = (row) => row.kind === 'eerie' || ['power', 'eerie'].includes(row.slot);
const matches = (tags, row) => (!row.any || any(tags, row.any)) && !any(tags, row.exclude);

// Keep capabilities separate. A piece of flint is hard, but it doesn't
// have a maker. A book can bear a crest without accepting a metal prefix.
function properties(item) {
  const { noun } = item;
  const tags = new Set([...item.tags, item.tier]);
  const has = (list) => any(tags, list);
  if (noun.includes('crown')) tags.add('crown');
  if (has('wood') && !/torch|driftwood|tree|bundle|firewood/.test(noun)) tags.add('craftedWood');
  if (
    has(
      'metal iron pottery craftedWood key token carving mask dial chest mirror cup ring tool trinket',
    ) &&
    !has('pair cloth wax')
  )
    tags.add('rigid');
  if (!has('long bulky pile bundle pair')) tags.add('portable');
  if (has('metal iron pottery stone bone wood glass gem shell mirror')) tags.add('hard');
  if (has('metal iron pottery wood glass stone bone gem ring key coin trinket relic'))
    tags.add('durable');
  if (
    has('rigid leather cloth figure book box dice basket cards jewellery doll') &&
    !has('damaged remains pile')
  )
    tags.add('craft');
  if (has('paper portrait cloth book chest box')) tags.add('broad');
  if (has('craft broad') && !has('basket dice jewellery tool pair blank')) tags.add('surface');
  if (item.tier === 'mundane' && has('craft')) tags.add('everyday');
  if (
    /^(?:bottle|jar|pot|vial|flask|pouch|sack|basket|box|chest|crate|packet) (?:of|containing)/.test(
      noun,
    )
  )
    tags.add('filled');
  if (has('filled')) {
    tags.delete('rigid');
    tags.delete('craft');
    tags.delete('surface');
    tags.delete('broad');
  }
  if (/\b(black|green|red|silver|white|golden|grey|blue)\b/.test(noun)) tags.add('coloured');
  if (/\b(gold|golden|silver|jewelled|ivory)\b/.test(noun)) tags.add('treasure');
  if (
    /\b(ancient|old|fossilised|petrified|forgotten|vanished|dead king|buried|extinct)\b/.test(noun)
  )
    tags.add('aged');
  if (/\b(engraved|carved|painted|polished|ornamental|simple|handmade|decorated)\b/.test(noun))
    tags.add('finished');
  if (/\b(large|tiny|small|enormous|miniature|giant|colossal)\b/.test(noun)) tags.add('sized');
  return tags;
}

// Exclusions work in both directions, independently of selection order.
function compatiblePrefixes(tags, chosen, candidate) {
  const all = [...chosen, candidate];
  const slots = new Set(all.map((row) => row.slot));
  if (slots.size !== all.length || all.filter(strange).length > 1) return false;
  const words = new Set(all.map((row) => row.text));
  const has = (...texts) => texts.some((text) => words.has(text));
  if (slots.has('age') && slots.has('state')) return false;
  if (slots.has('quality') && (slots.has('state') || tags.has('finished'))) return false;
  if (slots.has('material') && (slots.has('colour') || all.some((row) => row.kind === 'gilt')))
    return false;
  if (slots.has('origin') && slots.has('quality')) return false;
  if (has('perfectly smooth') && (slots.has('state') || slots.has('quality'))) return false;
  if (has('cheap', 'crude') && (slots.has('material') || slots.has('origin'))) return false;
  if (has('translucent') && slots.has('colour')) return false;
  if (has('beautifully carved') && slots.has('material')) return false;
  if (has('new', 'recently made') && (slots.has('quality') || tags.has('finished'))) return false;
  if (slots.has('feel') && slots.has('state')) return false;
  if (slots.has('age') && has('unusually long', 'perfectly smooth', 'unusually heavy'))
    return false;
  if (has('beautifully carved', 'perfectly smooth') && slots.has('size')) return false;
  if (has('pearl-studded', 'gold-plated') && slots.has('colour')) return false;
  if (has('pristine') && all.some(strange)) return false;
  return true;
}

function prefixList(item, tags, themes, used, random) {
  const chosen = [];
  const pool = prefixes.filter((row) => {
    if (!matches(tags, row) || item.noun.includes(row.text)) return false;
    if (strange(row) && (item.tier === 'exceptional' || tags.has('damaged'))) return false;
    if (row.slot === 'age' && /^(small|tiny|miniature|unusually|large|oversized) /.test(item.noun))
      return false;
    if (row.slot === 'material' && /^pair of /.test(item.noun) && !tags.has('dice')) return false;
    if (row.slot === 'material' && item.noun.includes('’s ')) return false;
    if (row.slot === 'size' && (/^handful of /.test(item.noun) || tags.has('inset'))) return false;
    if (row.slot === 'state' && tags.has('filled') && row.text !== 'dusty') return false;
    if (row.text === 'unusually long' && /^(coil|length|spool|woven)/.test(item.noun)) return false;
    if (row.text === 'tightly bound' && !item.noun.startsWith('bundle')) return false;
    if (['translucent', 'colourless'].includes(row.text) && tags.has('filled')) return false;
    if (
      row.text === 'enormous' &&
      / of a | of an |crown|charm|flute|comb|necklace|polished|figurine/.test(item.noun)
    )
      return false;
    if (
      row.text === 'perfectly smooth' &&
      /cluster|fragment|fossil|tool|natural|raw|smooth/.test(item.noun)
    )
      return false;
    if (row.slot === 'age' && item.noun.startsWith('discarded')) return false;
    if (tags.has('sized') && ['quality', 'feel', 'material', 'origin'].includes(row.slot))
      return false;
    if (tags.has('pair') && ['size', 'origin', 'feel', 'colour'].includes(row.slot)) return false;
    if (
      row.slot === 'quality' &&
      (tags.has('pair') || (tags.has('treasure') && row.text === 'crude'))
    )
      return false;
    if (row.slot === 'colour' && tags.has('finished')) return false;
    if (row.slot === 'feel' && tags.has('filled')) return false;
    if (row.slot === 'age' && item.noun.includes('’s ') && row.text === 'old') return false;
    if (tags.has('inset') && row.slot !== 'age') return false;
    if (tags.has('damaged') && row.slot !== 'age') return false;
    if (row.slot === 'origin' && /’s |^(?:set|pair|bundle|pack|box) of /.test(item.noun))
      return false;
    return true;
  });
  for (const chance of [0.75, 0.35, 0.1]) {
    if (random() >= chance) break;
    const available = pool.filter((row) => compatiblePrefixes(tags, chosen, row));
    if (!available.length) break;
    chosen.push(
      monsterPick(
        available,
        (row) => {
          const favoured = themes.some(
            (theme) =>
              theme.goods.includes(row.text) ||
              (['kingdom', 'crownlands', 'realm'].includes(theme.name) &&
                ['royal', 'golden'].includes(row.text)) ||
              (theme.name === 'dominion' && row.text === 'imperial') ||
              (theme.name === 'forgotten' && row.text === 'ancient') ||
              (theme.name === 'shattered' && wear.includes(row.text)),
          );
          return (favoured ? 6 : 1) * (strange(row) ? 0.08 : 1) * (used.has(row.text) ? 0.15 : 1);
        },
        random,
      ),
    );
  }
  return chosen.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
}

function suffixList(item, tags, first, themes, used, random) {
  if (random() >= 0.6 || tags.has('inset') || tags.has('magic') || item.noun.includes(' that '))
    return [];
  const words = new Set(first.map((row) => row.text));
  const newItem =
    ['new', 'recently made', 'pristine'].some((text) => words.has(text)) || tags.has('pristine');
  const damage =
    tags.has('damaged') || first.some((row) => row.slot === 'state' && row.text !== 'pristine');
  const mark =
    !tags.has('engraved') &&
    !tags.has('blank') &&
    !tags.has('finished') &&
    !words.has('perfectly smooth') &&
    !first.some((row) => row.slot === 'origin');
  const choices = suffixes.filter((row) => {
    if (!matches(tags, row)) return false;
    if (row.slot === 'mark' && (!mark || newItem || tags.has('sealed'))) return false;
    if (row.slot === 'trace' && (newItem || damage || words.has('perfectly smooth'))) return false;
    if (row.slot === 'trace' && tags.has('waterOnly')) return false;
    if (row.text.includes('damp with dew') && /dried|dry|underground/.test(item.noun)) return false;
    if (row.text.includes('torn seam') && !tags.has('cloth') && !tags.has('leather')) return false;
    if (row.text.includes('gnawed') && /skull|jar|tablet|idol|bucket|pouch|bowl/.test(item.noun))
      return false;
    if (row.text.includes('flowers') && /torch|spike|wooden rake/.test(item.noun)) return false;
    if (row.text.includes('prayer') && /fragment|torn|letter|contract|signet/.test(item.noun))
      return false;
    if (row.slot === 'mark' && tags.has('filled')) return false;
    if (row.slot === 'wrap' && tags.has('waterOnly')) return false;
    if (row.text.includes('perfectly clean') && tags.has('waterOnly')) return false;
    if (row.text.includes('heavier') && words.has('weightless')) return false;
    if (row.slot === 'inside' && damage) return false;
    if (newItem && row.text.includes('dirty')) return false;
    if (row.slot === 'power' && (item.tier !== 'exceptional' || damage)) return false;
    if (
      strange(row) &&
      (first.some(strange) ||
        tags.has('pair') ||
        item.noun.includes(' containing ') ||
        tags.has('engraved') ||
        / of (?:an? |the )/.test(item.noun))
    )
      return false;
    if (words.has('unusually heavy') && /heavier|weight/.test(row.text)) return false;
    if (/perfectly clean/.test(row.text) && damage) return false;
    return true;
  });
  if (mark && tags.has('surface') && !tags.has('sealed')) {
    for (const theme of themes)
      choices.push({ slot: 'mark', text: 'bearing ' + theme.emblem, theme: theme.name });
  }
  const haunted = themes.some((theme) => theme.name === 'accursed' || theme.name === 'moonlit');
  const score = (row) => {
    const odd = item.tier === 'mundane' ? 0.025 : item.tier === 'distinctive' ? 0.11 : 0.35;
    const weight = row.theme
      ? 7
      : row.slot === 'wrap'
        ? 0.55
        : row.slot === 'power'
          ? 1.5
          : row.slot === 'eerie'
            ? odd * (haunted ? 3 : 1)
            : 1;
    const wet = tags.has('wet') && row.text.includes('always feels wet');
    return (wet ? 7 : weight) * (used.has(row.text) ? 0.15 : 1);
  };
  if (!choices.length) return [];
  const detail = monsterPick(choices, score, random);
  if (random() >= 0.2) return [detail];
  // One wrapping plus a physical detail, or one physical detail and a
  // property. Never combine competing histories or two supernatural effects.
  const second = choices.filter((row) => {
    if (row.slot === detail.slot || (strange(detail) && strange(row))) return false;
    if (strange(row) || strange(detail)) {
      const other = strange(row) ? detail : row;
      return other.slot === 'wrap' && !other.text.includes('dirty');
    }
    const wrap = row.slot === 'wrap' ? row : detail;
    if (wrap.slot !== 'wrap') return false;
    const physical = wrap === row ? detail : row;
    return physical.slot === 'mark' || physical.slot === 'inside';
  });
  if (!second.length) return [detail];
  return [detail, monsterPick(second, score, random)].sort(
    (a, b) => Number(a.slot === 'wrap') - Number(b.slot === 'wrap'),
  );
}

export function describeItem(item, profile, used, random, linked = false) {
  if (item.effect)
    return { description: item.noun, prefixes: [], suffixes: [], effect: item.effect };
  const tags = properties(item);
  const first = linked ? [] : prefixList(item, tags, profile.themes, used, random);
  const last = linked ? [] : suffixList(item, tags, first, profile.themes, used, random);
  const words = first.map((row) => row.text);
  const material = first.find((row) => row.slot === 'material');
  const phrase =
    material && item.noun.startsWith('pair of ')
      ? [...words.slice(0, -1), 'pair of', material.text, item.noun.slice(8)].join(' ')
      : [...words, item.noun].join(' ');
  let description = indefiniteArticle(phrase) + ' ' + phrase;
  const ends = last.map((row) => row.text);
  if (ends.length) description += ' ' + ends[0];
  if (ends.length === 2) description += ', ' + ends[1];
  return {
    description,
    prefixes: words,
    suffixes: ends,
    descriptorTheme: last.find((row) => row.theme)?.theme,
  };
}
