// Each entry describes the head noun, its physical properties and any special
// requirements. A compound such as a bottle of fog inherits the bottle's tags.
const items = [];
const sourceNames = (sources) =>
  sources.split(' ').map((key) => (key === 'standing-stone' ? 'standing stone' : key));
function add(sources, mundane, distinctive, exceptional, theme) {
  for (const [tier, rows] of Object.entries({ mundane, distinctive, exceptional })) {
    for (const [noun, properties] of Object.entries(rows)) {
      items.push({
        sources: sourceNames(sources),
        tier,
        noun,
        tags: properties.split(' '),
        theme,
      });
    }
  }
}

add(
  'meadow',
  {
    'shepherd’s whistle': 'metal',
    'woollen mitten stuffed with dried mint': 'cloth inset',
    'clay jug of sour cider': 'pottery filled',
    'cowbell with its clapper wrapped in cloth': 'metal inset',
    'wicker basket': 'basket',
    'pouch of seeds': 'pouch plant',
    'pot of honey': 'pottery food',
    'straw hat lined with a scrap of a map': 'straw inset',
  },
  {
    'silver hare brooch': 'metal trinket',
    'painted wooden horse': 'wood figure toy',
    'necklace of coloured eggshells': 'jewellery fragile',
    'ring woven from human hair': 'hair',
    'tiny coffin filled with dead bees': 'wood sized inset',
    'embroidered picnic cloth': 'cloth',
    'porcelain shepherdess': 'pottery figure',
    'brass whistle shaped like a hare': 'metal inset',
    'rubbing of a worn inscription on a burial stone': 'paper engraved',
    'folding sundial with a compass in its base': 'metal dial inset',
  },
  {
    'golden shepherd’s crook': 'metal long',
    'finger ring big enough to wear as a belt': 'metal sized inset',
    'seed that sprouts in footprints': 'seed magic',
    'skull of a two-headed lamb': 'bone',
    'crown of everlasting flowers': 'plant magic',
  },
);
add(
  'lightforest',
  {
    'mushroom basket': 'basket',
    'bundle of dry kindling wrapped in waxed cloth': 'bundle inset',
    'pot of pine resin': 'pottery',
    'leather waterskin': 'leather vessel',
    'bundle of herbs': 'bundle plant',
    'small axe': 'tool sized',
    'wooden bowl carved with a trail of hoofprints': 'wood vessel inset',
    snare: 'cord',
  },
  {
    'antler comb': 'bone trinket',
    'wooden animal mask': 'wood face',
    'hunter’s silver whistle': 'metal',
    'necklace of animal teeth': 'jewellery',
    'carved hunting horn': 'bone',
    'bundle of white feathers': 'bundle',
    'map drawn on birch bark': 'map bark',
    'amber pendant': 'stone trinket',
    'charcoal sketch of a trail marked with three notches': 'paper map engraved',
    'set of carved wooden bird calls': 'wood inset',
    'glove with a tiny brass bell on every finger': 'leather inset',
  },
  {
    'acorn made of gold': 'metal trinket',
    'spiral horn of a horse-like creature': 'bone',
    'wooden hand with moving fingers': 'wood magic',
    'bottle containing a miniature forest': 'glass magic',
    'stone face of a leaf-covered man': 'stone face',
  },
);
add(
  'denseforest',
  {
    'shed antler': 'bone',
    'bundle of medicinal roots': 'bundle plant',
    'animal skull': 'bone',
    'lump of beeswax': 'wax',
    'pouch of dried berries': 'pouch food',
    'length of rope knotted into a ladder': 'cord inset',
    'lantern with a pine cone in place of a candle': 'metal inset',
    'animal pelt': 'fur',
  },
  {
    'mask made of bark': 'bark face',
    'doll made of twisted roots': 'wood figure toy',
    'jar of glowing mushrooms': 'glass',
    'bone flute': 'bone',
    'skull covered in tiny carvings': 'bone engraved',
    'adventurer’s pack': 'leather container',
    'wooden idol': 'wood figure faith',
    'handful of unusually large teeth': 'bundle sized',
    'wooden mask with three eye holes': 'wood face inset',
    'map of the forest canopy drawn on stitched leaves': 'map plant inset',
    'bundle of silver needles threaded with human hair': 'bundle inset',
  },
  {
    'heart of a living tree': 'wood magic',
    'petrified human heart': 'stone',
    'egg of an unknown creature': 'egg',
    'crown of black antlers': 'bone',
    'wooden key still growing leaves': 'wood key magic',
    'book bound in living bark': 'book magic',
  },
);
add(
  'mountains',
  {
    'climbing rope': 'cord',
    'iron spike with a length of snapped rope': 'iron inset',
    'woollen blanket': 'cloth',
    'walking staff': 'wood long',
    'pair of leather gloves': 'leather pair',
    'flint and steel kit': 'tool',
    pickaxe: 'tool',
    'crystal split neatly in two': 'gem damaged',
  },
  {
    'raw gemstone': 'gem',
    'silver compass': 'metal dial',
    'fossilised creature': 'stone',
    'carved stone tablet': 'stone engraved',
    'mountain goat mask': 'mask face',
    'hermit’s journal': 'book',
    'pouch of gold dust': 'pouch',
    'bronze climbing bell': 'metal',
    'sketch of a mountain pass seen from above': 'paper map engraved',
    'leather pouch of gold teeth': 'leather pouch filled',
    'brass tube holding a list of names and heights': 'metal inset',
  },
  {
    'scale of an enormous winged serpent': 'scale',
    'crystal containing a tiny skeleton': 'gem inset',
    'egg of an enormous eagle': 'egg',
    'hammer of a forgotten king': 'tool royal',
    'stone that falls upwards': 'stone magic',
    'fragment of a fallen star': 'stone',
  },
);
add(
  'wetlands',
  {
    'reed basket': 'basket',
    'fishing net': 'cord fishing',
    'bundle of hollow reeds cut to the same length': 'bundle inset',
    'bundle of medicinal herbs': 'bundle plant',
    'wooden bucket': 'wood vessel',
    'clay pot': 'pottery vessel',
    'fishing spear': 'tool long fishing',
    'pair of wicker shoes for crossing soft ground': 'basket pair inset',
  },
  {
    'string of amber beads': 'jewellery',
    'clay monster figurine': 'pottery figure wet',
    'jar of preserved leeches': 'glass',
    'shoe preserved in peat': 'leather',
    'necklace of frog bones': 'jewellery',
    'wax doll pierced with thorns': 'wax figure inset',
    'bottle of thick green liquid': 'glass',
    'human face carved from peat': 'peat face',
    'reed mat with a route through the marsh woven into it': 'map inset',
    'walking pole marked with the depth of the mud': 'wood long inset',
    'jar of pale eels with no eyes': 'glass',
  },
  {
    'mummified hand wearing a ring': 'remains inset',
    'crown of a drowned king': 'metal royal',
    'glass jar containing a beating heart': 'glass magic',
    'black pearl the size of an egg': 'gem sized',
    'skull filled with whispering water': 'bone magic',
  },
);
add(
  'wilderness',
  {
    'unusually large feather': 'feather sized',
    'flat stone bearing a six-fingered handprint': 'stone inset',
    'piece of shed skin': 'skin',
    'heap of animal bones sorted by size': 'pile inset',
    'rare medicinal plant': 'plant',
  },
  {
    'fragment of an expedition journal': 'paper',
    'primitive stone idol': 'stone figure faith',
    'tooth larger than a human hand': 'bone sized',
    'explorer’s pack': 'leather container',
    'stone tool of unknown origin': 'stone',
    'fragment of unfamiliar pottery': 'pottery damaged',
    'map of the stars scratched into a shoulder blade': 'bone map inset',
    'wooden whistle too large for a human mouth': 'wood inset',
    'trail marker cut from a single piece of amber': 'gem inset',
  },
  {
    'map of a continent that does not exist': 'paper map magic',
    'bone of a creature taller than a house': 'bone sized',
    'perfectly preserved ancient egg': 'egg pristine aged',
    'seamless metal object': 'metal',
    'skull with three eye sockets': 'bone inset',
  },
);

