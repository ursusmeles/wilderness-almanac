import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveStatus } from '../src/ui/save-status.js';
import { createMapConsole } from '../src/ui/map-console.js';

test('slow save feedback follows the whole queue without reannouncing errors', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const progress = [];
  const warnings = [];
  const status = createSaveStatus(
    (warning) => warnings.push(warning),
    (active) => progress.push(active),
  );
  status.pending(true);
  t.mock.timers.tick(799);
  status.pending(false);
  t.mock.timers.tick(200);
  assert.deepEqual(progress, []);
  status.update('campaigns', false);
  status.pending(true);
  t.mock.timers.tick(600);
  status.pending(true);
  t.mock.timers.tick(200);
  assert.deepEqual(progress, [true]);
  status.pending(true);
  t.mock.timers.tick(900);
  status.pending(false);
  assert.deepEqual(progress, [true, false]);
  assert.equal(warnings.length, 2);
  assert.equal(warnings.at(-1).campaigns, true);
  status.pending(true);
  status.dispose();
  t.mock.timers.tick(900);
  assert.deepEqual(progress, [true, false]);
});

test('failed writes remain visible through action notices, hovering and map/menu changes', () => {
  let warning;
  let feedback;
  const status = createSaveStatus((next) => {
    warning = next;
  });
  const console = createMapConsole({
    write: (text) => {
      feedback = text;
    },
    setTimer: () => 0,
    clearTimer: () => {},
  });
  status.update('campaigns', false);
  const failure = warning;
  for (const action of [
    'Hex updated',
    'Dressing regenerated',
    'Seed copied',
    'Movement turned on',
  ]) {
    console.notify(action);
    assert.equal(feedback, action);
    assert.equal(warning, failure);
    assert.equal(warning.campaigns, true);
  }
  console.hover('1/0,2');
  console.reset('469 hexes · 6 regions');
  assert.equal(warning, failure);
  status.update('campaigns', true);
  assert.equal(warning.message, '');
  console.dispose();
});

test('successful campaign writes do not dismiss an unsaved preferences warning, or vice versa', () => {
  let warning;
  const status = createSaveStatus((next) => {
    warning = next;
  });
  status.update('preferences', false);
  status.update('campaigns', false);
  status.update('preferences', true);
  assert.equal(warning.campaigns, true);
  assert.equal(warning.preferences, false);
  status.update('preferences', false);
  status.update('campaigns', true);
  assert.equal(warning.campaigns, false);
  assert.equal(warning.preferences, true);
  assert.match(warning.message, /palette aren't saved/);
  status.update('preferences', true);
  assert.equal(warning.message, '');
});
