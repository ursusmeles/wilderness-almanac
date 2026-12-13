import { createExplorationDemoWorld } from '../generation/exploration-demo-world.js';
import { generateDressing } from '../generation/world.js';
import { prepareMap } from '../generation/presentation.js';
import { ANIMAL_RULES } from '../generation/animal-exploration.js';
import { nextTrailKey } from '../generation/exploration-trails.js';
import {
  createExplorationCampaign,
  explorationChoices,
  generateExplorationEncounters,
} from '../generation/hex-exploration.js';
import {
  MONSTER_RULES,
  annotateMonsterConnections,
  monsterSite,
} from '../generation/monster-exploration.js';
import { palettes } from '../palette.js';

const get = (id) => document.getElementById(id);
const world = createExplorationDemoWorld();
const cells = new Map(world.cells.map((cell) => [cell.key, cell]));
const species = new Map(ANIMAL_RULES.animals.map((animal) => [animal.id, animal]));
const traits = new Map(MONSTER_RULES.adjectives.map((row) => [row.id, row]));
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const targets = [
  ['City', '-3,2'],
  ['Town', '-1,2'],
  ['Village', '-3,0'],
  ['Road', '1,1'],
  ['Farmland', '-1,3'],
  ['Vineyard', '0,3'],
  ['Lake', '0,-1'],
  ['Sea', '-4,0'],
  ['Lake shore', '1,-2'],
  ['Sea shore', '-3,-1'],
  ['River', '-1,-2'],
  ['Wetland', '0,0'],
  ['Wild woods', '3,-4'],
  ['Wild mountains', '4,-2'],
  ...world.pointsOfInterest.map((poi) => [capital(monsterSite(poi) ?? poi.kind), poi.key]),
  ...world.crossings.map((crossing) => [capital(crossing.kind), crossing.key]),
];
const listeners = new AbortController();
let campaign = createExplorationCampaign(world.name),
  discoveries = [],
  batches = new Map(),
  key = '0,0';
let threshold = 0.6,
  renderer;
const number = (value) => Number(value.toFixed(3)).toString();
const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const steps = (value) =>
  Number.isFinite(value)
    ? value === 0
      ? 'In this hex'
      : `${value} hex${value === 1 ? '' : 'es'} away`
    : 'None on map';
function label(cell) {
  if (cell.cropStyle === 'vineyard') return 'Vineyard';
  const pol = world.settlements.find((entry) => entry.id === cell.pointOfLight?.id);
  const poi = cell.pointsOfInterest?.[0];
  return pol
    ? `${capital(pol.type)} · ${pol.name}`
    : poi
      ? `${capital(monsterSite(poi) ?? poi.kind)} · ${cell.terrain}`
      : cell.crossing
        ? `${capital(cell.crossing.kind)} · ${cell.terrain}`
        : cell.water === 'ocean'
          ? 'Sea'
          : cell.water === 'lake'
            ? 'Lake'
            : capital(cell.terrain);
}
function contextRow(name, value) {
  const row = node('div');
  row.append(node('dt', name), node('dd', value));
  return row;
}
function chooseHex(next) {
  if (!cells.has(next)) return;
  key = next;
  get('hex-select').value = key;
  render();
}
function selectHex(next) {
  if (renderer) renderer.select(next);
  else chooseHex(next);
}

function resultLabel(result) {
  if (result.mode === 'sign') return 'Sign';
  if (result.type === 'item') return 'Item · ' + capital(result.itemTier);
  if (result.type === 'location') return 'Location · ' + capital(result.locationTier);
  if (result.type === 'people')
    return `People · ${capital(result.personTier)} · ${capital(result.activityTier)} activity`;
  const tier = result.animalTier ? ' · ' + capital(result.animalTier) : '';
  return `${capital(result.type)} ${result.mode}${tier} · Weight ${number(result.weight)}`;
}