add(
  'river',
  {
    'fishing hook': 'metal fishing',
    'spool of fishing line': 'wood fishing',
    'wooden oar': 'wood long fishing',
    'wicker fish trap': 'basket fishing',
    'leather boot filled with river stones': 'leather inset',
    'copper coin hammered flat': 'metal coin damaged',
  },
  {
    'wedding ring': 'ring trinket',
    'sealed message in a bottle': 'glass sealed',
    'silver cup': 'metal vessel',
    'pouch of river pearls': 'pouch',
    'small boat carved from bone': 'bone figure sized',
    'waterproof map case': 'leather container',
    'ferryman’s chart showing the depth at each bend': 'paper map inset',
    'silver cup punched full of tiny holes': 'metal damaged',
    'wooden hand with a gold ring on its thumb': 'wood figure inset',
  },
  {
    'golden fish with jointed scales': 'metal figure inset',
    'coin bearing the face of a river god': 'metal coin engraved',
    'flask of water that flows uphill': 'glass magic',
    'stone tablet recording future floods': 'stone engraved magic',
  },
);
add(
  'lake',
  {
    'fishing rod': 'wood long fishing',
    'cork float painted like a human eye': 'cork fishing inset',
    'fishing basket': 'basket fishing',
    'clay bottle': 'pottery vessel',
    'carved wooden duck': 'wood figure',
    'torn fishing net': 'cord damaged fishing',
  },
  {
    'ornamental comb': 'carving trinket',
    'large freshwater pearl': 'gem sized',
    'sunken silver plate': 'metal waterOnly',
    'waterlogged diary': 'book damaged',
    'necklace of polished shells': 'jewellery',
    'ancient bronze key': 'metal key aged',
    ring: 'ring trinket',
    'lead weight on a line marked at every foot': 'metal fishing inset',
    'page from a diary listing the names of drowned children': 'paper inset',
    'bronze model of a house built on stilts': 'metal figure inset',
  },
  {
    'mirror that shows the bottom of the lake': 'mirror magic',
    'bell that rings only underwater': 'metal magic',
    'scale of an enormous lake creature': 'scale',
    'crystal fish with a beating heart': 'gem figure magic',
  },
);
add(
  'sea',
  {
    'seashell cut into a whistle': 'shell inset',
    'coil of tarred rope': 'cord',
    'piece of driftwood bearing a ship’s name': 'wood inset',
    'fishing net': 'cord fishing',
    'strip of sailcloth': 'cloth',
    'empty bottle': 'glass empty',
    'lump of salt': 'salt',
    'ship’s lantern': 'metal',
  },
  {
    'sailor’s compass': 'metal dial',
    'ivory chess piece': 'bone figure game',
    'foreign gold coin': 'metal coin foreign',
    'captain’s journal': 'book',
    'piece of engraved whalebone': 'bone engraved',
    spyglass: 'metal dial',
    'piece of red coral': 'stone',
    'sealed merchant’s chest': 'chest sealed trade',
    'chart showing a safe route through the reefs': 'paper map inset',
    'ship’s bell with its name filed away': 'metal inset',
    'sailor’s coat with a chart sewn into the lining': 'cloth map inset',
  },
  {
    'comb carved in the shape of a fish-tailed woman': 'bone carved',
    'crown covered in black coral': 'metal inset royal',
    'bottle containing a tiny sailing ship': 'glass magic',
    'map drawn on the skin of a sea creature': 'skin map',
    'pearl containing a human eye': 'gem inset',
    'tooth of a colossal sea serpent': 'bone',
  },
);

