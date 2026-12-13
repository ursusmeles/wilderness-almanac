// Each group lists mundane, distinctive and exceptional finds, in that order.
// Rows carry the noun, scene tags, an optional physical requirement and
// an optional short name for use in another discovery's sentence.
const places = [];
function add(source, mundane, distinctive, exceptional, theme) {
  for (const [tier, rows] of Object.entries({ mundane, distinctive, exceptional })) {
    for (const [noun, tags, requires, short] of rows) {
      const name = short ?? noun;
      places.push({
        source,
        tier,
        noun,
        name,
        tags: tags.split(' '),
        requires,
        theme,
        id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      });
    }
  }
}

add(
  'meadow',
  [
    ['solitary ancient oak', 'tree ancient', null, 'lone oak'],
    [
      'field of wildflowers crossed by a sunken path',
      'field flower complete',
      null,
      'wildflower field',
    ],
    ['round pond with a clear gravel bed', 'pool pond', null, 'gravel pond'],
    ['neglected apple orchard', 'orchard garden', null, 'apple orchard'],
    ['shepherd’s hut', 'house farm'],
    ['grassy hill crowned by a ring of stones', 'field hill complete', null, 'grassy hill'],
    ['blackberry thicket as tall as a rider', 'thicket berry', null, 'blackberry thicket'],
  ],
  [
    ['small cemetery', 'grave'],
    ['abandoned country house', 'house empty'],
    ['ruined windmill', 'mill ruin', null, 'windmill'],
    ['circle of unusually large mushrooms', 'grove strange'],
    ['hollow beneath an ancient tree', 'hollow tree'],
    [
      'pond full of perfectly preserved submerged trees',
      'pool pond complete',
      null,
      'pond of submerged trees',
    ],
    ['old sheep pen with a trail of wool leading away', 'pen complete', null, 'sheep pen'],
    ['line of burial stones stretching across the grass', 'grave stone', null, 'burial stones'],
    [
      'roofless chapel with a dry cellar beneath it',
      'temple ruin complete',
      null,
      'roofless chapel',
    ],
  ],
  [
    ['ancient burial mound', 'grave hill'],
    [
      'field of white flowers stretching to the horizon',
      'field flower',
      null,
      'field of white flowers',
    ],
    ['towering skeleton with two rows of ribs', 'bones'],
  ],
);
add(
  'lightforest',
  [
    ['clearing at the meeting of three trails', 'clearing', null, 'woodland clearing'],
    ['hunter’s shelter', 'shelter'],
    ['natural spring', 'spring'],
    ['fallen log thick with edible mushrooms', 'fungi tree', null, 'mushroom log'],
    ['charcoal burner’s hut', 'house'],
    ['woodland pond fed by a spring', 'pool pond complete', null, 'woodland pond'],
    ['enormous fallen tree spanning a ravine', 'tree ravine complete', 'relief', 'fallen tree'],
  ],
  [
    ['deserted woodcutter’s cottage', 'house empty'],
    ['secluded forest shrine', 'shrine'],
    ['hollow oak large enough to sleep in', 'tree hollow', null, 'hollow oak'],
    ['overgrown orchard', 'orchard garden'],
    ['platform in the treetops', 'platform'],
    ['grove of silver birches', 'grove'],
    ['row of trees with arrows cut into the bark', 'grove complete', null, 'grove of marked trees'],
    ['charcoal pit with a second layer of fresh ashes', 'pit', null, 'charcoal pit'],
    ['footpath through a deserted hunting camp', 'path empty', null, 'camp path'],
  ],
  [
    ['tree with a door carved into its trunk', 'tree strange', null, 'carved tree'],
    ['clearing where the seasons seem different', 'clearing strange', null, 'clearing'],
    ['abandoned village swallowed by the forest', 'ruin empty', null, 'abandoned village'],
  ],
);
add(
  'denseforest',
  [
    ['moss-covered clearing', 'clearing'],
    ['sheltered hollow', 'hollow'],
    ['narrow ravine', 'ravine', 'relief'],
    ['thicket of thorn bushes', 'thicket thorn'],
    ['cluster of enormous trees', 'grove'],
    ['pool between the roots of a giant tree', 'pool', null, 'woodland pool'],
    ['natural tunnel beneath tangled roots', 'tunnel'],
  ],
  [
    ['hermit’s dwelling', 'house'],
    ['abandoned hunting lodge', 'house empty'],
    ['grove of dead trees', 'grove dead'],
    ['hidden waterfall', 'falls', 'falls', 'waterfall'],
    ['ancient treehouse', 'house elevated'],
    ['clearing filled with animal bones', 'clearing bones', null, 'clearing'],
    [
      'perfectly circular clearing surrounded by dead trees',
      'clearing complete',
      null,
      'circular clearing',
    ],
    ['wooden walkway high in the branches', 'platform elevated', null, 'treetop walkway'],
    ['hidden staircase cut into a bank of earth', 'stairs', 'relief', 'hidden staircase'],
    ['trail vanishing into a tunnel of thorns', 'path thorn', null, 'thorn tunnel'],
  ],
  [
    ['petrified grove', 'grove stone petrified'],
    ['staircase descending beneath the roots', 'stairs', null, 'root stairway'],
    ['clearing where trees grow upside down', 'clearing strange', null, 'clearing'],
    ['tree larger than a village', 'tree strange', null, 'giant tree'],
  ],
);
add(
  'mountains',
  [
    ['sheltered ledge', 'ledge'],
    ['narrow mountain pass', 'path'],
    ['rocky overhang deep enough to shelter a caravan', 'ledge complete', null, 'rocky overhang'],
    ['mountain spring', 'spring'],
    ['small cave', 'cavern'],
    ['secluded valley', 'valley'],
    ['windswept plateau', 'hill'],
    ['summit shelter', 'shelter', 'summit'],
  ],
  [
    ['waterfall', 'falls', 'falls'],
    ['abandoned mountain refuge', 'house empty'],
    ['natural stone arch', 'stone'],
    ['staircase carved into the rock', 'stairs stone'],
    ['crystal cavern', 'cavern'],
    ['row of empty cliffside dwellings', 'ruin empty', 'cliff', 'cliffside dwellings'],
    ['ridge strewn with enormous feathers', 'ridge', 'summit', 'feathered ridge'],
    ['pass blocked by a recent rockfall', 'path complete', null, 'blocked pass'],
    ['frozen pool with a rope trapped in the ice', 'ice complete', 'summit', 'frozen pool'],
    ['pair of stone pillars marking a sheltered trail', 'stone complete', null, 'stone pillars'],
  ],
  [
    ['colossal face carved into the mountainside', 'stone', null, 'carved face'],
    ['valley warmed by hot springs', 'valley spring', null, 'hot springs'],
    ['chamber containing the bones of a vast winged serpent', 'cavern bones', null, 'bone chamber'],
    ['cleft that echoes your words before you speak', 'cleft', 'summit', 'echoing cleft'],
  ],
);
// These cross terrain boundaries but still draw from the selected terrain's
// pool. Height never grants access to the rooms of a neighbouring landmark.
add(
  'meadow lightforest denseforest wetlands',
  [['pool of still water edged with rushes', 'pool', 'lowland', 'still pool']],
  [['sunken path lined with stepping stones', 'path', 'lowland', 'sunken path']],
  [],
);
add(
  'farmlands village town city',
  [],
  [['flooded root cellar', 'cellar submerged', 'lowland']],
  [],
);
add(
  'lake river sea',
  [['abandoned fishing boat pulled ashore', 'wreck', 'lowland', 'fishing boat']],
  [],
  [],
);
add(
  'meadow lightforest denseforest mountains',
  [
    ['campsite behind a low stone windbreak', 'camp', 'upland', 'upland campsite'],
    ['narrow path cut into the cliff face', 'path', 'cliff', 'cliff path'],
    ['rocky recess at the foot of the cliff', 'hollow', 'cliffFoot', 'rocky recess'],
  ],
  [
    ['shrine hung with wind chimes', 'shrine', 'upland', 'wind chime shrine'],
    ['lookout above a sheer drop', 'platform', 'cliffRim', 'cliff lookout'],
    ['enormous nest on a ledge far above', 'highNest', 'cliffFoot', 'high nest'],
  ],
  [],
);
add(
  'wetlands',
  [
    ['dry grassy island', 'field', 'island'],
    ['pool of dark water', 'pool'],
    ['reed bed taller than a man on horseback', 'reeds', null, 'reed bed'],
    ['muddy clearing crossed by deep wheel ruts', 'clearing', null, 'muddy clearing'],
    ['fallen willow bridging a deep pool', 'tree complete', null, 'fallen willow'],
    ['patch of medicinal herbs', 'thicket herb'],
  ],
  [
    ['hut on wooden stilts', 'house elevated'],
    ['half-sunken cottage', 'house submerged'],
    ['abandoned peat pit', 'pit empty'],
    ['bubbling mud pool', 'mud'],
    ['narrow wooden walkway disappearing into the reeds', 'path', null, 'wooden walkway'],
    ['submerged stone path marked by stakes', 'path submerged complete', null, 'sunken path'],
    ['strip of firm ground winding between mud pools', 'path', null, 'dry passage'],
    ['reed hut with a boat tied to the roof', 'house complete', null, 'reed hut'],
  ],
  [
    ['drowned cemetery', 'grave submerged'],
    ['floating garden', 'garden floating'],
    ['cluster of rooftops above a sunken village', 'ruin submerged', null, 'sunken village'],
  ],
);
add(
  'farmlands',
  [
    ['barn with a ladder leading to the roof', 'farm house complete', null, 'barn'],
    ['abandoned hayloft', 'farm room empty'],
    ['farmhouse', 'farm house'],
    ['chicken coop raised on stilts', 'pen farm poultry', null, 'chicken coop'],
    ['walled kitchen garden', 'garden farm'],
    ['cattle pen beside a stone trough', 'pen farm cattle', null, 'cattle pen'],
    ['communal well', 'well'],
    ['granary raised on stone pillars', 'store farm', null, 'granary'],
    ['long orchard of crooked pear trees', 'orchard garden', null, 'pear orchard'],
  ],
  [
    ['abandoned farmhouse', 'farm house empty', null, 'farmhouse'],
    ['dovecote', 'farm poultry'],
    ['cider press', 'farm press'],
    ['small family cemetery', 'grave'],
    ['windmill', 'mill'],
    ['hidden cellar', 'room cellar secret'],
    ['dry well with iron steps set into the wall', 'shaft dry complete', null, 'dry well'],
    [
      'field with a single furrow ploughed across all the others',
      'field complete',
      null,
      'crossed field',
    ],
    ['scarecrow wearing a tax collector’s uniform', 'post complete', null, 'scarecrow'],
    [
      'orchard with a fresh grave beneath every tree',
      'orchard grave complete',
      null,
      'orchard graves',
    ],
  ],
  [
    ['field covered in strange geometric patterns', 'field strange', null, 'marked field'],
    ['farmhouse surrounded by hundreds of scarecrows', 'farm house strange', null, 'farmhouse'],
    ['underground settlement beneath a barn', 'underground area', null, 'underground settlement'],
  ],
);
add(
  'vineyard',
  [
    ['wine cellar', 'room cellar wine'],
    ['grape press', 'farm wine press'],
    ['vineyard keeper’s cottage', 'house farm wine'],
  ],
  [
    ['tasting hall', 'hall wine'],
    ['wine press hiding a stone stairway', 'press complete', null, 'wine press'],
    ['vineyard wall with a narrow gate hidden by vines', 'gate secret', null, 'vineyard gate'],
  ],
  [['abandoned wine vault', 'room cellar empty wine']],
);
add(
  'river',
  [
    ['sandy bank lined with upturned boats', 'bank', null, 'sandy bank'],
    ['fishing platform built out over the current', 'platform fish', null, 'fishing platform'],
    ['shallow ford', 'bank ford', 'uncrossed'],
    ['gravel island', 'bank', 'riverIsland'],
    ['quiet bend in the river', 'bank quiet'],
  ],
  [
    ['waterfall', 'falls', 'falls'],
    ['abandoned watermill', 'mill empty'],
    ['hidden pool', 'pool'],
    ['riverside shrine', 'shrine'],
    ['collapsed jetty', 'dock ruin'],
    [
      'line of stepping stones just below the surface',
      'bank submerged complete',
      'uncrossed',
      'stepping stones',
    ],
    ['fishing camp with nets hung out to dry', 'camp fish', null, 'fishing camp'],
    ['landing cut into the bank and screened by reeds', 'dock secret', null, 'hidden landing'],
  ],
  [
    ['stretch of river disappearing underground', 'bank cavern', 'relief', 'underground river'],
    ['waterfall concealing the entrance to a cavern', 'falls cavern', 'falls', 'waterfall'],
    [
      'stretch of river where the current divides around a human footprint',
      'bank strange complete',
      null,
      'giant footprint',
    ],
  ],
);
add(
  'lake',
  [
    ['beach of polished black pebbles', 'beach', null, 'pebble beach'],
    ['fishing hut', 'house fish'],
    ['sheltered cove', 'beach'],
    ['reed bed', 'reeds'],
    ['long wooden pier with a bell at the end', 'dock', null, 'wooden pier'],
  ],
  [
    ['boathouse', 'house dock'],
    ['secluded bathing spot', 'beach'],
    ['small island', 'isle', 'lakeIsland'],
    ['flooded cottage', 'house submerged'],
    ['submerged road', 'path submerged'],
    [
      'stone steps leading down to a submerged doorway',
      'stairs submerged complete',
      null,
      'submerged doorway',
    ],
    ['cove hidden by a curtain of willow branches', 'beach secret', null, 'willow cove'],
    ['row of empty fishing huts on stilts', 'house empty', null, 'fishing huts'],
  ],
  [
    ['drowned temple', 'temple submerged'],
    ['floating forest', 'grove floating'],
    ['island absent from local maps', 'isle strange', 'lakeIsland', 'small island'],
  ],
);
add(
  'sea',
  [
    ['beach of white sand streaked with black glass', 'beach', null, 'white beach'],
    ['rocky shore with deep channels at low tide', 'beach', null, 'rocky shore'],
    ['sheltered bay', 'beach'],
    ['cluster of tidal pools', 'pool salt'],
    ['fishing camp', 'camp fish'],
  ],
  [
    ['shipwreck', 'wreck'],
    ['sea cave', 'cavern salt', 'relief'],
    ['salt works', 'workshop salt'],
    ['natural stone arch', 'stone', 'relief'],
    ['abandoned dock', 'dock empty'],
    ['path across the rocks exposed only at low tide', 'path complete', null, 'tidal path'],
    ['wreck of a ship hauled far above the tide line', 'wreck', null, 'stranded wreck'],
    ['freshwater spring at the edge of the surf', 'spring', null, 'shore spring'],
  ],
  [
    ['graveyard of ships', 'wreck'],
    ['staircase descending into the sea', 'stairs submerged'],
    ['row of exposed ribs from a colossal sea creature', 'bones', null, 'giant ribs'],
  ],
);
add(
  'road',
  [
    ['resting place with a stone hearth', 'clearing', null, 'resting spot'],
    ['old milestone with two distances chiselled out', 'stone complete', null, 'milestone'],
    ['roadside well', 'well'],
    ['roadside refuge with a loft for travellers', 'shelter', null, 'roadside refuge'],
    ['row of hitching posts beside a trough', 'post complete', null, 'hitching posts'],
    ['signpost pointing straight into the ground', 'post complete', null, 'signpost'],
  ],
  [
    ['wayside shrine', 'shrine'],
    ['abandoned tollhouse', 'house empty'],
    ['roadside inn', 'inn'],
    ['travellers’ cemetery', 'grave'],
    ['overgrown stretch of an older road', 'path', null, 'old road'],
    ['washed-out stretch of road with a narrow detour', 'path complete', null, 'washed-out road'],
    ['walled yard for passing caravans', 'yard trade', null, 'caravan yard'],
    ['abandoned wagon blocking the road', 'cart complete', null, 'abandoned wagon'],
    [
      'roadside shrine built from discarded horseshoes',
      'shrine complete',
      null,
      'horseshoe shrine',
    ],
  ],
  [
    ['forgotten royal road', 'path royal'],
    ['inn built inside a gigantic hollow tree', 'inn tree', 'woodland', 'tree inn'],
  ],
);

