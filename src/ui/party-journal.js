import { cloneTemplate } from './templates.js';
import {
  characterCount,
  JOURNAL_LIMIT,
  journalHelp,
  JOURNAL_COMMANDS,
  mentionOptions,
  hexName,
  isAutomatedJournalEntry,
} from '../application/party-journal.js';
import { campaignWeek } from '../application/party-token.js';
import { periodEvent, timeIncrementLabels } from '../application/campaign-time.js';
import { copyText } from './map-link.js';
import { confirmCopy } from './copy-feedback.js';
import { renderDiscoveryList } from './discovery-list.js';
import { discoveryHeading } from './hex-prompt.js';
import { journalWindow, reconcileRows } from './journal-rows.js';
import { createJournalEditor } from './journal-editor.js';
import { capitalizePrompt, journalArtwork, oracleSpan } from './journal-artwork.js';
import { revealUI, tintUI } from './motion.js';

// Span offsets refer to saved plain text. Kbd nodes are derived, never stored HTML.
function diceSpans(entry) {
  const spans = [];
  if (entry.kind === 'oracle') {
    const span = oracleSpan(entry);
    if (span) spans.push(span);
  }
  if (entry.kind === 'roll') {
    let offset = 0;
    for (const line of entry.text.split('\n')) {
      const match = line.match(/^([^:]+): (.+) = -?\d+$/);
      if (match) {
        const terms = match[1].match(/[+-]?(?:\d*d\d+|\d+)/gi) ?? [];
        const dice = terms.flatMap((term) =>
          /d/i.test(term)
            ? Array.from(
                { length: Math.min(100, Number(term.replace(/^[+-]/, '').split(/d/i)[0]) || 1) },
                () => true,
              )
            : [false],
        );
        const base = offset + match[1].length + 2;
        [...match[2].matchAll(/\d+/g)].forEach((number, index) => {
          if (dice[index])
            spans.push({
              type: 'die',
              start: base + number.index,
              end: base + number.index + number[0].length,
            });
        });
      }
      offset += line.length + 1;
    }
  }
  return spans;
}

function appendJournalArtwork(node, { src, className, width, height }) {
  const frame = document.createElement('span');
  frame.className = `hp-journal-artwork ${className}`;
  const image = document.createElement('img');
  image.src = src;
  frame.style.setProperty('--journal-artwork-image', `url("${src}")`);
  image.alt = '';
  image.width = width;
  image.height = height;
  image.loading = 'lazy';
  image.addEventListener('error', () => frame.remove(), { once: true });
  frame.append(image);
  node.prepend(frame);
}