add(
  'farmlands',
  {
    'sack of grain stamped with a tax collector’s seal': 'sack food inset',
    'pitchfork with a badly twisted handle': 'tool long damaged',
    'farmer’s hat with coins sewn into the brim': 'cloth inset',
    'wooden rake with iron teeth': 'wood long inset',
    'basket of eggs': 'basket food',
    'wheel of cheese': 'food',
    'bundle of flax': 'bundle plant',
    'clay milk jug': 'pottery vessel',
  },
  {
    'silver harvesting sickle': 'metal',
    'silver locket containing two identical portraits': 'metal trinket inset',
    'scarecrow’s painted face': 'wood face',
    'wax livestock charm': 'wax trinket',
    'purse of coins': 'pouch',
    'marriage contract signed by only one family': 'paper inset',
    'embroidered wedding dress': 'cloth',
    'wooden fertility idol': 'wood figure faith',
    'deed granting the same field to three different people': 'paper inset',
    'seed bag filled with tiny clay teeth': 'sack inset',
    'pair of boots with wooden hooves fixed to the soles': 'leather pair inset',
    'tally stick recording ten years of failed harvests': 'wood inset',
  },
  {
    'golden apple': 'metal',
    'egg that never hatches': 'egg magic',
    'packet of seeds from a forgotten crop': 'paper seed',
    'clay figure of a farmer with real teeth': 'pottery figure inset',
    'bag that always holds one handful of grain': 'sack magic',
  },
);
add(
  'vineyard @wine',
  {
    'wine bottle': 'glass vessel wine',
    'pair of pruning shears': 'iron pair',
    'bottle cork': 'cork wine',
    'drinking cup': 'cup vessel wine',
  },
  {
    'bottle of rare wine': 'glass wine',
    'silver grape brooch': 'metal trinket wine',
    'cellar key with a numbered cork on a string': 'key wine inset',
    'wine merchant’s ledger with two prices for every barrel': 'book trade wine inset',
  },
  { 'bottle of wine older than the surrounding settlements': 'glass wine aged' },
);
add(
  'road',
  {
    'traveller’s cloak': 'cloth',
    'horseshoe with square nail holes': 'iron inset',
    'walking stick carved with the names of seven towns': 'wood long inset',
    'leather satchel': 'leather container',
    'cart wheel patched with leather straps': 'wood bulky inset',
    'handful of copper coins': 'bundle',
    'parcel of provisions': 'bundle food',
    'broken cart axle': 'wood long damaged',
    'bedroll tied around a spare pair of boots': 'cloth inset',
  },
  {
    'sealed letter': 'paper sealed',
    'merchant’s ledger': 'book trade',
    'silver pocket watch': 'metal dial',
    'noble’s signet ring': 'ring trinket royal',
    'wanted poster': 'paper',
    'pilgrim’s badge': 'metal faith',
    'foreign travel pass': 'paper foreign',
    'small locked chest': 'chest sized sealed trade',
    'courier’s bag': 'leather container',
    'map with a detour drawn in fresh ink': 'paper map inset',
    'travel permit stamped by two rival lords': 'paper guard inset',
    'silver badge that opens to reveal a miniature portrait': 'metal portrait inset',
    'list of inns with a different name to use at each': 'paper inset',
  },
  {
    'royal pardon bearing no name': 'paper royal engraved',
    'map of forgotten roads': 'paper map',
    'pair of boots that leave no footprints': 'leather pair magic',
    'messenger’s bag larger inside than outside': 'leather magic',
    'compass that points towards home': 'metal dial magic',
    'letter addressed to one of the travellers': 'paper engraved',
  },
);
add(
  'bridge',
  {
    'toll token': 'token',
    'coil of rope': 'cord',
    'fishing hook': 'metal fishing',
    'shoe with a message folded under the heel': 'leather inset',
  },
  {
    'silver toll seal': 'metal',
    'merchant’s purse': 'pouch trade',
    'bridge keeper’s ledger': 'book',
    'carved guardian charm': 'wood trinket',
    'roll of toll tickets all bearing the same number': 'paper trade inset',
    'drawing of the bridge from below': 'paper map engraved',
  },
  {
    'coin accepted by the dead': 'metal coin magic',
    'miniature bridge carved from a single ruby': 'gem sized',
    'key to a door beneath the river': 'key',
  },
);
add(
  'ferry',
  {
    'fare token': 'token',
    'wooden oar': 'wood long',
    'lantern with a red glass shutter': 'metal inset',
    'mooring rope cut clean through': 'cord damaged',
  },
  {
    'passenger list': 'paper',
    'waterproof travelling chest': 'chest',
    'silver boatman’s whistle': 'metal',
    'unclaimed travelling bag': 'leather container',
    'return ticket for a passenger listed as cargo': 'paper trade inset',
    'coin purse sewn into a coil of rope': 'pouch inset',
  },
  {
    'ferryman’s coin with two skulls': 'metal coin engraved',
    'ticket for a crossing into another world': 'paper magic',
    'passenger list bearing the party’s names': 'paper engraved',
  },
);

