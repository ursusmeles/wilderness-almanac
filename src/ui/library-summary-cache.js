import { requested, transact } from '../persistence/database.js';

// This disposable cache is separate from campaign saves and recovery.
// Keep only a digest of the replay inputs, never a second copy of the edits.
async function digest(key) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function createLibrarySummaryCache() {
  let opening;
  let closed = false;
  function open() {
    if (closed) return;
    opening ??= new Promise((resolve) => {
      let blocked = false;
      const request = indexedDB.open('wilderness-almanac:library-summaries', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('summaries');
      request.onerror = request.onblocked = () => {
        blocked = true;
        resolve(undefined);
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) return db.close();
        db.onversionchange = () => {
          db.close();
          opening = undefined;
        };
        resolve(db);
      };
    }).catch(() => undefined);
    return opening;
  }
  async function access(mode, work) {
    try {
      const db = await open();
      if (db) return await transact(db, ['summaries'], mode, ({ summaries }) => work(summaries));
    } catch {
      // Blocked storage, quota or a damaged cache are ordinary misses.
    }
  }
  return {
    async read(id, key) {
      const row = await access('readonly', (store) => requested(store.get(id)));
      if (row && row.digest === (await digest(key))) return row.summary;
    },
    async write(id, key, summary) {
      const row = { digest: await digest(key), summary };
      await access('readwrite', (store) => store.put(row, id));
    },
    forget: (id) => access('readwrite', (store) => store.delete(id)),
    close() {
      closed = true;
      void opening?.then((db) => db?.close());
    },
  };
}
