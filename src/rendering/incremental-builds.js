// @ts-check
import { DIRECTIONS } from '../generation/hex.js';

export const INITIAL_CHUNK_ID = 'initial';

/** @typedef {{key: string, q: number, r: number, fogState?: string}} ChunkTile */
/** @template T @typedef {{id: string, record: T, replacing?: boolean}} ChunkEntry */
/** @template T @typedef {{signature: string, exposure: number[], record: T}} CachedChunk */
/**
 * @template {ChunkTile} Tile
 * @template Record
 * @typedef {object} IncrementalOptions
 * @property {(tiles: Tile[], style: string) => Iterator<void, Record>} build
 * @property {(entries: ChunkEntry<Record>[], layout: Tile[], pending: boolean) => void} show
 * @property {(record: Record) => void} release
 * @property {(tiles: Tile[]) => number} [priority]
 * @property {() => void} [preparePriority]
 * @property {(callback: FrameRequestCallback) => number} [schedule]
 * @property {(handle: number) => void} [cancel]
 * @property {(resume: () => void) => void} [yieldTask] Let input run between slices independently of frame rate.
 * @property {() => number} [now]
 * @property {number} [budgetMs]
 */

/** @template {ChunkTile} T @param {T[]} layout @param {string} [initialKey] @returns {Map<string, T[]>} */
export function partitionChunks(layout, initialKey) {
  /** @type {Map<string, T[]>} */
  const chunks = new Map();
  const initial = layout.find((tile) => tile.key === initialKey);
  const first = new Set();
  if (initial) {
    const byKey = new Map(layout.map((tile) => [tile.key, tile]));
    const tiles = [initial];
    for (const [q, r] of DIRECTIONS) {
      const neighbour = byKey.get(`${initial.q + q},${initial.r + r}`);
      if (neighbour) tiles.push(neighbour);
    }
    for (const tile of tiles) first.add(tile.key);
    chunks.set(INITIAL_CHUNK_ID, tiles);
  }
  for (const tile of layout) {
    if (first.has(tile.key)) continue;
    const id = `${Math.floor(tile.q / 4)},${Math.floor(tile.r / 4)}`;
    const chunk = chunks.get(id) ?? [];
    chunk.push(tile);
    chunks.set(id, chunk);
  }
  return chunks;
}

/**
 * Fog geometry also depends on neighboring visibility at chunk boundaries.
 * @param {ChunkTile[]} tiles
 * @param {Map<string, string | undefined>} states
 * @returns {string}
 */
export function chunkSignature(tiles, states) {
  return tiles
    .map(
      (tile) =>
        `${states.get(tile.key)}:${DIRECTIONS.reduce(
          (mask, [q, r], i) =>
            mask | (states.get(`${tile.q + q},${tile.r + r}`) !== 'undiscovered' ? 1 << i : 0),
          0,
        )}`,
    )
    .join('|');
}

/**
 * Track the information in the mounted record, including shared-edge geometry.
 * The low two bits hold the tile's visibility; the rest hold visible neighbours.
 * @param {ChunkTile[]} tiles
 * @param {Map<string, string | undefined>} states
 * @returns {number[]}
 */
function chunkExposure(tiles, states) {
  return tiles.map((tile) => {
    const state = states.get(tile.key);
    const visibility = state === 'undiscovered' ? 0 : state === 'unvisited' ? 1 : 2;
    return DIRECTIONS.reduce(
      (mask, [q, r], i) =>
        mask | (states.get(`${tile.q + q},${tile.r + r}`) !== 'undiscovered' ? 1 << (i + 2) : 0),
      visibility,
    );
  });
}

/** @param {number[]} before @param {number[]} after @returns {boolean} */
function conceals(before, after) {
  return before.some(
    (exposure, i) => (after[i] & 3) < (exposure & 3) || Boolean((exposure >> 2) & ~(after[i] >> 2)),
  );
}

/**
 * Prepared layouts are plain data. Compare the entire tile, including generated
 * props, shared edges and deferred surface inputs. A changed neighbour can
 * affect these even when the edited key belongs to a different chunk.
 * @param {unknown} a @param {unknown} b @returns {boolean}
 */