add(
  'village',
  {
    'wooden toy cart drawn by a carved crow': 'wood toy inset',
    'loaf of bread baked in the shape of a hand': 'food inset',
    'clay mug': 'pottery vessel',
    'sewing kit': 'tool',
    'woollen scarf': 'cloth',
    'small purse full of milk teeth': 'pouch sized inset',
    'leather apron': 'leather',
    'child’s doll': 'doll figure toy',
    'jar of preserves': 'glass food',
  },
  {
    'silver wedding ring': 'metal trinket',
    'family prayer book': 'book faith',
    'herbalist’s notebook': 'book',
    'painted festival mask': 'mask face',
    'bag of old coins': 'sack',
    'carved family portrait': 'wood portrait engraved',
    'beekeeper’s charm': 'trinket',
    'village elder’s seal': 'metal',
    'love letter addressed to a grave number': 'paper inset',
    'rent book with one household crossed out on every page': 'book trade inset',
    'copper key on a ribbon embroidered with a house number': 'metal key inset',
    'roll of linen showing the family tree of a dog': 'cloth inset',
  },
  {
    'relic of the village founder': 'relic',
    'golden idol of a forgotten household god': 'metal figure faith',
    'doll resembling one of the adventurers': 'doll figure magic',
    'deed to an estate missing from every map': 'paper',
    'perfect miniature of the village': 'wood sized',
  },
);
add(
  'town',
  {
    'set of merchant’s scales': 'tool trade',
    'pair of dice': 'dice pair game',
    'wine bottle': 'glass vessel wine',
    'small mirror': 'mirror sized',
    'purse of coins': 'pouch',
    'candle marked off in hours': 'wax inset',
    'pair of leather boots': 'leather pair',
    'deck of cards': 'cards game',
    'writing kit': 'tool',
    'brass key': 'metal key',
  },
  {
    'guild membership ring': 'ring trade trinket',
    'pair of loaded dice': 'dice pair game',
    'perfume flask': 'glass vessel',
    'collection of foreign coins': 'bundle foreign',
    'box of alchemical ingredients': 'box',
    'pair of silk gloves': 'cloth pair',
    'pocket watch': 'metal dial',
    'theatre mask': 'mask face',
    'bundle of forged official documents': 'paper',
    'merchant’s confidential ledger': 'book trade',
    'token entitling the bearer to a bed and a meal': 'token inset',
    'handbill offering a reward for the return of a brass door': 'paper inset',
    'master list of tavern debts sold at auction': 'paper trade inset',
    'wax cast of a guild master’s key': 'wax trade inset',
  },
  {
    'master key to the town gates': 'key',
    'alchemist’s transmutation stone': 'stone magic',
    'book of forbidden spells': 'book magic',
    'contract signed in blood': 'paper engraved',
    'chest of royal taxes': 'chest royal',
    'mask that remembers its previous wearer': 'mask face magic',
  },
);
add(
  'city',
  {
    'handful of copper coins': 'bundle',
    'silk ribbon': 'cloth',
    'theatre ticket with a meeting time written on the back': 'paper inset',
    'city map': 'paper map',
    'handkerchief embroidered with a street plan': 'cloth map inset',
    'stick of sealing wax': 'wax',
    'pair of brass spectacles': 'metal pair',
    'leather notebook': 'book',
    pipe: 'carving',
    'pack of playing cards': 'cards game',
    'small clock': 'metal dial sized',
    umbrella: 'cloth long',
  },
  {
    'jewelled necklace': 'jewellery rich',
    'invitation from a noble family': 'paper royal',
    'ivory chess set': 'bone game',
    'bottle of exotic perfume': 'glass',
    'university manuscript': 'paper',
    'mechanical songbird': 'metal figure',
    'golden pocket watch': 'metal dial',
    'bundle of diplomatic letters': 'paper',
    'silk mask': 'cloth face',
    'alchemist’s potion': 'glass',
    'bundle of blackmail letters': 'paper',
    'miniature portrait': 'portrait sized',
    'map of the sewers with a route marked in red': 'paper map inset',
    'list of guests at a funeral yet to take place': 'paper inset',
    'brass key to a private box at the opera': 'metal key inset',
    'book of counterfeit guild seals': 'book trade inset',
  },
  {
    'royal signet ring': 'ring trinket royal',
    'imperial treasury key': 'key royal',
    'crown of a deposed dynasty': 'metal royal',
    'grimoire written in invisible ink': 'book magic',
    'preserved eye of a crested reptile': 'remains',
    'portrait whose subject grows older': 'portrait magic',
    'deed to a secret district': 'paper',
    'small mechanical servant': 'metal figure sized',
    'preserved head of a famous magician': 'remains',
  },
);
add(
  'waterfront @dock',
  {
    'cargo label': 'paper trade',
    'sailor’s cap': 'cloth',
    'pair of dockworker’s gloves': 'leather pair',
    'fish basket': 'basket fishing',
  },
  {
    'smuggler’s ledger': 'book trade',
    'chest of exotic spices': 'chest trade',
    'foreign religious idol': 'figure foreign faith',
    'captain’s seal': 'metal',
    'shipping manifest counting one more crate than the receipt': 'paper trade inset',
    'brass whistle with a list of harbour signals': 'metal inset',
  },
  {
    'charter of a legendary ship': 'paper',
    'compass that points towards a sunken city': 'metal dial magic',
    'sealed cargo from a vanished kingdom': 'chest sealed trade',
  },
);