add(
  'village',
  [
    ['tavern', 'inn tavern'],
    ['village square', 'square'],
    ['communal oven large enough to stand in', 'oven', null, 'communal oven'],
    ['small chapel', 'temple'],
    ['blacksmith’s workshop', 'workshop'],
    ['village well', 'well'],
    ['stable', 'stable'],
    ['vegetable market', 'market'],
    ['guesthouse', 'inn'],
  ],
  [
    ['beekeeper’s garden', 'garden'],
    ['abandoned farmhouse', 'house farm empty', null, 'farmhouse'],
    ['herbalist’s cottage', 'house herb'],
    ['family cemetery', 'grave'],
    ['village elder’s hall', 'hall'],
    ['travelling fairground', 'square fair'],
    ['old bathhouse', 'bath'],
    ['secret meeting cellar', 'room cellar secret'],
    ['barn converted into a travelling theatre', 'stage house complete', null, 'barn theatre'],
    [
      'garden where each herb is labelled with an illness',
      'garden herb complete',
      null,
      'healing garden',
    ],
    ['row of cottages sharing a single chimney', 'house complete', null, 'cottages'],
    [
      'empty schoolroom with a fresh map on the wall',
      'room study empty complete',
      null,
      'schoolroom',
    ],
  ],
  [
    ['underground chapel', 'temple underground'],
    ['house of a legendary hero', 'house'],
    ['well leading into ancient chambers', 'well', null, 'village well'],
    ['hidden sanctuary', 'temple secret'],
  ],
);
add(
  'town',
  [
    ['tavern', 'inn tavern'],
    ['marketplace', 'market'],
    ['public bathhouse', 'bath'],
    ['couriers’ inn', 'inn'],
    ['bakery', 'workshop food'],
    ['stable yard', 'stable'],
    ['temple', 'temple'],
    ['town hall', 'hall'],
    ['craftsmen’s yard', 'yard craft'],
    ['covered market', 'market'],
  ],
  [
    ['gambling house', 'hall game'],
    ['alchemist’s laboratory', 'room study'],
    ['merchant guild hall', 'hall trade'],
    ['town theatre', 'hall stage'],
    ['execution square', 'square'],
    ['apothecary’s garden', 'garden herb'],
    ['old prison', 'prison'],
    ['funeral house', 'house grave'],
    ['fighting pit', 'arena'],
    ['secret courtyard', 'yard secret'],
    ['public bath fed by a hot spring', 'bath complete', null, 'hot baths'],
    [
      'boarded-up shop with a light under the door',
      'house sealed complete',
      null,
      'boarded-up shop',
    ],
    ['guild archive open to paying visitors', 'hall study trade complete', null, 'guild archive'],
    [
      'narrow alley lined with competing fortune tellers’ stalls',
      'market',
      null,
      'fortune tellers’ alley',
    ],
  ],
  [
    ['hidden thieves’ guild', 'hall secret'],
    ['forgotten royal residence', 'house royal'],
    ['underground market', 'market underground'],
    ['private collection of magical creatures', 'hall strange'],
    ['chapel dedicated to a forbidden god', 'temple', null, 'forbidden chapel'],
  ],
);
add(
  'city',
  [
    ['market square', 'market square'],
    ['tavern', 'inn tavern'],
    ['temple courtyard', 'yard shrine'],
    ['public bathhouse', 'bath'],
    ['lodging house', 'inn'],
    ['warehouse', 'store'],
    ['craftsmen’s alley', 'path craft'],
    ['public fountain', 'well'],
    ['wine cellar', 'cellar room wine'],
    ['city watch station', 'guard house'],
    ['small courtyard shaded by hanging laundry', 'yard', null, 'small courtyard'],
    ['street market', 'market'],
    ['small cemetery', 'grave'],
  ],
  [
    ['opera house', 'hall stage'],
    ['merchant exchange', 'hall trade'],
    ['botanical garden', 'garden herb'],
    ['gladiatorial arena', 'arena'],
    ['exotic animal market', 'market'],
    ['nobleman’s garden', 'garden royal'],
    ['university hall', 'hall study'],
    ['orphanage', 'house'],
    ['house of pleasure', 'house'],
    ['private gambling club', 'hall game'],
    ['rooftop garden', 'garden elevated'],
    ['foreign embassy', 'hall royal'],
    ['underground cistern', 'cellar pool'],
    ['abandoned district', 'ruin empty'],
    ['market for unclaimed baggage', 'market trade'],
    ['rooftop passage linking three different streets', 'path elevated', null, 'rooftop passage'],
    ['chapel lined with portraits of missing people', 'temple', null, 'portrait chapel'],
    [
      'underground bathhouse entered through a bakery',
      'bath underground',
      null,
      'underground bathhouse',
    ],
  ],
  [
    ['suite of secret royal apartments', 'room royal secret', null, 'royal apartments'],
    ['hidden district beneath the city', 'underground secret'],
    ['portal hidden inside a public building', 'gate strange secret', null, 'hidden portal'],
    ['library of forbidden knowledge', 'hall study'],
    ['sealed palace wing', 'room sealed royal'],
    ['street that appears only at night', 'path strange', null, 'night street'],
  ],
);
add(
  'waterfront',
  [
    ['fish market', 'market fish'],
    ['port', 'dock'],
  ],
  [
    ['shipyard', 'yard dock craft'],
    [
      'auction hall for cargo recovered from wrecks',
      'hall market trade',
      null,
      'cargo auction hall',
    ],
    ['floating market linked by narrow planks', 'market floating', null, 'floating market'],
  ],
  [],
);

