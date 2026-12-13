import places from './location-catalogue.js';

// A descriptor needs one matching place tag and every listed condition.
// Conditions can refer to the current hex, the site or the discovery.
const descriptors = [];
function detail(position, words, any = '', needs = '', exclude = '', theme = '') {
  for (const text of words.split('|'))
    descriptors.push({ position, text, any, needs, exclude, theme });
}
const prefix = (...args) => detail('prefix', ...args);
const suffix = (...args) => detail('suffix', ...args);
const built = 'building room structure temple';
prefix('ancient', built + ' tree shrine grave stone');
prefix(
  'recently built|well maintained|recently repaired',
  built,
  '',
  'empty ruin submerged sealed unfinished ancient',
);
prefix(
  'abandoned|neglected',
  built + ' camp garden grave dock',
  '',
  'empty intact busy sealed submerged working',
);
prefix(
  'partially collapsed|burnt',
  built + ' dock',
  '',
  'ruin intact submerged sealed unfinished working',
);
prefix('overgrown', built + ' path garden grave ruin', 'surface', 'submerged');
prefix('boarded-up', 'building', '', 'empty intact busy working submerged');
prefix('flooded', 'cellar room tunnel cavern', 'water', 'dry intact submerged');
suffix('strangely well preserved', built + ' ruin grave stone', '', 'ruin submerged unfinished');
suffix('decorated with faded paintings|covered in soot', 'building room temple', '', 'submerged');
prefix(
  'peaceful|unusually quiet|gloomy|eerily silent|bitterly cold|unnaturally warm',
  'area room building temple cavern tunnel',
  '',
  'fire quiet',
);
prefix('welcoming|cheerful', 'inn hall market garden', 'occupied', 'empty');
suffix('bathed in sunlight|shrouded in mist', 'area tree ruin', 'surface', 'submerged');
suffix('filled with strange echoes', 'hall cavern tunnel temple');
suffix('heavy with the smell of incense', 'shrine temple hall');
suffix('smelling of damp earth', 'tunnel cellar cavern garden grove hollow');
prefix('deserted', 'market hall square inn yard building', '', 'empty busy working');
prefix('crowded|busy', 'public', 'occupied', 'empty sealed ruin secret');
prefix(
  'newly occupied|heavily guarded',
  'building tent hall guard',
  'occupied',
  'empty sealed ruin',
);
suffix('under renovation', built, 'occupied', 'empty ruin sealed');
suffix(
  'open to visitors|closed to strangers',
  'inn hall temple garden',
  'occupied',
  'empty secret',
);
suffix(
  'prepared for a celebration|decorated for a funeral',
  'square inn hall temple yard',
  'occupied',
  'empty secret',
);
suffix(
  'showing signs of recent habitation|showing signs of a hurried departure',
  'house room shelter camp tent inn ruin',
  '',
  'sealed submerged',
);
prefix('hidden|secluded', 'area shelter cavern house room shrine temple', '', 'secret public');
suffix('easily overlooked', 'shrine well path stairs gate hollow post');
prefix('sheltered', 'clearing bank beach ledge garden valley');
suffix('difficult to reach', 'cavern hollow ledge valley shelter path gate');
prefix('partially buried', 'ruin stone grave gate', 'surface');
suffix('concealed behind a false wall', 'room cellar tunnel', 'masonry', 'secret');
suffix('accessible through a narrow passage', 'room cavern cellar');
suffix('perched on a cliff', 'house shrine shelter tree', 'cliffRim surface', 'submerged');
suffix('with a line of dried mud around its walls', 'house', 'lowland water surface', 'submerged');
suffix('with a view for miles across the land', 'platform hill', 'upland surface');
suffix(
  'with a frayed rope hanging down|lined with strips of bright cloth|filled with broken branches',
  'highNest',
  'cliffFoot',
);
suffix('with fresh claw marks in the rock|marked by a single red flag', 'ridge ledge', 'summit');
suffix('marked with handprints|with a cracked bell hanging above it', 'cleft', 'summit');
suffix('surrounded by dense vegetation', 'shelter house clearing shrine pool', 'green surface');
suffix('overlooking the surrounding countryside', 'platform ledge hill house', 'relief surface');
suffix('visible only from higher ground', 'clearing valley grove', 'relief surface');
prefix('moss-covered', 'tree ruin stone stairs hollow shrine grave');
prefix('flowering', 'berry orchard garden', '', 'dead');
prefix('thorn-covered', 'thicket tree ruin', '', 'thorn');
suffix('shaded by ancient trees', 'clearing path pool shelter', 'woodland surface');
suffix('surrounded by wildflowers', 'tree pond house well grave shrine', 'green surface');
suffix('covered in pale mushrooms', 'tree hollow grove clearing cavern garden');
suffix('filled with birdsong', 'grove clearing garden orchard', 'surface', 'dead petrified');
suffix('carpeted with fallen leaves', 'clearing path grove hollow', 'woodland surface');
suffix('rich in medicinal plants', 'clearing thicket garden valley');
suffix('fed by a natural spring', 'pool well', '', 'salt');
suffix('surrounded by unusually large trees', 'clearing pool shrine house', 'woodland surface');
suffix('stripped bare of vegetation', 'hill field clearing valley', '', 'flower');
suffix('built of dark stone|built from rough timber', 'building shrine structure', '', 'submerged');
suffix('built of pale marble', 'temple hall shrine well royal', '', 'submerged');
suffix('decorated with colourful tiles', 'temple room hall bath well');
suffix(
  'covered in carvings|decorated with animal skulls|covered in unfamiliar writing',
  built + ' shrine tree stone',
);
suffix('bleached white by the sun|half buried in the earth', 'bones', 'surface');
suffix('picked clean', 'bones');
suffix('crusted with salt', 'wreck', 'sea');
suffix('tangled in old fishing nets|covered in tiny shells', 'wreck');
suffix('with a broken latch|built from mismatched planks', 'pen poultry');
suffix('with a cracked wooden beam|stained by years of use', 'press');
suffix('with a thin ribbon of smoke rising from the ashes|still warm', 'fire');
suffix('with crumbling sides|half filled with rainwater', 'pit');
suffix('rustling in the slightest breeze|alive with dragonflies', 'reeds');
suffix('giving off a sharp smell of sulphur|spitting clouds of steam', 'mud');
suffix('lined with stones|surrounded by thick moss', 'spring');
suffix('with steep sides|echoing with birdsong', 'ravine');
suffix('with deep hollows worn into the ground|screened by a tangle of branches', 'feeding');
suffix('with deep scratches along the rim|with cold air rising from below', 'shaft');
suffix('with blackened glass|burning with a blue flame', 'lamp', '', 'room store');
suffix('growing in neat rings|hidden beneath fallen leaves', 'fungi');
suffix('with a faint rainbow in the spray|roaring loud enough to drown out speech', 'falls');
suffix('with a single tree on its crest|fringed with reeds', 'isle');
suffix('with vines hanging from the trees', 'thicket', 'woodland');
suffix('alive with buzzing insects', 'thicket pool');
suffix('running clear and cold', 'spring');
suffix('worn smooth by countless hands', 'post well');
suffix('scattered with hoofprints', 'bank field');
suffix('with a freshly swept floor', 'room hall', 'occupied', 'ruin');
suffix('with stones piled neatly at the entrance', 'tunnel cavern');
suffix('steeped in the smell of woodsmoke', 'camp house shelter inn');
suffix('with a view across the water', 'platform beach dock', 'water');
suffix('with a single red ribbon tied to it', 'post tree');
suffix('with a shallow ditch around it', 'grave field camp');
suffix('marked by a line of small white stones', 'path clearing gate');
suffix('with a sagging roof', 'house stable mill shelter', '', 'intact');
suffix('carpeted with moss', 'stairs stone ledge');
suffix('flanked by two crumbling pillars', 'gate stairs');
suffix('made of patched canvas', 'tent');
suffix('ringed by deep footprints', 'mud pool camp');
suffix('blackened by years of use', 'oven');
suffix('with a broken roof beam', 'building', '', 'intact');
suffix('with a view of the surrounding hills', 'hill', 'relief');
suffix('with a ribbon of mist along its floor', 'valley ravine');
suffix('shaded by a single crooked tree', 'hollow ledge');
suffix('bearing a noble family’s crest', built + ' gate post');
suffix('painted in bright colours', 'building tent dock shrine post', '', 'submerged empty');
suffix('built in a foreign style', built);
suffix('older than the surrounding buildings', built, 'settlement');
suffix('decorated with religious symbols', built + ' shrine grave stone');