add(
  'abbey',
  {
    'string of prayer beads': 'jewellery faith',
    'candle wrapped in a page of music': 'wax faith inset',
    'wooden cross worn smooth on one side': 'wood faith inset',
    'ink pot': 'pottery vessel',
    'monk’s habit': 'cloth faith',
  },
  {
    'illuminated manuscript': 'book faith',
    'silver chalice': 'metal vessel faith',
    'sealed confession': 'paper sealed',
    'bottle of medicinal wine': 'glass wine',
    'list of pilgrims who never returned': 'paper faith inset',
    'silver locket holding a curl of hair and a milk tooth': 'metal faith inset',
  },
  {
    'saint’s finger': 'remains faith',
    'golden reliquary': 'metal faith',
    'book containing the names of the dead': 'book faith magic',
  },
);
add(
  'watchtower',
  {
    lantern: 'metal',
    'blanket sewn from pieces of different uniforms': 'cloth guard inset',
    'whistle on a snapped chain': 'metal guard inset',
    'ration bag': 'sack',
    'pair of spare boots': 'leather pair',
  },
  {
    spyglass: 'metal dial',
    'set of coded orders': 'paper guard',
    'captain’s badge': 'metal guard',
    'patrol map': 'paper map guard',
    'slate listing the next change of guard': 'stone guard inset',
    'drawing of a second tower with a matching beacon': 'paper guard inset',
  },
  {
    'royal dispatch': 'paper royal',
    'horn audible across impossible distances': 'bone magic',
    'lens that reveals invisible travellers': 'glass magic',
  },
);
add(
  'lighthouse',
  {
    'flask of lamp oil': 'glass',
    'wick soaked in green oil': 'cord inset',
    'coil of rope stiff with salt': 'cord inset',
    'brass key': 'metal key',
  },
  {
    'polished lens': 'glass',
    'shipwreck chart': 'paper map',
    'keeper’s diary': 'book',
    'set of signal flags': 'cloth',
    'list of nights when the light must go out': 'paper inset',
    'brass plate engraved with the safe route past a reef': 'metal map inset',
  },
  {
    'ever-burning lantern': 'metal magic',
    'bottle of captured fog': 'glass magic',
    'glass eye of the sea god': 'glass faith',
  },
);
add(
  'stronghold',
  {
    tankard: 'cup vessel',
    'military cloak': 'cloth guard',
    'leather belt with a purse sewn into the lining': 'leather inset',
    'ration tin stamped with a company number': 'metal guard inset',
    'iron key': 'iron key',
  },
  {
    'officer’s seal': 'metal guard',
    'family crest': 'metal royal',
    'campaign map': 'paper map guard',
    'prisoner list': 'paper guard',
    'plan of a passage under the outer wall': 'paper map guard inset',
    'letter promising the gate to the highest bidder': 'paper guard inset',
  },
  {
    'royal sceptre': 'metal royal',
    'treaty that could end a war': 'paper royal',
    'golden death mask': 'metal face royal',
  },
);
add(
  'mine',
  {
    pickaxe: 'tool',
    'lump of wax stuck to a miner’s tally': 'wax inset',
    'piece of ore streaked with blue': 'stone inset',
    shovel: 'tool long',
    'miner’s helmet': 'metal',
  },
  {
    'sapphire still embedded in a lump of rock': 'gem inset',
    'silver ingot': 'metal',
    'tunnel map with an entire level erased': 'paper map inset',
    'crystal cluster': 'gem',
    'brass cage with a dead canary inside': 'metal inset',
    'pay ledger listing the same wages for the living and the dead': 'book trade inset',
  },
  {
    'uncut diamond': 'gem',
    'ingot of metal unknown to any smith': 'metal',
    'fossilised heart of a colossal reptile': 'stone',
  },
);
add(
  'encampment',
  {
    bedroll: 'cloth',
    'cooking pot': 'iron vessel',
    'tent peg carved into a little face': 'wood face inset',
    'pair of dice': 'dice pair game',
    'bundle of provisions': 'bundle food',
  },
  {
    'commander’s journal': 'book guard',
    'sack of stolen goods': 'sack trade',
    'coded letter': 'paper',
    'decorated banner': 'cloth guard',
    'sketch of the camp with three tents circled': 'paper map inset',
    'bone whistle with a strip of cloth stuffed down the bore': 'bone guard inset',
  },
  {
    'war chest': 'chest guard',
    'royal battle standard': 'cloth royal',
    'map marking a hidden fortress': 'paper map guard',
  },
);
add(
  'ruins',
  {
    'pottery shard showing a line of chained figures': 'pottery damaged inset',
    'handful of old coins': 'bundle',
    'broken statue': 'stone figure damaged',
    'rusty key': 'iron key damaged',
    'mosaic tile in the shape of an eye': 'pottery inset',
  },
  {
    'marble bust': 'stone figure',
    'piece of ancient jewellery': 'jewellery aged',
    'engraved tablet': 'stone engraved',
    'ceremonial mask': 'mask face faith',
    'bronze model of these ruins with the roofs intact': 'metal inset',
    'stone head with a keyhole in its mouth': 'stone face inset',
  },
  {
    'crown of a vanished civilisation': 'metal royal',
    'intact magical seal': 'metal magic pristine',
    'map of a buried city': 'paper map',
  },
);
add(
  'dungeon',
  {
    torch: 'wood',
    'piece of chalk': 'chalk',
    'ten-foot pole': 'wood long sized',
    'rope with a knot every ten feet': 'cord inset',
    'bundle of iron spikes': 'bundle',
    'sack full of wooden door wedges': 'sack filled inset',
    lantern: 'metal',
  },
  {
    'skeleton key': 'key',
    'adventurer’s journal': 'book',
    'vial of thick liquid labelled “For the third door”': 'glass inset',
    'scroll case': 'leather container',
    'ruby cut to fit an empty eye socket': 'gem inset',
    'treasure map': 'paper map',
    'slate with a tally of footsteps between turns': 'stone map inset',
    'wax cast of a hand with six fingers': 'wax inset',
  },
  {
    'bag of holding': 'sack magic',
    'ring of invisibility': 'ring magic',
    spellbook: 'book magic',
    'portable hole': 'magic',
    'wish-granting coin': 'metal coin magic',
  },
);
add(
  'cave',
  {
    'flint wrapped in dry moss': 'stone inset',
    'pile of bones sorted by length': 'pile inset',
    'torch bound with strips of a wedding dress': 'wood inset',
    'animal pelt': 'fur',
    'mineral crystal': 'gem',
  },
  {
    'painted skull': 'bone engraved',
    'fossilised egg': 'stone',
    'basket of white mushrooms with the stems cut off': 'basket plant inset',
    'crystal with a trail of bubbles inside': 'gem inset',
    'slab of clay bearing a single enormous handprint': 'pottery inset',
  },
  {
    'crystal skull': 'gem',
    'petrified creature': 'stone',
    'underground sunstone': 'gem',
    'living gemstone': 'gem magic',
  },
);
add(
  'nest',
  {
    'piece of eggshell': 'shell eggs',
    feather: 'feather plumage',
    'tuft of fur': 'fur furred',
    'pile of scattered bones': 'pile prey',
    'shed scale': 'scale scaled',
    'bundle of dry grass': 'bundle',
    'strip of torn cloth': 'cloth damaged',
  },
  {
    'piece of stolen jewellery': 'jewellery',
    'intact egg': 'egg eggs pristine',
    'unusually large claw': 'bone sized claw',
    'shredded pack of a previous victim': 'leather damaged prey',
    'polished stone the size and shape of a heart': 'stone inset',
    'brass collar with the buckle pulled apart': 'metal damaged inset',
  },
  {
    'monster egg ready to hatch': 'egg eggs',
    'golden egg': 'egg eggs',
    'perfectly preserved offspring of an unknown species': 'remains pristine',
  },
);
add(
  'battlefield',
  {
    'belt buckle': 'metal',
    'torn banner': 'cloth damaged guard',
    helmet: 'gear metal guard',
    'pair of military boots': 'leather pair guard',
    'handful of copper coins': 'bundle',
  },
  {
    'officer’s insignia': 'metal guard',
    'farewell letter': 'paper',
    'silver medal': 'metal guard',
    'company payroll': 'book guard',
    'map marking a field hospital and a burial trench': 'paper map guard inset',
    'pair of medals awarded to the same man by opposing sides': 'metal pair guard inset',
  },
  {
    'fallen king’s crown': 'metal royal',
    'legendary battle standard': 'cloth guard',
    'sealed orders from a dead emperor': 'paper sealed guard',
  },
);
add(
  'altar',
  {
    'candle moulded in the shape of a kneeling figure': 'wax faith inset',
    'bundle of incense': 'bundle faith',
    'offering bowl': 'cup vessel faith',
    'prayer ribbon': 'cloth faith',
    'bunch of dried flowers': 'bundle plant',
  },
  {
    'silver idol': 'metal figure faith',
    'ceremonial mask': 'mask face faith',
    'vial of blood': 'glass',
    'carved bone charm': 'bone trinket faith',
    'wax tablet listing the price of each blessing': 'wax faith inset',
    'silver cup with a hole drilled through the base': 'metal faith damaged inset',
  },
  {
    'heart of a saint': 'remains faith',
    'tear of a forgotten god': 'gem faith magic',
    'idol that answers prayers': 'figure faith magic',
  },
);
add(
  'standing-stone',
  {
    'polished stone': 'stone',
    'woven wreath': 'plant',
    'bundle of wheat bound with a lock of hair': 'bundle faith inset',
    'charcoal drawing': 'paper portrait',
  },
  {
    'rune tablet': 'stone engraved',
    'bronze sun disc': 'metal faith',
    'lunar calendar': 'paper',
    'stone figurine': 'stone figure',
    'cord knotted at intervals matching the marks on the stone': 'cord inset',
    'bronze mirror with a hole at its centre': 'metal mirror inset',
  },
  {
    'fragment of the moon': 'stone magic',
    'stone that remembers spoken words': 'stone magic',
    'miniature standing stone that casts an enormous shadow': 'stone sized magic',
  },
);
add(
  'portal',
  {
    'cloak with the pockets sewn shut': 'cloth inset',
    'traveller’s bag': 'leather container',
    'measuring cord': 'cord',
    'pair of broken spectacles': 'metal pair damaged',
  },
  {
    'piece of unfamiliar currency': 'metal coin',
    'pressed flower with a row of teeth along each petal': 'plant inset',
    'page of notes comparing the length of a day on either side': 'paper inset',
    'glass prism': 'glass',
    'list of names in matching pairs, one from each side': 'paper inset',
    'brass compass with two needles pointing in different directions': 'metal dial inset',
  },
  {
    'key to another world': 'key magic',
    'impossible geometric solid': 'stone magic',
    'bottle containing someone else’s memories': 'glass magic',
    'duplicate of an adventurer’s possession': 'magic',
  },
);

