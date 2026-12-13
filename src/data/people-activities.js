// Activities follow "is" or "are". Each row needs a matching profession
// (when supplied) AND a matching feature of the current hex (when supplied).
const activities = [];
function add(roles, places, mundane, distinctive = '', exceptional = '', exclude = '') {
  for (const [tier, list] of [
    ['mundane', mundane],
    ['distinctive', distinctive],
    ['exceptional', exceptional],
  ]) {
    if (!list) continue;
    for (const text of list.split('|')) activities.push({ roles, places, tier, text, exclude });
  }
}

add(
  '',
  '',
  'resting for a while|eating a meal|waiting for someone|taking a short break',
  'looking for a missing companion|hiding from someone|searching for a lost possession|following a troubling rumour',
  'carrying news of a settlement lost overnight',
);
add('', '', '', '', 'looking for a child who vanished years ago', 'child');
add(
  '',
  'outside',
  'travelling through|preparing a meal|sleeping under a blanket',
  'looking for a safe campsite|sharing out the last of the food',
  'fleeing a destroyed settlement',
  'captive keeper ferryman',
);
add(
  '',
  'woodland',
  'gathering firewood|resting beneath the trees',
  'examining a series of cuts in the bark',
  '',
  'captive',
);
add(
  '',
  'fresh',
  'fetching water',
  'looking for a safe way across the water',
  '',
  'captive ferryman keeper',
);
add('', 'badWeather', 'sheltering from the weather');
add(
  '',
  '',
  'mending a torn bag|repairing a broken strap',
  'tending to an injured traveller|seeking protection for the night',
  'carrying a message meant for your party',
  'child captive',
);
add(
  '',
  '',
  'singing softly|asking for directions',
  'asking after someone by a false name',
  'claiming to have returned from the dead',
  'silent captive child',
);
add('group', '', 'talking quietly', 'arguing over directions', '', 'silent captive');
add('horse pack livestock', '', 'tending to the animals', 'trying to calm a frightened animal');
add(
  'messenger court noble royal official diplomat',
  '',
  'checking a letter for damage',
  'waiting for a private meeting',
  'carrying news of a ruler’s death|searching for a lost heir',
);
add(
  'soldier guard knight',
  '',
  'checking supplies',
  'questioning a traveller',
  'escorting a notorious prisoner',
  'deserter escort',
);
add(
  'hunter scholar adventurer mage scout',
  '',
  'studying a sketch of the area',
  'examining an abandoned pack',
  'searching for a legendary creature|returning from a forbidden place',
);
add(
  'traveller scout hunter adventurer',
  'outside',
  'checking the route ahead',
  'examining an abandoned campsite|looking for a safer route',
  '',
  'captive',
);
add('hunter scout', 'outside', 'searching for tracks', 'studying a faint trail');
add(
  'farmer',
  'farmlands village',
  'repairing a fence|feeding the livestock',
  'searching for missing cattle|inspecting damaged crops',
);
add('farmer', 'grain', 'harvesting grain', 'examining a circle of flattened wheat');
add(
  'vine',
  'vineyard',
  'pruning vines|tying the vines to their supports',
  'cutting open a grape filled with ash',
);
add(
  'shepherd',
  'outside village',
  'counting sheep|resting beside the flock',
  'looking for a missing lamb|following a line of paw prints',
);
add(
  'hunter',
  'outside',
  'checking traps|skinning game|preparing a meal',
  'tracking unusual prey|searching for a missing hunting dog',
);
add(
  'woodcutter',
  'woodland camp village',
  'splitting logs|sorting freshly cut timber',
  'examining strange marks on a tree',
);
add(
  'charcoal',
  'woodland camp village',
  'tending a charcoal mound|filling sacks with charcoal',
  'trying to contain a spreading fire',
);
add(
  'tar',
  'woodland camp village',
  'collecting resin|tending a tar pit',
  'trying to free something caught in the tar',
);
add(
  'bees',
  'village farmlands',
  'collecting honey|repairing a hive',
  'following an escaping swarm|examining a row of empty hives',
  'claiming every bee in the valley vanished overnight',
);
add(
  'fisher',
  'water',
  'mending a net|sorting the catch',
  'examining a strange catch|recovering a damaged boat',
);
add(
  'trader',
  '',
  'counting coins|inspecting the goods|bargaining over a price',
  'looking for stolen goods|asking about a missing delivery|looking for a particular buyer',
);
add(
  'merchant specialist curious seller',
  '',
  'displaying wares|packing up for the day',
  'offering a peculiar item for sale|refusing to open a small crate',
  '',
  'livestock',
);
add(
  'herbalist healer',
  'woodland outside village abbey',
  'gathering herbs|drying leaves',
  'collecting a plant that grows only in shade',
);
add(
  'caravan',
  '',
  'unloading goods|checking the wheels of a wagon',
  'negotiating passage|searching for a missing wagon',
);
add('caravan', 'fresh', 'watering the pack animals');
add('caravan', 'ferry', '', 'arguing over the cost of a crossing');
add(
  'monk',
  '',
  'praying|sharing bread',
  'searching for a missing relic|copying a forbidden prayer',
  '',
  'silent',
);
add('silent', '', 'sharing bread|praying', 'searching for a missing relic');
add('monk', 'abbey outside', 'gathering herbs', 'tending to a sick pilgrim');
add('priest faith', '', 'offering a silent prayer', 'leaving an offering');
add(
  'priest',
  '',
  'blessing travellers|conducting a short service',
  'performing a cleansing ritual|investigating reports of a desecrated shrine',
);
add(
  'pilgrim',
  '',
  'singing prayers|resting tired feet',
  'leaving offerings|following reports of a miracle',
);
add(
  'guard',
  '',
  'standing watch|checking travellers’ papers',
  'searching for a fugitive|questioning a suspect',
);
add('guard', 'stronghold watchtower city town', 'changing shifts');
add(
  'soldier',
  'camp stronghold watchtower outside',
  'making camp|practising drills',
  'escorting prisoners|searching for deserters',
);
add('knight', '', 'tending to a horse', 'seeking a challenger|seeking the witness to an old oath');
add('knight', 'outside', 'travelling with a squire', '', '', 'group');
add(
  'noble',
  'settled stronghold',
  'visiting an estate|receiving guests',
  'settling a dispute|meeting someone in secret',
);
add('noble', 'woodland outside', 'joining a hunt', 'looking for a missing hound');
add('official', '', 'inspecting records|checking a seal', 'investigating a missing document');
add(
  'official',
  'settled stronghold',
  '',
  'delivering a royal decree|investigating a charge of treason',
  '',
  'miner',
);
add('tax', 'settled farmlands', 'collecting taxes', '', '', 'diplomat');
add(
  'royal',
  'settled stronghold abbey',
  'attending a ceremony|receiving visitors',
  'meeting a rival claimant',
);
add('royal', 'road outside', 'travelling under escort', 'travelling in disguise', '', 'group');
add(
  'miner ore',
  'mine',
  'sorting ore|hauling supplies|taking a break by the mine entrance',
  'examining an unusual mineral',
);
add('miner rescue', 'mine', 'checking the timber supports', 'searching for trapped miners');
add(
  'ferryman',
  'ferry',
  'collecting fares|repairing ropes|loading passengers',
  'refusing passage|searching for a missing passenger',
);
add(
  'keeper',
  'lighthouse',
  'cleaning the lantern|carrying oil up the stairs',
  'investigating lights at sea|searching the shore for survivors',
);
add('scholar', '', 'taking notes|sketching the surroundings', 'comparing conflicting maps');
add('scholar', 'landmark', 'sketching the landmark', 'translating an inscription');
add(
  'performer',
  '',
  'rehearsing a song|performing for passers-by|collecting coins',
  'telling an unsettling tale',
);
add(
  'performer',
  'settled camp',
  'preparing for a performance',
  'searching for a missing performer',
  '',
  'silent',
);
add(
  'child',
  '',
  'playing a game|collecting smooth stones',
  'following a strange animal',
  '',
  'seer',
);
add('child', 'woodland outside', 'picking berries', '', '', 'seer');
add(
  'child',
  'village stones',
  'playing hide and seek',
  'daring each other to stray beyond the last footpath',
  '',
  'solo',
);
add('outlaw smuggler', '', 'counting supplies|resting out of sight');
add('outlaw smuggler', '', '', 'arguing over stolen goods', '', 'solo');
add(
  'mage',
  '',
  'reading a book|studying the surroundings',
  'testing a spell|examining a magical disturbance',
);
add('mage witch', 'woodland outside', 'gathering ingredients');
add('witch', '', 'preparing remedies', 'reading omens|lifting a curse');
add(
  'druid',
  'woodland outside',
  'studying plants|tending to an animal',
  'conducting a seasonal ritual|investigating a blight on the land',
);
add('prophet', '', 'speaking to a small crowd', 'shouting that the world will end at sunset');
add(
  'messenger',
  '',
  'checking the address on a letter',
  'trying to find someone whose name has been scratched off a letter',
);
add('scout', '', 'checking a map', 'looking for a missing patrol');
add('craft', '', 'examining a set of tools', 'trying to identify an unfamiliar maker’s mark');

