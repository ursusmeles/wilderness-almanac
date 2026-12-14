import { timeIncrementLabels } from '../application/campaign-time.js';
import { explorationTextLimit } from '../application/exploration-records.js';
import { hexAddress } from '../generation/hex.js';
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

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '/icons/pixelarticons.svg#' + name);
  svg.append(use);
  return svg;
}

function button(label, run, className, symbol) {
  const control = node('button', className, label);
  if (symbol) control.replaceChildren(icon(symbol), node('span', '', label));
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

export function createHexNote(text, controls = []) {
  const entry = node('div', 'hp-hex-note');
  const label = node('span', 'hp-note-label');
  label.append(icon('pencil'), 'Note');
  const paragraph = node('p', '', text);
  entry.append(actions(label, controls), paragraph);
  return { entry, paragraph };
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

function noteDestination(form, text, { discovery, choices }) {
  // Only rendered rows are eligible. Raw trail data can contain hidden references.
  const quote = node('blockquote', 'hp-note-source');
  const category = (item) => item.querySelector('.hp-discovery-category');
  const description = (item) => item.querySelector(':scope > p').textContent;
  let destination;
  function show(item) {
    text.placeholder = item ? 'Write about this discovery…' : 'What do you want to remember here?';
    quote.hidden = !item;
    if (item) {
      quote.replaceChildren(node('p', '', description(item)));
      if (!destination) quote.prepend(category(item).cloneNode(true));
    }
  }
  if (choices?.size) {
    const label = node('label', 'hp-note-destination', 'Attach to');
    destination = node('select');
    destination.add(new Option('This hex', ''));
    const groups = Map.groupBy(choices.values(), (item) => category(item).textContent);
    for (const [id, item] of choices) {
      const name = category(item).textContent;
      const option = groups.get(name).length > 1 ? name + ' · ' + description(item) : name;
      destination.add(new Option(option, id, false, item === discovery));
    }
    destination.addEventListener('change', () => show(choices.get(destination.value)));
    label.append(destination);
    form.append(label);
  }
  show(discovery);
  if (destination || discovery) form.append(quote);
  return destination;
}

function noteEditor(form, text, submit, context) {
  const location = node('span', 'hp-note-location');
  location.append(icon('map-pin'), context.address);
  const header = node('header', 'cluster');
  header.append(form.querySelector('h2'), location);
  form.prepend(header);
  const destination = noteDestination(form, text, context);
  text.rows = 6;
  const count = node('span', 'hp-note-count');
  count.id = 'hp-note-count';
  text.setAttribute('aria-describedby', count.id);
  const shortcut = node('span', 'hp-note-shortcut');
  shortcut.append(
    node('kbd', '', /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'),
    ' + ',
    node('kbd', '', 'Enter'),
    ' to save',
  );
  const meta = node('div', 'hp-note-meta');
  meta.append(shortcut, count);
  form.append(text, meta);
  const update = () => {
    count.textContent = text.value.length + ' / ' + text.maxLength;
    submit.disabled = !text.value.trim();
  };
  update();
  text.addEventListener('input', update);
  text.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
    event.preventDefault();
    if (!submit.disabled) form.requestSubmit(submit);
  });
  return destination;
}

function openPrompt(command, initialText, run, onSaved, noteContext) {
  const [title, submitLabel, confirmation] = prompts[command.action];
  const dialog = node('dialog', 'hp-hex-dialog');
  dialog.setAttribute('aria-label', title);
  const form = node('form', 'stack');
  form.append(node('h2', '', title));
  const category = node('select');
  const text = node('textarea');
  const submit = node(
    'button',
    command.action.startsWith('remove') ? 'menu-danger' : 'primary-button',
    submitLabel,
  );
  submit.type = 'submit';
  let destination;
  if (confirmation) form.append(node('p', '', confirmation));
  else {
    if (command.action === 'add') {
      category.setAttribute('aria-label', 'Discovery type');
      for (const [type, label] of Object.entries(discoveryLabels))
        category.add(new Option(label, type));
      form.append(category);
    }
    text.setAttribute('aria-label', noteContext ? 'Note' : 'Description');
    text.required = true;
    text.maxLength = explorationTextLimit;
    text.rows = 5;
    text.value = initialText;
    if (noteContext) {
      dialog.classList.add('hp-note-dialog');
      destination = noteEditor(form, text, submit, noteContext);
    } else form.append(text);
  }
  const error = node('output', 'hp-journal-error');
  error.setAttribute('role', 'alert');
  const footer = node('footer', 'dialog-actions cluster');
  const cancel = button('Cancel', () => dialog.close());
  footer.append(cancel, submit);
  form.append(error, footer);
  dialog.append(form);
  // Native modals keep inheriting from their DOM parent in the top layer.
  const owner = noteContext ? document.getElementById('campaign-workspace') : document.body;
  owner.append(dialog);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = run({
      ...command,
      ...(!confirmation ? { text: text.value.trim() } : {}),
      ...(command.action === 'add' ? { type: category.value } : {}),
      ...(destination ? { discoveryId: destination.value || undefined } : {}),
    });
    if (result.ok) {
      dialog.close();
      onSaved?.();
    } else error.textContent = result.error || 'Unable to update this hex.';
  });
  openDialog(dialog, confirmation ? cancel : text, { removeOnClose: true });
  return dialog;
}

