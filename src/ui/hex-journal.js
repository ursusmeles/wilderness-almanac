import { timeIncrementLabels } from '../application/campaign-time.js';
import { hexAddress } from '../generation/hex.js';
import { node, icon, button, createHexNote, discoveryHeading, openPrompt } from './hex-prompt.js';
import { renderDiscoveryList } from './discovery-list.js';
import { reconcileRows } from './journal-rows.js';
import { revealUI, tintUI } from './motion.js';
import './hex-journal.css';

export function createHexJournal(
  host,
  {
    onAction,
    onNavigate,
    onMention,
    onSuggest,
    onView,
    getTimeIncrement,
    isBusy,
    visible = () => true,
  },
) {
  let displayed, pending, discoveries;
  const notes = new Map();
  host.classList.add('hp-hex-journal');
  const error = node('output', 'hp-journal-error');
  error.setAttribute('role', 'alert');
  const toolbar = node('div', 'hp-hex-toolbar cluster');
  const footer = node('div', 'hp-hex-footer cluster');
  const addDiscovery = button('Add discovery', prompt('add'), '', 'plus');
  const addNote = button('Add note', prompt('note'), '', 'pencil');
  const explore = button('Explore hex', () => apply('explore'), 'primary-button', 'compass');
  const view = button(
    'View discoveries',
    () => {
      if (!isBusy() && visible() && !pending && displayed?.hex?.week) onView(displayed.key);
    },
    'hp-view-discoveries',
    'compass',
  );
  view.setAttribute('aria-haspopup', 'dialog');
  const undo = button('Undo', () => apply('undo'));
  const period = node('span', 'hp-hex-period');
  const reexplore = button('Re-explore hex', prompt('reexplore'), '', 'refresh');
  reexplore.setAttribute('aria-haspopup', 'dialog');
  const hint = node('p', 'hp-hex-hint');
  const empty = node('p', 'hp-hex-hint', 'No discoveries recorded.');
  const intro = node('div', 'hp-hex-intro hp-journal-landscape');
  const title = node('h3');
  const message = node('p');
  intro.append(title, message);
  const unselected = node('div', 'hp-hex-intro hp-hex-empty');
  unselected.append(
    node('h3', '', 'No hex selected'),
    node('p', '', 'Select a hex to inspect it.'),
  );
  const locked = node('div', 'hp-hex-intro hp-hex-empty');
  locked.append(
    icon('lock'),
    node('h3', '', 'Journal locked'),
    node('p', '', 'Visit this hex to open its Journal.'),
  );

  function showChange({ action, id }, before, after) {
    if (!after || after === before) return;
    if (action === 'note' || action === 'editNote') {
      const note =
        action === 'note' ? after.notes.at(-1) : after.notes.find((row) => row.id === id);
      const entry = notes.get(note?.id)?.entry;
      if (entry && note.text !== before?.notes.find((row) => row.id === note.id)?.text)
        tintUI(entry);
    } else if (action === 'add' || action === 'edit') {
      const discovery =
        action === 'add'
          ? after.discoveries.at(-1)
          : after.discoveries.find((row) => row.id === id);
      const entry = discoveries?.targets.get(discovery?.id);
      if (
        entry &&
        discovery.sentence !== before?.discoveries.find((row) => row.id === discovery.id)?.sentence
      )
        tintUI(entry);
    } else if (['explore', 'reexplore', 'regenerate'].includes(action)) {
      for (const [discoveryId, entry] of discoveries?.targets ?? [])
        if (!before?.discoveries.some((row) => row.id === discoveryId)) revealUI(entry);
    }
  }
  function run(command, { key, campaignId, hex }) {
    if (isBusy() || !visible() || displayed.key !== key || displayed.campaignId !== campaignId)
      return { ok: false, error: 'Select this hex and try again.' };
    const result = onAction({ ...command, key });
    if (result.ok) showChange(command, hex, displayed.hex);
    return result;
  }
  function apply(action) {
    const origin = document.activeElement;
    const result = run({ action }, displayed);
    if (!result.ok) error.textContent = result.error;
    else if (!origin?.isConnected)
      (view.isConnected ? view : explore.isConnected ? explore : addNote).focus();
  }
  function prompt(action, data, text = '') {
    return (event) => {
      const context = displayed;
      const origin = event.currentTarget;
      const item = origin.closest('.hp-discovery-list > li');
      const index = [...host.querySelectorAll('.hp-hex-actions button')].indexOf(origin);
      const note = action === 'note' || action === 'editNote';
      openPrompt(
        { action, ...data, key: context.key },
        typeof text === 'function' ? text() : text,
        (command) => run(command, context),
        () => {
          if (action === 'note') {
            const saved = displayed.hex.notes.at(-1);
            const entry = notes.get(saved.id)?.entry;
            const target = saved.discoveryId && entry ? entry.querySelector('button') : addNote;
            target.focus({ preventScroll: true });
            (entry ?? target).scrollIntoView({ block: 'nearest' });
            return;
          }
          if (origin.isConnected) return;
          const actions = host.querySelectorAll('.hp-hex-actions button');
          const target = actions[Math.min(index, actions.length - 1)] ?? addNote;
          target.focus();
          target.scrollIntoView({ block: 'nearest' });
        },
        note
          ? {
              address: context.address,
              discovery: item,
              choices: action === 'note' ? discoveries?.targets : undefined,
            }
          : {
              state: context.state,
              increment: getTimeIncrement(),
              row: discoveries?.items.get(data?.id)?.row,
              water: context.water,
              suggest: onSuggest,
            },
      );
    };
  }
  function heading(label, row, description) {
    return discoveryHeading(label, row, description, prompt, (message) => {
      error.textContent = message;
    });
  }
  function noteRow(note) {
    let row = notes.get(note.id);
    if (!row) {
      row = createHexNote(note, prompt);
      row.entry.classList.add('hp-journal-row');
      row.entry.tabIndex = -1;
      notes.set(note.id, row);
    }
    if (row.paragraph.textContent !== note.text) row.paragraph.textContent = note.text;
    return row.entry;
  }

  function reveal() {
    if (!pending || !visible() || pending.partySelected || pending.multiEdit) return;
    const state = pending;
    pending = undefined;
    const { campaign, selected: key } = state;
    if (!key) {
      displayed = discoveries = undefined;
      notes.clear();
      reconcileRows(host, [unselected]);
      return;
    }
    if (key !== displayed?.key || campaign.id !== displayed?.campaignId) {
      host.scrollTop = 0;
      notes.clear();
      discoveries = undefined;
    }
    error.textContent = '';
    const fog = campaign.fogOfWar;
    const hex = campaign.exploration?.hexes[key];
    displayed = { key, campaignId: campaign.id, hex, state };
    if (fog && !campaign.hexEdits?.cells[key]?.visited) {
      reconcileRows(host, [locked]);
      return;
    }
    const cell = state.world.cells.find((cell) => cell.key === key);
    displayed.address = hexAddress(cell);
    const water = ['ocean', 'lake'].includes(cell.water);
    displayed.water = water;
    const here = key === campaign.partyToken.key;
    const pristine = !hex?.week && !hex?.notes.length && !hex?.discoveries.length;
    toolbar.classList.toggle('is-unexplored', pristine);
    const tools = [];
    if (hex?.week) {
      const label = 'Explored · ' + timeIncrementLabels(getTimeIncrement()).label + ' ' + hex.week;
      if (period.textContent !== label) period.textContent = label;
      tools.push(period, view);
      if (!water) tools.push(reexplore);
    } else {
      const restriction = water
        ? 'Explore open water from a nearby shore.'
        : fog && !here
          ? 'Move the party here to explore.'
          : '';
      if (pristine) {
        title.textContent = water ? 'Open water' : 'Unexplored hex';
        message.textContent =
          restriction ||
          (here
            ? 'Your discoveries will also appear in the Party Journal.'
            : 'Prepare discoveries here without moving the party.');
        tools.push(intro);
      } else if (restriction) {
        hint.textContent = restriction;
        tools.push(hint);
      }
      if (!restriction) tools.push(explore);
    }
    if (state.canUndo && state.explorationUndoKey === key) {
      undo.textContent = 'Undo ' + state.undoLabel;
      tools.push(undo);
    }
    reconcileRows(toolbar, tools);
    reconcileRows(footer, [addNote, addDiscovery]);

    discoveries = renderDiscoveryList(host, state, key, onNavigate, {
      heading,
      onMention,
      previous: discoveries,
    });
    const children = [toolbar, error];
    if (discoveries) children.push(discoveries.list);
    if (hex?.week && !hex.discoveries.length) children.push(empty);
    const grouped = Map.groupBy(hex?.notes ?? [], (note) => note.discoveryId);
    for (const [id, item] of discoveries?.targets ?? []) {
      const content = [...item.children].filter((child) => !child.matches('.hp-hex-note'));
      reconcileRows(item, [...content, ...(grouped.get(id) ?? []).map(noteRow)]);
    }
    children.push(...(grouped.get(undefined) ?? []).map(noteRow), footer);
    reconcileRows(host, children);
    for (const [id, { entry }] of notes) if (!host.contains(entry)) notes.delete(id);
  }

  return {
    update(next) {
      pending = next;
      reveal();
    },
    reveal,
    focusDiscovery(id) {
      const target = discoveries?.targets.get(id);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    },
  };
}
