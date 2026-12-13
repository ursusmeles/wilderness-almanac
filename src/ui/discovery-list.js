import { hexAddress } from '../generation/hex.js';
import { discoveryReferences, visibleDiscoveries } from '../application/exploration-records.js';
import { reconcileRows } from './journal-rows.js';

export const discoveryLabels = {
  animal: 'Animals',
  monster: 'Monsters',
  people: 'People',
  location: 'Location',
  item: 'Item',
};

// A sign describes evidence only. Neither its icon nor its label identifies the creature.
const sprites = { people: 'user', location: 'map-pin', sign: 'compass' };
const paths = {
  animal:
    'M3 8h3v5H3zM8 3h3v6H8zM13 3h3v6h-3zM18 8h3v5h-3zM9 11h6v2h2v2h2v5h-5v-2h-4v2H5v-5h2v-2h2z',
  monster:
    'M2 3h2v4h2v2h2V7h8v2h2V7h2V3h2v7h-2v2h-2v6h-2v3h-2v-3h-4v3H8v-3H6v-6H4v-2H2zM8 12v3h3v-3zM13 12v3h3v-3z',
  item: 'M6 4h12v2h2v2h2v4h-2v2h-2v2h-2v2h-2v2h-4v-2H8v-2H6v-2H4v-2H2V8h2V6h2zM7 6v2H5v2h14V8h-2V6zM6 12v2h2v2h2v2h4v-2h2v-2h2v-2z',
};

function category(row) {
  const type = row.mode === 'sign' ? 'sign' : row.type;
  const label = document.createElement('span');
  label.className = 'hp-discovery-category';
  const ns = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(ns, 'svg');
  icon.setAttribute('class', 'ui-icon');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  if (sprites[type]) {
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '/icons/pixelarticons.svg#' + sprites[type]);
    icon.append(use);
  } else {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', paths[type]);
    icon.append(path);
  }
  label.append(icon, type === 'sign' ? 'Sign' : discoveryLabels[type]);
  return label;
}

const visibleHex = (campaign, key) => !campaign.fogOfWar || campaign.hexEdits?.cells[key]?.visited;
const indexes = new WeakMap();

// All entries on one journal page share an immutable campaign snapshot.
function observations(campaign) {
  if (indexes.has(campaign)) return indexes.get(campaign);
  const rows = visibleDiscoveries(campaign),
    entities = new Map();
  for (const row of rows.values()) {
    if (row.trail) {
      if (!entities.has(row.entityId)) entities.set(row.entityId, []);
      entities.get(row.entityId).push(row.id);
    }
  }
  const index = { rows, entities };
  indexes.set(campaign, index);
  return index;
}

// Resolve only saved, public observations. Future trail steps are never navigation targets.
function relatedRows(row, { rows, entities }) {
  const references = discoveryReferences(row);
  const ids = new Set([...references, ...(entities.get(row.entityId) ?? [])]);
  ids.delete(row.id);
  return [...ids].map((id) => rows.get(id));
}

function mention(label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hp-journal-mention';
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

function appendDescription(element, row, related, cells, onNavigate, targets) {
  const text = document.createElement('p');
  element.append(text);
  let sentence = row.sentence;
  const inline = new Set();
  // Generated trail sentences use axial keys. Convert them to campaign addresses.
  if (row.trail) {
    let start = 0;
    for (const match of sentence.matchAll(/\bhex (-?\d+,-?\d+)\b/g)) {
      const key = match[1];
      text.append(sentence.slice(start, match.index));
      const cell = cells.find((other) => other.key === key);
      if (cell && related.some((other) => other.key === key)) {
        text.append(mention(hexAddress(cell), () => onNavigate(key)));
        inline.add(key);
      } else text.append('another hex');
      start = match.index + match[0].length;
    }
    sentence = sentence.slice(start);
  }
  text.append(sentence);
  const links = document.createElement('div');
  links.className = 'hp-discovery-links cluster';
  for (const other of related) {
    if (inline.has(other.key)) continue;
    const label = other.mode === 'sign' ? 'Sign' : discoveryLabels[other.type];
    const cell = cells.find((candidate) => candidate.key === other.key);
    if (!cell) continue;
    const local = other.key === row.key;
    links.append(
      mention('↳ ' + (local ? label : label + ' · ' + hexAddress(cell)), () => {
        if (local) targets.get(other.id)?.focus();
        else onNavigate(other.key);
      }),
    );
  }
  if (links.childElementCount) element.append(links);
  return text.textContent;
}

export function renderDiscoveryList(host, state, key, onNavigate, { heading, previous } = {}) {
  const { campaign } = state;
  const hexes = campaign.exploration?.hexes;
  const rows = hexes?.[key]?.discoveries;
  if (!rows?.length || !visibleHex(campaign, key)) return;
  const cells = (state.visibleWorld ?? state.world).cells;
  const visible = observations(campaign);
  const list = previous?.list ?? document.createElement('ul');
  list.className = 'hp-discovery-list';
  // Local links in retained rows must resolve against the latest visible set.
  const targets = previous?.targets ?? new Map();
  targets.clear();
  const items = new Map();
  // Introduce each place before the people or items found there.
  const order = (row) => (row.type === 'location' ? 0 : row.type === 'item' ? 2 : 1);
  for (const row of rows.toSorted((a, b) => order(a) - order(b))) {
    const related = visible.rows.has(row.id) ? relatedRows(row, visible) : null;
    const prior = previous?.items.get(row.id);
    if (
      prior?.row === row &&
      previous.fog === campaign.fogOfWar &&
      (related === prior.related ||
        (related?.length === prior.related?.length &&
          related.every((other, index) => other === prior.related[index])))
    ) {
      items.set(row.id, prior);
      if (related) targets.set(row.id, prior.item);
      continue;
    }
    const item = document.createElement('li');
    items.set(row.id, { row, related, item });
    if (!related) {
      item.textContent = 'Linked discovery hidden by fog of war.';
      continue;
    }
    item.tabIndex = -1;
    targets.set(row.id, item);
    const label = category(row);
    const description = appendDescription(item, row, related, cells, onNavigate, targets);
    item.prepend(heading ? heading(label, row, description) : label);
  }
  reconcileRows(
    list,
    [...items.values()].map(({ item }) => item),
  );
  if (!list.parentNode) host.append(list);
  return { list, targets, items, fog: campaign.fogOfWar };
}
