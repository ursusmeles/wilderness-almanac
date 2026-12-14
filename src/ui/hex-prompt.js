import { timeIncrementLabels } from '../application/campaign-time.js';
import { explorationTextLimit } from '../application/exploration-records.js';
import { mentionOptions } from '../application/party-journal.js';
import { openDialog } from './dialog-focus.js';
import { discoveryDraft, discoveryLabels, discoveryOptions } from './discovery-list.js';
import { copyText } from './map-link.js';
import { confirmCopy } from './copy-feedback.js';
import { createJournalEditor } from './journal-editor.js';

export function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function icon(name) {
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

export function button(label, run, className, symbol) {
  const control = node('button', className, label);
  if (symbol) control.replaceChildren(icon(symbol), ...(label ? [node('span', '', label)] : []));
  control.type = 'button';
  control.addEventListener('click', run);
  return control;
}

function action(label, symbol, run) {
  const control = button('', run, 'icon-button', symbol);
  control.setAttribute('aria-label', label);
  control.title = label;
  if (symbol !== 'copy') control.setAttribute('aria-haspopup', 'dialog');
  return control;
}

function actions(label, controls) {
  const heading = node('div', 'hp-hex-heading cluster');
  const buttons = node('div', 'hp-hex-actions');
  buttons.append(...controls);
  heading.append(label, buttons);
  return heading;
}

export function discoveryHeading(label, row, description, prompt, onError) {
  const { id } = row;
  const copy = action('Copy', 'copy', async () => {
    if (copy.hasAttribute('aria-busy')) return;
    copy.setAttribute('aria-busy', 'true');
    try {
      await copyText(description);
      confirmCopy(copy);
    } catch {
      if (copy.isConnected)
        onError('Could not copy this discovery. Select its text and copy it manually.');
    } finally {
      copy.removeAttribute('aria-busy');
    }
  });
  const controls = [
    action('Add note', 'plus', prompt('note', { discoveryId: id })),
    copy,
    action('Edit', 'pencil', prompt('edit', { id }, description)),
  ];
  if (!row.manual) controls.push(action('Regenerate', 'refresh', prompt('regenerate', { id })));
  controls.push(action('Remove', 'trash', prompt('remove', { id })));
  return actions(label, controls);
}

export function createHexNote(note, prompt) {
  const entry = node('div', 'hp-hex-note');
  const label = node('span', 'hp-note-label');
  label.append(icon('pencil'), 'Note');
  const paragraph = node('p', '', note.text);
  const controls = [
    action(
      'Edit',
      'pencil',
      prompt('editNote', { id: note.id }, () => paragraph.textContent),
    ),
    action('Remove', 'trash', prompt('removeNote', { id: note.id })),
  ];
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

function referenceOptions(marker, query, { state, increment, row }) {
  const { campaign, visibleLayout, visibleWorld, world } = state;
  let cells = visibleLayout ?? (visibleWorld ?? world).cells;
  if (marker === '$' && campaign.fogOfWar)
    cells = cells.filter((cell) => campaign.hexEdits?.cells[cell.key]?.visited);
  const options = mentionOptions(marker, query, campaign, { cells }, increment);
  if (marker === '$') return options.map((option) => ({ ...option, label: option.insert }));
  if (marker === '@') options.push(...discoveryOptions(query, state, row?.id));
  return options;
}

function manualEditor(form, text, submit, category, error, context) {
  const { state, increment, row, suggest, water, key } = context;
  const unit = timeIncrementLabels(increment);
  const period = row ? row.week : (state.campaign.partyToken.weeks ?? 1);
  const header = node('header', 'cluster');
  header.append(form.querySelector('h2'));
  if (period) header.append(node('span', 'hp-hex-period', unit.label + ' ' + period));
  form.prepend(header);
  if (!row) {
    const tools = node('div', 'hp-discovery-tools cluster');
    category.setAttribute('aria-label', 'Discovery type');
    for (const [type, label] of Object.entries(discoveryLabels))
      category.add(new Option(label, type));
    // Items can be generated on every searchable terrain.
    category.value = 'item';
    tools.append(category);
    if (!water) {
      const generate = button(
        'Generate',
        () => {
          const result = suggest({ key, type: category.value, text: text.value });
          if (!result.ok) return report(result.error);
          editor.reset(result.text);
          report();
          update();
          text.focus();
        },
        '',
        'refresh',
      );
      tools.append(generate);
    }
    form.append(tools);
  }
  const help = node('p', 'hp-reference-help', '@ party or discovery · $ hex · # ' + unit.unit);
  help.id = 'hp-reference-help';
  const suggestions = node('div', 'hp-journal-suggestions');
  suggestions.id = 'hp-discovery-suggestions';
  suggestions.setAttribute('role', 'listbox');
  suggestions.setAttribute('aria-label', 'References');
  suggestions.hidden = true;
  text.setAttribute('aria-controls', suggestions.id);
  text.setAttribute('aria-autocomplete', 'list');
  text.setAttribute('aria-describedby', help.id);
  text.placeholder = 'Describe the discovery…';
  form.append(text, help, suggestions);
  const report = (message = '') => {
    error.textContent = message;
  };
  const update = () => {
    submit.disabled = !text.value.trim();
  };
  const editor = createJournalEditor(text, suggestions, {
    showing: () => form.isConnected,
    getOptions: (marker, query) => referenceOptions(marker, query, context),
    tooLong: (value) => value.length > text.maxLength,
    error: report,
    onChange: update,
  });
  const draft = row ? discoveryDraft(row, state) : { text: text.value };
  editor.reset(draft.text, draft.mentions);
  update();
  return editor;
}

export function openPrompt(command, initialText, run, onSaved, context) {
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
  const error = node('output', 'hp-journal-error');
  error.setAttribute('role', 'alert');
  let destination, editor;
  if (confirmation) form.append(node('p', '', confirmation));
  else {
    const note = command.action === 'note' || command.action === 'editNote';
    text.setAttribute('aria-label', note ? 'Note' : 'Description');
    text.required = true;
    text.maxLength = explorationTextLimit;
    text.rows = 5;
    text.value = initialText;
    if (note) {
      dialog.classList.add('hp-note-dialog');
      destination = noteEditor(form, text, submit, context);
    } else if (command.action === 'add' || context?.row?.manual) {
      dialog.classList.add('hp-discovery-dialog');
      editor = manualEditor(form, text, submit, category, error, { ...context, key: command.key });
    } else form.append(text);
  }
  const footer = node('footer', 'dialog-actions cluster');
  const cancel = button('Cancel', () => dialog.close());
  footer.append(cancel, submit);
  form.append(error, footer);
  dialog.append(form);
  // Native modals keep inheriting from their DOM parent in the top layer.
  document.getElementById('campaign-workspace').append(dialog);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = run({
      ...command,
      ...(!confirmation ? { text: text.value } : {}),
      ...(command.action === 'add' ? { type: category.value } : {}),
      ...(editor ? { mentions: editor.mentions } : {}),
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
