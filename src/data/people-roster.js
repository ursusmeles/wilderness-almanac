// The subject includes its article. "plural" controls verb agreement, while
// "group" also covers singular collective nouns. Only "mobile" roles may
// appear a step away. The third column requires a real local feature.
export const roster = [];
function add(tier, places, rows) {
  for (const [subject, traits, requires] of rows) {
    const tags = traits.split(' ');
    if (tags.includes('plural')) tags.push('group');
    roster.push({ subject, tier, places: places.split(' '), tags, requires });
  }
}

add('mundane', 'village', [
  ['A beekeeper', 'bees farmer mobile'],
  ['A woman with a baby', 'baby family mobile'],
  ['Two charcoal burners', 'charcoal woods mobile plural'],
  ['A tar maker', 'tar woods mobile'],
  ['A midwife', 'healer mobile'],
  ['A basket maker', 'craft'],
  ['A group of children', 'child group mobile'],
  ['A woodcutter', 'woodcutter woods mobile'],
]);
add('mundane', 'town', [
  ['A baker and an apprentice', 'craft food plural'],
  ['A street kid', 'street child'],
  ['A potter', 'craft'],
  ['A stable boy', 'child horse'],
  ['A washerwoman', 'worker'],
  ['A candle maker', 'craft'],
  ['Two labourers', 'worker plural mobile'],
]);
add('mundane', 'city', [
  ['A lamp lighter', 'lamp worker'],
  ['A bookbinder', 'craft book'],
  ['A porter', 'worker mobile'],
  ['A beggar', 'beggar poor'],
  ['A servant', 'worker court mobile'],
  ['A chimney sweep', 'worker'],
]);
add('mundane', 'road', [
  ['A family of travellers', 'family group traveller'],
  ['A mule driver', 'driver pack traveller'],
  ['A pot mender', 'craft traveller'],
  ['A wandering singer', 'performer traveller'],
]);
add('mundane', 'farmlands', [
  ['A farming family', 'family farmer group mobile'],
  ['A shepherd', 'shepherd farmer mobile'],
  ['A goose girl', 'child goose mobile'],
  ['A group of farmhands', 'farmer group mobile'],
  ['A cider maker', 'cider craft'],
  ['A miller', 'craft farmer'],
  ['A scarecrow maker', 'craft farmer'],
  ['A vine grower', 'vine farmer', 'vineyard'],
]);
add('mundane', 'encampment', [
  ['Two hunters', 'hunter woods plural mobile'],
  ['A family of woodcutters', 'woodcutter woods family group mobile'],
  ['A camp cook', 'food worker'],
  ['A group of trappers', 'hunter woods group mobile'],
  ['Two fishermen', 'fisher plural mobile', 'water'],
  ['A charcoal burner', 'charcoal woods mobile'],
]);
add('mundane', 'ferry', [
  ['A ferryman', 'ferryman river'],
  ['A ferryman and his daughter', 'ferryman family river plural'],
  ['A reed cutter', 'river worker mobile', 'water'],
  ['A boat builder', 'river craft'],
]);
add('mundane', 'abbey', [
  ['Two monks', 'faith monk plural mobile'],
  ['A group of nuns', 'faith monk group mobile'],
  ['A monastery gardener', 'worker'],
  ['A novice', 'faith monk mobile'],
  ['A kitchen servant', 'food worker'],
  ['A gravedigger', 'worker'],
]);
add('mundane', 'watchtower', [
  ['Two watchmen', 'guard plural mobile'],
  ['A lookout', 'guard'],
  ['A supply carrier', 'worker mobile'],
]);
add('mundane', 'lighthouse', [
  ['A lighthouse keeper', 'keeper sea'],
  ['A lighthouse keeper and her family', 'keeper sea family plural'],
  ['A net maker', 'sea craft'],
  ['A sailor', 'sea traveller mobile'],
]);
add('mundane', 'stronghold', [
  ['Two guards', 'guard plural mobile'],
  ['A castle cook', 'food worker'],
  ['A blacksmith', 'craft'],
  ['A squad of soldiers', 'soldier group mobile'],
  ['A stone mason', 'craft'],
  ['A groom', 'horse worker'],
]);
add('mundane', 'mine', [
  ['A group of miners', 'miner group mobile'],
  ['An ore sorter', 'ore worker'],
  ['A timber cutter', 'woodcutter woods mobile'],
  ['A cart driver', 'driver wagon mobile'],
  ['A miner’s family', 'minerFamily family group'],
  ['A lamp maker', 'craft'],
]);
add('mundane', 'stones', [
  ['A shepherd and his grandson', 'shepherd family plural mobile'],
  ['A stonecutter', 'craft'],
  ['Some berry pickers', 'berries woods plural mobile'],
]);
add('mundane', 'altar', [
  ['A shrine keeper', 'faith priest'],
  ['A family of mourners', 'mourning family group'],
  ['A village woman', 'villager mobile'],
]);
add('mundane', 'portal', [
  ['A local guide', 'scout mobile'],
  ['A party of porters', 'worker group mobile'],
]);
add(
  'mundane',
  'village town city farmlands encampment ferry road abbey watchtower lighthouse stronghold mine stones altar portal',
  [
    ['Two pilgrims', 'faith pilgrim traveller plural mobile'],
    ['A messenger', 'messenger traveller mobile'],
    ['Two travellers', 'traveller plural mobile'],
  ],
);
add('mundane', 'abbey stronghold town city portal stones', [['A scribe', 'book scholar mobile']]);
add('mundane', 'altar portal stones', [['A hermit', 'hermit faith woods mobile']]);
add('mundane', 'lighthouse ferry village encampment', [
  ['A fisher and an apprentice', 'fisher river plural mobile', 'water'],
]);
add('mundane', 'stronghold watchtower town', [
  ['A stable hand', 'horse worker mobile'],
  ['A carpenter', 'craft mobile'],
]);
add('mundane', 'encampment mine town', [
  ['A mule driver and a helper', 'driver pack plural mobile'],
]);
add('mundane', 'encampment road ferry town', [
  ['A family of merchants', 'trader group family mobile'],
]);
add('mundane', 'encampment road stones village', [
  ['A wandering musician', 'performer traveller mobile'],
]);
add('mundane', 'village town city farmlands road ferry encampment mine abbey altar', [
  ['A market seller', 'seller trader mobile'],
]);
add('mundane', 'village town city road ferry encampment watchtower lighthouse stronghold mine', [
  ['A travelling merchant', 'merchant trader mobile'],
]);
add('mundane', 'village town city road encampment abbey stones altar portal', [
  ['A herbalist', 'herbalist healer woods mobile'],
]);