function addDiscoveryLink(row, result) {
  if (result.type === 'item' && result.relatedDiscoveryId) {
    const target = discoveries.find((entry) => entry.id === result.relatedDiscoveryId);
    if (!target || target.mode === 'sign') return;
    const details = node('details', undefined, 'item-clue');
    details.append(
      node('summary', 'Related discovery · ' + target.key),
      node('p', target.sentence),
    );
    row.append(details);
    return;
  }
  const next = nextTrailKey(result, discoveries);
  if (!next) return;
  const follow = node('button', `Follow trail to ${next}`, 'follow-trail');
  follow.type = 'button';
  follow.addEventListener('click', () => selectHex(next));
  row.append(follow);
}

function renderPool() {
  get('map-title').textContent = campaign.name;
  get('pool-summary').textContent =
    `${campaign.animals.pool.length} animals · ${campaign.monsters.pool.length} monster traits · Monster theme: ${campaign.monsters.theme} · Signature animal: ${species.get(campaign.animals.signature).name}`;
  get('pool-heading').textContent = `Available fauna · ${campaign.animals.pool.length} species`;
  get('pool-species').textContent =
    campaign.animals.pool
      .map(
        (entry) =>
          species.get(entry.id).name +
          (campaign.animals.preferred.includes(entry.id) ? ' (preferred)' : ''),
      )
      .sort()
      .join(', ') + '.';
  get('monster-pool').textContent =
    `Preferred category: ${campaign.monsters.theme}. ` +
    campaign.monsters.pool
      .map((entry) => traits.get(entry.id).name)
      .sort()
      .join(', ') +
    '.';
}

