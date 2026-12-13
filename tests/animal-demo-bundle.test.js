import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { buildPortableAnimalDemo } from '../tools/build-animal-demo.mjs';
import { animalDemoPlugin } from '../tools/animal-demo-plugin.mjs';

test('portable demo embeds all assets and parses without module or origin dependencies', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'animal-demo-bundle-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const alias = join(directory, 'demo/animals/index.html');
  const result = await buildPortableAnimalDemo(join(directory, 'demo.html'), {
    aliasPaths: [alias],
  });
  const html = await readFile(result.path, 'utf8');
  assert.equal(
    await readFile(alias, 'utf8'),
    html,
    'Direct-file entry has the same complete bundle',
  );
  assert.ok(!/<script[^>]+src=/.test(html), 'No external JavaScript');
  assert.ok(!/<link[^>]+rel="stylesheet"/.test(html), 'No external stylesheet');
  assert.ok(!/type="module"/.test(html), 'No module-loading requirement in file previews');
  assert.ok(!/href="\//.test(html), 'No root-relative favicon or stylesheet');
  const stylesheet = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.ok(!/@import\b/.test(stylesheet), 'Imported design foundations are embedded');
  assert.ok(!/url\(["']?\//.test(stylesheet), 'No root-relative fonts');
  assert.equal((stylesheet.match(/data:font\/woff2;base64,/g) ?? []).length, 2);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 2, 'A small independent guard precedes the application');
  for (const [, code] of scripts) {
    assert.ok(!/\bimport\s*\(/.test(code), 'Dynamic dependencies are bundled too');
    assert.doesNotThrow(() => new Script(code), 'Classic scripts parse without module support');
  }
  assert.match(html, /JavaScript has not started in this file preview/);
  assert.match(html, /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(html, /SIL OPEN FONT LICENSE/);
  assert.ok(result.bytes > 500000, 'The map renderer is included, not fetched later');
  assert.match(html, /Animals, monsters, people, locations and items/);
  assert.match(html, /Campaign monster vocabulary/);
  assert.match(html, /They look like a part of a bigger group\./);
});

test('startup guard reports errors and stalled startup while preserving successful and WebGL fallback states', async () => {
  const code = await readFile(new URL('../demo/animals/startup.js', import.meta.url), 'utf8');
  function start() {
    const loading = { textContent: 'Download the demo', hidden: false };
    const body = { dataset: {} };
    const handlers = new Map();
    let timeout;
    new Script(code).runInNewContext({
      document: { body, getElementById: () => loading },
      window: {
        addEventListener: (name, handler) => handlers.set(name, handler),
        setTimeout: (callback) => {
          timeout = callback;
        },
      },
    });
    return { loading, body, handlers, timeout };
  }
  const crashed = start();
  assert.match(crashed.loading.textContent, /Preparing/);
  crashed.handlers.get('error')({ message: 'Example startup failure' });
  assert.match(crashed.loading.textContent, /Example startup failure/);
  assert.equal(crashed.body.dataset.ready, 'error');
  crashed.timeout();
  assert.match(crashed.loading.textContent, /Example startup failure/);
  const rejected = start();
  rejected.handlers.get('unhandledrejection')({ reason: new Error('Example async failure') });
  assert.match(rejected.loading.textContent, /Example async failure/);
  const stalled = start();
  stalled.timeout();
  assert.match(stalled.loading.textContent, /Download the file/);
  for (const ready of ['true', 'fallback']) {
    const completed = start();
    completed.body.dataset.ready = ready;
    completed.loading.textContent = 'Existing result';
    completed.timeout();
    completed.handlers.get('error')({ message: 'Later unrelated error' });
    assert.equal(completed.loading.textContent, 'Existing result');
  }
});

test('the development demo route also serves a complete bundle before Vite transforms HTML', async () => {
  let middleware;
  animalDemoPlugin().configureServer({
    watcher: { on() {} },
    middlewares: {
      use(handler) {
        middleware = handler;
      },
    },
  });
  const headers = new Map();
  let body;
  await middleware(
    { url: '/demo/animals/?preview=1', method: 'GET' },
    {
      setHeader(name, value) {
        headers.set(name, value);
      },
      end(html) {
        body = html;
      },
    },
    (error) => {
      assert.fail(error?.message ?? 'Demo request fell through to Vite');
    },
  );
  assert.equal(headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(headers.get('Cache-Control'), 'no-store');
  assert.match(body, /<style>/);
  assert.match(body, /<script>/);
  assert.ok(!/<script[^>]+src=/.test(body));
  assert.ok(!/href="\//.test(body));
  let passedThrough = false;
  await middleware({ url: '/' }, {}, () => {
    passedThrough = true;
  });
  assert.ok(passedThrough, 'Normal application requests retain Vite development behavior');
});

test('the production demo route is generated without depending on a local preview export', async () => {
  const assets = [];
  await animalDemoPlugin().generateBundle.call({
    emitFile(asset) {
      assets.push(asset);
    },
  });
  assert.equal(assets.length, 1);
  assert.equal(assets[0].fileName, 'demo/animals/index.html');
  assert.match(assets[0].source, /<style>/);
  assert.ok(!/<script[^>]+src=/.test(assets[0].source));
  assert.ok(!/href="\//.test(assets[0].source));
});