function sameInput(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a))
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameInput(v, b[i]));
  const keys = Object.keys(a);
  return (
    !Array.isArray(b) &&
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) => Object.hasOwn(b, key) && sameInput(Reflect.get(a, key), Reflect.get(b, key)),
    )
  );
}

/**
 * Owns at most a source and latest fog record per chunk: a starting hex and its
 * neighbours, then axial 4×4 groups for the remaining map. Builders run
 * outside React; a bounded RAF slice publishes retained objects to scene owners.
 * @template {ChunkTile} Tile
 * @template Record
 * @param {IncrementalOptions<Tile, Record>} options
 */
export function createIncrementalBuilds({
  build,
  show,
  release,
  priority = () => 0,
  preparePriority = () => {},
  schedule = requestAnimationFrame,
  cancel = cancelAnimationFrame,
  yieldTask,
  now = () => performance.now(),
  budgetMs = 8,
}) {
  /** @type {Map<string, {tiles: Tile[], source?: CachedChunk<Record>, fog?: CachedChunk<Record>}>} */
  const caches = new Map();
  /** @type {Map<string, CachedChunk<Record>>} */
  const displayed = new Map();
  /** @type {Tile[] | undefined} */
  let origin;
  /** A fresh identity for every campaign entry. @type {object | undefined} */
  let scope;
  // Invalidate both cache slots on edit. Only the currently mounted record
  // can outlive its slot, until a replacement is published or fog conceals it.
  /** @type {Set<Record>} */
  const retired = new Set();
  /** @type {Iterator<void, Record> | undefined} */
  let work;
  /** @type {Tile[]} */
  let target = [];
  let flushing = false;
  let style = '',
    frame = 0,
    epoch = 0;
  /** @type {Array<{id: string, tiles: Tile[], signature: string, exposure: number[], role: 'source' | 'fog'}>} */
  let jobs = [];

  /** Publish one atomic batch, including synchronous concealment. @returns {void} */
  function publish() {
    show(
      [...displayed].map(([id, { record }]) => ({ id, record, replacing: retired.has(record) })),
      target,
      jobs.length > 0,
    );
    if (!retired.size) return;
    const mounted = new Set([...displayed.values()].map(({ record }) => record));
    for (const record of retired) {
      if (mounted.has(record)) continue;
      retired.delete(record);
      release(record);
    }
  }
  /** @returns {void} */
  function cancelWork() {
    epoch++;
    cancel(frame);
    frame = 0;
    jobs = [];
    work?.return?.();
    work = undefined;
  }
  /** Cancel stale work before releasing any record it could reference. @returns {void} */
  function clear() {
    cancelWork();
    displayed.clear();
    target = [];
    publish();
    for (const cache of caches.values()) {
      if (cache.source) release(cache.source.record);
      if (cache.fog) release(cache.fog.record);
    }
    caches.clear();
    origin = undefined;
    scope = undefined;
  }
  /** @param {number} revision @returns {void} */
  function slice(revision) {
    if (revision !== epoch) return;
    frame = 0;
    const start = now();
    // Finish the one partial batch first. The next batch is chosen using
    // the latest camera, even if the previous one took several frames.
    const active = work ? jobs.shift() : undefined;
    if (jobs.length) {
      preparePriority();
      jobs = jobs
        .map((job) => ({
          job,
          initial: job.id === INITIAL_CHUNK_ID && !displayed.has(job.id),
          score: priority(job.tiles),
        }))
        .sort(
          (a, b) =>
            Number(b.initial) - Number(a.initial) ||
            a.score - b.score ||
            (a.job.id < b.job.id ? -1 : a.job.id > b.job.id ? 1 : 0),
        )
        .map(({ job }) => job);
    }
    if (active) jobs.unshift(active);
    let builtInitial = false,
      changed = false;
    do {
      const job = jobs[0];
      if (!job) break;
      work ??= build(job.tiles, style);
      const step = work.next();
      if (!step.done) continue;
      work = undefined;
      jobs.shift();
      const cache = caches.get(job.id);
      if (!cache) throw new Error('Missing incremental chunk cache');
      const previous = cache[job.role];
      const cached = { signature: job.signature, exposure: job.exposure, record: step.value };
      cache[job.role] = cached;
      builtInitial = job.id === INITIAL_CHUNK_ID && !displayed.has(job.id);
      displayed.set(job.id, cached);
      if (previous) retired.add(previous.record);
      changed = true;
      if (builtInitial) break;
    } while (jobs.length && now() - start < budgetMs);
    if (changed) publish();
    if (!jobs.length || flushing) return;
    if (!builtInitial && yieldTask) {
      // Let input and painting run without forcing a separate GPU frame
      // per batch. The renderer coalesces commits until its next draw.
      yieldTask(() => slice(revision));
      return;
    }
    frame = schedule(() => {
      if (revision !== epoch) return;
      // The renderer's queued draw runs in this frame. Let that frame paint
      // before another geometry build can occupy the main thread.
      if (builtInitial) frame = schedule(() => slice(revision));
      else slice(revision);
    });
  }
  return {
    clear,
    /** Hold the last published preview during save. Failure can resume it.
     * @returns {() => void}
     */
    pause() {
      cancel(frame);
      frame = 0;
      const paused = ++epoch;
      return () => {
        if (epoch !== paused || !jobs.length) return;
        const revision = ++epoch;
        frame = schedule(() => slice(revision));
      };
    },
    /** Finish pending work for explicit snapshots, never for ordinary input. @returns {void} */
    flush() {
      cancel(frame);
      frame = 0;
      epoch++;
      flushing = true;
      try {
        while (jobs.length) slice(epoch);
      } finally {
        flushing = false;
      }
    },
    /** @param {Tile[]} layout @param {Tile[]} source @param {string} nextStyle @param {string} [initialKey] @param {object} [nextScope] @returns {void} */
    show(layout, source, nextStyle, initialKey, nextScope) {
      if (source !== origin || nextStyle !== style || nextScope !== scope) {
        const revision =
          nextScope &&
          nextScope === scope &&
          origin?.length === source.length &&
          origin.every(
            ({ key, q, r }, i) => source[i].key === key && source[i].q === q && source[i].r === r,
          );
        if (revision) {
          const updated = new Map(source.map((tile) => [tile.key, tile]));
          for (const cache of caches.values()) {
            const tiles = cache.tiles.map((tile) => /** @type {Tile} */ (updated.get(tile.key)));
            if (style !== nextStyle || !sameInput(cache.tiles, tiles)) {
              if (cache.source) retired.add(cache.source.record);
              if (cache.fog) retired.add(cache.fog.record);
              cache.source = cache.fog = undefined;
            }
            cache.tiles = tiles;
          }
        } else {
          clear();
          for (const [id, tiles] of partitionChunks(source, initialKey)) caches.set(id, { tiles });
        }
        scope = nextScope;
        origin = source;
        style = nextStyle;
      }
      cancelWork();
      const revision = epoch;
      target = layout;
      const projected = layout !== source;
      const role = projected ? 'fog' : 'source';
      const byKey = new Map(layout.map((tile) => [tile.key, tile]));
      const states = new Map(layout.map((tile) => [tile.key, tile.fogState]));
      for (const [id, cache] of caches) {
        const signature = projected ? chunkSignature(cache.tiles, states) : 'source';
        const cached = cache[role];
        if (cached?.signature === signature) displayed.set(id, cached);
        else {
          const exposure = chunkExposure(cache.tiles, states);
          const tiles = cache.tiles.map((tile) => {
            const projectedTile = byKey.get(tile.key);
            if (!projectedTile) throw new Error(`Missing projected tile ${tile.key}`);
            return projectedTile;
          });
          jobs.push({ id, tiles, signature, exposure, role });
          const mounted = displayed.get(id);
          // Exploration only adds information: retain known terrain until its
          // replacement is ready. Concealment must detach it before yielding.
          if (mounted && conceals(mounted.exposure, exposure)) displayed.delete(id);
        }
      }
      publish();
      if (jobs.length) frame = schedule(() => slice(revision));
    },
  };
}
