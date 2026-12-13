// Matching words unlock these names. Every title has an explicit geographical
// range and profession so a name can never bypass location or activity checks.
const themes = [];
const courts = 'city town stronghold';
const routes = 'village town city encampment ferry road stronghold';
const borders = 'watchtower stronghold town city road encampment village';
const shrines = 'abbey altar stones portal village town city road';
const coast = 'ferry lighthouse town city encampment';
const wild = 'road encampment village farmlands stones altar';
const markets = 'town city village road ferry mine';
function theme(words, affinity, goods, emblem, mark, places, common, distinctive, rare) {
  const name = words.split(' ')[0];
  const roles = [];
  for (const [tier, variants] of [
    ['mundane', common],
    ['distinctive', distinctive],
    ['exceptional', rare],
  ]) {
    for (const [subject, traits, where = places] of variants) {
      const tags = traits.split(' ');
      if (tags.includes('plural')) tags.push('group');
      roles.push({ subject, tags, places: where.split(' '), tier, theme: name });
    }
  }
  themes.push({
    name,
    words: words.split(' '),
    affinity: affinity.split(' '),
    goods: goods.split(' '),
    emblem,
    mark,
    roles,
  });
}

theme(
  'marches march',
  'border scout soldier guard messenger knight',
  'horse iron leather wool',
  'the split arrow of the Marches',
  'with a border pass sewn into a sleeve',
  borders,
  [
    ['A courier of the Marches', 'messenger border mobile'],
    ['A border horse breeder', 'horse mobile', 'village farmlands encampment road'],
  ],
  [
    ['A border knight', 'knight border mobile'],
    ['A frontier captain', 'soldier border mobile'],
    ['A patrol of the March Watch', 'guard group border mobile'],
  ],
  [
    ['The Lord of the Marches', 'noble leader mobile'],
    ['Dame Isel of the North Gate', 'knight leader mobile'],
  ],
);
theme(
  'kingdom kingdoms golden',
  'royal noble knight court messenger guard',
  'silk horse wine gold',
  'the golden stag of the kingdom',
  'with a royal seal on a silver chain',
  routes,
  [['A courier of the King’s Road', 'messenger mobile']],
  [
    ['Two royal guards', 'guard court plural mobile'],
    ['A royal tax collector', 'official tax court mobile'],
  ],
  [
    ['The king and his household', 'royal plural leader', courts],
    ['The queen and her council', 'royal plural leader', courts],
    ['A prince of the royal house', 'royal noble mobile'],
    ['Princess Ada and her escort', 'royal plural escort mobile'],
  ],
);
theme(
  'crownlands crown',
  'court royal official noble mage',
  'silk perfume silver falcon',
  'the white crown of the royal household',
  'with a strip of royal purple at the throat',
  routes,
  [['A servant of the royal household', 'worker court mobile']],
  [
    ['A collector of crown taxes', 'official tax mobile'],
    ['A clerk of the royal court', 'official book mobile'],
  ],
  [
    ['The Keeper of the Crown Jewels', 'official court', courts],
    ['The queen’s court mage', 'mage court mobile'],
  ],
);
theme(
  'dominion imperial empire',
  'official diplomat soldier leader',
  'iron salt incense',
  'the sun of the Dominion',
  'with a copper badge of imperial service',
  routes,
  [['An imperial post rider', 'messenger horse mobile']],
  [
    ['An imperial officer', 'soldier mobile'],
    ['A tribute collector', 'official tax mobile'],
    ['A magistrate', 'official mobile'],
  ],
  [
    ['Governor Tova and her council', 'official leader plural', courts],
    ['An imperial envoy', 'diplomat mobile'],
  ],
);
theme(
  'realm duchy',
  'noble knight family leader',
  'wine velvet horse',
  'the twin lilies of the realm',
  'with a family crest on a signet ring',
  routes,
  [['A manor servant', 'worker mobile']],
  [
    ['A knight of the realm', 'knight mobile'],
    ['A family of lesser nobles', 'noble family group mobile'],
  ],
  [
    ['A duke and his household', 'noble plural leader'],
    ['Duchess Elin of the Vale', 'noble leader mobile'],
    ['A count and his heirs', 'noble plural mobile'],
  ],
);
theme(
  'borderlands border',
  'border scout exile smuggler diplomat',
  'horse leather fur',
  'the black tower of the border guard',
  'with coins from both sides of the border',
  borders,
  [['A border scout', 'scout border mobile']],
  [
    ['A border warden', 'guard border mobile'],
    ['A captain of hired soldiers', 'soldier mobile'],
  ],
  [
    ['An exiled countess', 'noble exile mobile'],
    ['An ambassador from beyond the border', 'diplomat mobile'],
  ],
);
theme(
  'frontier expanse',
  'scout hunter family adventurer ore',
  'iron salt mule',
  'the compass star of the frontier',
  'with a new land grant in a leather case',
  borders,
  [
    ['A family of settlers', 'family traveller group mobile'],
    ['A prospector', 'ore mobile', 'mine farmlands village road encampment'],
  ],
  [
    ['An expedition leader', 'adventurer scholar mobile'],
    ['A frontier commander', 'soldier leader mobile'],
  ],
  [['Hale of the First Settlement', 'elder leader mobile']],
);
theme(
  'hinterlands reach',
  'elder woods farmer official',
  'wool honey goat',
  'the red hand of the hill clans',
  'in a cloak fastened with a carved horn pin',
  wild,
  [['A hill shepherd', 'shepherd farmer mobile']],
  [
    ['A circuit judge', 'official mobile', routes],
    ['A local landowner', 'noble mobile'],
    ['A village elder and two witnesses', 'elder plural mobile'],
  ],
  [['The last lord of the outer valleys', 'noble mobile']],
);
theme(
  'crossroads',
  'trader guild caravan performer diplomat',
  'spice silk map clock',
  'the four wheels of the merchants’ guild',
  'with a handful of foreign coins',
  markets,
  [['A roadside pot mender', 'craft mobile']],
  [
    ['A guild master', 'guild mobile'],
    ['A merchant from the eastern passes', 'trader mobile'],
    ['A travelling diplomat', 'diplomat mobile'],
  ],
  [['A merchant prince and his household', 'noble trader plural mobile']],
);
theme(
  'haven',
  'sea trader guild priest poor',
  'salt silk oil',
  'the safe harbour lantern',
  'with a harbour token on a cord',
  coast,
  [['A family of refugees', 'refugee poor family group mobile']],
  [
    ['A shipowners’ representative', 'guild sea mobile'],
    ['A merchant of the Free Port', 'trader mobile'],
  ],
  [['High Priest Orin of Safe Passage', 'priest faith leader mobile']],
);

