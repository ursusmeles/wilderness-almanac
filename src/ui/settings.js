import { openDialog } from './dialog-focus.js';

export function createSettings({ library, read, onSave, readCampaign, onCampaignSave }) {
  const dialog = document.getElementById('settings-dialog');
  document.body.append(dialog);
  const el = (name) => dialog.querySelector(`#settings-${name}`);
  const listeners = new AbortController();
  const listen = (target, type, callback) =>
    target.addEventListener(type, callback, { signal: listeners.signal });
  let revision = 0;
  let mode = 'defaults',
    campaignId;

  const selected = (name) => el(name).querySelector('input:checked').value;
  function select(name, value) {
    for (const input of el(name).querySelectorAll('input'))
      input.checked = input.value === String(value);
  }
  const values = () => ({
    defaultPalette: el('palette').value,
    defaultTimeOfDay: selected('time'),
    defaultMapArtStyle: selected('art-style'),
    motion: el('motion').checked,
    timeIncrement: selected('time-increment'),
    theme: selected('theme'),
  });
  const current = () => {
    if (mode === 'defaults') return { defaultPalette: library.default().id, ...read() };
    const { id: _id, ...values } = readCampaign();
    return values;
  };
  const message = el('message');
  function confirmation(name, choice) {
    switch (name) {
      case 'theme':
        return `Theme changed to ${choice.theme}.`;
      case 'time':
        return `Time of day changed to ${choice.defaultTimeOfDay}.`;
      case 'art-style':
        return `Map art style changed to ${choice.defaultMapArtStyle === 'pixelart' ? 'Pixelart' : 'Low poly'}.`;
      case 'time-increment':
        return `Time increment changed to ${choice.timeIncrement}.`;
      case 'motion':
        return `Animation turned ${choice.motion ? 'on' : 'off'}.`;
      case 'palette':
        return `Palette changed to ${el('palette').selectedOptions[0].textContent}.`;
    }
  }

  async function apply(name, palettesChanged = false, feedback = '') {
    const change = ++revision;
    const choice = values();
    message.dataset.kind = 'status';
    message.textContent = feedback || confirmation(name, choice);
    try {
      // Both callbacks apply synchronously, then await the storage queue.
      if (mode === 'campaign') await onCampaignSave(choice, campaignId, { palettesChanged });
      else await onSave(choice, { palettesChanged });
    } catch (error) {
      if (revision !== change || !dialog.open) return;
      message.dataset.kind = 'error';
      message.textContent = error.message;
    }
  }
  function palettes(selected) {
    const entries = library.all();
    const value = entries.some(({ id }) => id === selected) ? selected : current().defaultPalette;
    // Imported campaigns can have colours that aren't in the library.
    if (value === 'custom') entries.push({ id: 'custom', name: 'Current colours' });
    el('palette').replaceChildren(...entries.map(({ name, id }) => new Option(name, id)));
    el('palette').value = value;
  }
  function open(campaign = false) {
    revision++;
    mode = campaign ? 'campaign' : 'defaults';
    dialog.dataset.scope = mode;
    campaignId = campaign ? readCampaign().id : undefined;
    const labels = {
      time: campaign ? 'Time of day' : 'Default time of day',
      'time-increment': campaign ? 'Time increment' : 'Default campaign time increment',
      'art-style': campaign ? 'Map art style' : 'Default map art style',
      theme: 'App theme',
    };
    for (const [name, label] of Object.entries(labels))
      el(name).querySelector('legend').textContent = label;
    dialog.querySelector('label[for="settings-palette"]').textContent = campaign
      ? 'Palette'
      : 'Default palette';
    const saved = current();
    palettes(saved.defaultPalette);
    select('time', saved.defaultTimeOfDay);
    select('art-style', saved.defaultMapArtStyle);
    select('time-increment', saved.timeIncrement);
    el('motion').checked = saved.motion;
    select('theme', saved.theme);
    message.textContent = '';
    openDialog(dialog, el('theme').querySelector('input:checked'));
    dialog.querySelector('.settings-content').scrollTop = 0;
  }
  listen(document.getElementById('open-settings'), 'click', () => open());
  for (const name of ['palette', 'motion', 'time', 'art-style', 'time-increment', 'theme'])
    listen(el(name), 'change', () => {
      if (name === 'palette' && mode === 'defaults') library.setDefault(el(name).value);
      void apply(name, name === 'palette' && mode === 'defaults');
      if (name === 'palette' && mode === 'campaign')
        el(name).querySelector('option[value="custom"]')?.remove();
    });
  listen(el('close'), 'click', () => dialog.close());
  const isBackdrop = (event) => {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
    );
  };
  let backdropPress = false;
  listen(dialog, 'pointerdown', (event) => {
    backdropPress = isBackdrop(event);
  });
  listen(dialog, 'click', (event) => {
    if (backdropPress && isBackdrop(event)) dialog.close();
    backdropPress = false;
  });
  return {
    paletteChanged(id, feedback) {
      const previous = el('palette').value;
      palettes(mode === 'campaign' ? (id ?? previous) : library.default().id);
      void apply('palette', true, previous === el('palette').value ? feedback : '');
    },
    openCampaign: () => open(true),
    dispose() {
      revision++;
      listeners.abort();
      dialog.close();
    },
  };
}
