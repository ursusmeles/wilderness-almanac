import { timeIncrementLabels } from '../application/campaign-time.js';
import { explorationTextLimit } from '../application/exploration-records.js';
import { openDialog } from './dialog-focus.js';
import { discoveryLabels, renderDiscoveryList } from './discovery-list.js';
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

function openPrompt(command, initialText, run) {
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
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = run({
      ...command,
      ...(!confirmation ? { text: text.value.trim() } : {}),
      ...(command.action === 'add' ? { type: category.value } : {}),
    });
    if (result.ok) dialog.close();
    else error.textContent = result.error || 'Unable to update this hex.';
  });
  openDialog(dialog, confirmation ? cancel : text);
}

export function createHexJournal(host, { onAction, onNavigate, getTimeIncrement, isBusy }) {
  let selected, campaignId;
  host.classList.add('hp-hex-journal');
  function update(state) {
    const { campaign, selected: key } = state;
    host.replaceChildren();
    if (state.partySelected || state.multiEdit || !key) return;
    if (key !== selected || campaign.id !== campaignId) host.scrollTop = 0;
    selected = key;
    campaignId = campaign.id;
    const fog = campaign.fogOfWar;
    if (fog && !campaign.hexEdits?.cells[key]?.visited) {
      host.append(node('p', 'hp-hex-hint', 'Visit this hex to open its Journal.'));
      return;
    }
    const cell = state.world.cells.find((cell) => cell.key === key);
    const hex = campaign.exploration?.hexes[key];
    const water = ['ocean', 'lake'].includes(cell.water);
    const run = (command) => {
      if (isBusy() || selected !== key || campaignId !== campaign.id)
        return { ok: false, error: 'Select this hex and try again.' };
      return onAction({ ...command, key });
    };
    const error = node('output', 'hp-journal-error');
    error.setAttribute('role', 'alert');
    const apply = (action) => {
      const result = run({ action });
      if (!result.ok) error.textContent = result.error;
    };
    const prompt =
      (action, data, text = '') =>
      () =>
        openPrompt({ action, ...data }, text, run);

    const toolbar = node('div', 'hp-hex-toolbar cluster');
    if (hex?.week) {
      const period = timeIncrementLabels(getTimeIncrement()).label;
      const label = node('span', 'hp-hex-period', 'Explored · ' + period + ' ' + hex.week);
      toolbar.append(
        actions(label, !fog && !water ? [button('Re-explore hex', prompt('reexplore'))] : []),
      );
    } else if (water)
      toolbar.append(node('p', 'hp-hex-hint', 'Explore open water from a nearby shore.'));
    else if (fog && key !== campaign.partyToken.key)
      toolbar.append(node('p', 'hp-hex-hint', 'Move the party here to explore.'));
    else toolbar.append(button('Explore hex', () => apply('explore'), 'primary-button'));
    if (state.canUndo && state.explorationUndoKey === key)
      toolbar.append(button('Undo ' + state.undoLabel, () => apply('undo')));
    host.append(toolbar, error);

    function heading(label, row, description) {
      const id = row.id;
      const controls = [button('Add note', prompt('note', { discoveryId: id }))];
      if (!fog) {
        controls.push(button('Edit', prompt('edit', { id }, description)));
        if (!row.manual) controls.push(button('Regenerate', prompt('regenerate', { id })));
        controls.push(button('Remove', prompt('remove', { id })));
      }
      return actions(label, controls);
    }

    function appendNotes(container, discoveryId) {
      for (const note of hex?.notes ?? []) {
        if (note.discoveryId !== discoveryId) continue;
        const entry = node('div', 'hp-hex-note');
        entry.append(
          actions(node('span', '', 'Note'), [
            button('Edit', prompt('editNote', { id: note.id }, note.text)),
            button('Remove', prompt('removeNote', { id: note.id })),
          ]),
          node('p', '', note.text),
        );
        container.append(entry);
      }
    }

    renderDiscoveryList(host, state, key, onNavigate, { heading, appendNotes });
    if (hex?.week && !hex.discoveries.length)
      host.append(node('p', 'hp-hex-hint', 'No discoveries recorded.'));
    appendNotes(host);
    const footer = node('div', 'hp-hex-footer cluster');
    if (!fog) footer.append(button('Add discovery', prompt('add')));
    footer.append(button('Add note', prompt('note')));
    host.append(footer);
  }

  return { update };
}