// Adventurers' gear shares a single chance within the chosen source and tier.
// Adding another design to a garrison shouldn't crowd out its letters or maps.
add(
  'battlefield stronghold watchtower encampment',
  {
    'iron gauntlet': 'gear iron guard',
    'leather bracer': 'gear leather',
    'padded arming cap': 'gear cloth guard',
  },
  {
    sword: 'gear iron long guard',
    halberd: 'gear iron long guard',
    glaive: 'gear iron long guard',
    'shield painted with a white stag': 'gear wood bulky guard inset',
    'breastplate with a sunrise worked in copper': 'gear metal bulky guard inset',
    'pair of greaves stamped with different crests': 'gear metal pair guard inset',
    'coat of mail with a single golden ring': 'gear iron bulky guard inset',
  },
  {
    'sword that casts the shadow of a crowned figure': 'gear iron royal magic long inset',
    'shield painted with a battle that changes each morning': 'gear wood magic bulky inset',
  },
);
add(
  'battlefield stronghold dungeon ruins encampment road meadow farmlands mountains wetlands river bridge @ford @grave @underground',
  { 'empty leather quiver': 'gear leather empty' },
  {
    spear: 'gear iron long',
    'round shield': 'gear wood bulky',
    'short sword': 'gear iron guard sized',
  },
  {},
);
add(
  'battlefield stronghold watchtower encampment lightforest denseforest wilderness @clearing',
  { 'archer’s glove': 'gear leather' },
  {
    'hunting bow': 'gear wood long',
    'longbow inlaid with silver leaves': 'gear wood long inset',
  },
  {},
);

// The position is part of the clue. Keep the noun free of extra suffixes.
function placed(sources, tier, placement, noun, properties) {
  items.push({
    sources: sourceNames(sources),
    tier,
    placement,
    noun,
    tags: [...properties.split(' '), 'inset'],
  });
}
placed(
  'road',
  'distinctive',
  'In a fresh hoofprint you find',
  'horseshoe made of silver, still warm',
  'metal',
);
placed(
  'mountains cave mine',
  'distinctive',
  'At your feet you notice',
  'rope disappearing into a narrow crack in the earth',
  'cord',
);
placed(
  'meadow lightforest farmlands',
  'mundane',
  'Among the brambles you notice',
  'strip of silk caught on the thorns',
  'cloth',
);
placed(
  'lightforest denseforest',
  'mundane',
  'Under a fallen tree you find',
  'child’s toy cart with three wheels',
  'wood toy',
);
placed(
  'lightforest denseforest',
  'distinctive',
  'In the hollow of a tree you find',
  'brass key on a loop of red thread',
  'metal key',
);
placed(
  'cave',
  'distinctive',
  'On a shelf of rock you see',
  'clay figurine facing the cave entrance',
  'pottery figure',
);
placed(
  'lake',
  'distinctive',
  'In the shallows of the lake you see',
  'sword wrapped in long strands of pondweed',
  'gear iron long waterOnly aged',
);
placed(
  'lightforest denseforest',
  'distinctive',
  'Lodged in the trunk of a tree is',
  'axe with a red ribbon tied around it',
  'gear iron',
);
placed(
  'battlefield ruins dungeon cave mountains wilderness',
  'distinctive',
  'An old skeleton still wears',
  'dented helmet with a faded blue plume',
  'gear iron guard damaged aged',
);

