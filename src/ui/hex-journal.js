import { timeIncrementLabels } from '../application/campaign-time.js';
import { explorationTextLimit } from '../application/exploration-records.js';
import { openDialog } from './dialog-focus.js';
import { discoveryLabels, renderDiscoveryList } from './discovery-list.js';
import { reconcileRows } from './journal-rows.js';
import { revealUI, tintUI } from './motion.js';
import './hex-journal.css';

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function button(label, run, className) {
  const control = node('button', className, label);
  control.type = 'button';
  control.addEventListener('click', run);
  return control;
}

function actions(label, controls) {
  if (!controls.length) return label;
  const details = node('details', 'hp-hex-actions');
  details.name = 'hex-journal-actions';
  const summary = node('summary');
  const more = node('span', 'hp-hex-more', '•••');
  more.setAttribute('aria-hidden', 'true');
  summary.append(label, node('span', 'sr-only', ' actions'), more);
  const buttons = node('div', 'cluster');
  buttons.append(...controls);
  details.append(summary, buttons);
  return details;
}

const prompts = {
  add: ['Add discovery', 'Add discovery'],
  edit: ['Edit discovery', 'Save'],
  note: ['Add note', 'Add note'],
  editNote: ['Edit note', 'Save'],
  remove: ['Remove discovery?', 'Remove', 'Its notes will stay in the hex Journal.'],
  removeNote: ['Remove note?', 'Remove', 'This note will be removed from the hex Journal.'],
  regenerate: [
    'Regenerate discovery?',
    'Regenerate',
    'Replace this discovery and its description. Its notes will stay attached.',
  ],
  reexplore: [
    'Re-explore hex?',
    'Re-explore',
    'Replace the generated discoveries in both Journals, including any edits. Keep manual discoveries and notes.',
  ],
};

function openPrompt(command, initialText, run, onSaved) {
  const [title, submitLabel, confirmation] = prompts[command.action];
  const dialog = node('dialog', 'hp-hex-dialog');
  dialog.setAttribute('aria-label', title);
  const form = node('form', 'stack');
  form.append(node('h2', '', title));
  const category = node('select');
  const text = node('textarea');
  if (confirmation) form.append(node('p', '', confirmation));
  else {
    if (command.action === 'add') {
      category.setAttribute('aria-label', 'Discovery type');
      for (const [type, label] of Object.entries(discoveryLabels))
        category.add(new Option(label, type));
      form.append(category);
    }
    text.setAttribute(
      'aria-label',
      ['note', 'editNote'].includes(command.action) ? 'Note' : 'Description',
    );
    text.required = true;
    text.maxLength = explorationTextLimit;
    text.rows = 5;
    text.value = initialText;
    form.append(text);
  }
  const error = node('output', 'hp-journal-error');
  error.setAttribute('role', 'alert');
  const footer = node('footer', 'dialog-actions cluster');
  const cancel = button('Cancel', () => dialog.close());
  const submit = node(
    'button',
    command.action.startsWith('remove') ? 'menu-danger' : 'primary-button',
    submitLabel,
  );
  submit.type = 'submit';
  footer.append(cancel, submit);
  form.append(error, footer);
  dialog.append(form);
  document.body.append(dialog);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = run({
      ...command,
      ...(!confirmation ? { text: text.value.trim() } : {}),
      ...(command.action === 'add' ? { type: category.value } : {}),
    });
    if (result.ok) {
      dialog.close();
      onSaved();
    } else error.textContent = result.error || 'Unable to update this hex.';
  });
  openDialog(dialog, confirmation ? cancel : text, { removeOnClose: true });
}

