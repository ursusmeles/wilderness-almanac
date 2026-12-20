import { createPaletteLibrary } from '../application/palette-library.js';
import { openDialog } from './dialog-focus.js';

export function createSettings({
  library: savedLibrary,
  read,
  onSave,
  readCampaign,
  onCampaignSave,
}) {
  const dialog = document.getElementById('settings-dialog');
  document.body.append(dialog);
  const el = (name) => dialog.querySelector(`#settings-${name}`);
  const listeners = new AbortController();
  const listen = (target, type, callback) =>
    target.addEventListener(type, callback, { signal: listeners.signal });
  let library,
    saving = false;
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
    if (mode === 'defaults') return { defaultPalette: savedLibrary.default().id, ...read() };
    const { id: _id, ...values } = readCampaign();
    return values;
  };
  const palettesChanged = () =>
    JSON.stringify(library.custom) !== JSON.stringify(savedLibrary.custom);
  function sync() {
    const unchanged = !palettesChanged() && JSON.stringify(values()) === JSON.stringify(current());
    const disabled = saving || unchanged;
    if (el('save').disabled !== disabled) el('save').disabled = disabled;
    if (unchanged && !saving) {
      if (el('save-help').dataset.tooltip !== 'No changes made')
        el('save-help').dataset.tooltip = 'No changes made';
    } else delete el('save-help').dataset.tooltip;
    for (const control of dialog.querySelectorAll('button, select, input'))
      if (control !== el('save')) control.disabled = saving;
  }
  function palettes(selected = el('palette').value) {
    const entries = library.all();
    const existing = [...el('palette').options];
    if (
      entries.length !== existing.length ||
      entries.some(
        (palette, index) =>
          palette.id !== existing[index].value || palette.name !== existing[index].textContent,
      )
    )
      el('palette').replaceChildren(
        ...entries.map((palette) => {
          const option = document.createElement('option');
          option.value = palette.id;
          option.textContent = palette.name;
          return option;
        }),
      );
    if (mode === 'campaign' && current().defaultPalette === 'custom') {
      const custom = document.createElement('option');
      custom.value = 'custom';
      custom.textContent = 'Current colours';
      el('palette').append(custom);
    }
    const value =
      library.get(selected) || (mode === 'campaign' && selected === 'custom')
        ? selected
        : mode === 'campaign'
          ? current().defaultPalette
          : library.default().id;
    if (el('palette').value !== value) el('palette').value = value;
  }
  function discard() {
    if (saving) return;
    dialog.close();
  }
  function open(campaign = false) {
    library = createPaletteLibrary(savedLibrary.preferences());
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
    el('message').textContent = '';
    sync();
    openDialog(dialog, el('theme').querySelector('input:checked'));
    dialog.querySelector('.settings-content').scrollTop = 0;
  }
  listen(document.getElementById('open-settings'), 'click', () => open());
  listen(el('palette'), 'change', () => {
    if (mode === 'defaults') library.setDefault(el('palette').value);
    sync();
  });
  for (const name of ['motion', 'time', 'art-style', 'time-increment', 'theme'])
    listen(el(name), 'change', sync);
  listen(document.getElementById('palette-manager-dialog'), 'close', () => {
    if (!dialog.open) return;
    palettes(mode === 'campaign' ? el('palette').value : library.default().id);
    sync();
  });
  listen(el('cancel'), 'click', discard);
  listen(el('close'), 'click', discard);
  listen(dialog, 'cancel', (event) => {
    event.preventDefault();
    discard();
  });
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
    if (backdropPress && isBackdrop(event)) discard();
    backdropPress = false;
  });
  listen(el('form'), 'submit', async (event) => {
    event.preventDefault();
    if (el('save').disabled) return;
    saving = true;
    el('save').setAttribute('aria-busy', 'true');
    el('save').classList.add('hp-working');
    sync();
    try {
      const changed = palettesChanged();
      if (changed)
        savedLibrary.custom.splice(
          0,
          savedLibrary.custom.length,
          ...structuredClone(library.custom),
        );
      if (mode === 'campaign')
        await onCampaignSave(values(), campaignId, { palettesChanged: changed });
      else await onSave(values());
      dialog.close();
    } catch (error) {
      el('message').textContent = error.message;
      el('message').dataset.kind = 'error';
      el('message').scrollIntoView({ block: 'nearest' });
    } finally {
      saving = false;
      el('save').removeAttribute('aria-busy');
      el('save').classList.remove('hp-working');
      sync();
    }
  });
  return {
    paletteDraft: () => library,
    openCampaign: () => open(true),
    dispose() {
      listeners.abort();
      dialog.close();
    },
  };
}