add(
  'abbey',
  [
    ['herb garden', 'garden herb'],
    ['dining hall', 'hall food'],
    ['row of monks’ cells', 'room', null, 'monks’ cells'],
    ['cloister', 'hall shrine'],
  ],
  [
    ['library of hand-drawn maps', 'hall study', null, 'library'],
    ['underground crypt', 'grave room underground'],
    ['enclosed cemetery', 'grave'],
    ['copying room', 'room study'],
    ['bread oven with a passage behind it', 'oven secret complete', null, 'bread oven'],
    [
      'shrine to a saint whose face has been scratched away',
      'shrine complete',
      null,
      'defaced shrine',
    ],
  ],
  [
    ['secret chapel', 'temple secret'],
    ['sealed tomb of a saint', 'grave sealed'],
  ],
);
add(
  'watchtower',
  [
    ['guardroom', 'guard room'],
    ['sleeping quarters', 'room bed plural'],
    ['rooftop lookout', 'platform elevated'],
  ],
  [
    ['hidden cellar', 'cellar room secret'],
    ['signal platform', 'platform'],
    ['prison cell', 'prison room'],
    [
      'room with a map of the surrounding land carved into the floor',
      'room study complete',
      null,
      'map room',
    ],
  ],
  [
    ['secret escape tunnel', 'tunnel secret'],
    ['chamber containing an ancient beacon', 'room', null, 'beacon chamber'],
  ],
);
add(
  'lighthouse',
  [
    ['lantern room', 'room lamp'],
    ['keeper’s quarters', 'room bed plural'],
    ['oil store', 'room store lamp'],
  ],
  [
    ['hidden landing', 'dock secret', 'water'],
    ['wreckage-strewn shore', 'beach wreck', 'water'],
    ['smuggler’s cellar', 'cellar room'],
    ['gallery lined with the name boards of lost ships', 'hall', 'water', 'wreck gallery'],
  ],
  [
    ['chamber beneath the sea', 'room underground', 'sea'],
    ['second lantern facing inland', 'lamp', null, 'second lantern'],
  ],
);
add(
  'stronghold',
  [
    ['barracks', 'hall bed guard plural'],
    ['courtyard', 'yard'],
    ['kitchen', 'room food'],
    ['stable yard', 'stable'],
    ['guardhouse', 'guard house'],
  ],
  [
    ['great hall', 'hall'],
    ['prison', 'prison'],
    ['private chapel', 'temple'],
    ['hidden passage', 'tunnel secret'],
    ['tunnel wide enough for a mounted rider', 'tunnel', null, 'riders’ tunnel'],
    ['hall hung with the banners of defeated houses', 'hall', null, 'banner hall'],
  ],
  [
    ['sealed throne room', 'room sealed royal'],
    ['royal tomb', 'grave royal'],
    ['underground escape route', 'tunnel'],
  ],
);
add(
  'mine',
  [
    ['storage shed', 'store'],
    ['miners’ shelter', 'shelter'],
    ['working shaft', 'shaft'],
  ],
  [
    ['flooded gallery', 'tunnel submerged'],
    ['abandoned tunnel', 'tunnel empty'],
    ['underground lake', 'pool underground'],
    ['crystal chamber', 'cavern'],
    [
      'shaft with a second ladder hidden behind the first',
      'shaft complete',
      null,
      'double ladder shaft',
    ],
    ['tunnel leading into an older set of workings', 'tunnel', null, 'old workings'],
  ],
  [
    ['ancient structure uncovered by mining', 'ruin underground', null, 'ancient structure'],
    ['seemingly bottomless shaft', 'shaft'],
  ],
);
add(
  'encampment',
  [
    ['campfire', 'fire'],
    ['sleeping area', 'camp bed'],
    ['supply tent', 'tent store'],
    ['animal enclosure', 'pen'],
  ],
  [
    ['commander’s tent', 'tent guard'],
    ['makeshift infirmary', 'tent bed'],
    ['gambling tent', 'tent game'],
    ['prisoners’ enclosure', 'pen prison'],
    ['tent full of empty cages of every size', 'tent complete', null, 'cage tent'],
  ],
  [
    ['concealed underground camp', 'camp underground secret'],
    ['camp built around a mysterious excavation', 'camp pit', null, 'excavation'],
  ],
);
add(
  'ruins',
  [
    ['collapsed hall', 'ruin'],
    ['overgrown courtyard', 'yard'],
    ['broken staircase', 'stairs'],
  ],
  [
    ['hidden room', 'room secret'],
    ['intact cellar', 'room cellar intact'],
    ['forgotten garden', 'garden empty'],
    ['surviving chapel', 'temple intact'],
    ['hidden staircase beneath a fallen statue', 'stairs', null, 'hidden staircase'],
    [
      'courtyard paved with gravestones laid face down',
      'yard grave complete',
      null,
      'gravestone courtyard',
    ],
  ],
  [
    ['perfectly preserved chamber', 'room intact'],
    ['entrance to a buried city', 'gate underground'],
  ],
);
add(
  'dungeon',
  [
    ['guardroom', 'room guard'],
    ['storage chamber', 'room store'],
    ['prison cell', 'room prison'],
    ['corridor lined with empty alcoves', 'tunnel', null, 'alcove corridor'],
  ],
  [
    ['torture chamber', 'room prison'],
    ['flooded hall', 'hall submerged'],
    ['secret passage', 'tunnel secret'],
    ['burial chamber', 'grave room'],
    ['dry cistern with a rope ladder down one wall', 'room dry complete', null, 'dry cistern'],
    ['hall with six doors all barred from this side', 'hall complete', null, 'hall of doors'],
  ],
  [
    ['sealed sanctuary', 'temple sealed'],
    ['chamber built for creatures of enormous size', 'hall', null, 'giant chamber'],
  ],
);
add(
  'cave',
  [
    ['sheltered entrance', 'hollow'],
    ['narrow passage', 'tunnel'],
    ['dry chamber', 'cavern dry'],
  ],
  [
    ['underground pool', 'pool underground'],
    ['chamber of bones', 'cavern bones'],
    ['garden of glowing fungi', 'garden underground'],
    ['low passage with a steady draught of fresh air', 'tunnel', null, 'low passage'],
    ['wall of handprints high above the cavern floor', 'stone complete', null, 'handprints'],
  ],
  [
    ['underground forest', 'grove underground'],
    ['cavern illuminated by an unknown sun', 'cavern strange', null, 'sunlit cavern'],
  ],
);
add(
  'nest',
  [
    ['resting hollow', 'hollow'],
    ['feeding ground', 'feeding'],
    ['sheltered breeding area', 'feeding'],
  ],
  [
    ['mound of bones', 'bones', 'meat'],
    ['second nest beside the first', 'feeding self', null, 'second nest'],
    ['hidden approach', 'path secret'],
    ['narrow gap overlooking the nest', 'path self', null, 'hidden vantage point'],
  ],
  [
    ['enormous communal nesting ground', 'feeding', 'social'],
    ['remains of a much larger nest', 'feeding plural'],
  ],
);
add(
  'battlefield',
  [
    ['shallow graves', 'grave plural'],
    ['abandoned camp', 'camp empty'],
    ['muddy trench', 'pit'],
  ],
  [
    ['mass grave', 'grave'],
    ['ruined field hospital', 'ruin'],
    ['memorial hill', 'grave hill'],
    ['trench with a roof of overturned wagons', 'pit', null, 'covered trench'],
  ],
  [
    ['patch of land where the battle still echoes', 'field strange', null, 'echoing field'],
    ['burial ground of fallen kings', 'grave royal'],
  ],
);
add(
  'portal',
  [
    ['observation post behind a screen of woven reeds', 'shelter', null, 'observation post'],
    ['abandoned campsite', 'camp empty'],
    ['worn approach', 'path'],
  ],
  [
    ['ritual chamber', 'room shrine'],
    ['patch of distorted terrain', 'field strange'],
    ['abandoned research shelter', 'house empty study'],
    [
      'line of numbered stones marking the distance to the opening',
      'stone complete',
      null,
      'numbered stones',
    ],
  ],
  [
    ['fragment of another world', 'strange stone'],
    ['second incomplete portal', 'gate'],
  ],
);
add(
  'altar',
  [
    ['prayer ground', 'clearing shrine'],
    ['offering recess', 'shrine'],
    ['sheltered resting place', 'shelter'],
  ],
  [
    ['hidden chamber', 'room secret'],
    ['ritual pool', 'pool shrine'],
    ['sacred grove', 'grove shrine'],
    [
      'channel cut into the stone and leading to a buried jar',
      'stone complete',
      null,
      'stone channel',
    ],
  ],
  [
    ['sealed inner sanctuary', 'temple sealed'],
    ['place where prayers can be heard aloud', 'clearing shrine strange', null, 'prayer ground'],
  ],
);
add(
  'standing stone',
  [
    ['clearing lined with worn stone seats', 'clearing', null, 'clearing'],
    ['worn footpath', 'path'],
    ['offering place', 'shrine'],
  ],
  [
    ['ring of smaller stones', 'stone shrine'],
    ['burial mound', 'grave hill'],
    ['ceremonial ground', 'clearing shrine'],
    ['row of stone seats all facing away from the monument', 'stone complete', null, 'stone seats'],
  ],
  [
    ['underground chamber aligned with the stone', 'room underground', null, 'underground chamber'],
    ['circle of floating stones', 'stone strange'],
  ],
);
add(
  'bridge',
  [
    ['sheltered riverbank', 'bank'],
    ['resting spot with a row of stone benches', 'clearing', null, 'resting spot'],
    ['small fishing platform', 'platform fish'],
  ],
  [
    ['tollhouse', 'house'],
    ['shrine beneath the bridge', 'shrine self', null, 'bridge shrine'],
    ['hidden passage under the bridge foundations', 'tunnel secret self', null, 'hidden passage'],
    ['narrow walkway beneath the bridge', 'path self', null, 'lower walkway'],
  ],
  [['remains of a much older bridge', 'ruin plural']],
);
add(
  'ferry',
  [
    ['waiting shelter', 'shelter'],
    ['landing place with a bell to call the boat', 'dock', null, 'landing place'],
    ['ferryman’s cottage', 'house'],
  ],
  [
    ['boathouse', 'house dock'],
    ['riverside tavern', 'inn'],
    ['hidden landing', 'dock secret'],
    ['shed where unclaimed luggage is stored', 'store', null, 'luggage shed'],
  ],
  [['forgotten landing that appears only in mist', 'dock strange', null, 'forgotten landing']],
);