// @ pools belong to a real, accessible discovery, never to the hex at large.
placed(
  '@ford',
  'distinctive',
  'Just below the surface at # you notice',
  'line of little bells strung between two rocks',
  'cord',
);
add(
  '@ford',
  {
    'pole marked with depths': 'wood long inset',
    'single boot full of river sand': 'leather inset',
  },
  { 'lead weight stamped with a toll collector’s seal': 'metal trade inset' },
  { 'silver coin bearing the faces of two drowned kings': 'metal coin royal inset' },
);
add(
  '@inn',
  { mug: 'cup vessel', 'pair of dice': 'dice pair game', pipe: 'carving', 'room key': 'key' },
  {
    'pair of loaded dice': 'dice pair game',
    'unpaid bill for a room kept empty all winter': 'paper inset',
    'letter arranging a meeting here at midnight': 'paper inset',
    'silver drinking cup with a false bottom': 'metal inset',
  },
  { 'bottle of wine from a vanished kingdom': 'glass wine' },
);
add(
  '@secret',
  { candle: 'wax', blanket: 'cloth', 'small chest': 'chest sized' },
  {
    'bundle of secret letters': 'paper',
    'set of false identity papers': 'paper',
    'wax copy of a royal seal': 'wax royal inset',
    'floor plan showing a second way out': 'paper map inset',
  },
  {
    'forbidden manuscript': 'book',
    'chest of royal treasure': 'chest royal',
    'golden ring': 'metal trinket',
    'jewelled goblet': 'metal vessel rich',
  },
);
add(
  '@cellar',
  { bottle: 'glass vessel', sack: 'sack container', barrel: 'wood bulky vessel' },
  {
    'bottle of rare wine': 'glass wine',
    'crate of smuggled goods': 'chest trade',
    'hollow loaf of bread stuffed with coins': 'food inset',
    'cask with breathing holes drilled in the lid': 'wood bulky inset',
  },
  { 'bottle containing a trapped spirit': 'glass magic' },
);
add(
  '@study',
  { quill: 'feather', 'ink bottle': 'glass vessel', 'sheet of parchment': 'paper blank' },
  {
    'illustrated bestiary': 'book portrait',
    'coded journal': 'book',
    'map with a route pricked through the paper': 'paper map inset',
    'sheet of familiar names grouped by cause of death': 'paper inset',
  },
  { 'book that writes itself': 'book magic' },
);
add(
  '@grave',
  { candle: 'wax', 'bunch of flowers': 'plant bundle', 'funeral cloth': 'cloth' },
  {
    'mourning ring': 'ring trinket',
    'clay boat carrying tiny figures of the dead': 'pottery figure faith inset',
    'silver coin bearing the date of tomorrow’s burial': 'metal coin inset',
    'portrait of a child sewn into a burial cloth': 'portrait cloth inset',
  },
  { 'coin from beneath a dead king’s tongue': 'metal coin royal' },
);
add(
  '@shrine',
  { 'string of prayer beads': 'jewellery faith', 'bundle of incense': 'bundle faith' },
  {
    'silver icon': 'metal portrait faith',
    'flask of holy water': 'glass faith',
    'wax model of a hand missing two fingers': 'wax faith inset',
    'chain of pilgrim badges from seven shrines': 'metal faith inset',
  },
  { 'living relic': 'relic faith magic', 'golden offering bowl': 'metal vessel faith' },
);
add(
  '@market',
  { 'handful of coins': 'bundle', basket: 'basket', 'set of scales': 'tool trade' },
  {
    'pouch of exotic spices': 'pouch trade',
    'necklace of coins from cities at war': 'jewellery trade inset',
    'set of hollow brass weights': 'metal trade inset',
    'list of prices for stolen goods': 'paper trade inset',
  },
  { 'merchant’s purse that refills at dawn': 'pouch magic' },
);
add(
  '@workshop',
  { 'set of tools': 'tool', 'handful of nails': 'bundle', 'bundle of leather scraps': 'bundle' },
  {
    'set of fine silver engraving tools': 'tool rich inset',
    'clockwork hand with two unfinished fingers': 'metal inset',
    'mould for casting counterfeit coins': 'pottery trade inset',
    'order for a hundred identical keys': 'paper trade inset',
  },
  { 'mechanical animal': 'metal figure' },
);
add(
  '@lab',
  { 'empty vial': 'glass empty', mortar: 'stone vessel', 'bundle of dried herbs': 'plant bundle' },
  {
    'vial of sleeping draught': 'glass',
    'jar of tiny skulls suspended in oil': 'glass inset',
    'recipe for a dye that only shows in sunlight': 'paper inset',
    'pair of spectacles with a third lens above the other two': 'glass pair inset',
  },
  { 'elixir of youth': 'glass magic' },
);
add(
  '@prison',
  { 'tin cup': 'metal vessel', blanket: 'cloth', 'carved bone': 'bone' },
  {
    key: 'key',
    'prisoner’s confession': 'paper',
    'length of rope braided from strips of bedding': 'cord inset',
    'drawing of a guard asleep beside a loose stone': 'paper guard inset',
  },
  { 'diary describing events that have yet to happen': 'book magic' },
);
add(
  '@game',
  {
    'deck of cards': 'cards game',
    'pair of dice': 'dice pair game',
    'betting token': 'token game',
  },
  {
    'marked deck of cards': 'cards game engraved',
    'pair of ivory dice': 'bone pair game',
    'signed deed wagered on a single throw': 'paper game inset',
    'silver betting token stamped with a skull': 'metal game inset',
  },
  { 'pair of dice that always land on seven': 'dice pair magic' },
);
add(
  '@stage',
  { costume: 'cloth', 'pot of face paint': 'pottery', ticket: 'paper' },
  {
    'mask with two interchangeable faces': 'mask face inset',
    'copy of a forbidden play': 'book',
    'poster promising a reward for the leading actor': 'paper portrait inset',
    'paste jewel concealing a real ruby': 'glass inset',
  },
  { 'mask that changes its wearer’s voice': 'mask face magic' },
);
add(
  '@royal',
  { 'bottle of perfume': 'glass', 'pair of silk gloves': 'cloth pair', comb: 'carving' },
  {
    'bundle of love letters': 'paper',
    'jewelled brooch': 'metal trinket rich',
    'decree bearing a seal but no text': 'paper royal blank inset',
    'family tree with an extra branch drawn in charcoal': 'paper royal inset',
  },
  {
    'royal marriage contract': 'paper royal',
    'box of crown jewels': 'box royal',
    'golden wine cup': 'metal vessel wine',
  },
);
add(
  '@house',
  { 'set of kitchen utensils': 'tool', 'bundle of clothing': 'bundle', 'wooden toy': 'wood toy' },
  {
    'family portrait with every face turned away': 'portrait inset',
    'purse of savings': 'pouch',
    'rent book with the last year paid in advance': 'book trade inset',
    'child’s drawing of a room beneath the house': 'paper map inset',
  },
  { 'dollhouse containing an exact copy of this house': 'wood magic' },
);
add(
  '@well',
  {
    bucket: 'wood vessel',
    'rope with a loop at each end': 'cord inset',
    'dropped coin': 'metal coin',
  },
  {
    'collection of wishing coins': 'bundle',
    'copper cup chained to a stone hand': 'metal inset',
    'sealed bottle containing a plea for help': 'glass sealed inset',
    'ring of iron keys on a long fishing line': 'iron inset',
  },
  { 'flask of healing water': 'glass magic' },
);
add(
  '@falls',
  { 'smooth stone': 'stone', 'lost sandal': 'leather' },
  {
    'crystal worn smooth by the current': 'gem inset',
    'silver offering in the shape of a fish': 'metal faith inset',
    'leather pouch of gold flakes and black sand': 'leather pouch filled inset',
    'brass whistle loud enough to be heard over the falls': 'metal inset',
  },
  { 'pearl containing the sound of the waterfall': 'gem magic' },
);
add(
  '@clearing',
  {
    'bunch of flowers': 'plant bundle',
    'handful of berries': 'food',
    'bundle of discarded provisions': 'bundle food',
  },
  {
    'woven charm': 'cord faith',
    'carved idol': 'wood figure faith',
    'circle of twelve little figures made of straw': 'straw inset',
    'folded hide with a trail of red handprints painted on it': 'leather inset',
  },
  { 'fruit that restores a lost memory': 'food magic' },
);
add(
  '@garden',
  { basket: 'basket', 'packet of seeds': 'paper seed', 'copper watering can': 'metal vessel' },
  {
    'bundle of fever herbs tied with a strip of fine linen': 'plant bundle inset',
    'pear grown inside a narrow glass bottle': 'food inset',
    'clay pot sprouting a single white rose': 'pottery plant inset',
    'packet of black seeds labelled with a burial date': 'paper seed inset',
  },
  { 'seed of an extinct tree': 'seed' },
);
add(
  '@wreck',
  {
    'coil of rope with a copper hook': 'cord inset',
    'broken compass': 'metal dial damaged',
    'crate of cargo': 'chest trade',
  },
  {
    'captain’s journal': 'book',
    'chest of foreign treasure': 'chest foreign',
    'passenger list with one name repeated twenty times': 'paper inset',
    'ship’s bell stuffed with a silk scarf': 'metal inset',
  },
  { 'map of an island missing from every other chart': 'paper map' },
);
add(
  '@underground',
  {
    torch: 'wood',
    'box of coloured chalk': 'box inset',
    'shard of pottery used as a lamp': 'pottery damaged inset',
  },
  {
    'handful of ancient coins': 'bundle',
    'ritual bowl': 'cup vessel faith',
    'brass plate marked with the depth below ground': 'metal inset',
    'leather tube holding a map drawn in three layers': 'leather map inset',
  },
  { 'sealed vessel containing something alive': 'pottery sealed magic' },
);

