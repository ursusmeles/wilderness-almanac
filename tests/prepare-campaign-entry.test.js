// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/generation/world.js';
import { createCampaign } from '../src/application/campaigns.js';
import { createCampaignSession } from '../src/application/campaign-session.js';
import { prepareCampaignMap } from '../src/application/prepare-campaign-map.js';
import { prepareCampaignEntry, prepareCampaignPreview } from '../src/ui/prepare-campaign-entry.js';

const world = generateWorld('heliotest');
const campaign = createCampaign(world, ['#cdab8f', '#0b365e', '#11b329'], 'Custom');
const saved = { campaignSaved: true, preferencesSaved: true };

/** @returns {{promise: Promise<void>, resolve: () => void, reject: (error: Error) => void}} */
function gate() {
  let resolve = () => {};
  let reject = (/** @type {Error} */ _error) => {};
  const promise = new Promise((yes, no) => {
    resolve = () => yes(undefined);
    reject = no;
  });
  return { promise, resolve, reject };
}

test('data preparation runs while the renderer promise is pending, without committing a session', async () => {
  let writes = 0;
  const session = createCampaignSession({
    persist: () => {
      writes++;
      return saved;
    },
  });
  const view = gate();
  let reads = 0;
  const baseWorld = new Proxy(world, {
    get(target, key, receiver) {
      if (key === 'cells') reads++;
      return Reflect.get(target, key, receiver);
    },
  });
  let started = false;
  let finished = false;
  const entry = prepareCampaignEntry(
    campaign,
    () => {
      started = true;
      return view.promise;
    },
    { baseWorld },
  ).then((value) => {
    finished = true;
    return value;
  });
  assert.equal(started, true);
  await Promise.resolve();
  assert.ok(reads > 0, 'generation consumed the supplied world before import completion');
  assert.equal(finished, false);
  assert.equal(session.snapshot(), undefined);
  assert.equal(writes, 0);
  view.resolve();
  const prepared = await entry;
  assert.ok(prepared);
  assert.equal(prepared.baseWorld, baseWorld);
  session.openPrepared(campaign, prepared);
  assert.equal(writes, 1);
});

test('prepared commit matches synchronous open, including initial party visit and persistence', () => {
  const a = createCampaignSession({ persist: () => saved });
  const b = createCampaignSession({ persist: () => saved });
  a.open(campaign, world);
  const before = structuredClone(campaign);
  const prepared = prepareCampaignMap(campaign, world);
  assert.deepEqual(campaign, before);
  b.openPrepared(campaign, prepared);
  assert.deepEqual(b.snapshot(), a.snapshot());
});

test('creation reuses the draft data only after the renderer is available', async () => {
  const preview = prepareCampaignPreview('heliotest', { water: -1 });
  const created = createCampaign(preview.world, campaign.colors, 'Custom', 0, 'dusk', 'pixelart');
  const view = gate();
  const pending = prepareCampaignEntry(created, () => view.promise, { preview });
  view.resolve();
  const prepared = await pending;
  assert.ok(prepared);
  assert.equal(prepared.baseWorld, preview.world);
  assert.equal(prepared.dressing, preview.dressing);
  assert.equal(prepared.layout, preview.layout);
  const session = createCampaignSession({ persist: () => saved });
  session.openPrepared(created, prepared);
  const replay = createCampaignSession({ persist: () => saved });
  replay.open(created);
  assert.deepEqual(session.snapshot(), replay.snapshot());
  await assert.rejects(
    prepareCampaignEntry(
      created,
      async () => {
        throw new Error('renderer unavailable');
      },
      { preview },
    ),
    /renderer unavailable/,
  );
});

test('stale preview data cannot replace edits, changed generation inputs or version checks', async () => {
  const preview = prepareCampaignPreview('heliotest', campaign.preferences);
  const session = createCampaignSession({ persist: () => saved });
  session.open(campaign);
  for (const other of [
    { ...campaign, variant: 1 },
    { ...campaign, preferences: { forests: 1 } },
    session.snapshot().campaign,
  ]) {
    const prepared = await prepareCampaignEntry(other, async () => {}, { preview });
    assert.ok(prepared);
    assert.equal(prepared.layout, undefined);
    assert.notEqual(prepared.baseWorld, preview.baseWorld);
    assert.deepEqual(prepared, prepareCampaignMap(other));
  }
  await assert.rejects(
    prepareCampaignEntry({ ...campaign, generatorVersion: 0 }, async () => {}, { preview }),
    /unsupported map generator version/,
  );
});

test('import failure leaves an existing session unchanged', async () => {
  let writes = 0;
  const session = createCampaignSession({
    persist: () => {
      writes++;
      return saved;
    },
  });
  session.open(campaign, world);
  const before = session.snapshot();
  const error = new Error('renderer unavailable');
  const next = { ...campaign, id: 'next' };
  await assert.rejects(
    prepareCampaignEntry(next, () => Promise.reject(error)),
    error,
  );
  assert.deepEqual(session.snapshot(), before);
  assert.equal(writes, 1);
});

test('preparation failure observes a later import rejection as well', async () => {
  const view = gate();
  const entry = prepareCampaignEntry({ ...campaign, generatorVersion: 0 }, () => view.promise);
  await assert.rejects(entry, /unsupported map generator version/);
  view.reject(new Error('late import failure'));
  await new Promise((resolve) => setImmediate(resolve));
});

test('disposed entries skip preparation or discard completed data without a commit', async () => {
  let active = false;
  let imports = 0;
  assert.equal(
    await prepareCampaignEntry(
      campaign,
      async () => {
        imports++;
      },
      { active: () => active },
    ),
    undefined,
  );
  assert.equal(imports, 0);
  active = true;
  const view = gate();
  const entry = prepareCampaignEntry(campaign, () => view.promise, {
    baseWorld: world,
    active: () => active,
  });
  await Promise.resolve();
  active = false;
  view.resolve();
  assert.equal(await entry, undefined);
});
