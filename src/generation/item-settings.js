import { monsterPick } from './monster-exploration.js';

// Most specific setting first. A laboratory shares the study tag with
// libraries. A crypt can also be underground, a prison cell also a room.
export function itemSetting(place) {
  const tags = new Set(place.placeTags);
  const has = (...keys) => keys.some((key) => tags.has(key));
  const name = place.placeName;
  if (
    has('sealed', 'submerged', 'floating') ||
    place.descriptors.some((detail) =>
      /boarded|flooded|closed to strangers|inaccessible/.test(detail),
    )
  )
    return;
  if (name === 'alchemist’s laboratory') return '@lab';
  if (has('grave')) return '@grave';
  if (has('prison')) return '@prison';
  if (has('royal') && has('room', 'house', 'hall')) return '@royal';
  if (has('inn')) return '@inn';
  if (has('wine')) return '@wine';
  if (has('cellar')) return '@cellar';
  if (has('study')) return '@study';
  if (has('well', 'spring') && !name.includes('fountain')) return '@well';
  if (has('temple', 'shrine')) return '@shrine';
  if (has('market')) return '@market';
  if (has('workshop') && !has('food', 'salt')) return '@workshop';
  if (has('game')) return '@game';
  if (has('stage')) return '@stage';
  if (has('secret') && has('room', 'hall', 'house')) return '@secret';
  if (has('house') && (has('empty') || place.descriptors.includes('abandoned')) && !has('guard'))
    return '@house';
  if (has('falls')) return '@falls';
  if (has('ford')) return '@ford';
  if (has('garden') && !has('underground')) return '@garden';
  if (has('clearing', 'grove') && !has('underground', 'petrified', 'dead', 'bones'))
    return '@clearing';
  if (has('wreck')) return '@wreck';
  if (has('dock') && place.source === 'waterfront') return '@dock';
  if (has('underground') && has('room', 'tunnel', 'cavern', 'hall', 'shaft')) return '@underground';
}

// The phrases introduce the object, so even long relative clauses have a
// clear subject. Do not rely on the current terrain for a room's furnishings.
const positions = {
  meadow: ['Among the tall grasses', 'At the edge of the meadow'],
  lightforest: ['At the foot of a tree', 'Under the fallen leaves'],
  denseforest: ['Between tangled roots', 'Beneath the low branches'],
  wetlands: ['On a patch of firm ground', 'At the edge of the marsh'],
  mountains: ['Among loose rocks', 'In the shelter of a boulder'],
  wilderness: ['Far from any path', 'Out in the wilds here'],
  river: ['On the riverbank', 'Just above the waterline'],
  sea: ['Among the debris on the shore', 'Just above the tide line'],
  lake: ['On the lakeshore', 'At the water’s edge'],
  farmlands: ['At the edge of a field', 'Between two rows of crops'],
  vineyard: ['Under the vines', 'At the end of a row of vines'],
  road: ['At the side of the road', 'Beside a deep wheel rut'],
  bridge: ['At the foot of the bridge', 'Beside the bridge'],
  ferry: ['On the ferry landing', 'Beside the ferry dock'],
  waterfront: ['By the waterfront', 'Among the cargo on the quay'],
  village: ['Behind a cottage', 'At the edge of the village'],
  town: ['In a side street', 'Beside a doorway in town'],
  city: ['In a narrow alley', 'On a doorstep in the city'],
  abbey: ['By the abbey gate', 'Against the abbey wall'],
  watchtower: ['At the foot of the watchtower', 'Beside the door of the watchtower'],
  stronghold: ['By the gates of the stronghold', 'At the base of the outer wall'],
  mine: ['At the mine entrance', 'Among the rocks outside the mine'],
  lighthouse: ['At the foot of the lighthouse', 'By the lighthouse door'],
  encampment: ['Between two tents', 'At the edge of the camp'],
  battlefield: ['In a shallow trench', 'On the battlefield'],
  dungeon: ['Just inside the dungeon entrance', 'Against the dungeon wall'],
  ruins: ['Among the ruins', 'At the foot of a crumbling wall'],
  cave: ['In the mouth of the cave', 'Among the stones on the cave floor'],
  nest: ['At the rim of the nest', 'Among the nest lining'],
  portal: ['Just outside the portal', 'On the ground before the portal'],
  altar: ['At the foot of the altar', 'Behind the altar'],
  'standing stone': ['Beside the standing stone', 'At the base of the standing stone'],
  '@inn': ['Under a table in #', 'Behind a bench in #'],
  '@secret': ['In a dark corner of #', 'Just inside #'],
  '@cellar': ['On the floor of #', 'Against the back wall of #'],
  '@study': ['Among the papers in #', 'On a desk in #'],
  '@shrine': ['At #', 'Among the offerings at #'],
  '@market': ['On a stall at #', 'Beneath a stall at #'],
  '@workshop': ['On a workbench at #', 'In a corner of #'],
  '@lab': ['On a shelf in #', 'On a worktable in #'],
  '@prison': ['By the entrance to #', 'In a corner of #'],
  '@game': ['Under a table in #', 'On the floor of #'],
  '@stage': ['Backstage at #', 'Among the costumes at #'],
  '@royal': ['In a corner of #', 'Just inside #'],
  '@house': ['On the floor of #', 'Beside the entrance to #'],
  '@well': ['Beside #', 'Just beyond the edge of #'],
  '@falls': ['On a wet rock beside #', 'Near the foot of #'],
  '@ford': ['On the bank beside #', 'Among the stones at #'],
  '@clearing': ['At the edge of #', 'On the ground in #'],
  '@garden': ['On the ground in #', 'At the edge of #'],
  '@wreck': ['Among the timbers at #', 'Beneath a plank at #'],
  '@dock': ['Among the cargo at #', 'By the water at #'],
  '@underground': ['In the shadows at #', 'On the ground at #'],
  '@wine': ['At #', 'Beside a barrel at #'],
  '@grave': ['At #', 'On the ground at #'],
};

export function itemPlacement(source, place, item, random) {
  const has = (tag) => item.tags.includes(tag);
  const name = place ? 'the ' + place.placeName : '';
  // Some clues depend on their precise position in the landscape.
  if (item.placement) return item.placement.replace('#', name);
  if (has('waterOnly')) return 'Just beneath the surface of the lake you see';
  const options = positions[source].map((pos) => pos.replace('#', name) + ', you find');
  if (!place) {
    if (
      [
        'meadow',
        'battlefield',
        'ruins',
        'lightforest',
        'denseforest',
        'farmlands',
        'road',
      ].includes(source) &&
      !['food', 'pile', 'plant', 'paper', 'unique'].some(has)
    )
      options.push('Buried in the earth here is');
    if (!['pile', 'long', 'bulky'].some(has)) options.push('Hidden somewhere around here is');
    options.push('Here you can find');
  } else {
    if (['@market', '@shrine', '@workshop', '@study', '@royal'].includes(source))
      options.push('On display at ' + name + ' is');
    if (
      ['@secret', '@house', '@inn', '@cellar', '@prison'].includes(source) &&
      !name.startsWith('the hidden') &&
      !['bulky', 'long', 'chest'].some(has)
    )
      options.push('Hidden inside ' + name + ' is');
    if (source === '@grave' && has('bulky')) return 'At ' + name + ', you find';
  }
  return monsterPick(options, () => 1, random);
}
