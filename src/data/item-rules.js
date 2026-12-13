import items from './item-catalogue.js';

// Unique finds are complete stories. They never roll extra adjectives or powers.
const oddities = [];
function odd(sources, name, effect) {
  oddities.push({
    sources: sources.split(' '),
    noun: name,
    effect,
    tags: ['unique', 'magic'],
    tier: 'exceptional',
  });
}
odd(
  'dungeon mine ruins @underground',
  'The Last Match',
  'This single match can set even water alight.',
);
odd(
  'road town city @market',
  'The Hungry Purse',
  'It doubles the coins put inside, but occasionally eats something else from its owner’s pack.',
);
odd(
  'ruins dungeon @secret',
  'The Little Door',
  'No larger than a book, it opens into a cramped empty room when held against a wall.',
);
odd(
  'battlefield stronghold encampment @game',
  'The Coward’s Ring',
  'It turns invisible when its wearer is in danger. Only the ring disappears.',
);
odd(
  'lake river portal @lab @well',
  'The Bottle of Yesterday',
  'One mouthful lets the drinker relive the previous minute. There is only one mouthful.',
);
odd(
  'town city altar @stage @royal',
  'The Honest Mirror',
  'It shows the viewer as their enemies see them.',
);
odd(
  'dungeon mine cave @study @workshop',
  'The Cartographer’s Beetle',
  'This clockwork beetle explores passages and scratches a map into soft wood.',
);
odd(
  'abbey altar battlefield @shrine @grave',
  'The Dead Man’s Candle',
  'It burns only in the presence of someone who has killed another person.',
);
odd(
  'village farmlands encampment @inn',
  'The Bottomless Spoon',
  'Each time it reaches someone’s lips it holds another spoonful of lukewarm onion soup.',
);
odd(
  'dungeon portal @secret @underground',
  'The Spare Shadow',
  'A folded piece of darkness attaches itself to the first person who unfolds it.',
);
odd(
  'meadow farmlands village @house',
  'The Bell of Small Things',
  'It summons every mouse within earshot.',
);
odd(
  'watchtower lighthouse ruins @lab',
  'The Borrowed Eye',
  'Its owner can see through this glass eye by closing both eyes.',
);
odd(
  'stronghold road bridge ferry @market',
  'The King’s Coin',
  'Whoever accepts it becomes convinced that its previous owner was royalty.',
);
odd(
  'denseforest wilderness @garden',
  'The Patient Egg',
  'It hatches exactly a hundred years after someone first wonders what is inside.',
);
odd(
  'abbey town city @house @royal',
  'The Unfinished Portrait',
  'It slowly paints the face of the next person who will die nearby.',
);
odd(
  'dungeon mine @prison',
  'The Locksmith’s Chalk',
  'There is enough chalk to draw a single door. It can be opened once.',
);
odd(
  'lightforest denseforest village @workshop',
  'The Wooden Companion',
  'This little figure moves only when nobody is watching. It seems to be trying to help.',
);
odd(
  'wetlands cave battlefield @grave',
  'The Sack of Teeth',
  'It contains exactly as many teeth as its current owner has in their mouth.',
);
odd(
  'ruins portal @cellar @secret',
  'The Forgotten Key',
  'It opens something its owner once locked and has since forgotten about.',
);
odd(
  'town city @game @market',
  'The Accountant’s Skull',
  'It complains whenever someone nearby miscounts money.',
);

const prefixes = [],
  suffixes = [];
