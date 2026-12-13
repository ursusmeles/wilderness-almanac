import test from 'node:test';
import assert from 'node:assert/strict';
import { createInspectorPreview } from '../src/ui/inspector-preview.js';

test('inspector artwork only reveals the current decoded selection and reuses a match', async (t) => {
  const request = globalThis.requestAnimationFrame;
  const cancel = globalThis.cancelAnimationFrame;
  const frames = new Set();
  globalThis.requestAnimationFrame = (run) => {
    frames.add(run);
    return run;
  };
  globalThis.cancelAnimationFrame = (run) => frames.delete(run);
  t.after(() => {
    globalThis.requestAnimationFrame = request;
    globalThis.cancelAnimationFrame = cancel;
  });

  let visible = true;
  const decodes = new Map();
  const image = {
    hidden: true,
    removeAttribute(name) {
      delete this[name];
    },
    decode() {
      const pending = Promise.withResolvers();
      decodes.set(this.src, pending);
      return pending.promise;
    },
  };
  const art = createInspectorPreview(image, () => visible);
  function draw(key) {
    art.refresh([key], () => key);
    const [frame] = frames;
    frames.delete(frame);
    return frame();
  }
  const old = draw('old');
  const current = draw('current');
  decodes.get('old').resolve();
  await old;
  assert.equal(image.hidden, true);
  assert.equal(image.src, 'current');
  decodes.get('current').resolve();
  await current;
  assert.equal(image.hidden, false);
  art.refresh(['current'], () => assert.fail('same artwork requested twice'));
  assert.equal(frames.size, 0);
  assert.equal(image.hidden, false);

  const concealed = draw('concealed');
  assert.equal(image.hidden, true);
  visible = false;
  decodes.get('concealed').resolve();
  await concealed;
  assert.equal(image.hidden, true);
  visible = true;
  art.refresh(['concealed'], () => assert.fail('already decoded'));
  assert.equal(image.hidden, false);
  const last = draw('last');
  art.dispose();
  decodes.get('last').resolve();
  await last;
  assert.equal(image.hidden, true);
});
