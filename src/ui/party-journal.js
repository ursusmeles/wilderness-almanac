import { cloneTemplate } from './templates.js';
import {
  characterCount,
  JOURNAL_LIMIT,
  journalHelp,
  JOURNAL_COMMANDS,
  MAJOR_ARCANA,
  mentionOptions,
  hexName,
  isAutomatedJournalEntry,
} from '../application/party-journal.js';
import { campaignWeek } from '../application/party-token.js';
import { periodEvent, timeIncrementLabels } from '../application/campaign-time.js';
import { copyText } from './map-link.js';
import { confirmCopy } from './copy-feedback.js';
import { renderDiscoveryList } from './discovery-list.js';
import { journalWindow, reconcileRows } from './journal-rows.js';
import { animateUI, revealUI, tintUI } from './motion.js';

// Span offsets refer to saved plain text. Kbd nodes are derived, never stored HTML.
function diceSpans(entry) {
  const spans = [];
  if (entry.kind === 'oracle') {
    const start = entry.text.lastIndexOf('Oracle:');
    const match = entry.text
      .slice(start)
      .match(/\(d6: \d+(?: [−+-] \d+)? = (-?\d+)(?: → (\d+))?\)$/);
    if (match)
      spans.push({
        type: 'die',
        start: start + 'Oracle: '.length,
        end: start + match.index + match[0].length,
        label: match[2] ?? match[1],
        suffix: entry.text.slice(start + 'Oracle: '.length, start + match.index).trimEnd(),
      });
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

function appendAbstractCard(node, entry) {
  if (entry.kind !== 'abstract') return;
  const title = entry.text.trim().split('\n')[0].replace(/\.$/, '');
  const card = MAJOR_ARCANA.find((name) => title === `Abstract: ${name}`);
  if (card)
    appendJournalArtwork(node, {
      src: `/images/major-arcana/${card.toLowerCase().replaceAll(' ', '-')}.png`,
      className: 'hp-journal-card',
      width: 94,
      height: 194,
    });
}

function appendOracleDie(node, entry) {
  if (entry.kind !== 'oracle') return;
  const face = diceSpans(entry)[0]?.label;
  if (/^[1-6]$/.test(face ?? ''))
    appendJournalArtwork(node, {
      src: `/images/oracle-dice/d6-${face}.png`,
      className: 'hp-journal-die',
      width: 64,
      height: 64,
    });
}

export function createPartyJournal(
  host,
  {
    onSubmit,
    onNextWeek,
    onMention,
    onView,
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
  const artworkOverrides = new Map();
  let state,
    campaignId,
    journal,
    displayedIncrement,
    currentWeek,
    viewedWeek = 1,
    range,
    helpWeek;
  let rows = new Map(),
    entries = [],
    pinned = true,
    refreshDiscoveries = false,
    refreshMentions = false;
  let editingId = null,
    beforeEdit = null,
    inactiveEntryId,
    inactivePointer;
  let mentions = [],
    previousText = '',
    options = [],
    active = 0,
    closingSuggestions,
    match;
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
  function closeSuggestions(immediate = false) {
    options = [];
    match = undefined;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    if (suggestions.hidden) return;
    if (immediate || !showing()) {
      closingSuggestions?.cancel();
      closingSuggestions = undefined;
      suggestions.hidden = true;
      return;
    }
    if (closingSuggestions) return;
    const exit = animateUI(
      suggestions,
      [{ opacity: getComputedStyle(suggestions).opacity }, { opacity: 0 }],
      '--d-press',
      'linear',
    );
    if (!exit) {
      suggestions.hidden = true;
      return;
    }
    // Dismiss immediately for keyboard and pointer input. A quick new query
    // can reuse this list without a stale exit hiding it a moment later.
    suggestions.inert = true;
    closingSuggestions = exit;
    const finish = () => {
      if (closingSuggestions !== exit) return;
      closingSuggestions = undefined;
      suggestions.hidden = true;
    };
    exit.finished.then(finish, finish);
  }
  function saveDraft() {
    if (campaignId) drafts.set(draftKey(), { text: input.value, mentions, editingId, beforeEdit });
  }
  function restoreDraft() {
    const draft = drafts.get(draftKey());
    input.value = previousText = draft?.text ?? '';
    mentions = draft?.mentions ?? [];
    editingId = draft?.editingId ?? null;
    beforeEdit = draft?.beforeEdit ?? null;
    closeSuggestions(true);
    error();
    count();
  }
  function showSuggestions() {
    if (!state || future() || input.selectionStart !== input.selectionEnd)
      return closeSuggestions();
    const before = input.value.slice(0, input.selectionStart);
    if (editingId === null && /^\/[a-z\d]*$/i.test(before)) {
      options = JOURNAL_COMMANDS.filter(
        (option) =>
          option.label.startsWith(before.toLowerCase()) &&
          (option.label !== '/explore' || viewedWeek === currentWeek),
      ).map((option) => ({ ...option, type: 'command' }));
      if (!options.length) return closeSuggestions();
      match = { start: 0, end: input.selectionStart };
      active = 0;
      renderSuggestions();
      return;
    }
    const found = before.match(/(?:^|\s)([@#$])([^@#$\n]*)$/);
    if (!found) return closeSuggestions();
    const start = before.length - found[1].length - found[2].length;
    if (mentions.some((ref) => start >= ref.start && start < ref.end)) return closeSuggestions();
    options = mentionOptions(
      found[1],
      found[2],
      state.campaign,
      { ...state.world, cells: visibleCells() },
      getTimeIncrement(),
    );
    if (!options.length) return closeSuggestions();
    match = { start, end: input.selectionStart };
    active = 0;
    renderSuggestions();
  }
  function renderSuggestions() {
    closingSuggestions?.cancel();
    closingSuggestions = undefined;
    suggestions.inert = false;
    while (suggestions.childElementCount > options.length) suggestions.lastElementChild.remove();
    options.forEach((option, index) => {
      let node = suggestions.children[index];
      if (!node) {
        node = document.createElement('div');
        node.id = `hp-journal-option-${index}`;
        node.setAttribute('role', 'option');
        node.dataset.index = index;
        suggestions.append(node);
      }
      const selected = String(index === active);
      if (node.getAttribute('aria-selected') !== selected)
        node.setAttribute('aria-selected', selected);
      const text = `${option.label}${option.description ? ` · ${option.description}` : ''}${option.visited ? ' · visited' : ''}${index === active ? ' · Tab ↹' : ''}`;
      if (node.textContent !== text) node.textContent = text;
    });
    if (suggestions.hidden) {
      suggestions.hidden = false;
      animateUI(suggestions, [
        { opacity: 0, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'none' },
      ]);
    }
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', `hp-journal-option-${active}`);
    suggestions.children[active]?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  function accept(index = active) {
    const option = options[index];
    if (!option || !match) return;
    const { start, end } = match,
      label = option.insert ?? option.label;
    const value = input.value.slice(0, start) + label + ' ' + input.value.slice(end);
    if (characterCount(value) > JOURNAL_LIMIT) {
      error('This suggestion would exceed 300 characters.');
      return;
    }
    const change = label.length + 1 - (end - start);
    mentions = mentions
      .filter((ref) => ref.end <= start || ref.start >= end)
      .map((ref) =>
        ref.start >= end ? { ...ref, start: ref.start + change, end: ref.end + change } : ref,
      );
    if (option.type !== 'command')
      mentions.push({ type: option.type, key: option.key, start, end: start + label.length });
    mentions.sort((a, b) => a.start - b.start);
    input.value = previousText = value;
    input.focus();
    input.setSelectionRange(start + label.length + 1, start + label.length + 1);
    error();
    count();
    closeSuggestions();
  }
  listen(input, 'input', () => {
    const text = input.value;
    let start = 0,
      tail = 0;
    while (
      start < previousText.length &&
      start < text.length &&
      previousText[start] === text[start]
    )
      start++;
    while (
      tail < previousText.length - start &&
      tail < text.length - start &&
      previousText.at(-1 - tail) === text.at(-1 - tail)
    )
      tail++;
    const oldEnd = previousText.length - tail,
      delta = text.length - previousText.length;
    mentions = mentions
      .filter((ref) => ref.end <= start || ref.start >= oldEnd)
      .map((ref) =>
        ref.start >= oldEnd ? { ...ref, start: ref.start + delta, end: ref.end + delta } : ref,
      );
    previousText = text;
    error();
    count();
    showSuggestions();
  });
  listen(input, 'click', showSuggestions);
  listen(input, 'keydown', (event) => {
    if (event.isComposing) return;
    if (
      options.length &&
      ['Tab', 'Enter', 'ArrowDown', 'ArrowUp', 'Escape'].includes(event.key) &&
      !event.shiftKey
    ) {
      event.preventDefault();
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeSuggestions();
      } else if (event.key === 'Tab' || event.key === 'Enter') accept();
      else {
        active = (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        renderSuggestions();
      }
    } else if (event.key === 'Escape' && editingId !== null) {
      event.preventDefault();
      cancelEdit();
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit(input.value, mentions, true);
    }
  });
  listen(input, 'blur', () => closeSuggestions());
  listen(suggestions, 'pointerdown', (event) => {
    const option = event.target.closest('[data-index]');
    if (option) {
      event.preventDefault();
      accept(Number(option.dataset.index));
    }
  });

  function mentionLabel(entry, ref) {
    const original = entry.text.slice(ref.start, ref.end);
    if (ref.type === 'week') return `${time().label} ${ref.key}`;
    if (ref.type === 'hex') {
      if (entry.kind === 'explore') return original;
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
  function artworkDisclosure(node, entry, defaultOpen) {
    if (!node.querySelector('.hp-journal-artwork')) return;
    const disclosure = document.createElement('details'),
      summary = document.createElement('summary');
    disclosure.className = 'hp-journal-disclosure';
    disclosure.open = artworkOverrides.get(entry.id) ?? defaultOpen;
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
  function entryNode(entry, help = false, defaultArtworkOpen = false, prior) {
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
          prior?.querySelector('.hp-view-discoveries') ?? document.createElement('button');
        view.type = 'button';
        view.className = 'hp-view-discoveries';
        view.dataset.entryAction = 'view';
        view.setAttribute('aria-haspopup', 'dialog');
        view.textContent = 'View discoveries';
        text.append(view);
        renderDiscoveryList(text, state, entry.key, (key) => {
          if (!isBusy()) onMention('hex', key, true);
        });
        if (state.canUndo && state.explorationUndoKey === entry.key) {
          const undo = node.querySelector('[data-entry-action="undo"]');
          undo.hidden = false;
          undo.title = `Undo ${state.undoLabel}`;
          undo.setAttribute('aria-label', undo.title);
        }
      }
    } else {
      appendAbstractCard(node, entry);
      appendOracleDie(node, entry);
      appendText(text, entry);
    }
    node.querySelector('[data-entry-action="regenerate"]').hidden = ![
      'oracle',
      'abstract',
      'roll',
    ].includes(entry.kind);
    node.querySelector('[data-entry-action="edit"]').hidden = entry.kind !== 'note';
    node.querySelector('[data-entry-action="delete"]').hidden = isAutomatedJournalEntry(entry);
    artworkDisclosure(node, entry, defaultArtworkOpen);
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
    const latestArtwork = new Set([
      journal?.findLast((entry) => entry.kind === 'abstract')?.id,
      journal?.findLast((entry) => entry.kind === 'oracle')?.id,
    ]);
    const previous = rows;
    rows = new Map();
    const nodes = [];
    for (const entry of entries.slice(range.start, range.end)) {
      const prior = previous.get(entry.id);
      const artworkOpen = artworkOverrides.get(entry.id) ?? latestArtwork.has(entry.id);
      const reusable =
        prior?.entry === entry &&
        prior.artworkOpen === artworkOpen &&
        !(refreshDiscoveries && entry.kind === 'explore') &&
        !(refreshMentions && entry.mentions?.some((ref) => ref.type === 'hex'));
      const node = reusable ? prior.node : entryNode(entry, false, artworkOpen, prior?.node);
      rows.set(entry.id, { entry, node, artworkOpen });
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
  listen(entriesHost, 'pointerdown', (event) => {
    if (event.target.closest('button')) return;
    const row = event.target.closest('.hp-journal-entry');
    (row?.querySelector('.hp-journal-entry-summary') ?? row)?.focus({ preventScroll: true });
  });
  function toggleArtwork(row) {
    const disclosure = row?.querySelector('.hp-journal-disclosure');
    if (!disclosure || isBusy()) return;
    disclosure.open = !disclosure.open;
    artworkOverrides.set(Number(row.dataset.entryId), disclosure.open);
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
    input.value = previousText = beforeEdit?.text ?? '';
    mentions = beforeEdit?.mentions ?? [];
    editingId = null;
    beforeEdit = null;
    closeSuggestions();
    error();
    count();
    input.focus();
  }
  listen(el('cancel-edit'), 'click', cancelEdit);
  listen(entriesHost, 'click', async (event) => {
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
      if (action === 'view') {
        if (showing()) onView(entry.key);
        return;
      }
      if (action === 'copy') {
        const content = row.querySelector('.hp-journal-entry-text');
        const text =
          id === 'help'
            ? helpText()
            : entry.kind === 'explore'
              ? Array.from(
                  content.querySelectorAll(':scope > :not(button)'),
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
        if (editingId === null) beforeEdit = { text: input.value, mentions };
        const draft = editableEntry(entry);
        editingId = entry.id;
        input.value = previousText = draft.text;
        mentions = draft.mentions;
        closeSuggestions();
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
      helpWeek = viewedWeek;
      paint('reset');
    } else if (outcome.clear) {
      helpWeek = undefined;
      clearInactive();
      paint();
    }
    if (edited) cancelEdit();
    else if (clear) {
      input.value = previousText = '';
      mentions = [];
      count();
      closeSuggestions();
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
    submit(input.value, mentions, true);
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
        if (input.value.trim().startsWith('/oracle')) submit(input.value, mentions, true);
        else if (!input.value.trim().startsWith('/'))
          submit(
            `/oracle ${input.value}`,
            mentions.map((ref) => ({ ...ref, start: ref.start + 8, end: ref.end + 8 })),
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
      if (changedCampaign) artworkOverrides.clear();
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
      closeSuggestions(true);
      listeners.abort();
      resize.disconnect();
    },
  };
}