export function createHexJournal(
  host,
  { onAction, onNavigate, getTimeIncrement, isBusy, visible = () => true },
) {
  let displayed, pending, discoveries;
  const notes = new Map();
  host.classList.add('hp-hex-journal');
  const error = node('output', 'hp-journal-error');
  error.setAttribute('role', 'alert');
  const toolbar = node('div', 'hp-hex-toolbar cluster');
  const footer = node('div', 'hp-hex-footer cluster');
  const addDiscovery = button('Add discovery', prompt('add'));
  const addNote = button('Add note', prompt('note'));
  const explore = button('Explore hex', () => apply('explore'), 'primary-button');
  const undo = button('Undo', () => apply('undo'));
  const period = node('span', 'hp-hex-period');
  const reexplore = actions(period, [button('Re-explore hex', prompt('reexplore'))]);
  const hint = node('p', 'hp-hex-hint');
  const empty = node('p', 'hp-hex-hint', 'No discoveries recorded.');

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
      (host.querySelector('summary') ?? (explore.isConnected ? explore : addNote)).focus();
  }
  function prompt(action, data, text = '') {
    return (event) => {
      const context = displayed;
      const origin = event.currentTarget;
      const row = origin.closest('details')?.querySelector('summary');
      const index = [...host.querySelectorAll('summary')].indexOf(row);
      openPrompt(
        { action, ...data },
        typeof text === 'function' ? text() : text,
        (command) => run(command, context),
        () => {
          // A removed or regenerated row cannot receive native dialog focus.
          // Keep the reader at the same position, falling back to the last row.
          const summaries = host.querySelectorAll('summary');
          let target = origin;
          if (!origin.isConnected) {
            const summary = summaries[Math.min(index, summaries.length - 1)];
            target = summary ?? addNote;
            // Editing a description can replace its links and heading.
            // Return to the same action on the surviving discovery.
            if (action === 'edit') {
              const details = discoveries?.targets.get(data.id)?.querySelector('details');
              if (details) {
                details.open = true;
                const slot = [...origin.parentElement.children].indexOf(origin);
                target = details.querySelectorAll('button')[slot] ?? target;
              }
            }
          }
          target.focus();
          target.scrollIntoView({ block: 'nearest' });
        },
      );
    };
  }
  function heading(label, row, description) {
    const id = row.id;
    const controls = [button('Add note', prompt('note', { discoveryId: id }))];
    if (!displayed.fog) {
      controls.push(button('Edit', prompt('edit', { id }, description)));
      if (!row.manual) controls.push(button('Regenerate', prompt('regenerate', { id })));
      controls.push(button('Remove', prompt('remove', { id })));
    }
    return actions(label, controls);
  }
  function noteRow(note) {
    let row = notes.get(note.id);
    if (!row) {
      const entry = node('div', 'hp-hex-note');
      const paragraph = node('p');
      entry.append(
        actions(node('span', '', 'Note'), [
          button(
            'Edit',
            prompt('editNote', { id: note.id }, () => paragraph.textContent),
          ),
          button('Remove', prompt('removeNote', { id: note.id })),
        ]),
        paragraph,
      );
      row = { entry, paragraph };
      notes.set(note.id, row);
    }
    if (row.paragraph.textContent !== note.text) row.paragraph.textContent = note.text;
    return row.entry;
  }

  function reveal() {
    if (!pending || !visible() || pending.partySelected || pending.multiEdit || !pending.selected)
      return;
    const state = pending;
    pending = undefined;
    const { campaign, selected: key } = state;
    if (key !== displayed?.key || campaign.id !== displayed?.campaignId) {
      host.scrollTop = 0;
      notes.clear();
      discoveries = undefined;
      reexplore.open = false;
    }
    error.textContent = '';
    const fog = campaign.fogOfWar;
    const hex = campaign.exploration?.hexes[key];
    displayed = { key, campaignId: campaign.id, fog, hex };
    if (fog && !campaign.hexEdits?.cells[key]?.visited) {
      hint.textContent = 'Visit this hex to open its Journal.';
      reconcileRows(host, [hint]);
      return;
    }
    const cell = state.world.cells.find((cell) => cell.key === key);
    const water = ['ocean', 'lake'].includes(cell.water);
    const tools = [];
    if (hex?.week) {
      const label = 'Explored · ' + timeIncrementLabels(getTimeIncrement()).label + ' ' + hex.week;
      if (period.textContent !== label) period.textContent = label;
      if (!fog && !water) tools.push(reexplore);
      else {
        hint.textContent = label;
        tools.push(hint);
      }
    } else if (water || (fog && key !== campaign.partyToken.key)) {
      hint.textContent = water
        ? 'Explore open water from a nearby shore.'
        : 'Move the party here to explore.';
      tools.push(hint);
    } else tools.push(explore);
    if (state.canUndo && state.explorationUndoKey === key) {
      undo.textContent = 'Undo ' + state.undoLabel;
      tools.push(undo);
    }
    reconcileRows(toolbar, tools);
    reconcileRows(footer, fog ? [addNote] : [addDiscovery, addNote]);

    discoveries = renderDiscoveryList(host, state, key, onNavigate, {
      heading,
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
  };
}