function render() {
  const cell = cells.get(key);
  const state = explorationChoices(world, key, campaign, {
    discoveries,
    weightThreshold: threshold,
  });
  const { context, budget, categoryChances } = state;
  const activeTrail = discoveries.find((row) => nextTrailKey(row, discoveries) === key);
  const percent = (probability) => Math.round(probability * 1000) / 10 + '%';
  const visitRows = activeTrail
    ? [
        contextRow(
          'Active trail',
          activeTrail.trail.step + 1 < activeTrail.trail.path.length - 1
            ? 'The next clue takes one slot'
            : '70% chance to find the creature if it still fits here',
        ),
      ]
    : [
        contextRow('Average discoveries per visit', state.expectedDiscoveries.toFixed(2)),
        contextRow('Estimated chance per visit', 'Including signs'),
        contextRow('Animals', percent(categoryChances.animal)),
        contextRow('Monsters', percent(categoryChances.monster)),
        contextRow(
          'People',
          state.people.minimum
            ? 'At least ' + state.people.minimum
            : percent(categoryChances.people),
        ),
        contextRow('Locations', percent(categoryChances.location)),
        contextRow('Items', percent(categoryChances.item)),
      ];
  const domesticChance = state.animals.choices
    .filter((choice) => choice.animal.tags.includes('domestic'))
    .reduce((sum, choice) => sum + choice.chance, 0);
  get('hex-title').textContent = label(cell);
  get('environment-heading').textContent =
    `Environment and Weight settings · ${Math.round(context.wilderness * 100)}% wild`;
  get('hex-context').replaceChildren(
    contextRow('Terrain', capital(cell.terrain)),
    contextRow('Elevation', 'Level ' + cell.elevation),
    contextRow('Wilderness', `${Math.round(context.wilderness * 100)}%`),
    contextRow('Cliff edge', context.hasCliff ? 'Present' : 'None'),
    contextRow('Nearest POL', steps(context.polDistance)),
    contextRow('Nearest road', steps(context.roadDistance)),
    contextRow('Fresh water', steps(context.waterDistance.fresh)),
    contextRow('Sea', steps(context.waterDistance.sea)),
    contextRow('POIs', context.sites.map(capital).join(', ') || 'None'),
    ...visitRows,
    contextRow(
      'Monster activities',
      context.transientOnly ? 'No resident activities' : 'All compatible activities',
    ),
    contextRow(
      'Domestic animals',
      !state.animals.available
        ? 'No animal rolls'
        : context.domesticAllowed
          ? `${Math.round(domesticChance * 100)}% of animal rolls`
          : 'Not eligible',
    ),
    contextRow(
      'Animal rolls',
      state.animals.exhausted ? 'Exhausted' : state.animals.available ? 'Available' : 'Unavailable',
    ),
    contextRow(
      'Monster rolls',
      state.monsters.exhausted
        ? 'Exhausted'
        : state.monsters.available
          ? 'Available'
          : 'Unavailable',
    ),
    contextRow(
      'Species probability cap',
      state.animals.available
        ? `${Math.round(state.animals.probabilityCap * 100)}%${state.animals.probabilityCap > 0.25 ? ' · few fresh choices remain' : ''}`
        : '—',
    ),
  );
  get('weight-value').textContent = `${number(budget.used)} / ${number(budget.cap)}`;
  get('weight-budget').dataset.crowded = String(budget.used > budget.cap);
  get('discovery-summary').textContent =
    `${discoveries.length} discover${discoveries.length === 1 ? 'y' : 'ies'} · ${batches.size} explored hex${batches.size === 1 ? '' : 'es'}`;
  const connectedSentences = new Map(
    annotateMonsterConnections(discoveries)
      .filter((entry) => entry.type === 'monster')
      .map((entry) => [entry.id, entry.sentence]),
  );
  const sentence = (result) => {
    const text = connectedSentences.get(result.id) ?? result.sentence;
    if (!result.relatedDiscoveryId || result.type !== 'monster') return text;
    const target = discoveries.find((row) => row.id === result.relatedDiscoveryId);
    return target?.subject ? text + ' Related discovery — ' + target.subject + '.' : text;
  };
  // Introduce the setting before any sentence that refers to it.
  const order = (row) => (row.type === 'location' ? 0 : row.type === 'item' ? 2 : 1);
  const sceneOrder = (rows) => rows.toSorted((a, b) => order(a) - order(b));
  const local = batches.get(key) ?? [],
    latest = local.at(-1) ?? [];
  get('hex-roll-count').textContent = local.length
    ? `${local.length} exploration${local.length === 1 ? '' : 's'}`
    : '';
  get('empty-results').hidden = latest.length > 0 || !state.available;
  get('empty-results').textContent = activeTrail
    ? 'The trail leads here. Explore to see what you find.'
    : 'Explore this hex to discover animals, monsters, people, locations and items.';
  get('availability-note').hidden = state.available;
  get('availability-note').textContent = state.reason ?? '';
  get('explore').disabled = !state.available;
  get('explore').textContent = state.available
    ? 'Explore hex · up to 3 discoveries'
    : state.exhausted
      ? 'Hex exhausted'
      : 'Exploration unavailable';
  get('animal-results').replaceChildren(
    ...sceneOrder(latest).map((result) => {
      const row = node('li'),
        meta = node('span', undefined, 'result-weight');
      row.dataset.type = result.mode === 'sign' ? 'sign' : result.type;
      row.append(node('p', sentence(result)));
      meta.append(node('strong', resultLabel(result)));
      if (result.countsTowardWeight && result.mode !== 'sign')
        meta.append(
          document.createTextNode(` · nearby before roll: ${number(result.budgetBefore.used)}`),
        );
      row.append(meta);
      addDiscoveryLink(row, result);
      return row;
    }),
  );
  get('previous-rolls').hidden = local.length < 2;
  get('previous-results').replaceChildren(
    ...local
      .slice(0, -1)
      .slice(-8)
      .reverse()
      .map((batch, i) => {
        const group = node('div', undefined, 'previous-batch');
        group.append(node('strong', `Exploration ${local.length - 1 - i}`));
        for (const result of sceneOrder(batch)) {
          const label = ` (${resultLabel(result)})`;
          group.append(node('p', sentence(result) + label));
          addDiscoveryLink(group, result);
        }
        return group;
      }),
  );
  const total = state.animals.choices.reduce((sum, choice) => sum + choice.chance, 0);
  get('animal-chances').replaceChildren(
    ...state.animals.choices
      .sort((a, b) => b.chance - a.chance)
      .slice(0, 8)
      .map((choice) => {
        const row = node('li');
        row.append(
          node('span', capital(choice.animal.name)),
          node('span', `${((choice.chance / total) * 100).toFixed(1)}%`),
        );
        return row;
      }),
  );
  for (const button of get('test-targets').children)
    button.setAttribute('aria-pressed', String(button.dataset.key === key));
}

