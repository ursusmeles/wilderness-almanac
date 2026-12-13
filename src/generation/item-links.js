import { creatureLabel, creatureTags } from './exploration-scenes.js';
import { distance } from './hex.js';
import { monsterPick } from './monster-exploration.js';

// Linked objects are alternatives in the already selected tier and setting.
// Only evidence in public discoveries can unlock one, never an unexplored
// cell, the hidden identity behind tracks or a future trail destination.
export function itemLinks(context, history, source, tier) {
  const links = [];
  const used = new Set(
    history.filter((row) => row.type === 'item').map((row) => row.relatedDiscoveryId),
  );
  const local = new Set(
    history.filter((row) => row.key === context.key).map((row) => row.itemName),
  );
  const permits = (list) => list.split(' ').includes(source);
  const routes =
    'road bridge ferry town city village encampment watchtower stronghold ruins battlefield @inn @market @dock @cellar @secret @house';
  const hiding =
    routes +
    ' meadow lightforest denseforest farmlands river lake cave dungeon @clearing @garden @underground';
  const woods = 'meadow lightforest denseforest wilderness mountains @clearing';
  const water = 'lake river sea wetlands ferry bridge lighthouse waterfront @dock @wreck';
  for (const row of history) {
    const steps = distance(context, row);
    if (
      !row.id ||
      !row.key ||
      !row.sentence ||
      used.has(row.id) ||
      row.mode === 'sign' ||
      !(steps <= 2)
    )
      continue;
    const where = steps === 0 ? 'here' : steps === 1 ? 'one hex away' : 'two hexes away';
    function offer(level, sources, noun, tags, text, weight = 1) {
      if (tier !== level || !permits(sources) || local.has(noun)) return;
      links.push({ target: row, weight, text, item: { tier, noun, tags: tags.split(' ') } });
    }
    if (row.type === 'people') {
      const activity = row.activity ?? '';
      if (row.personTags?.includes('trader') && row.tradeId && !/missing|stolen/.test(activity))
        offer(
          'distinctive',
          routes + ' ' + water,
          'merchant’s wax seal',
          'wax trade',
          'Its mark matches the goods being traded ' + where + '.',
          3,
        );
      if (row.personTags?.includes('shepherd'))
        offer(
          'mundane',
          woods + ' farmlands road village',
          'sheep bell',
          'metal',
          'The leather strap bears the mark of the shepherd seen ' + where + '.',
          4,
        );
      if (row.personTags?.includes('miner') && !row.personTags.includes('official'))
        offer(
          'mundane',
          'mine cave mountains road encampment @underground',
          'brass pay token',
          'metal',
          'Its number matches a badge worn by a miner seen ' + where + '.',
          4,
        );
      if (
        row.personTags?.includes('trader') &&
        /stolen goods|missing delivery|missing wagon/.test(activity)
      ) {
        offer(
          'mundane',
          routes,
          'torn cargo label',
          'paper damaged',
          'The mark matches the missing shipment reported ' + where + '.',
          5,
        );
        offer(
          'distinctive',
          hiding,
          'locked merchant’s chest',
          'chest sealed',
          'Its guild mark matches the missing shipment reported ' + where + '.',
          5,
        );
      }
      if (/child who vanished|missing child/.test(activity)) {
        offer(
          'mundane',
          hiding,
          'child’s wooden horse',
          'wood toy',
          'It fits the description of a toy belonging to the missing child mentioned ' +
            where +
            '.',
          5,
        );
      }
      if (/missing relic/.test(activity))
        offer(
          'distinctive',
          hiding + ' abbey altar @shrine @grave',
          'silver reliquary',
          'metal faith',
          'It resembles the missing relic described ' + where + '.',
          5,
        );
      if (/missing document/.test(activity))
        offer(
          'mundane',
          routes + ' @study',
          'folded document',
          'paper',
          'The seal matches the description given by the official ' + where + '.',
          5,
        );
      if (row.descriptors?.some((text) => /family crest|coat of arms/.test(text))) {
        const detail = 'The crest matches one seen ' + where + '.';
        offer(
          'distinctive',
          '@grave',
          'coffin bearing a family crest',
          'wood bulky engraved',
          detail,
          4,
        );
        offer('distinctive', routes + ' @royal @study', 'signet ring', 'ring', detail, 3);
      }
    }
    if (row.type === 'location') {
      if (steps && row.placeTags.some((tag) => ['dock', 'fish', 'wreck'].includes(tag)))
        offer(
          'mundane',
          water,
          'strip of driftwood',
          'wood',
          'Someone has scratched directions to the ' +
            row.placeName +
            ' discovered ' +
            where +
            ' into the wood.',
          4,
        );
      if (
        steps &&
        row.placeTags.some((tag) => ['house', 'inn', 'shrine', 'temple', 'guard'].includes(tag))
      )
        offer(
          'distinctive',
          hiding + ' ' + water,
          'folded route map',
          'paper map',
          'The route ends at the ' + row.placeName + ' discovered ' + where + '.',
          4,
        );
      if (
        steps &&
        row.placeTags.some((tag) => ['clearing', 'grove', 'spring', 'pool', 'falls'].includes(tag))
      )
        offer(
          'distinctive',
          woods + ' ' + water,
          'hunter’s map on oiled hide',
          'leather map',
          'Someone has circled the ' + row.placeName + ' discovered ' + where + ' three times.',
          4,
        );
      if (row.placeTags.includes('prison') && !row.placeTags.includes('pen')) {
        offer(
          'mundane',
          routes + ' @prison',
          'iron key',
          'iron key',
          'A tag names the ' + row.placeName + ' discovered ' + where + '.',
          4,
        );
        offer(
          'distinctive',
          routes,
          'ring of brass keys',
          'metal',
          'The keys are marked with the same numbers as the locks at the ' +
            row.placeName +
            ' discovered ' +
            where +
            '.',
          4,
        );
      }
      if (row.source === 'stronghold')
        offer(
          'distinctive',
          routes + ' @royal',
          'silver badge',
          'metal',
          'It bears the emblem of the stronghold explored ' + where + '.',
        );
      if (
        row.placeTags.includes('secret') &&
        row.placeTags.some((tag) => ['room', 'house', 'hall'].includes(tag))
      )
        offer(
          'distinctive',
          routes + ' @study @prison',
          'floor plan',
          'paper map',
          'A red cross marks the ' + row.placeName + ' discovered ' + where + '.',
        );
    }
    if (
      (row.type === 'monster' || row.type === 'animal') &&
      ['sighting', 'encounter'].includes(row.mode)
    ) {
      const label = creatureLabel(row);
      const note = 'The image shows the ' + label + ' seen ' + where + '.';
      if (steps && row.type === 'animal') {
        const traits = creatureTags(row);
        if (traits.has('bird'))
          offer(
            'mundane',
            woods + ' ' + water + ' altar',
            'feather bound in red thread',
            'feather',
            'Its markings match the plumage of the ' + label + ' seen ' + where + '.',
          );
        if (['horse', 'donkey'].includes(row.speciesId))
          offer(
            'mundane',
            'meadow farmlands road bridge village ferry lightforest',
            'broken bridle',
            'leather damaged',
            'The hair caught in its buckle matches the coat of the ' +
              label +
              ' seen ' +
              where +
              '.',
            2,
          );
        if (['trout', 'pike'].includes(row.speciesId))
          offer(
            'mundane',
            'lake river ferry bridge',
            'fishing net with a torn edge',
            'cord fishing',
            'Scales caught in the knots match the ' + label + ' seen ' + where + '.',
            2,
          );
        if (traits.has('mythical'))
          offer(
            'distinctive',
            woods + ' ' + water,
            'carved bone charm',
            'bone',
            'It is carved in the likeness of the ' + label + ' seen ' + where + '.',
            2,
          );
      }
      if (steps && row.type === 'monster') {
        offer(
          'distinctive',
          woods + ' cave mine dungeon standing-stone portal',
          'charcoal rubbing of a stone carving',
          'paper portrait',
          note,
        );
        offer(
          'distinctive',
          water + ' @well @falls',
          'clay monster figurine',
          'pottery figure',
          'It looks like the ' + label + ' seen ' + where + '. It always feels wet when touched.',
        );
      }
      offer(
        'mundane',
        'abbey town city watchtower encampment road @study @prison @inn @house',
        'charcoal sketch',
        'paper portrait',
        note,
      );
      offer(
        'distinctive',
        'abbey altar ruins stronghold @shrine @study @royal @secret',
        'painted panel',
        'wood portrait',
        note,
      );
      offer(
        'exceptional',
        'abbey @shrine @study',
        'ancient painting',
        'portrait aged',
        note + ' The paint is still wet.',
      );
    }
    if (row.type === 'item' && row.itemName === 'sealed letter') {
      offer(
        'mundane',
        routes + ' @study @royal',
        'stick of sealing wax',
        'wax',
        'Its unusual colour matches the wax on the sealed letter found ' + where + '.',
      );
    }
    if (
      row.type === 'item' &&
      steps &&
      row.itemTags?.includes('key') &&
      !row.itemTags.includes('magic') &&
      !row.itemTags.includes('damaged') &&
      !row.prefixes?.includes('broken')
    )
      offer(
        'distinctive',
        routes + ' cave dungeon mine @underground',
        'locked coffer',
        'chest sealed',
        'Its keyhole looks just the right size for the ' + row.itemName + ' found ' + where + '.',
        4,
      );
  }
  return links;
}

export function linkedItem(context, history, source, tier, random) {
  const options = itemLinks(context, history, source, tier);
  if (!options.length || random() >= 0.25) return;
  return monsterPick(options, (row) => row.weight, random);
}
