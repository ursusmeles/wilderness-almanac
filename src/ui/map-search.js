import { openDialog } from './dialog-focus.js';
import { searchableDiscoveries } from './discovery-list.js';
import { describeHex, shortCoordinates } from './map-link.js';

const normalize = (text) =>
  text
    .toLocaleLowerCase()
    .trim()
    .replace(/\s*([,/])\s*/g, '$1');

function destinations(state) {
  const { campaign, visibleLayout } = state;
  const byKey = new Map(
    visibleLayout.map((cell) => {
      const label = describeHex(cell);
      return [
        cell.key,
        {
          key: cell.key,
          label,
          address: shortCoordinates(cell),
          name: normalize(label),
          details: [],
        },
      ];
    }),
  );
  const visible = new Set();
  for (const { row, description, category } of searchableDiscoveries(state)) {
    visible.add(row.id);
    byKey.get(row.key)?.details.push(category + ' · ' + description);
  }
  for (const [key, hex] of Object.entries(campaign.exploration?.hexes ?? {})) {
    if (campaign.fogOfWar && !campaign.hexEdits?.cells[key]?.visited) continue;
    for (const note of hex.notes) {
      if (!note.discoveryId || visible.has(note.discoveryId))
        byKey.get(key)?.details.push('Note · ' + note.text);
    }
  }
  for (const entry of campaign.journal ?? []) {
    if (entry.kind !== 'note') continue;
    const keys = entry.mentions.filter((ref) => ref.type === 'hex').map((ref) => ref.key);
    if (campaign.fogOfWar && keys.some((key) => !campaign.hexEdits?.cells[key]?.visited)) continue;
    for (const key of new Set(keys)) byKey.get(key)?.details.push('Party Journal · ' + entry.text);
  }
  return byKey;
}

// Moves carry a journal order, while older and manually visited hexes only have a flag.
function lastVisits(campaign, byKey) {
  const edits = campaign.hexEdits?.cells ?? {};
  const visits = new Set();
  const add = (key) => {
    if (edits[key]?.visited && byKey.has(key)) visits.add(byKey.get(key));
  };
  add(campaign.partyToken.key);
  const journal = campaign.journal ?? [];
  for (let i = journal.length - 1; i >= 0 && visits.size < 6; i--) {
    if (journal[i].kind === 'move') add(journal[i].mentions.find((ref) => ref.type === 'hex')?.key);
  }
  for (const key of Object.keys(edits).reverse()) {
    if (visits.size === 6) break;
    add(key);
  }
  return visits;
}

export function createMapSearch({ element, listen, read, onParty, onHex, isMobile }) {
  const dialog = element('go-to-dialog');
  const input = element('go-to-query');
  const results = element('go-to-results');
  let places, recent, party;
  function row(label, key, detail) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.key = key;
    if (detail) {
      const excerpt = document.createElement('small');
      excerpt.textContent = detail;
      button.append(excerpt);
    }
    return button;
  }
  function render() {
    const query = normalize(input.value);
    const rows = [];
    if (!query) {
      rows.push(row('Party · ' + party, 'party'));
      if (recent.size) {
        const heading = document.createElement('h3');
        heading.textContent = 'Last visited';
        rows.push(heading);
        for (const place of recent) rows.push(row(place.label, place.key));
      }
    } else {
      const coords = /^(?:\d+\/)?-?\d+,-?\d+$/.test(query);
      for (const place of places.values()) {
        const match = coords
          ? place.address === query || place.address.endsWith('/' + query)
          : place.name.includes(query);
        const detail = match
          ? undefined
          : place.details.find((text) => normalize(text).includes(query));
        if (match || detail) rows.push(row(place.label, place.key, detail));
      }
    }
    results.replaceChildren(...rows);
    if (!rows.length) results.textContent = 'No matching hexes.';
    results.scrollTop = 0;
  }
  listen(element('go-to'), 'click', () => {
    const state = read();
    places = destinations(state);
    recent = lastVisits(state.campaign, places);
    party = state.campaign.partyToken.name ?? 'Adventurers';
    input.value = '';
    render();
    openDialog(dialog, isMobile() ? element('go-to-close') : input);
  });
  const close = () => dialog.close();
  listen(element('go-to-close'), 'click', close);
  listen(dialog, 'click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      close();
  });
  listen(dialog, 'close', () => {
    if (dialog.open) return;
    results.replaceChildren();
    places = recent = undefined;
    input.value = '';
  });
  listen(input, 'input', render);
  listen(input, 'keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && input.value.trim()) {
      event.preventDefault();
      results.querySelector('button')?.click();
    }
  });
  listen(results, 'click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    close();
    if (button.dataset.key === 'party') onParty();
    else onHex(button.dataset.key);
  });
  return { close };
}
