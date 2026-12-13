// Prefixes describe one person. Trailing details can also fit a group.
// Requirements are alternatives, exclusions rule out any matching tag.
const descriptors = [];
function add(position, texts, any = '', exclude = '', place = '') {
  for (const text of texts.split('|')) descriptors.push({ position, text, any, exclude, place });
}
add('prefix', 'tall|short|broad-shouldered|thin|stout|pale|freckled');
add('prefix', 'tattooed|scarred|one-eyed', '', 'child');
add('prefix', 'grey-haired|surprisingly young|elderly', '', 'child elder');
add('prefix', 'barefoot', '', 'noble royal soldier knight guard');
add('prefix', 'exhausted|hungry|shivering|muddy|travel-worn|apparently lost');
add('prefix', 'injured|limping|wounded', '', 'child');
add('prefix', 'drunk', '', 'child faith captive guard distress');
add('prefix', 'cheerful|friendly', '', 'mourning poor captive distress');
add('prefix', 'talkative', '', 'silent asleep still');
add('prefix', 'suspicious|nervous|distracted|secretive|solemn|frightened');
add('prefix', 'quiet', '', 'speaking');
add('prefix', 'short-tempered|arrogant', '', 'child');
add('prefix', 'heavily armed', 'soldier guard knight outlaw', 'child captive');
add('prefix', 'poorly dressed', 'poor worker farmer traveller outlaw', 'noble royal');
add('prefix', 'bald|bearded', 'miner hunter woodcutter ferryman', 'child family');
add('suffix', 'with a missing ear', '', 'child group');
add('suffix', 'wearing a faded uniform', 'guard soldier scout deserter', 'captive');
add('suffix', 'in mourning', '', 'child mourning celebration');
add('suffix', 'in a fur cloak|in a straw hat|in a heavy cloak', '', 'group');
add(
  'suffix',
  'in fine clothes|wearing silver jewellery',
  'court royal noble guild trader official diplomat',
  'poor captive',
);
add('suffix', 'dressed entirely in white|covered in mud|soaked to the skin');
add('suffix', 'out of breath', '', 'asleep');
add('suffix', 'covered in road dust', '', '', 'road');
add('suffix', 'covered in soot', 'miner charcoal tar');
add('suffix', 'wearing a ring bearing the family crest', 'noble royal', 'group captive');
add('suffix', 'wearing a religious symbol', 'faith pilgrim priest knight monk', 'group');
add('suffix', 'carrying a heavy bundle|accompanied by a dog', '', 'group child captive');
add(
  'suffix',
  'accompanied by a servant|under armed escort',
  'court royal noble official diplomat trader',
  'group escort poor',
);
add('suffix', 'deep in thought|eager for company', '', 'group silent asleep');
add('suffix', 'half asleep', 'idle', 'group silent');
add('suffix', 'reluctant to speak', '', 'group silent speaking');
add('suffix', 'in a great hurry', '', 'captive mourning asleep idle');
add('group', 'poorly equipped|well supplied', '', 'family child captive mourning celebration');
add('group', 'visibly divided', '', 'family child mourning');
add('group', 'in matching colours', '', 'family child');
add('group', 'in complete silence', '', 'family child silent still speaking celebration');
add('group', 'heavily guarded', 'royal noble caravan diplomat', 'escort');
add('group', 'in high spirits', '', 'mourning poor silent captive distress');
add('group', 'with pack animals', 'traveller caravan soldier adventurer', 'child');
add('group', 'with children', 'traveller pilgrim family', 'child mourning');
add('group', 'with several wounded companions', 'soldier guard knight outlaw', 'family');
add('group', 'badly outnumbered', 'soldier guard knight outlaw', 'family', 'danger');
add('group', 'all wearing the same unfamiliar symbol', '', 'family child');
add(
  'rare',
  'in a wooden mask|with mismatched eyes|with elaborate tattoos|with ink-black fingers|with a white raven',
  '',
  'group',
);
add('rare', 'bearing an unfamiliar coat of arms', 'noble knight guard court messenger');
add('rare', 'speaking a foreign tongue', '', 'silent asleep still');
add('rare', 'with a crown of flowers', 'child druid celebration pilgrim', 'group');
add('rare', 'carrying a sealed wooden box', '', 'child captive');
add('rare', 'in clothes from another age|bearing strange religious markings', '', 'child stranger');
add('rare', 'followed by a crowd of children', 'performer prophet traveller', 'group', 'settled');
add('rare', 'recognisable from a wanted poster', 'outlaw smuggler deserter', 'group');
export default descriptors;
