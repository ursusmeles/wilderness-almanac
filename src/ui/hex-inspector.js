import { openDialog } from './dialog-focus.js';
import { createInspectorPreview } from './inspector-preview.js';
import { setBlankTile } from './blank-tile.js';
import { revealUI, tintUI } from './motion.js';
import { TERRAIN_OPTIONS, terrainValue, terrainPatch } from './terrain-options.js';
import { SETTLEMENT_TYPES } from '../generation/hex-edits.js';
import { inspectDistances } from '../generation/campaign-world.js';
import { describeHex } from './map-link.js';
import { cloneTemplate } from './templates.js';
import { hexAddress } from '../generation/hex.js';
import { explainDisabled } from './control-help.js';
import { roadGraph } from '../generation/roads.js';
import { ROAD_DIRECTIONS, roadExitLabels } from './road-labels.js';
import { POI_OPTIONS, poiValue, poiFromValue } from './poi-options.js';

const title = (text) => (text ? text[0].toUpperCase() + text.slice(1) : 'None');
export function createHexInspector(
  host,
  {
    onApply,
    onVisit,
    onLock,
    onRegenerate,
    onReset,
    onUndo,
    onSetIcon,
    onMultiEdit,
    onNotify = () => {},
    visible,
    preview,
  },
) {
  const listeners = new AbortController();
  const listen = (target, event, handler) =>
    target.addEventListener(event, handler, { signal: listeners.signal });
  host.replaceChildren(cloneTemplate('hex-inspector-template'));
  const el = (name) => host.querySelector(`#hp-hex-${name}`);
  el('road-exits').replaceChildren(
    ...ROAD_DIRECTIONS.map(({ side, label, name }) => {
      const control = document.createElement('input');
      control.type = 'checkbox';
      control.dataset.roadExit = String(side);
      control.setAttribute('aria-label', `${name} road exit`);
      const wrapper = document.createElement('label');
      wrapper.append(control, ` ${label}`);
      return wrapper;
    }),
  );
  const roadExits = [...host.querySelectorAll('[data-road-exit]')];
  const options = (control, values, none = false) => {
    control.replaceChildren(
      ...(none ? [''] : []).concat(values).map((value) => {
        const option = document.createElement('option');
        option.value = String(value);
        option.textContent = title(value);
        return option;
      }),
    );
  };
  options(el('terrain'), TERRAIN_OPTIONS);
  options(el('settlement'), SETTLEMENT_TYPES, true);
  el('poi').replaceChildren(
    ...POI_OPTIONS.map(({ value, label }) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }),
  );
  let state,
    editing = false,
    dirty = false,
    roadDirty = false,
    pending,
    initialFields;
  const artwork = createInspectorPreview(el('preview'), visible);
  const unsaved = cloneTemplate('unsaved-hex-dialog-template').firstElementChild;
  host.closest('#campaign-workspace').append(unsaved);

  function constraints(updateRoads = true) {
    const { terrain } = terrainPatch(el('terrain').value);
    const water = ['river', 'open water'].includes(terrain),
      mountain = terrain === 'mountains';
    if (water || mountain) el('elevation').value = water ? '0' : '4';
    else if (el('elevation').value === '4') el('elevation').value = '3';
    explainDisabled(
      el('elevation'),
      water ? 'Water elevation is fixed' : mountain ? 'Mountain elevation is fixed' : '',
    );
    el('elevation').querySelector('[value="4"]').disabled = !mountain;
    explainDisabled(el('settlement'), water ? 'Land hexes only' : '');
    explainDisabled(el('poi'), terrain === 'open water' ? 'Land or river hexes only' : '');
    explainDisabled(el('crossing'), terrain !== 'river' ? 'River hexes only' : '');
    // Road ports are only needed for the editable checkboxes. Browsing a hex
    // uses its saved exit labels and must not rebuild the world's road graph.
    if (editing && state && updateRoads) {
      const draft = {
        ...state.cell,
        terrain,
        elevation: Number(el('elevation').value),
        water: terrain === 'river' ? 'river' : terrain === 'open water' ? 'lake' : null,
      };
      if (terrain !== 'river' || !el('crossing').value) delete draft.crossing;
      const graph = state.world.roads
        ? roadGraph({
            ...state.world,
            cells: state.world.cells.map((cell) => (cell.key === draft.key ? draft : cell)),
          })
        : null;
      for (const input of roadExits) {
        const side = Number(input.dataset.roadExit);
        const allowed = graph?.ports.has(`${draft.key}/${side}`);
        explainDisabled(
          input,
          !graph
            ? 'Road editing is unavailable on this map'
            : !allowed
              ? 'Needs neighbouring land or a crossing, with at most one level of elevation change'
              : '',
        );
        if (!allowed && input.checked) {
          input.checked = false;
          roadDirty = true;
        }
      }
    }
    el('constraint').textContent =
      terrain === 'open water'
        ? 'This removes settlements, points of interest and crossings.'
        : terrain === 'river'
          ? 'This removes settlements. Points of interest and crossings need usable banks.'
          : mountain
            ? 'Mountain elevation is fixed at 4.'
            : '';
    el('constraint').hidden = !editing || !el('constraint').textContent;
    for (const field of ['terrain', 'elevation', 'settlement', 'poi', 'crossing'])
      el(field).setAttribute('aria-describedby', 'hp-hex-constraint');
  }
  function fill() {
    const cell = state.cell,
      poi = cell.pointsOfInterest[0];
    el('terrain').value = terrainValue(cell, state.dressed?.props, state.cropStyle);
    el('settlement').value = cell.pointOfLight?.type ?? '';
    el('poi').value = poiValue(poi);
    el('elevation').value = String(cell.elevation);
    el('crossing').value = cell.crossing?.kind ?? '';
    for (const input of roadExits)
      input.checked = Boolean((cell.road?.exits ?? 0) & (1 << Number(input.dataset.roadExit)));
    el('road-summary').textContent = roadExitLabels(cell.road?.exits).join(', ') || 'None';
    constraints();
    roadDirty = false;
  }
  function setEditing(enabled) {
    enabled = enabled && !state?.fogOfWar;
    editing = enabled;
    dirty = false;
    roadDirty = false;
    el('fields').disabled = !enabled;
    el('form').classList.toggle('is-editing', enabled);
    el('road-summary').hidden = enabled;
    el('road-exits').hidden = !enabled;
    el('constraint').hidden = !enabled;
    el('edit').hidden = enabled;
    el('apply').hidden = el('cancel').hidden = !enabled;
    el('undo').hidden = !enabled;
    for (const name of ['visited', 'lock', 'reset']) el(name).disabled = enabled;
    el('feedback').textContent = '';
    for (const input of el('fields').querySelectorAll('select'))
      input.removeAttribute('aria-invalid');
    syncActionAvailability();
    if (state) fill();
  }
  function syncActionAvailability() {
    explainDisabled(
      el('undo'),
      dirty
        ? 'Finish editing first'
        : state?.undoReason || (!state?.canUndo ? 'Nothing to undo' : ''),
      `Undo ${state?.undoLabel || 'last action'}`,
    );
    el('undo').setAttribute('aria-label', `Undo ${state?.undoLabel || 'last action'}`);
    explainDisabled(
      el('regenerate'),
      editing ? 'Finish editing first' : state?.locked ? 'Unlock appearance first' : '',
      'Change props and decorations placement in this hex',
    );
    explainDisabled(
      el('icon'),
      editing ? 'Finish editing first' : state?.isIcon ? 'Already the campaign icon' : '',
    );
    el('visited').dataset.tooltip = editing
      ? 'Finish editing first'
      : state?.visited
        ? 'Mark as unvisited'
        : 'Mark as visited';
    el('lock').dataset.tooltip = editing
      ? 'Finish editing first'
      : state?.locked
        ? 'Unlock appearance'
        : 'Keep appearance when regenerating';
    if (state) {
      for (const [name, present] of [
        ['settlement', Boolean(state.cell.pointOfLight)],
        ['poi', Boolean(state.cell.pointsOfInterest.length)],
        ['crossing', Boolean(state.cell.crossing)],
      ])
        el(name).closest('label').hidden = !editing && !present;
      el('road').hidden = !editing && !state.cell.road?.exits;
    }
  }
  function patch() {
    const choice = terrainPatch(el('terrain').value);
    const { terrain } = choice;
    const water = ['river', 'open water'].includes(terrain);
    const currentPoi = state.cell.pointsOfInterest[0];
    const poi = terrain === 'open water' ? null : poiFromValue(el('poi').value, currentPoi);
    const poiChanged = poi?.kind !== currentPoi?.kind || poi?.variant !== currentPoi?.variant;
    if (el('terrain').value === terrainValue(state.cell, state.dressed?.props, state.cropStyle))
      delete choice.cropStyle;
    return {
      ...choice,
      elevation: water ? 0 : terrain === 'mountains' ? 4 : Number(el('elevation').value),
      settlement: water ? null : el('settlement').value || null,
      ...(poiChanged ? { poi } : {}),
      crossing: terrain === 'river' ? el('crossing').value || null : null,
      ...(roadDirty
        ? {
            roadExits: roadExits.reduce(
              (mask, input) =>
                input.checked ? mask | (1 << Number(input.dataset.roadExit)) : mask,
              0,
            ),
          }
        : {}),
    };
  }
  function fieldValues() {
    const values = new Map();
    for (const select of el('fields').querySelectorAll('select'))
      values.set(select.closest('label'), select.value);
    values.set(el('road'), el('road-summary').textContent);
    return values;
  }
  async function apply(button = el('apply')) {
    if ((await onApply(patch(), button)) === false) return false;
    setEditing(false);
    for (const [field, value] of fieldValues())
      if (!field.hidden && initialFields?.get(field) !== value) tintUI(field);
    el('edit').focus({ preventScroll: true });
    return true;
  }
  listen(el('edit'), 'click', () => {
    const hidden = [...el('form').querySelectorAll('[hidden]')].filter(
      (node) => !node.parentElement.closest('[hidden]'),
    );
    initialFields = fieldValues();
    setEditing(true);
    for (const control of hidden) if (!control.hidden) revealUI(control);
    el('terrain').focus({ preventScroll: true });
  });
  listen(el('cancel'), 'click', () => {
    const discarded = dirty;
    setEditing(false);
    el('edit').focus({ preventScroll: true });
    if (discarded) onNotify('Hex draft discarded.');
  });
  listen(el('form'), 'submit', (event) => {
    event.preventDefault();
    apply();
  });
  listen(el('fields'), 'change', (event) => {
    dirty = true;
    if (event.target.matches('[data-road-exit]')) roadDirty = true;
    el('feedback').textContent = '';
    el('fields')
      .querySelectorAll('select')
      .forEach((control) => control.removeAttribute('aria-invalid'));
    constraints(['terrain', 'elevation', 'crossing'].some((field) => event.target === el(field)));
    syncActionAvailability();
  });
  listen(el('visited'), 'click', onVisit);
  listen(el('lock'), 'click', onLock);
  listen(el('regenerate'), 'click', onRegenerate);
  listen(el('reset'), 'click', onReset);
  listen(el('undo'), 'click', async (event) => {
    if (dirty) return;
    if ((await onUndo(event)) !== false) setEditing(true);
  });
  listen(el('icon'), 'click', onSetIcon);
  listen(el('multi-edit'), 'click', onMultiEdit);
  listen(unsaved, 'click', async (event) => {
    const action = event.target.closest('[data-unsaved]')?.dataset.unsaved;
    if (!action) return;
    if (action === 'apply' && !(await apply(event.target.closest('button')))) {
      unsaved.close();
      pending = null;
      focusError();
      return;
    }
    unsaved.close();
    if (action !== 'keep') {
      setEditing(false);
      const next = pending;
      pending = null;
      next?.();
    } else el('terrain').focus({ preventScroll: true });
  });
  function refreshPreview() {
    if (!state) return;
    const { tile, colors, artStyle } = state;
    artwork.refresh([tile, colors.join(','), artStyle], () => preview(tile, colors));
    const image = el('preview');
    if (image.hidden && visible()) setBlankTile(image.parentElement, tile, colors);
  }
  function beforeLeave(action) {
    if (dirty) {
      pending = action;
      if (!unsaved.open) openDialog(unsaved);
      return false;
    }
    setEditing(false);
    return true;
  }
  return {
    update(next) {
      const same = state?.cell.key === next.cell.key;
      state = next;
      el('name').textContent = describeHex({
        ...next.cell,
        forest: next.dressed?.forest,
        props: next.dressed?.props,
      })
        .split(' · ')
        .slice(2)
        .join(' · ');
      el('address').textContent = hexAddress(next.cell);
      el('preview').alt = `Isometric view of ${el('name').textContent}`;
      host.dataset.hexKey = next.cell.key;
      const distances = inspectDistances(next.world, next.cell);
      for (const [name, value] of Object.entries(distances))
        el(`distance-${name}`).textContent =
          value === null
            ? next.fogOfWar
              ? 'None discovered'
              : 'None on map'
            : `${value} ${value === 1 ? 'hex' : 'hexes'}`;
      el('visited').setAttribute('aria-checked', String(next.visited));
      el('lock-state').textContent = `Lock appearance ${next.locked ? 'ON' : 'OFF'}`;
      el('lock').setAttribute('aria-checked', String(next.locked));
      if (!editing || !same) setEditing(false);
      const unknown = next.cell.fogState === 'undiscovered';
      host.querySelector('.hp-hex-distances').hidden = unknown;
      el('fields').hidden = unknown;
      for (const name of ['edit', 'lock', 'regenerate', 'reset', 'icon'])
        el(name).hidden = Boolean(next.fogOfWar) || (name === 'edit' && editing);
      syncActionAvailability();
      refreshPreview();
    },
    beforeLeave,
    beforeSelection(key, select) {
      return state?.cell.key === key || beforeLeave(select);
    },
    error: (message) => {
      el('feedback').textContent = message;
      // Constraint errors identify a field when possible; otherwise focus the alert.
      const field = /road/i.test(message)
        ? null
        : /crossing|banks/i.test(message)
          ? 'crossing'
          : /elevation/i.test(message)
            ? 'elevation'
            : /settlement/i.test(message)
              ? 'settlement'
              : /point of interest/i.test(message)
                ? 'poi'
                : null;
      if (field && !el(field).disabled) {
        el(field).setAttribute('aria-invalid', 'true');
        el(field).setAttribute('aria-describedby', 'hp-hex-constraint hp-hex-feedback');
      }
      if (!unsaved.open) focusError();
    },
    refreshPreview,
    reset() {
      if (unsaved.open) unsaved.close();
      pending = null;
      setEditing(false);
    },
    dispose() {
      listeners.abort();
      artwork.dispose();
      unsaved.remove();
    },
  };
  function focusError() {
    (el('fields').querySelector('[aria-invalid="true"]:not(:disabled)') || el('feedback')).focus({
      preventScroll: true,
    });
  }
}
