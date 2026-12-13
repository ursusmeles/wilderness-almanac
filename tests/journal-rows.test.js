import test from 'node:test';
import assert from 'node:assert/strict';
import { journalWindow } from '../src/ui/journal-rows.js';

test('long journals page in both directions with at most three pages mounted', () => {
  const entries = Array.from({ length: 1023 }, (_, i) => ({ id: i + 1 }));
  let range = journalWindow(entries);
  assert.deepEqual(range, { start: 973, end: 1023 });
  while (range.start) {
    const next = journalWindow(entries, range, { page: 'older' });
    assert.ok(next.start < range.start && next.end - next.start <= 150);
    assert.ok(next.end > range.start);
    range = next;
  }
  while (range.end < entries.length) {
    const next = journalWindow(entries, range, { page: 'newer' });
    assert.ok(next.end > range.end && next.end - next.start <= 150);
    assert.ok(next.start < range.end);
    range = next;
  }
  assert.deepEqual(journalWindow(entries, range, { page: 'reset', revealId: 5 }), {
    start: 4,
    end: 54,
  });
});

test('appends and removals above the reader preserve the anchored entry', () => {
  const entries = Array.from({ length: 250 }, (_, i) => ({ id: i + 1 }));
  const range = { start: 50, end: 150 };
  const anchor = { id: 76, index: 25 };
  for (const updated of [[...entries, { id: 251 }], entries.slice(10)]) {
    const result = journalWindow(updated, range, { anchor });
    assert.equal(updated[result.start + anchor.index].id, anchor.id);
  }
});