add('distinctive', 'village', [
  ['A village elder', 'elder'],
  ['A travelling healer', 'healer traveller mobile'],
  ['A wedding party', 'wedding group celebration mobile'],
  ['A wandering storyteller', 'performer mobile'],
  ['A tax collector', 'official tax mobile'],
]);
add('distinctive', 'town', [
  ['A town watch patrol', 'guard group mobile'],
  ['A prophet of doom', 'prophet faith mobile'],
  ['A travelling judge', 'official mobile'],
  ['A group of gamblers', 'gambler group'],
  ['A fortune teller', 'seer mobile'],
  ['A merchant guild representative', 'guild mobile'],
]);
add('distinctive', 'city', [
  ['A city watch patrol', 'guard group mobile'],
  ['A gang of street thieves', 'outlaw group'],
  ['A funeral procession', 'procession group mourning mobile'],
  ['A company of actors', 'performer group mobile'],
  ['A moneylender and two guards', 'guild plural escort'],
  ['A bounty hunter', 'bounty mobile'],
  ['A noble family', 'noble family group mobile'],
]);
add('distinctive', 'road', [
  ['A band of highwaymen', 'outlaw group'],
  ['A prisoner escort', 'guard group escort'],
  ['A knight and a squire', 'knight horse plural'],
]);
add('distinctive', 'farmlands', [
  ['A landowner and her servants', 'noble plural mobile'],
  ['A band of cattle thieves', 'outlaw group mobile'],
  ['A harvest gathering', 'harvest group celebration'],
  ['A tax collector and an escort', 'official tax plural escort mobile'],
]);
add('distinctive', 'encampment', [
  ['A band of outlaws', 'outlaw group mobile'],
  ['A troupe of puppeteers', 'performer group mobile'],
  ['A travelling clan', 'family group traveller mobile'],
]);
add('distinctive', 'ferry', [
  ['A funeral party', 'mourning group'],
  ['A toll collector and his guards', 'official plural escort'],
  ['A river patrol', 'guard river group mobile', 'water'],
]);
add('distinctive', 'abbey', [
  ['A wandering preacher', 'priest faith mobile'],
  ['A keeper of holy relics', 'faith monk'],
  ['A religious scholar', 'faith scholar mobile'],
  ['A church investigator', 'official faith mobile'],
  ['A choir of novices', 'faith monk group'],
  ['Monks under a vow of silence', 'faith monk silent plural mobile'],
]);
add('distinctive', 'watchtower', [
  ['A border patrol', 'guard border group mobile'],
  ['A company of scouts', 'scout soldier group mobile'],
  ['A military engineer', 'engineer mobile'],
  ['A band of trespassers', 'trespasser group mobile'],
]);
add('distinctive', 'lighthouse', [
  ['A group of shipwreck survivors', 'survivor sea group poor mobile'],
  ['A band of wreckers', 'sea outlaw group mobile'],
  ['A coastal patrol', 'sea guard group mobile'],
  ['A ship’s captain', 'captain sea'],
]);
add('distinctive', 'stronghold', [
  ['The captain of the guard', 'guard court'],
  ['A company of knights', 'knight group mobile'],
  ['A nobleman’s hunting party', 'noble hunter group mobile'],
  ['A group of prisoners', 'captive group'],
  ['A foreign delegation', 'diplomat group mobile'],
  ['A siege engineer', 'engineer'],
  ['A court jester', 'performer court'],
  ['A mercenary captain', 'soldier mobile'],
]);
add('distinctive', 'mine', [
  ['A mine overseer', 'miner official'],
  ['A rescue party', 'rescue group mobile'],
  ['A gang of gold thieves', 'outlaw group mobile'],
  ['A group of prospectors', 'ore group mobile'],
  ['A mineral collector', 'ore scholar mobile'],
]);
add('distinctive', 'stones', [
  ['A circle of druids', 'druid group mobile'],
  ['A reader of the stars', 'seer scholar mobile'],
  ['A keeper of old tales', 'performer elder'],
  ['A gathering of villagers', 'group villager'],
]);
add('distinctive', 'altar', [
  ['A priest of a forgotten god', 'priest faith mobile'],
  ['A group of worshippers', 'faith group'],
  ['A wandering prophet', 'prophet faith mobile'],
  ['A cult leader and her followers', 'cult plural mobile'],
  ['A company of temple guards', 'guard group'],
]);
add('distinctive', 'portal', [
  ['A missing villager', 'villager mobile'],
  ['A mapmaker’s expedition', 'scholar group mobile'],
  ['Members of a secret society', 'cult plural mobile'],
]);
add('distinctive', 'road town city', [['A travelling circus', 'performer traveller group mobile']]);
add('distinctive', 'road town city ferry encampment mine stronghold', [
  ['A merchant caravan and its guards', 'caravan trader wagon escort plural mobile'],
  ['A specialist merchant', 'specialist trader mobile'],
]);
add('distinctive', 'road village town city stronghold', [
  ['A horse trader', 'horse trader livestock mobile'],
]);
add('distinctive', 'road town ferry encampment', [
  ['A group of refugees', 'refugee poor group traveller mobile'],
]);
add('distinctive', 'road stronghold encampment', [
  ['A company of mercenaries', 'soldier group mobile'],
]);
add('distinctive', 'road town encampment mine portal', [
  ['A party of adventurers', 'adventurer group mobile'],
]);
add('distinctive', 'farmlands watchtower encampment road', [
  ['Several deserters', 'deserter plural mobile'],
]);
add('distinctive', 'mine stones portal encampment', [
  ['A party of treasure hunters', 'adventurer group mobile'],
]);
add('distinctive', 'ferry lighthouse encampment', [
  ['A band of smugglers', 'smuggler group mobile'],
]);
add('distinctive', 'city portal stones abbey', [
  ['A group of scholars', 'scholar book group mobile'],
]);
add('distinctive', 'lighthouse portal road', [['A mapmaker', 'scholar mobile']]);
add('distinctive', 'ferry abbey altar stones', [
  ['A company of pilgrims', 'faith pilgrim group mobile'],
]);
add('distinctive', 'town city road portal altar stones encampment', [
  ['A dealer in curiosities', 'curious trader mobile'],
]);