// Exceptional details are a separate roll, never an extra reward on an
// already exceptional discovery.
function rare(...args) {
  detail('rare', ...args);
}
rare('casting no shadow', 'building tree stone post', 'surface');
rare('surprisingly large on the inside', 'building temple room hollow tent');
rare('untouched by the passage of time', built + ' grove stone', '', 'empty ruin');
rare('covered in frost despite the warmth', 'area tree shrine stone');
rare('permanently shrouded in twilight', 'area grove', 'surface');
rare('visible only from a particular angle', 'building gate stone shrine stairs');
rare('filled with whispers', 'hall temple cavern tunnel grove');
rare('reflected differently in nearby water', 'tree building shrine stone', 'water surface');
rare(
  'surrounded by plants unknown to the region',
  'clearing pool shelter garden stone shrine',
  'green',
);
rare(
  'where no animal willingly sets foot',
  'area building temple cavern',
  '',
  'stable pen feeding farm',
);
rare('where sounds seem strangely distant|where the same moment appears to repeat');

const themes = [];
function theme(keys, affinity, text, any, needs = '', exclude = '') {
  themes.push({ keys, affinity });
  detail('suffix', text, any, needs, exclude, keys);
}
theme(
  'marches borderlands',
  'guard shelter post stone',
  'bearing two rival crests',
  built + ' stone post gate',
  '',
  'petrified',
);
theme(
  'kingdom realm crownlands dominion',
  'royal garden temple hall',
  'bearing the royal seal',
  built + ' gate',
);
theme(
  'frontier hinterlands',
  'farm shelter house camp',
  'built from freshly cut timber',
  'house shelter stable dock',
  '',
  'empty ruin',
);
theme(
  'hallowed',
  'temple shrine grove grave',
  'covered in prayer ribbons',
  'tree shrine grave stone temple',
);
theme(
  'shattered',
  'ruin grave empty',
  'showing signs of civil war',
  'ruin building yard camp hall',
);
theme(
  'forgotten',
  'grave ruin path underground',
  'bearing an erased name',
  built + ' grave stone shrine post',
);
theme(
  'accursed',
  'grave empty temple',
  'surrounded by protective charms',
  'house shrine temple grave well tree',
);
theme(
  'drowned',
  'submerged pool dock',
  'marked by a waterline high above the ground',
  'building stone tree ruin',
  'water surface',
);
theme(
  'moonlit',
  'clearing pool study',
  'glowing faintly after sunset',
  'clearing grove pool spring stone garden shrine',
);
theme(
  'wild',
  'tree grove shelter',
  'slowly being reclaimed by the forest',
  'building shrine ruin path garden',
  'woodland surface',
);
theme(
  'ashen crimson',
  'ruin battlefield cavern',
  'stained a deep red',
  'stone shrine tree ruin field path',
);
theme(
  'crossroads haven',
  'inn market trade camp',
  'decorated with foreign banners',
  'hall inn market camp square',
);
theme(
  'misty',
  'secret tunnel garden',
  'constantly enveloped in mist',
  'area garden shrine ruin',
  'surface',
);
theme(
  'quiet',
  'farm garden orchard',
  'hung with little wreaths of wheat',
  'house shrine well post',
);
export default { places, descriptors, themes };