function prefix(slot, words, any, exclude = '', kind = '') {
  for (const text of words.split('|')) prefixes.push({ text, slot, any, exclude, kind });
}
prefix('quality', 'crude|handmade', 'craft', 'rich pristine royal');
prefix('quality', 'finely crafted|ornate|masterfully crafted', 'craft', 'damaged rich');
prefix('quality', 'beautifully carved', 'carving craftedWood', 'damaged engraved');
prefix('quality', 'cheap', 'everyday', 'rich royal treasure');
prefix('quality', 'valuable|exquisite|jewelled', 'trinket ring crown', 'damaged rich', 'wealth');
prefix('quality', 'pearl-studded|gold-plated', 'ring mask', 'damaged', 'gilt');
prefix('size', 'tiny|miniature', 'figure doll trinket', 'sized');
prefix('size', 'small|oversized', 'craft', 'sized long bulky pair');
prefix('size', 'enormous', 'bone scale egg shell feather gem', 'sized trinket');
prefix('size', 'unusually long', 'long cord feather', 'sized');
prefix('state', 'broken', 'rigid', 'magic sealed pristine damaged');
prefix(
  'state',
  'cracked',
  'pottery wood glass bone stone shell gem mirror',
  'magic sealed pristine damaged filled',
);
prefix('state', 'tarnished', 'metal', 'pristine damaged');
prefix('state', 'rusty', 'iron', 'pristine damaged');
prefix('state', 'worn', 'craft leather cloth paper book', 'pristine damaged');
prefix('state', 'battered', 'metal iron leather chest book', 'pristine damaged');
prefix('state', 'pristine', 'craft paper book', 'damaged');
prefix('state', 'half-burnt', 'wood cloth paper book', 'pristine damaged sealed magic');
prefix('state', 'bloodstained', 'cloth leather paper wood bone', 'pristine damaged');
prefix('state', 'frayed', 'cloth cord pouch sack', 'pristine damaged');
prefix('state', 'creased', 'paper leather', 'pristine damaged');
prefix('state', 'tightly bound', 'bundle', 'pristine damaged');
prefix('state', 'moth-eaten', 'cloth fur', 'pristine damaged');
prefix('state', 'dusty', 'basket pouch sack box book cards tool mirror', 'pristine damaged');
prefix('state', 'muddy', 'cord leather fur feather shell', 'pristine damaged');
prefix('state', 'speckled', 'egg feather scale shell');
prefix('state', 'chipped', 'pottery shell bone gem stone', 'pristine damaged');
prefix('colour', 'pale', 'bone feather wax shell chalk', 'coloured');
prefix('size', 'small', 'pouch sack bundle box pile seed plant', 'sized');
prefix('age', 'new|recently made', 'craft', 'aged damaged ancient royal');
prefix('age', 'old', 'craft book paper leather cloth', 'aged');
prefix('age', 'ancient|centuries-old', 'durable', 'aged filled');
prefix(
  'colour',
  'black|white|crimson|dark green|pale blue|violet',
  'cloth wax leather doll mask',
  'coloured',
);
prefix('colour', 'colourless', 'glass gem', 'coloured');
prefix('origin', 'foreign', 'craft book paper', 'foreign royal');
prefix('origin', 'royal|imperial', 'ring key dial cloth coin', 'royal guard foreign');
prefix('origin', 'ceremonial', 'mask cup key', 'faith');
prefix('origin', 'military', 'key dial', 'royal');

prefix('material', 'iron|bronze|copper|silver', 'key ring token cup', 'metal iron');
prefix('material', 'golden', 'ring key token cup', 'metal iron mundane');
prefix('material', 'wooden|ivory|bone', 'carving dice mask doll token', 'wood bone pottery cloth');
prefix('material', 'clay|porcelain', 'doll cup', 'pottery');
prefix('material', 'crystal|obsidian|amber|jade', 'dice carving ring', 'mundane');
prefix('feel', 'unusually heavy|perfectly smooth', 'stone gem metal token', 'engraved');
prefix('feel', 'translucent', 'gem shell egg');
prefix('feel', 'weightless|warm|ice-cold', 'hard metal iron ring key', 'magic', 'eerie');
prefix(
  'feel',
  'twitching|breathing|bleeding|pulsating',
  'doll figure remains egg',
  'magic',
  'eerie',
);
prefix(
  'feel',
  'whispering|strangely familiar',
  'book face portrait figure relic',
  'magic',
  'eerie',
);