add('exceptional', 'village', [
  ['A knight and his household', 'knight noble plural mobile'],
  ['A witch of the old forest', 'witch woods mobile'],
  ['A royal messenger', 'court official messenger mobile'],
]);
add('exceptional', 'town', [
  ['A prince and his guards', 'royal noble escort plural mobile'],
  ['A famous adventuring company', 'adventurer group mobile'],
  ['The royal executioner', 'official court'],
]);
add('exceptional', 'city', [
  ['A member of the royal family', 'royal noble'],
  ['A foreign ambassador and her entourage', 'diplomat plural mobile'],
  ['The head of the thieves’ guild', 'outlaw guild'],
]);
add('exceptional', 'road', [
  ['A queen in exile and her household', 'royal exile plural'],
  ['A legendary monster hunter', 'hunter'],
  ['A royal procession', 'royal procession group'],
]);
add('exceptional', 'farmlands', [
  ['A royal hunting party', 'royal hunter group mobile'],
  ['A druid and his followers', 'druid plural mobile'],
  ['A prophet of the harvest', 'prophet mobile'],
]);
add('exceptional', 'encampment', [
  ['An outlaw king and his followers', 'outlaw plural mobile'],
  ['A war council', 'council group'],
  ['A prince in exile', 'royal exile mobile'],
  ['The survivors of a lost expedition', 'adventurer plural mobile'],
]);
add('exceptional', 'ferry', [
  ['A river pirate chief', 'outlaw river'],
  ['The ferryman of the dead', 'ferryman spirit'],
  ['A royal party', 'royal group mobile'],
]);
add('exceptional', 'abbey', [
  ['The Mother Superior', 'faith monk leader'],
  ['The founder of a new religious order', 'faith priest leader mobile'],
]);
add('exceptional', 'watchtower', [
  ['The commander of the royal guard', 'guard court leader mobile'],
  ['A royal spymaster', 'official court mobile'],
  ['A knight of a sacred order', 'knight faith mobile'],
]);
add('exceptional', 'lighthouse', [
  ['A sea witch', 'witch sea mobile'],
  ['A captain of the royal fleet', 'captain sea court mobile'],
  ['The sole survivor of a lost ship', 'survivor sea poor mobile'],
]);
add('exceptional', 'stronghold', [
  ['A lord and his court', 'noble plural leader'],
  ['A visiting monarch', 'royal noble leader'],
  ['A general and her commanders', 'soldier plural leader mobile'],
  ['A claimant to the throne', 'noble exile mobile'],
]);
add('exceptional', 'mine', [
  ['A royal treasurer and his escort', 'official plural escort mobile'],
  ['A master alchemist', 'scholar mage mobile'],
  ['A mage of the deep earth', 'mage'],
  ['The survivors of a buried expedition', 'adventurer plural mobile'],
]);
add('exceptional', 'stones', [
  ['An oracle and her interpreters', 'seer plural mobile'],
  ['A council of clan elders', 'elder group'],
  ['The last speaker of a forgotten language', 'scholar mobile'],
]);
add('exceptional', 'altar', [
  ['A child oracle', 'child seer'],
  ['The founder of a new faith', 'priest faith leader mobile'],
]);
add('exceptional', 'portal', [
  ['A traveller from another age', 'stranger traveller mobile'],
  ['A mage and her apprentices', 'mage plural mobile'],
  ['A delegation from another world', 'diplomat group'],
  ['A long-lost king', 'royal exile mobile'],
]);
add('exceptional', 'town abbey', [['A high priest', 'faith priest leader mobile']]);
add('exceptional', 'city altar', [['A high priestess', 'faith priest leader mobile']]);
add('exceptional', 'abbey altar', [['A living saint', 'faith mobile']]);
add('exceptional', 'city stronghold', [['A court mage', 'mage court mobile']]);
add('exceptional', 'road stones lighthouse ferry altar portal', [
  ['A wandering mage', 'mage mobile'],
]);
add('exceptional', 'lighthouse ferry', [['The royal mapmaker', 'scholar court mobile']]);