// Regional finds still require their source. A place can share a regional
// find only when its own curated pool is explicitly listed here.
function regional(theme, sources, noun, tags) {
  add(sources, {}, { [noun]: tags }, {}, theme);
}
regional(
  'marches',
  'watchtower stronghold encampment road town @study',
  'disputed border deed',
  'paper guard',
);
regional(
  'borderlands',
  'road ferry watchtower @inn',
  'border pass with two different seals',
  'paper engraved guard',
);
regional('kingdom', 'road stronghold village @royal', 'royal hunting trophy', 'bone royal');
regional('crownlands', 'city town stronghold @study', 'book of crown taxes', 'book royal');
regional('dominion', 'stronghold town city @royal', 'imperial seal', 'metal royal');
regional('realm', 'stronghold city @royal', 'ducal signet ring', 'ring royal');
regional(
  'shattered',
  'road battlefield ruins @house @royal',
  'half of a family portrait',
  'portrait damaged',
);
regional(
  'shattered',
  'ruins battlefield stronghold @grave',
  'fragment of a broken crown',
  'metal royal damaged',
);
regional('forgotten', 'ruins dungeon abbey @grave', 'coin from an extinct kingdom', 'metal coin');
regional(
  'drowned',
  'river sea lake wetlands @wreck',
  'medallion of a drowned saint',
  'metal faith',
);
regional(
  'hallowed',
  'road abbey altar @shrine',
  'pilgrim’s badge in the shape of a bell',
  'metal faith',
);
regional(
  'accursed',
  'village meadow wetlands @grave @house',
  'wax doll sewn into a burial cloth',
  'wax figure inset',
);
regional('moonlit', 'standing-stone portal city @study', 'bottle of dreams', 'glass magic');
regional('wild', 'lightforest denseforest wilderness @clearing', 'antler charm', 'bone faith');
regional('crossroads', 'road town city @market @inn', 'folding merchant’s scales', 'metal trade');
regional('ashen', 'mountains mine battlefield @underground', 'shard of volcanic glass', 'glass');
regional('quiet', 'meadow farmlands village @house', 'handmade wooden horse', 'wood toy figure');
regional('misty', 'road lighthouse @dock', 'fog guide’s lantern', 'metal');
regional('frontier', 'road encampment @study', 'settler’s land grant', 'paper');
regional('hinterlands', 'meadow lightforest @house', 'carved horn pin', 'bone trinket');
regional('haven', 'ferry lighthouse @dock', 'harbour master’s stamp', 'metal trade');

export default items;