export function openDiscoveryNote(key, cell, choices, run) {
  return openPrompt({ action: 'note', key }, '', run, undefined, {
    address: hexAddress(cell),
    choices,
  });
}

export function createHexJournal(
  host,
  { onAction, onNavigate, onView, getTimeIncrement, isBusy, visible = () => true },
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
  const reexplore = actions(period, [button('Re-explore hex', prompt('reexplore'))]);
  const hint = node('p', 'hp-hex-hint');
  const empty = node('p', 'hp-hex-hint', 'No discoveries recorded.');
  const intro = node('div', 'hp-hex-intro');
  const title = node('h3');
  const message = node('p');
  intro.append(icon('map-pin'), title, message);
  const locked = node('div', 'hp-hex-intro hp-hex-locked');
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
          if (action === 'note') {
            const saved = displayed.hex.notes.at(-1);
            const entry = notes.get(saved.id)?.entry;
            origin.closest('details')?.removeAttribute('open');
            target = saved.discoveryId && entry ? entry.querySelector('summary') : addNote;
            // The sticky footer can be visible with the new note below the fold.
            target.focus({ preventScroll: true });
            (entry ?? target).scrollIntoView({ block: 'nearest' });
            return;
          }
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
        action === 'note' || action === 'editNote'
          ? {
              address: context.address,
              discovery: origin.closest('.hp-discovery-list > li'),
              choices: action === 'note' ? discoveries?.targets : undefined,
            }
          : undefined,
      );
    };
  }
  function heading(label, row, description) {
    const id = row.id;
    const controls = [button('Add note', prompt('note', { discoveryId: id }), '', 'pencil')];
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
      row = createHexNote(note.text, [
        button(
          'Edit',
          prompt('editNote', { id: note.id }, () => row.paragraph.textContent),
        ),
        button('Remove', prompt('removeNote', { id: note.id })),
      ]);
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
      reconcileRows(host, [locked]);
      return;
    }
    const cell = state.world.cells.find((cell) => cell.key === key);
    displayed.address = hexAddress(cell);
    const water = ['ocean', 'lake'].includes(cell.water);
    const here = key === campaign.partyToken.key;
    const pristine = !hex?.week && !hex?.notes.length && !hex?.discoveries.length;
    toolbar.classList.toggle('is-unexplored', pristine);
    const tools = [];
    if (hex?.week) {
      const label = 'Explored · ' + timeIncrementLabels(getTimeIncrement()).label + ' ' + hex.week;
      if (period.textContent !== label) period.textContent = label;
      tools.push(view);
      if (!fog && !water) tools.push(reexplore);
      else {
        hint.textContent = label;
        tools.push(hint);
      }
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
    reconcileRows(footer, fog ? [addNote] : [addNote, addDiscovery]);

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