theme(
  'forgotten ancient elder timeless barrowlands',
  'scholar elder book exile',
  'book coin relic',
  'the broken ring of the old kings',
  'with a clasp from a forgotten dynasty',
  shrines,
  [['A copyist of old records', 'book scholar mobile']],
  [['A keeper of the old laws', 'elder official mobile']],
  [
    ['The last heir of a forgotten king', 'noble exile mobile', routes],
    ['The keeper of the first written oath', 'elder scholar mobile'],
  ],
);
theme(
  'shattered sundered crimson',
  'exile deserter soldier refugee poor',
  'iron mule leather',
  'the broken crown',
  'with a coat of arms cut in two',
  routes,
  [['A former palace guard', 'veteran mobile']],
  [
    ['A displaced border lord', 'noble exile mobile'],
    ['Two deserters from rival armies', 'deserter plural mobile'],
  ],
  [
    ['A rival claimant to the throne', 'noble exile mobile'],
    ['Lady Mara of the Broken Seal', 'noble exile mobile'],
  ],
);
theme(
  'hallowed sacred',
  'faith monk priest pilgrim knight',
  'incense candle relic',
  'the seven bells of the holy city',
  'with a pilgrim’s knot tied at the wrist',
  shrines,
  [['A shrine candle maker', 'craft faith mobile']],
  [
    ['A knight of the sacred bell', 'knight faith mobile'],
    ['A procession of pilgrims', 'faith pilgrim group mobile'],
  ],
  [
    ['The Abbess of the Seven Bells', 'monk faith leader mobile'],
    ['The High Priest of the First Light', 'priest faith leader mobile'],
  ],
);
theme(
  'accursed forsaken forbidden desolated wastes haunted graves',
  'exile poor priest witch',
  'charm bone herb',
  'the crossed bones of the lost parish',
  'with a row of protective knots around the neck',
  borders,
  [['A refugee from the ruined parishes', 'refugee poor mobile']],
  [
    ['A fallen knight', 'knight exile mobile'],
    ['A disgraced priest', 'faith priest exile mobile', shrines],
  ],
  [['The queen of a forsaken land', 'royal exile mobile']],
);
theme(
  'wild wilds thorned woods thicket',
  'woods hunter druid herbalist',
  'fur honey herb tar',
  'the thorn branch of the forest clans',
  'with a wreath of rowan twigs',
  wild,
  [['A forest guide', 'woods scout mobile']],
  [
    ['A forest warden', 'guard woods mobile'],
    ['A clan hunting party', 'hunter woods group mobile'],
  ],
  [
    ['Chief Rowan of the Forest Clans', 'elder leader mobile'],
    ['The druid of the oldest oak', 'druid woods mobile'],
  ],
);
theme(
  'moonlit wyrd eldritch dreaming gloaming threshold enchanted mycelium',
  'mage seer witch scholar cult',
  'egg dream charm',
  'the three moons',
  'with a silver moon painted on the forehead',
  shrines,
  [['A maker of moon calendars', 'craft book mobile']],
  [
    ['A witch of the moon wells', 'witch mobile'],
    ['An envoy of the night court', 'diplomat mobile'],
  ],
  [
    ['The court astrologer', 'seer scholar court mobile'],
    ['Iria of the Other Moon', 'diplomat mobile'],
  ],
);
theme(
  'drowned sunken soaked flooded mire marsh basin',
  'sea river survivor poor',
  'fish salt oil reed',
  'the bell of the drowned harbour',
  'with a chain of river shells',
  coast,
  [['A refugee from a flooded village', 'refugee poor mobile']],
  [
    ['A river lord', 'river noble mobile'],
    ['A captain of the lost fleet', 'sea mobile'],
    ['A treasure diver', 'adventurer mobile'],
  ],
  [['A noblewoman of the sunken court', 'noble exile mobile']],
);
theme(
  'misty veiled shroud hollow umbral nameless starless labyrinth',
  'scout seer hermit traveller',
  'map lamp charm',
  'the lantern of the fog guides',
  'with a mask of pale wood',
  shrines,
  [['A guide through the mist', 'scout mobile']],
  [['A keeper of secret paths', 'scout mobile']],
  [['Anja of the Hidden Road', 'seer mobile']],
);
theme(
  'ashen restless fells frozen crags',
  'miner charcoal ore hunter',
  'iron coal fur',
  'the grey peak of the mountain clans',
  'with a ring of black stone',
  'mine road village watchtower encampment',
  [['A charcoal seller', 'trader mobile']],
  [['A search party from the high passes', 'rescue group mobile']],
  [['Oren of the Mountain Tombs', 'elder mobile']],
);
theme(
  'quiet plains vale downs heath moor',
  'farmer shepherd villager bees',
  'wool horse honey',
  'the wheat sheaf of the valley folk',
  'with a sprig of heather tucked behind one ear',
  'village town farmlands road encampment',
  [['A wool buyer', 'trader mobile']],
  [['A judge of the county fair', 'official mobile']],
  [['Lady Willa of the Nine Valleys', 'noble mobile']],
);
export default themes;