for (const cell of world.cells) {
  const option = node('option', `${cell.q},${cell.r} · ${label(cell)}`);
  option.value = cell.key;
  get('hex-select').append(option);
}
get('hex-select').value = key;
get('hex-select').addEventListener('change', () => selectHex(get('hex-select').value), {
  signal: listeners.signal,
});
for (const [name, target] of targets) {
  const button = node('button', name);
  button.type = 'button';
  button.dataset.key = target;
  button.addEventListener('click', () => selectHex(target), { signal: listeners.signal });
  get('test-targets').append(button);
}
get('explore').addEventListener(
  'click',
  () => {
    try {
      const results = generateExplorationEncounters(world, key, campaign, {
        discoveries,
        weightThreshold: threshold,
      });
      if (!results.length) {
        render();
        return;
      }
      const trail = discoveries.find((row) => nextTrailKey(row, discoveries) === key);
      discoveries.push(...results);
      const local = batches.get(key) ?? [];
      local.push(results);
      batches.set(key, local);
      render();
      get('demo-status').textContent =
        (trail && results[0].entityId !== trail.entityId ? 'The trail went cold. ' : '') +
        `${results.length} discover${results.length === 1 ? 'y' : 'ies'} in ${label(cells.get(key)).toLowerCase()}.`;
    } catch (error) {
      get('demo-status').textContent = error.message;
    }
  },
  { signal: listeners.signal },
);
get('pool-form').addEventListener(
  'submit',
  (event) => {
    event.preventDefault();
    try {
      campaign = createExplorationCampaign(get('map-name').value, {
        monsterTheme: get('monster-theme').value,
      });
    } catch (error) {
      get('demo-status').textContent = error.message;
      return;
    }
    discoveries = [];
    batches = new Map();
    renderPool();
    render();
    get('demo-status').textContent =
      'New animal preferences and monster vocabulary chosen. Discoveries cleared.';
  },
  { signal: listeners.signal },
);
get('clear-discoveries').addEventListener(
  'click',
  () => {
    discoveries = [];
    batches = new Map();
    render();
    get('demo-status').textContent =
      'Discoveries cleared. The same animal and monster pools are ready to explore again.';
  },
  { signal: listeners.signal },
);
get('weight-threshold').addEventListener(
  'input',
  () => {
    if (get('weight-threshold').validity.valid && get('weight-threshold').value !== '') {
      threshold = Number(get('weight-threshold').value);
      render();
    }
  },
  { signal: listeners.signal },
);
get('weight-threshold').addEventListener(
  'change',
  () => {
    if (!get('weight-threshold').checkValidity()) {
      get('weight-threshold').reportValidity();
      get('weight-threshold').value = String(threshold);
      return;
    }
    threshold = Number(get('weight-threshold').value);
    render();
  },
  { signal: listeners.signal },
);

async function initializeMap() {
  try {
    const { createMapRenderer } = await import('./map-view.js');
    if (listeners.signal.aborted) return;
    renderer = createMapRenderer(get('animal-map'), {
      onSelect: chooseHex,
      motion: false,
      background: '#17282e',
    });
    if (!renderer)
      throw new Error('The 3D map needs WebGL. You can still explore with the hex selector.');
    renderer.setPalette(palettes.classic);
    renderer.setTimeOfDay('day');
    renderer.setMap(prepareMap(world, generateDressing(world)), {
      resetView: true,
      fitContent: true,
    });
    renderer.select(key);
    get('animal-map')
      .querySelector('canvas')
      .setAttribute(
        'aria-label',
        'Hex exploration test map. Select a hex here, with the dropdown, or with the habitat buttons. Drag to pan; scroll to zoom.',
      );
    document.body.dataset.ready = 'true';
  } catch (error) {
    renderer?.dispose();
    renderer = null;
    get('hp-loading').hidden = false;
    get('hp-loading').textContent = error.message;
    document.body.dataset.ready = 'fallback';
  }
}
window.addEventListener(
  'pagehide',
  (event) => {
    if (event.persisted) return;
    listeners.abort();
    renderer?.dispose();
    renderer = null;
  },
  { signal: listeners.signal },
);
renderPool();
render();
void initializeMap();