export function createPartyJournal(
  host,
  {
    onSubmit,
    onNextWeek,
    onMention,
    onDiscoveryPrompt,
    onEntryAction,
    onEdit,
    isBusy,
    getTimeIncrement = () => 'week',
    visible = () => true,
  },
) {
  host.replaceChildren(cloneTemplate('party-journal-template'));
  const el = (name) => host.querySelector(`#hp-journal-${name}`);
  const section = host.querySelector('.hp-journal'),
    input = el('input'),
    suggestions = el('suggestions'),
    log = el('log'),
    entriesHost = el('entries'),
    header = host.querySelector('.hp-journal-pagination');
  const listeners = new AbortController();
  const listen = (target, type, callback) =>
    target.addEventListener(type, callback, { signal: listeners.signal });
  const empty = document.createElement('p');
  const emptyMessage = document.createElement('span');
  const write = document.createElement('button');
  empty.className = 'hp-journal-empty cluster';
  write.type = 'button';
  write.textContent = 'Write a note';
  listen(write, 'click', () => input.focus());
  empty.append(emptyMessage, write);
  const drafts = new Map();
  const expandedArtwork = new Set();
  let state,
    campaignId,
    journal,
    displayedIncrement,
    currentWeek,
    viewedWeek = 1,
    range,
    helpWeek;
  const shownDiscoveries = new Set();
  let rows = new Map(),
    entries = [],
    pinned = true,
    refreshDiscoveries = false,
    refreshMentions = false;
  let editingId = null,
    beforeEdit = null,
    inactiveEntryId,
    inactivePointer;
  const showing = () => state && state.partySelected !== false && visible();
  const future = () => viewedWeek > currentWeek;
  const time = () => timeIncrementLabels(getTimeIncrement());
  const helpText = () => journalHelp(getTimeIncrement());
  const draftKey = () => JSON.stringify([campaignId, viewedWeek]);
  const visibleCells = () =>
    state?.visibleLayout ?? state?.visibleWorld?.cells ?? state?.world.cells ?? [];
  const cellFor = (key) => visibleCells().find((cell) => cell.key === key);

  function error(text = '') {
    el('error').textContent = text;
    el('error').hidden = !text;
    input.setAttribute('aria-invalid', String(Boolean(text)));
  }
  function count() {
    const length = characterCount(input.value),
      disabled = future();
    el('count').textContent = `${length} / ${JOURNAL_LIMIT}`;
    input.disabled = disabled;
    input.placeholder = disabled
      ? `Start this ${time().unit} to write in the journal`
      : 'Write a note or type / for commands';
    el('add').disabled = disabled || length > JOURNAL_LIMIT || !input.value.trim();
    el('add').textContent = editingId === null ? 'Add to Journal' : 'Save changes';
    el('cancel-edit').hidden = editingId === null;
    for (const button of host.querySelectorAll('[data-journal-command]'))
      button.disabled =
        disabled ||
        editingId !== null ||
        (button.dataset.journalCommand === '/explore' && viewedWeek !== currentWeek);
    input.setCustomValidity(length > JOURNAL_LIMIT ? 'Use up to 300 characters.' : '');
  }
  const editor = createJournalEditor(input, suggestions, {
    signal: listeners.signal,
    showing: () => showing() && !future(),
    commands: (prefix) =>
      editingId === null
        ? JOURNAL_COMMANDS.filter(
            (option) =>
              option.label.startsWith(prefix) &&
              (option.label !== '/explore' || viewedWeek === currentWeek),
          ).map((option) => ({ ...option, type: 'command' }))
        : [],
    getOptions: (marker, query) =>
      mentionOptions(
        marker,
        query,
        state.campaign,
        { ...state.world, cells: visibleCells() },
        getTimeIncrement(),
      ),
    tooLong: (value) => characterCount(value) > JOURNAL_LIMIT,
    error,
    onChange: count,
  });
  function saveDraft() {
    if (campaignId)
      drafts.set(draftKey(), {
        text: input.value,
        mentions: editor.mentions,
        editingId,
        beforeEdit,
      });
  }
  function restoreDraft() {
    const draft = drafts.get(draftKey());
    editor.reset(draft?.text, draft?.mentions);
    editingId = draft?.editingId ?? null;
    beforeEdit = draft?.beforeEdit ?? null;
    error();
    count();
  }
  listen(input, 'keydown', (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === 'Escape' && editingId !== null) {
      event.preventDefault();
      cancelEdit();
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit(input.value, editor.mentions, true);
    }
  });

  function mentionLabel(entry, ref) {
    const original = entry.text.slice(ref.start, ref.end);
    if (ref.type === 'week') return `${time().label} ${ref.key}`;
    if (ref.type === 'hex') {
      if (entry.kind === 'explore') {
        const cell = cellFor(ref.key);
        return cell ? hexName(cell) : 'another hex';
      }
      // Normalize the original address-first format; newer labels remain historical snapshots.
      if (/^\$?Region #/.test(original)) {
        const cell = cellFor(ref.key);
        if (cell) return hexName(cell);
        return original.replace(/^\$/, '').split(' · ').at(-1);
      }
      return original.replace(/^\$/, '').split(' · Region #')[0];
    }
    return original;
  }
  function appendText(node, entry) {
    entry = periodEvent(entry, getTimeIncrement());
    let end = 0;
    const textEnd =
      entry.kind === 'move'
        ? (entry.mentions?.find((ref) => ref.type === 'hex')?.end ?? entry.text.length)
        : entry.text.length;
    const tokens = [...(entry.mentions ?? []), ...diceSpans(entry)].sort(
      (a, b) => a.start - b.start,
    );
    for (const ref of tokens) {
      if (ref.start < end) continue;
      node.append(document.createTextNode(entry.text.slice(end, ref.start)));
      if (ref.type === 'die') {
        const die = document.createElement('kbd');
        die.textContent = ref.label ?? entry.text.slice(ref.start, ref.end);
        node.append(die);
        if (ref.suffix) node.append(document.createTextNode(` ${ref.suffix}`));
      } else {
        const mention = document.createElement('button');
        mention.type = 'button';
        mention.className = 'hp-journal-mention';
        mention.textContent = mentionLabel(entry, ref);
        mention.dataset.mentionType = ref.type;
        mention.dataset.key = ref.key;
        node.append(mention);
      }
      end = ref.end;
      if (end >= textEnd) break;
    }
    node.append(document.createTextNode(entry.text.slice(end, textEnd).trimEnd()));
    if (!/[.!?…]$/.test(node.textContent.trimEnd())) node.append(document.createTextNode('.'));
  }
  function appendHelp(node) {
    for (const text of helpText().split('\n\n')) {
      const paragraph = document.createElement('p');
      let end = 0;
      for (const match of text.matchAll(/[@#$][a-z]+|\/(?:[a-z]+|\d[\w+-]*)/gi)) {
        paragraph.append(document.createTextNode(text.slice(end, match.index)));
        const token = document.createElement('span');
        token.className = 'hp-journal-help-symbol';
        token.textContent = match[0];
        paragraph.append(token);
        end = match.index + match[0].length;
      }
      paragraph.append(document.createTextNode(text.slice(end)));
      node.append(paragraph);
    }
  }
  function artworkDisclosure(node) {
    if (!node.querySelector('.hp-journal-artwork')) return;
    const disclosure = document.createElement('details'),
      summary = document.createElement('summary');
    disclosure.className = 'hp-journal-disclosure';
    summary.className = 'hp-journal-entry-summary';
    // Summary content stays phrasing content, including the existing action buttons.
    for (const child of [...node.children]) {
      if (child.tagName !== 'DIV') continue;
      const inline = document.createElement('span');
      for (const { name, value } of child.attributes) inline.setAttribute(name, value);
      inline.append(...child.childNodes);
      child.replaceWith(inline);
    }
    summary.append(...node.children);
    disclosure.append(summary);
    node.replaceChildren(disclosure);
  }
  function entryNode(entry, help = false, prior) {
    const node = cloneTemplate('party-journal-entry-template').firstElementChild;
    node.classList.add(`hp-journal-${entry.kind}`);
    node.dataset.entryId = help ? 'help' : String(entry.id);
    if (node.dataset.entryId === inactiveEntryId) node.classList.add('is-action-complete');
    const text = node.querySelector('.hp-journal-entry-text');
    if (help) appendHelp(text);
    else if (entry.kind === 'explore') {
      const heading = document.createElement('span');
      text.append(heading);
      if (state.campaign.fogOfWar && !state.campaign.hexEdits?.cells[entry.key]?.visited) {
        heading.textContent = 'Discoveries hidden by fog of war.';
      } else {
        appendText(heading, entry);
        // A note save refreshes exploration rows while the dialog holds its invoker.
        const view =
          prior?.querySelector('.hp-toggle-discoveries') ?? document.createElement('button');
        view.type = 'button';
        view.className = 'hp-toggle-discoveries';
        view.dataset.entryAction = 'toggle-discoveries';
        const expanded = shownDiscoveries.has(entry.id);
        view.setAttribute('aria-expanded', String(expanded));
        view.textContent = expanded ? 'Hide discoveries' : 'Show discoveries';
        const prompt = (action, data, text) => (event) => {
          if (!showing() || isBusy()) return;
          onDiscoveryPrompt(
            entry.key,
            { action, ...data },
            {
              text,
              discovery: event.currentTarget.closest('li'),
              choices: discoveries?.targets,
              onSaved: () => view.focus({ preventScroll: true }),
            },
          );
        };
        const add = document.createElement('button');
        add.type = 'button';
        add.setAttribute('aria-haspopup', 'dialog');
        add.textContent = 'Add discovery';
        add.addEventListener('click', prompt('add'));
        const tools = document.createElement('div');
        tools.className = 'hp-discovery-tools cluster';
        tools.append(view, add);
        text.append(tools);
        const discoveries = renderDiscoveryList(
          text,
          state,
          entry.key,
          (key) => onMention('hex', key, true),
          {
            onMention,
            heading: (label, row, description) =>
              discoveryHeading(label, row, description, prompt, error),
          },
        );
        view.hidden = !discoveries;
        if (discoveries) {
          discoveries.list.id = 'hp-party-discoveries-' + entry.id;
          discoveries.list.hidden = !expanded;
          view.setAttribute('aria-controls', discoveries.list.id);
        }
        if (state.canUndo && state.explorationUndoKey === entry.key) {
          const undo = node.querySelector('[data-entry-action="undo"]');
          undo.hidden = false;
          undo.title = `Undo ${state.undoLabel}`;
          undo.setAttribute('aria-label', undo.title);
        }
      }
    } else {
      const artwork = journalArtwork(entry);
      if (artwork) appendJournalArtwork(node, artwork);
      if (artwork?.prompts) text.append(`Abstract: ${artwork.title}.`);
      else appendText(text, entry);
      if (artwork?.meanings) {
        const meanings = document.createElement('span');
        meanings.className = 'hp-journal-meanings';
        meanings.textContent = `${artwork.meanings.join(', ')}.`;
        text.append('\n', meanings);
        if (artwork.prompts) text.append(`\n${capitalizePrompt(artwork.prompts.join(', '))}.`);
      }
    }
    node.querySelector('[data-entry-action="regenerate"]').hidden = ![
      'oracle',
      'abstract',
      'roll',
    ].includes(entry.kind);
    if (entry.kind === 'note') {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'hp-note-more icon-button';
      more.textContent = '•••';
      more.setAttribute('aria-label', 'Note actions');
      more.setAttribute('aria-expanded', 'false');
      text.after(more);
    }
    node.querySelector('[data-entry-action="edit"]').hidden = entry.kind !== 'note';
    node.querySelector('[data-entry-action="delete"]').hidden = isAutomatedJournalEntry(entry);
    artworkDisclosure(node);
    return node;
  }
  function atEnd() {
    return (
      range?.end === entries.length && log.scrollHeight - log.clientHeight - log.scrollTop <= 2
    );
  }
  function readingPosition() {
    const top = header.getBoundingClientRect().bottom;
    const children = entriesHost.children;
    let low = 0,
      high = children.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (children[mid].getBoundingClientRect().bottom <= top) low = mid + 1;
      else high = mid;
    }
    const row = children[low];
    if (row)
      return {
        id: Number(row.dataset.entryId),
        index: low,
        offset: row.getBoundingClientRect().top - top,
      };
  }
  function paint(page, revealId) {
    if (!showing()) return;
    const bottom = page === 'reset' || (!page && atEnd());
    const anchor = bottom ? undefined : readingPosition();
    const next = future();
    const { unit, label, plural } = time();
    el('week').textContent = `${label} ${viewedWeek}`;
    header.setAttribute('aria-label', `Journal ${plural}`);
    el('start').textContent = `Start new ${unit}`;
    for (const button of host.querySelectorAll('[data-week-page]')) {
      const direction = button.dataset.weekPage;
      button.setAttribute(
        'aria-label',
        `${direction[0].toUpperCase() + direction.slice(1)} ${unit}`,
      );
      const backwards = ['first', 'previous'].includes(button.dataset.weekPage);
      button.disabled = backwards ? viewedWeek === 1 : viewedWeek >= currentWeek + 1;
    }

    if (page !== 'older' && page !== 'newer')
      entries = (journal ?? []).filter((entry) => entry.week === viewedWeek);
    range = journalWindow(entries, range, { page: bottom ? 'reset' : page, anchor, revealId });
    el('older').hidden = next || !range.start;
    el('newer').hidden = next || range.end === entries.length;
    el('new-week').hidden = !next;
    entriesHost.hidden = next;
    const previous = rows;
    rows = new Map();
    const nodes = [];
    for (const entry of entries.slice(range.start, range.end)) {
      const prior = previous.get(entry.id);
      const reusable =
        prior?.entry === entry &&
        !(refreshDiscoveries && entry.kind === 'explore') &&
        !(refreshMentions && entry.mentions?.some((ref) => ref.type === 'hex'));
      const node = reusable ? prior.node : entryNode(entry, false, prior?.node);
      const disclosure = reusable ? prior.disclosure : node.querySelector('.hp-journal-disclosure');
      if (disclosure) disclosure.open = expandedArtwork.has(entry.id);
      rows.set(entry.id, { entry, node, disclosure });
      nodes.push(node);
    }
    refreshDiscoveries = refreshMentions = false;
    if (!next && !entries.length) {
      emptyMessage.textContent = `No entries for this ${unit}.`;
      nodes.push(empty);
    }
    if (!next && helpWeek === viewedWeek)
      nodes.push(entryNode({ kind: 'help', text: helpText(), mentions: [] }, true));
    reconcileRows(entriesHost, nodes);
    count();
    const target =
      rows.get(revealId ?? anchor?.id)?.node ??
      (anchor && nodes[Math.min(anchor.index, nodes.length - 1)]);
    if (target) {
      log.scrollTop +=
        target.getBoundingClientRect().top -
        header.getBoundingClientRect().bottom -
        (anchor?.offset ?? 0);
    } else if (bottom) log.scrollTop = log.scrollHeight;
    pinned = atEnd();
  }
  function goToWeek(value, revealId) {
    if (!state || isBusy()) return;
    const week = Math.min(currentWeek + 1, Math.max(1, Number(value)));
    if (!Number.isSafeInteger(week)) return;
    const changed = viewedWeek !== week;
    saveDraft();
    viewedWeek = week;
    restoreDraft();
    paint('reset', revealId);
    if (changed) revealUI(future() ? el('new-week') : entriesHost);
    el('announcement').textContent = `${time().label} ${viewedWeek}`;
  }
  for (const button of host.querySelectorAll('[data-week-page]'))
    listen(button, 'click', () => {
      goToWeek(
        { first: 1, previous: viewedWeek - 1, next: viewedWeek + 1, last: currentWeek + 1 }[
          button.dataset.weekPage
        ],
      );
    });
  function loadOlder() {
    if (range?.start) paint('older');
  }
  listen(el('older'), 'click', loadOlder);
  listen(el('newer'), 'click', () => paint('newer'));
  listen(log, 'scroll', () => {
    if (!showing()) return;
    pinned = atEnd();
    if (!future() && log.scrollTop < 16) loadOlder();
  });

  function clearInactive() {
    inactiveEntryId = undefined;
    inactivePointer = undefined;
    for (const row of entriesHost.querySelectorAll('.is-action-complete'))
      row.classList.remove('is-action-complete');
  }
  function deactivate(id, event, focus = log) {
    inactiveEntryId = id;
    inactivePointer = { x: event.clientX, y: event.clientY };
    const row = [...entriesHost.querySelectorAll('.hp-journal-entry')].find(
      (row) => row.dataset.entryId === id,
    );
    row?.classList.add('is-action-complete');
    focus.focus({ preventScroll: true });
  }
  listen(entriesHost, 'pointermove', (event) => {
    if (
      inactivePointer &&
      Math.hypot(event.clientX - inactivePointer.x, event.clientY - inactivePointer.y) > 2
    )
      clearInactive();
  });
  listen(entriesHost, 'focusin', (event) => {
    if (event.target.closest('.hp-journal-entry')) clearInactive();
  });
  function toggleArtwork(row) {
    const disclosure = row?.querySelector('.hp-journal-disclosure');
    if (!disclosure || isBusy()) return;
    disclosure.open = !disclosure.open;
    const id = Number(row.dataset.entryId);
    if (disclosure.open) expandedArtwork.add(id);
    else expandedArtwork.delete(id);
  }
  listen(entriesHost, 'keydown', (event) => {
    if (
      !event.target.matches('.hp-journal-entry:has(.hp-journal-disclosure)') ||
      !['Enter', ' '].includes(event.key)
    )
      return;
    event.preventDefault();
    if (!event.repeat) toggleArtwork(event.target);
  });
  function editableEntry(entry) {
    let text = '',
      end = 0;
    const refs = [];
    for (const ref of entry.mentions) {
      text += entry.text.slice(end, ref.start);
      const label = mentionLabel(entry, ref),
        start = text.length;
      text += label;
      refs.push({ ...ref, start, end: text.length });
      end = ref.end;
    }
    return { text: text + entry.text.slice(end), mentions: refs };
  }
  function cancelEdit() {
    editor.reset(beforeEdit?.text, beforeEdit?.mentions);
    editingId = null;
    beforeEdit = null;
    error();
    count();
    input.focus();
  }
  listen(el('cancel-edit'), 'click', cancelEdit);
  let openNote;
  function closeNote() {
    openNote?.setAttribute('aria-expanded', 'false');
    openNote = undefined;
  }
  listen(document, 'pointerdown', (event) => {
    if (openNote && !openNote.parentElement?.contains(event.target)) closeNote();
  });
  listen(entriesHost, 'focusout', (event) => {
    if (openNote && !openNote.parentElement?.contains(event.relatedTarget)) closeNote();
  });
  listen(entriesHost, 'keydown', (event) => {
    if (event.key !== 'Escape' || !openNote) return;
    event.preventDefault();
    openNote.focus();
    closeNote();
  });
  listen(entriesHost, 'click', async (event) => {
    const more = event.target.closest('.hp-note-more');
    if (more) {
      const opening = openNote !== more;
      closeNote();
      if (opening) {
        openNote = more;
        more.setAttribute('aria-expanded', 'true');
        more.nextElementSibling.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    const button = event.target.closest('button[data-entry-action]');
    if (button && !isBusy()) {
      event.preventDefault();
      const row = button.closest('.hp-journal-entry'),
        id = row.dataset.entryId;
      const entry =
        id === 'help'
          ? { text: helpText() }
          : state.campaign.journal?.find((entry) => entry.id === Number(id));
      if (!entry) return;
      const action = button.dataset.entryAction;
      if (action === 'toggle-discoveries') {
        const list = row.querySelector('.hp-discovery-list');
        if (!list) return;
        list.hidden = !list.hidden;
        if (list.hidden) shownDiscoveries.delete(entry.id);
        else shownDiscoveries.add(entry.id);
        button.setAttribute('aria-expanded', String(!list.hidden));
        button.textContent = list.hidden ? 'Show discoveries' : 'Hide discoveries';
        return;
      }
      if (action === 'copy') {
        const content = row.querySelector('.hp-journal-entry-text');
        const text =
          id === 'help'
            ? helpText()
            : entry.kind === 'explore'
              ? Array.from(
                  content.querySelectorAll(':scope > span, :scope > .hp-discovery-list'),
                  (part) => part.innerText,
                ).join('\n')
              : content.textContent;
        if (button.hasAttribute('aria-busy')) return;
        button.setAttribute('aria-busy', 'true');
        try {
          await copyText(text);
          if (!showing() || !entriesHost.contains(row)) return;
          confirmCopy(button);
          if (!row.contains(document.activeElement)) return;
          error();
          el('announcement').textContent = 'Journal entry copied';
          if (event.detail) deactivate(id, event);
        } catch {
          if (showing() && entriesHost.contains(row))
            error('The entry could not be copied. Select its text and copy it manually.');
        } finally {
          button.removeAttribute('aria-busy');
        }
        return;
      }
      if (action === 'edit') {
        if (editingId === null) beforeEdit = { text: input.value, mentions: editor.mentions };
        const draft = editableEntry(entry);
        editingId = entry.id;
        editor.reset(draft.text, draft.mentions);
        error();
        count();
        deactivate(id, event, input);
        return;
      }
      const neighbour = row.nextElementSibling ?? row.previousElementSibling;
      let result;
      if (id === 'help') {
        helpWeek = undefined;
        paint();
        result = { ok: true };
      } else result = onEntryAction?.(action, Number(id));
      if (!result?.ok) {
        error(result?.error ?? 'This entry could not be updated.');
        return;
      }
      error();
      el('announcement').textContent =
        action === 'undo'
          ? 'Undone'
          : action === 'delete'
            ? 'Journal entry deleted'
            : 'Journal entry rerolled';
      if (!event.detail) {
        const updated = rows.get(Number(id))?.node;
        const target =
          updated?.querySelector(`[data-entry-action="${action}"]:not([hidden])`) ??
          updated ??
          (neighbour?.isConnected && neighbour.tabIndex >= 0 ? neighbour : input);
        target.focus();
      } else deactivate(id, event);
      return;
    }
    const mention = event.target.closest('button[data-mention-type]');
    if (mention && !isBusy()) {
      event.preventDefault();
      if (mention.dataset.mentionType === 'week') goToWeek(mention.dataset.key);
      else
        onMention(
          mention.dataset.mentionType,
          mention.dataset.key,
          !!mention.closest('.hp-journal-explore'),
        );
      return;
    }
    const row = event.target.closest('.hp-journal-entry');
    if (!event.target.closest('button') && row?.querySelector('.hp-journal-disclosure')) {
      event.preventDefault();
      toggleArtwork(row);
    }
  });
  function submit(text, refs = [], clear = false) {
    if (!state || future() || isBusy()) return;
    const edited = editingId !== null;
    if (!edited && text.trim() === '/explore' && viewedWeek !== currentWeek) {
      error(`Explore from the current ${time().unit}.`);
      return;
    }
    const outcome = edited ? onEdit?.(editingId, text, refs) : onSubmit(text, refs, viewedWeek);
    if (!outcome?.ok) {
      error(outcome?.error ?? 'This entry could not be saved.');
      input.focus();
      return;
    }
    error();
    if (outcome.help) {
      expandedArtwork.clear();
      helpWeek = viewedWeek;
      paint('reset');
    } else if (outcome.clear) {
      helpWeek = undefined;
      clearInactive();
      paint();
    }
    if (edited) cancelEdit();
    else if (clear) {
      editor.reset();
      count();
    }
    if (outcome.explorationEntryId !== undefined) {
      const entry = journal.find((row) => row.id === outcome.explorationEntryId);
      goToWeek(entry.week, entry.id);
      el('announcement').textContent = `Showing discoveries from ${time().label} ${entry.week}`;
      return;
    }
    el('announcement').textContent = outcome.help
      ? helpText()
      : outcome.clear
        ? 'Cleared rolls without notes and dismissed help'
        : edited
          ? 'Journal entry updated'
          : 'Added to Party Journal';
  }
  listen(el('form'), 'submit', (event) => {
    event.preventDefault();
    const keyboardSubmit = event.submitter?.matches(':focus-visible');
    submit(input.value, editor.mentions, true);
    if (keyboardSubmit && event.submitter.disabled) input.focus();
  });
  listen(el('start'), 'click', () => {
    if (isBusy() || viewedWeek !== currentWeek + 1) return;
    const result = onNextWeek();
    if (!result.ok) error(result.error);
    else el('announcement').textContent = `${time().label} ${campaignWeek(result.state.campaign)}`;
  });
  for (const button of host.querySelectorAll('[data-journal-command]'))
    listen(button, 'click', () => {
      if (future() || editingId !== null) return;
      const command = button.dataset.journalCommand;
      if (command === '/oracle' && input.value.trim()) {
        if (input.value.trim().startsWith('/oracle')) submit(input.value, editor.mentions, true);
        else if (!input.value.trim().startsWith('/'))
          submit(
            `/oracle ${input.value}`,
            editor.mentions.map((ref) => ({ ...ref, start: ref.start + 8, end: ref.end + 8 })),
            true,
          );
        else submit(command);
      } else submit(command);
    });
  const appearance = host.closest('#campaign-workspace')?.querySelector('.hp-map-options');
  const mobile = matchMedia('(max-width: 760px), (max-width: 1024px) and (max-height: 500px)');
  function alignInput() {
    if (!showing()) return;
    if (!appearance || mobile.matches || !section.clientHeight) {
      section.style.removeProperty('--journal-input-height');
      return;
    }
    const style = getComputedStyle(section);
    const bottom = parseFloat(style.paddingBottom);
    const desired =
      host.getBoundingClientRect().bottom - bottom - appearance.getBoundingClientRect().top;
    // Preserve room for the log when the tools are resized or reordered.
    const available =
      section.clientHeight -
      bottom -
      host.querySelector('.hp-journal-actions').offsetHeight -
      2 * parseFloat(style.gap) -
      parseFloat(getComputedStyle(log).minHeight);
    const minimum = host.querySelector('.hp-journal-actions button').getBoundingClientRect().height;
    const height = `${Math.max(minimum, Math.min(available, desired))}px`;
    if (section.style.getPropertyValue('--journal-input-height') !== height)
      section.style.setProperty('--journal-input-height', height);
  }
  const resize = new ResizeObserver(() => {
    if (!showing()) return;
    alignInput();
    if (pinned && log.clientHeight) log.scrollTop = log.scrollHeight;
  });
  resize.observe(log);
  resize.observe(host);
  if (appearance) resize.observe(appearance);
  listen(mobile, 'change', closeNote);
  listen(mobile, 'change', alignInput);
  function reveal() {
    if (!showing()) return;
    const changedCampaign = campaignId !== state.campaign.id;
    const nextWeek = campaignWeek(state.campaign);
    const increment = time().unit;
    const changedPeriod = nextWeek !== currentWeek;
    const changedIncrement = increment !== displayedIncrement;
    if (
      !changedCampaign &&
      !changedPeriod &&
      !changedIncrement &&
      !refreshDiscoveries &&
      !refreshMentions &&
      journal === state.campaign.journal
    )
      return;

    const newest = state.campaign.journal?.at(-1);
    // Appends collapse manual expansions too. Editing an entry, paging and
    // switching panels keep the reader's choices.
    if (changedCampaign || newest?.id > (journal?.at(-1)?.id ?? 0)) {
      expandedArtwork.clear();
      if (newest?.kind === 'abstract' || newest?.kind === 'oracle') expandedArtwork.add(newest.id);
    }
    if (journal !== state.campaign.journal) helpWeek = undefined;
    journal = state.campaign.journal;
    if (changedCampaign || changedIncrement) rows.clear();
    displayedIncrement = increment;
    const followWeek = changedPeriod && viewedWeek === currentWeek;
    currentWeek = nextWeek;
    if (changedCampaign || followWeek) {
      saveDraft();
      campaignId = state.campaign.id;
      viewedWeek = nextWeek;
      if (changedCampaign) shownDiscoveries.clear();
      clearInactive();
      restoreDraft();
    }
    if (editingId !== null && !journal?.some((entry) => entry.id === editingId)) cancelEdit();
    paint(changedCampaign || (changedPeriod && viewedWeek === currentWeek) ? 'reset' : undefined);
  }
  function showJournalChange(previous, previousRows) {
    if (!showing() || previous.campaign.id !== campaignId || previousRows === rows) return;
    const before = previous.campaign.journal;
    if (!journal?.length || journal === before) return;
    // Entry IDs are monotonic. Pagination, artwork disclosure changes and
    // returning to a hidden journal must never replay a saved result.
    const latest = journal.at(-1);
    if (latest.id > (before?.at(-1)?.id ?? 0)) {
      const row = rows.get(latest.id);
      if (row) (latest.kind === 'note' ? tintUI : revealUI)(row.node);
    } else if (journal.length === before?.length) {
      for (const [id, row] of rows) {
        const prior = previousRows.get(id)?.entry;
        if (prior && prior.text !== row.entry.text)
          (row.entry.kind === 'note' ? tintUI : revealUI)(row.node);
      }
    }
  }
  return {
    update(next) {
      const previous = showing() ? state : null;
      const previousRows = rows;
      refreshDiscoveries ||=
        next.campaign.exploration !== state?.campaign.exploration ||
        next.visibility !== state?.visibility ||
        next.explorationUndoKey !== state?.explorationUndoKey ||
        (next.explorationUndoKey &&
          (next.canUndo !== state?.canUndo || next.undoLabel !== state?.undoLabel));
      refreshMentions ||=
        next.visibleLayout !== state?.visibleLayout ||
        next.world !== state?.world ||
        next.visibility !== state?.visibility;
      state = next;
      const hidden = next.partySelected === false;
      if (section.hidden !== hidden) section.hidden = hidden;
      reveal();
      if (previous) showJournalChange(previous, previousRows);
    },
    reveal,
    showWeek(week) {
      goToWeek(week);
      log.scrollIntoView({ block: 'nearest' });
    },
    dispose() {
      editor.close();
      listeners.abort();
      resize.disconnect();
    },
  };
}