add('baby', '', 'rocking the baby to sleep|singing a lullaby', 'asking after a missing relative');
add('street', 'city town', 'running an errand', 'offering to show a shortcut');
add('beggar', 'settled', 'asking for bread', 'offering a secret in exchange for a meal');
add('lamp', 'city', 'trimming a lamp wick', 'checking a lamp that burns without oil');
add('minerFamily', 'mine', 'bringing food to the miners', 'waiting for news from below');
add('berries', '', 'sorting berries', 'comparing two nearly identical berries');
add('goose', 'farmlands outside', 'counting geese', 'looking for a missing goose');
add(
  'mourning',
  '',
  'laying out flowers|keeping a silent vigil',
  'carrying an empty coffin',
  'carrying a letter signed by the dead',
);
add('celebration', '', 'sharing a feast|dancing to a fiddle', 'searching for a missing guest');
add('wedding', '', 'singing a wedding song', 'waiting for a bride who has yet to arrive');
add('harvest', 'farmlands', 'binding the last sheaf', 'burning a figure made of straw');
add('gambler', '', 'playing dice', 'arguing over a marked die');
add('guild', '', 'reviewing accounts', 'disputing an unpaid debt');
add(
  'villager',
  '',
  'exchanging local news',
  'looking for someone who went missing|describing a missing child’s wooden horse',
);
add('elder', '', 'hearing a complaint', 'settling a long-standing feud');
add('bounty', '', 'studying a wanted poster', 'comparing a face in the crowd with a sketch');
add(
  'seer',
  '',
  'casting carved bones|reading a palm',
  'warning of an eclipse',
  'naming the next ruler',
);
add('deserter veteran', '', 'mending worn boots', 'trying to avoid a patrol');
add('trespasser', 'watchtower', 'watching the changing of the guard', 'trying to pass unnoticed');
add(
  'survivor',
  'lighthouse',
  'drying clothes on the rocks',
  'searching the shore for a missing crewmate',
);
add('captain', 'lighthouse', 'watching the tide', 'searching for a ship overdue by a week');
add('refugee', '', 'sharing a loaf of bread', 'looking for a family scattered on the road');
add('council', 'encampment', 'studying a map', 'debating whether to abandon the camp');
add('stranger', 'portal', 'looking for familiar landmarks', 'asking what year it is');
add(
  'captive',
  '',
  'waiting for a meal|resting under guard',
  'pleading for a hearing|passing a note from hand to hand',
  'claiming to be the last survivors of a vanished town',
);
add('procession', '', 'moving slowly in silence', 'waiting for the way ahead to clear');
add('worker', '', 'taking a break from work', 'asking about unpaid wages');
add('driver', '', 'checking the load', 'examining a broken harness');
add('food', '', 'sharing a fresh loaf', 'searching for a missing sack of flour');

