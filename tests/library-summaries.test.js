import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { campaignSummary } from '../src/application/campaign-summary.js';
import { createCampaignSession } from '../src/application/campaign-session.js';
import { campaignWorld } from '../src/generation/campaign-world.js';
import { campaignWorldInput } from '../src/generation/campaign-world-input.js';
import { createLibrarySummaries } from '../src/ui/library-summaries.js';

const campaign = {
  id: 'test',
  generatorVersion: 10,
  seed: 'heliotest',
  colors: ['#282039', '#237d89', '#e5b96e'],
  variant: 0,
};

test('summary replay keys track the edited map without including private notes or dressing', () => {
  const full = {
    ...campaign,
    variant: 3,
    name: 'Renamed',
    journal: [{ text: 'Personal notes' }],
    hexEdits: {
      cells: {
        '0,0': { visited: true, lock: { props: [] } },
        '0,1': { terrain: 'meadow', revision: 1 },
      },
    },
  };
  const input = campaignWorldInput(full);
  assert.deepEqual(
    input,
    campaignWorldInput({
      ...campaign,
      hexEdits: { cells: { '0,1': { terrain: 'meadow' } } },
    }),
  );
  assert.deepEqual(input.hexEdits.cells, { '0,1': { terrain: 'meadow' } });
  assert.equal('journal' in input, false);
  assert.deepEqual(campaignSummary(campaignWorld(input)), campaignSummary(campaignWorld(full)));
  assert.equal(campaignSummary(campaignWorld(input)).waterPercent, 0);
  assert.equal(campaignSummary(campaignWorld(campaign)).waterPercent, 14);
  for (const change of [
    { seed: 'another' },
    { generatorVersion: 11 },
    { preferences: { water: -1 } },
    { hexEdits: undefined },
  ]) {
    assert.notDeepEqual(input, campaignWorldInput({ ...full, ...change }));
  }
});

test('visible misses run serially, keep scrolling priorities and ignore a reply after leaving', async (t) => {
  const observed = new Set();
  let intersect;
  const previous = globalThis.IntersectionObserver;
  t.after(() => {
    if (previous) globalThis.IntersectionObserver = previous;
    else delete globalThis.IntersectionObserver;
  });
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      intersect = callback;
    }
    observe(card) {
      observed.add(card);
    }
    unobserve(card) {
      observed.delete(card);
    }
    disconnect() {
      observed.clear();
    }
  };
  const posted = [];
  const painted = [];
  let terminated = false;
  const worker = {
    postMessage(input) {
      posted.push(input.seed);
    },
    terminate() {
      terminated = true;
    },
  };
  const jobs = createLibrarySummaries({ createWorker: () => worker });
  for (const seed of ['1', '2', '3']) {
    jobs.watch(seed, { ...campaign, id: seed, seed }, () => painted.push(seed));
  }
  await setImmediate();
  assert.deepEqual([...observed], ['1', '2', '3']);
  assert.deepEqual(posted, []);
  intersect(['1', '2'].map((target) => ({ target, isIntersecting: true })));
  assert.deepEqual(posted, ['1']);
  intersect([
    { target: '2', isIntersecting: false },
    { target: '3', isIntersecting: true },
  ]);
  worker.onmessage({ data: { radius: 12, waterPercent: 42, defaultIcon: '0,0' } });
  assert.deepEqual(posted, ['1', '3']);
  jobs.clear();
  assert.ok(terminated);
  worker.onmessage({ data: { radius: 12, waterPercent: 50 } });
  assert.deepEqual(painted, ['1']);
  jobs.dispose();
});

test('an available world bypasses the worker, persists a summary and survives a blocked cache', async () => {
  const saved = new Map();
  const cache = {
    async read(id, key) {
      return saved.get(id + key);
    },
    async write(id, key, summary) {
      saved.set(id + key, summary);
    },
    close() {},
  };
  const world = campaignWorld(campaign);
  const summary = campaignSummary(world);
  const jobs = createLibrarySummaries({ cache });
  jobs.rememberWorld(campaign, world);
  jobs.dispose();
  assert.equal(saved.size, 1);
  let starts = 0;
  const reloaded = createLibrarySummaries({
    cache,
    createWorker() {
      starts++;
      throw new Error('Blocked');
    },
  });
  const shown = [];
  const apply = (value) => shown.push(value);
  reloaded.watch('first', campaign, apply);
  await setImmediate();
  assert.deepEqual(shown, [summary]);
  assert.equal(starts, 0);
  cache.read = async () => {
    throw new Error('Unavailable');
  };
  reloaded.watch('second', { ...campaign, variant: 1 }, apply);
  assert.deepEqual(shown, [summary, summary]);
  reloaded.watch('third', { ...campaign, seed: 'changed' }, apply);
  await setImmediate();
  assert.equal(starts, 1);
  assert.equal(shown.length, 2);
  reloaded.dispose();
});

test('entry before a menu reply repairs missing icons and keeps a chosen water tile', () => {
  const session = createCampaignSession({
    persist: () => ({ campaignSaved: true, preferencesSaved: true }),
  });
  session.open(campaign);
  assert.equal(session.snapshot().campaign.iconKey, '0,0');
  session.open({ ...campaign, iconKey: '0,1' });
  assert.equal(session.snapshot().campaign.iconKey, '0,1');
});