function suffix(slot, words, any = '', exclude = '') {
  for (const text of words.split('|')) suffixes.push({ slot, text, any, exclude });
}
suffix(
  'wrap',
  'wrapped in a dirty cloth|carefully wrapped in oilskin',
  '',
  'bulky long pile inset hidden',
);
suffix('wrap', 'tied with a red ribbon', 'bundle paper book pouch cord toy');
suffix(
  'trace',
  'with a neatly stitched patch|with a torn seam',
  'cloth leather pouch sack',
  'damaged',
);
suffix('trace', 'smelling of lavender|stiff with salt', 'cloth leather cord');
suffix('trace', 'smelling of bitter almonds|with a sharp, sweet scent', 'plant seed food');
suffix('trace', 'still damp with dew|crawling with tiny red ants', 'plant feather fur bundle');
suffix('trace', 'gnawed at one end', 'bone wood cord chalk', 'figure');
suffix('trace', 'with a single deep scratch', 'metal iron wood stone shell');
suffix('trace', 'with pale veins running through it', 'stone gem shell');
suffix('trace', 'with a fine crack across the base', 'pottery glass', 'filled sealed');
suffix('trace', 'with a cloudy patch inside', 'glass gem', 'filled');
suffix('trace', 'polished by years of handling', 'metal wood bone trinket', 'finished');
suffix('trace', 'with a corner torn off|flecked with candle wax', 'paper book', 'sealed');
suffix('trace', 'with a loop of twine around it', 'bundle sack box');
suffix('trace', 'covered in dried mud', '', 'pristine waterOnly inset');
suffix('trace', 'smelling faintly of smoke', 'cloth paper book leather wood bundle fur');
suffix('trace', 'stained with dried blood', 'cloth leather wood bone paper', 'pristine');
suffix(
  'trace',
  'showing signs of repeated repairs',
  'cloth leather book cord basket wood',
  'pristine damaged',
);
suffix('trace', 'with a missing piece', 'rigid', 'magic pristine damaged filled');
suffix('inside', 'with a hidden compartment', 'box chest dial book', 'sealed');
suffix('inside', 'filled with something that rattles', 'vessel container', 'empty damaged');
suffix(
  'inside',
  'containing a folded scrap of parchment',
  'book pouch container vessel',
  'empty sealed damaged',
);
suffix('mark', 'bearing a maker’s mark', 'craft');
suffix('mark', 'with its owner’s initials carved into it', 'craftedWood carving');
suffix('mark', 'decorated with tiny flowers', 'cloth pottery book craftedWood');
suffix(
  'mark',
  'bearing the crest of a noble family|bearing two different ownership marks|with its original owner’s name scratched out',
  'surface',
);
suffix(
  'mark',
  'bearing the name of a forgotten king|inscribed with a prayer in an unfamiliar language|marked with the symbol of a forbidden cult',
  'surface',
);
suffix(
  'mark',
  'depicting a creature nobody recognises|decorated with scenes of a great flood|inscribed with the names of seven children',
  'broad',
);
suffix(
  'mark',
  'with a miniature map engraved on its underside',
  'cup box chest figure',
  'long dial pair coin doll wax',
);
suffix('mark', 'bearing a date several centuries in the future', 'paper book coin');
suffix(
  'eerie',
  'that always feels wet when touched|that smells of freshly dug earth|that is slightly warmer than human skin|that makes nearby animals uneasy',
);
suffix(
  'eerie',
  'that seems heavier when nobody is looking|that casts a shadow in the wrong direction|that cannot be seen in mirrors|that grows cold in the presence of the dead',
);
suffix(
  'eerie',
  'that leaves bloody fingerprints|that tastes of salt when touched with the tongue|that attracts flies despite being perfectly clean',
  'hard trinket metal',
);
suffix(
  'eerie',
  'that occasionally gives a quiet sigh|that slowly turns towards the nearest person|that makes sleeping children cry',
  'figure doll portrait face bone',
);
suffix('eerie', 'that feels as though something inside is moving', 'egg chest box pouch glass');
suffix('eerie', 'that smells different to everyone|that appears slightly different each morning');
suffix(
  'power',
  'that glows faintly near hidden doors|that whispers the names of its previous owners|that becomes invisible in moonlight|that returns to its owner’s pack after being discarded',
  'portable',
);
suffix('power', 'that shows a different landscape in its reflection', 'mirror dial gem');
suffix(
  'power',
  'that can never be completely emptied|that contains a tiny thunderstorm',
  'vessel container',
  'empty',
);
suffix(
  'power',
  'that grows heavier with every lie spoken nearby|that lets its owner understand the speech of birds|that absorbs the sound of nearby footsteps|that cannot cross running water',
  'portable',
);
suffix('power', 'that points towards the nearest grave', 'dial key long');
suffix('power', 'that produces a single gold coin every winter', 'container pouch vessel');
suffix('power', 'that reveals writing hidden beneath ordinary ink', 'glass gem mirror');
suffix(
  'power',
  'that remembers the last words spoken in its presence|that ages whenever its owner sleeps|that occasionally speaks in its owner’s voice|that becomes more valuable the further it travels from home',
  'portable',
);

const affinities = {
  marches: 'guard map',
  borderlands: 'guard coin',
  kingdom: 'royal ring',
  crownlands: 'royal trinket',
  dominion: 'guard royal',
  realm: 'portrait royal',
  frontier: 'leather map',
  hinterlands: 'bone wood',
  crossroads: 'trade dial foreign',
  haven: 'fishing trade',
  forgotten: 'aged coin book',
  shattered: 'damaged guard',
  hallowed: 'faith wax',
  accursed: 'bone remains doll',
  wild: 'bone plant fur',
  moonlit: 'gem egg glass',
  drowned: 'fishing shell',
  misty: 'mask map',
  ashen: 'stone iron',
  quiet: 'toy food',
};
export default { items, oddities, prefixes, suffixes, affinities };
