import test from 'node:test';
import assert from 'node:assert/strict';
import { createContext, Script } from 'node:vm';
import { renderInlineExplorationDemo } from '../tools/build-exploration-inline-demo.mjs';
import { compactDemoRules } from '../tools/build-animal-demo.mjs';
import animalRules from '../src/data/animal-rules.json' with { type: 'json' };
import monsterRules from '../src/data/monster-rules.json' with { type: 'json' };

test('packing the demo preserves every animal and monster rule including optional restrictions', async () => {
  for (const rules of [monsterRules, animalRules]) {
    const { default: restored } = await import(
      'data:text/javascript,' + encodeURIComponent(compactDemoRules(rules))
    );
    assert.deepEqual(restored, rules);
  }
});

test('the conversational demo starts inside its own root and can explore without external assets', async () => {
  const fragment = await renderInlineExplorationDemo();
  assert.ok(Buffer.byteLength(fragment) < 1_000_000);
  assert.ok(!/<!doctype|<\s*(?:html|head|body)(?:\s|>)/i.test(fragment));
  assert.ok(!/<script[^>]+src=/.test(fragment));
  assert.ok(!/<link[^>]+rel="stylesheet"/.test(fragment));
  const elements = new Map();
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.dataset = {};
      this.style = {};
      this.attributes = {};
      this.listeners = new Map();
      this.clientWidth = 736;
      this.clientHeight = 440;
      this.value = '';
      this.textContent = '';
      this.validity = { valid: true };
    }
    append(...items) {
      this.children.push(...items);
    }
    appendChild(item) {
      this.append(item);
      return item;
    }
    replaceChildren(...items) {
      this.children = items;
    }
    setAttribute(name, value) {
      this.attributes[name] = value;
    }
    getAttribute(name) {
      return this.attributes[name] ?? null;
    }
    addEventListener(name, callback) {
      this.listeners.set(name, callback);
    }
    removeEventListener() {}
    querySelector(selector) {
      const id = selector.match(/^\[id="([^"]+)"\]$/)?.[1];
      return id
        ? elements.get(id)
        : selector.startsWith('#')
          ? elements.get(selector.slice(1))
          : (this.children.find((child) => child.tagName === selector.toUpperCase()) ?? null);
    }
    getContext() {
      return null;
    }
  }
  for (const [, id] of fragment.matchAll(/\bid="([^"]+)"/g)) elements.set(id, new Element());
  const body = new Element('body');
  const context = createContext({
    document: {
      body,
      getElementById: (id) => elements.get(id),
      createElement: (tag) => new Element(tag),
      createElementNS: (_, tag) => new Element(tag),
      createTextNode: (textContent) => ({ textContent }),
    },
    window: {
      addEventListener() {},
      removeEventListener() {},
      setTimeout() {},
      devicePixelRatio: 1,
    },
    console: { log() {}, warn() {}, error() {} },
    AbortController,
    atob,
    Response,
    DecompressionStream,
    performance,
    crypto: globalThis.crypto,
  });
  const scripts = [...fragment.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 3);
  for (const [, code] of scripts) await new Script(code).runInContext(context);
  await new Promise((resolve) => setImmediate(resolve));
  const notices = elements.get('demo-licenses').textContent;
  assert.match(notices, /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(notices, /SIL OPEN FONT LICENSE/);
  assert.match(notices, /three.js authors/i);
  const root = elements.get('wilderness-exploration-inline');
  assert.equal(
    root.dataset.ready,
    'fallback',
    'No WebGL is intentionally provided by this DOM stub',
  );
  assert.equal(body.dataset.ready, undefined, 'Readiness belongs to this demo, not its host');
  assert.equal(elements.get('hex-select').children.length, 61);
  const targets = elements.get('test-targets').children.map((button) => button.textContent);
  for (const label of ['Standing stone', 'Nest', 'Cave', 'Mine', 'Lighthouse', 'Ferry', 'Bridge'])
    assert.ok(targets.includes(label), label);
  assert.match(elements.get('pool-summary').textContent, /70 animals · 60 monster traits/);
  elements.get('explore').listeners.get('click')({});
  const count = elements.get('animal-results').children.length;
  assert.ok(count >= 1 && count <= 3);
  assert.ok(
    elements
      .get('discovery-summary')
      .textContent.startsWith(count + (count === 1 ? ' discovery ·' : ' discoveries ·')),
  );
  const select = elements.get('hex-select');
  select.value = '-3,2';
  select.listeners.get('change')({ target: select });
  elements.get('explore').listeners.get('click')({});
  const people = elements
    .get('animal-results')
    .children.filter((row) => row.dataset.type === 'people');
  assert.ok(people.length >= 2);
  for (const row of people) assert.match(row.children[0].textContent, / (is|are) .+\.$/);
});