// Local actions cannot travel with a role to an adjacent hex.
add(
  '',
  'village',
  'drawing water from the well|attending a wedding',
  'gathering around a village dispute',
  '',
  'captive mourning celebration',
);
add(
  '',
  'town',
  'visiting the market|watching a public trial',
  'attending a festival',
  '',
  'captive mourning',
);
add(
  '',
  'city',
  'joining a procession|visiting a guild hall',
  'protesting a new tax',
  '',
  'captive official royal',
);
add('wagon', 'road', 'repairing a broken wheel');
add('', 'crossroads', 'waiting at the crossroads', 'looking for a missing signpost');
add('', 'road', 'watching the road|resting by the roadside', 'examining tracks beside the road');
add('cider', 'farmlands', 'pressing cider', 'searching for stolen barrels');
add(
  'farmer',
  'farmlands',
  'chasing birds away from the crops',
  'searching for signs of crop theft',
);
add(
  '',
  'camp',
  'pitching a tent|preparing to move on',
  'sharing stories around a fire',
  '',
  'silent captive',
);
add(
  '',
  'ferry',
  'waiting for passage|loading a boat',
  'arguing with the ferryman over the fare',
  '',
  'ferryman captive silent',
);
add(
  '',
  'abbey',
  'attending evening prayers',
  'leaving a message for the head of the abbey',
  '',
  'leader',
);
add('monk worker', 'abbey', 'tending the gardens|receiving pilgrims');
add(
  'guard scout soldier',
  'watchtower',
  'watching the horizon|reporting to the commander',
  'lighting a signal fire',
  '',
  'leader',
);
add('', 'lighthouse', 'watching approaching ships', 'inspecting wreckage on the shore');
add('keeper', 'lighthouse', 'tending the beacon');
add('noble', 'stronghold', 'receiving an envoy', 'holding court');
add('guard soldier engineer knight', 'stronghold', 'checking the gates', 'preparing for a siege');
add('miner ore', 'mine', 'reinforcing a tunnel|hauling ore', 'attempting a rescue');
add('', 'stones', 'measuring shadows|leaving offerings', 'tracing symbols on the standing stones');
add('', 'altar', 'burning incense|presenting an offering', 'kneeling before an empty altar');
add('priest cult druid', 'altar', 'conducting a ceremony');
add(
  '',
  'portal',
  'studying the surface of the portal|keeping watch over the portal',
  'looking for signs of a recent crossing',
);
add(
  'mage witch scholar cult',
  'portal',
  'examining the rim of the portal',
  'attempting to open the portal',
);
export default activities;