// A theme grants access to a few more places, still restricted to the listed
// sources. Names here match the campaign's whole-word people themes.
function regional(theme, sources, distinctive, exceptional = []) {
  add(sources, [], distinctive, exceptional, theme);
}
regional('marches borderlands', 'road watchtower stronghold meadow', [
  ['abandoned border station', 'guard house empty'],
  ['disputed boundary stone', 'stone'],
]);
regional('kingdom crownlands realm dominion', 'lightforest denseforest meadow road', [
  ['royal hunting lodge', 'house royal'],
]);
regional(
  'kingdom crownlands realm dominion',
  'town city stronghold ruins',
  [],
  [['forgotten royal apartments', 'room royal plural']],
);
regional('frontier hinterlands', 'meadow village farmlands lightforest road encampment', [
  ['settlers’ cemetery', 'grave'],
  ['unfinished homestead', 'house farm unfinished'],
]);
regional('hallowed', 'road abbey village town city', [['pilgrims’ hospice', 'inn shrine']]);
regional(
  'hallowed',
  'abbey altar standing-stone lightforest denseforest mountains',
  [],
  [['healing spring', 'spring shrine']],
);
regional('shattered', 'encampment village town city stronghold road', [
  ['refugee settlement', 'camp'],
]);
regional('shattered', 'ruins battlefield meadow road town city', [
  ['broken monument', 'stone monument'],
]);
regional(
  'forgotten',
  'ruins abbey dungeon cave altar denseforest mountains',
  [['forgotten sanctuary', 'temple']],
  [['remains of an unknown civilisation', 'ruin plural']],
);
regional(
  'accursed',
  'village town city abbey road ruins meadow',
  [['abandoned place of worship', 'temple empty']],
  [['cursed well', 'well strange']],
);
regional(
  'drowned',
  'lake river sea wetlands',
  [],
  [['bell tower rising from the water', 'house submerged', 'water', 'bell tower']],
);
regional(
  'moonlit',
  'lightforest denseforest standing-stone altar portal abbey city',
  [['moon garden', 'garden flower']],
  [['silver spring', 'spring']],
);
regional(
  'wild',
  'lightforest denseforest',
  [['impenetrable thorn garden', 'thicket thorn']],
  [['forest cathedral', 'grove shrine']],
);
regional(
  'ashen crimson',
  'mountains meadow battlefield portal ruins',
  [['ash-covered shrine', 'shrine']],
  [['field of black glass', 'stone strange']],
);
regional('crossroads haven', 'town city', [], [['foreign merchants’ quarter', 'market trade']]);
regional('crossroads haven', 'road village town city ferry encampment', [
  ['travellers’ sanctuary', 'inn'],
]);
regional(
  'misty',
  'abbey town city ruins stronghold',
  [['hidden courtyard', 'yard secret']],
  [['garden invisible from outside', 'garden secret', null, 'hidden garden']],
);
regional('quiet', 'farmlands village meadow', [['orchard of white pears', 'garden orchard']]);

export default places;
