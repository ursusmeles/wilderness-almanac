import { animateUI } from './motion.js';

// Reference offsets belong to the textarea's plain text, including while editing a draft.
export function createJournalEditor(
  input,
  suggestions,
  { signal, showing, getOptions, commands, tooLong, error, onChange },
) {
  const listen = (target, type, listener) => target.addEventListener(type, listener, { signal });
  let mentions = [],
    previousText = '',
    options = [],
    active = 0,
    closingSuggestions,
    match;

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

  function showSuggestions() {
    if (!showing() || input.selectionStart !== input.selectionEnd) return closeSuggestions();
    const before = input.value.slice(0, input.selectionStart);
    if (commands && /^\/[a-z\d]*$/i.test(before)) {
      options = commands(before.toLowerCase());
      match = { start: 0, end: before.length };
    } else {
      const found = before.match(/(?:^|\s)([@#$])([^@#$\n]*)$/);
      if (!found) return closeSuggestions();
      const start = before.length - found[1].length - found[2].length;
      if (mentions.some((ref) => start >= ref.start && start < ref.end)) return closeSuggestions();
      options = getOptions(found[1], found[2]);
      match = { start, end: before.length };
    }
    if (!options.length) return closeSuggestions();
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
        node.id = `${suggestions.id}-option-${index}`;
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
    input.setAttribute('aria-activedescendant', `${suggestions.id}-option-${active}`);
    suggestions.children[active]?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  function accept(index = active) {
    const option = options[index];
    if (!option || !match) return;
    const { start, end } = match,
      label = option.insert ?? option.label;
    const value = input.value.slice(0, start) + label + ' ' + input.value.slice(end);
    if (tooLong(value)) {
      error('This suggestion would exceed the character limit.');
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
    onChange();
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
    onChange();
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
    }
  });
  listen(input, 'blur', () => closeSuggestions());
  listen(suggestions, 'pointerdown', (event) => {
    // Keep the textarea focused. A scroll gesture must not commit an option.
    if (event.target.closest('[data-index]')) event.preventDefault();
  });
  listen(suggestions, 'click', (event) => {
    const option = event.target.closest('[data-index]');
    if (option) accept(Number(option.dataset.index));
  });

  return {
    get mentions() {
      return mentions;
    },
    reset(text = '', refs = []) {
      input.value = previousText = text;
      mentions = refs;
      closeSuggestions(true);
    },
    close: () => closeSuggestions(true),
  };
}
