import { campaignSummary } from '../application/campaign-summary.js';
import { campaignWorldInput } from '../generation/campaign-world-input.js';
import { distance, keyOf } from '../generation/hex.js';
import { WORLD_RADIUS } from '../map-data.js';
import { createLibrarySummaryCache } from './library-summary-cache.js';

export function validIcon(key, radius) {
  if (typeof key !== 'string') return false;
  const [q, r] = key.split(',').map(Number);
  return (
    Number.isInteger(q) &&
    Number.isInteger(r) &&
    keyOf(q, r) === key &&
    distance({ q, r }) <= radius
  );
}

function validSummary(summary, input) {
  return (
    Number.isInteger(summary?.waterPercent) &&
    summary.waterPercent >= 0 &&
    summary.waterPercent <= 100 &&
    summary.radius === (input.seed === 'heliotest' ? 1 : WORLD_RADIUS) &&
    (summary.defaultIcon === undefined || validIcon(summary.defaultIcon, summary.radius))
  );
}

function startWorker() {
  return new Worker(new URL('./library-summary-worker.js', import.meta.url), { type: 'module' });
}

// Cache hits need no worker. Dispatch only one visible miss at a time so
// scrolling or leaving the menu can discard the rest of the queue.
export function createLibrarySummaries({
  cache = createLibrarySummaryCache(),
  createWorker = startWorker,
} = {}) {
  const memory = new Map();
  const waiting = new Map();
  const visible = new Set();
  let worker;
  let active;
  const observer =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          for (const { target, isIntersecting } of entries) {
            if (isIntersecting && waiting.has(target)) visible.add(target);
            else visible.delete(target);
          }
          pump();
        })
      : null;

  function remember(id, key, summary) {
    memory.set(id, { key, summary });
    void cache.write(id, key, summary).catch(() => {});
  }

  function clear() {
    observer?.disconnect();
    visible.clear();
    waiting.clear();
    worker?.terminate();
    worker = active = undefined;
  }

  function pump() {
    if (active || !visible.size) return;
    const card = visible.values().next().value;
    visible.delete(card);
    observer?.unobserve(card);
    const job = waiting.get(card);
    waiting.delete(card);
    active = job;
    try {
      worker ??= createWorker();
      worker.onmessage = ({ data }) => {
        if (active !== job) return;
        active = undefined;
        if (validSummary(data, job.input)) {
          remember(job.id, job.key, data);
          job.apply(data);
        }
        pump();
      };
      worker.onerror = (event) => {
        event.preventDefault();
        if (active === job) clear();
      };
      worker.postMessage(job.input);
    } catch {
      // A blocked worker leaves the ratio unset until the campaign opens.
      clear();
    }
  }

  return {
    watch(card, campaign, apply) {
      const input = campaignWorldInput(campaign);
      const key = JSON.stringify(input);
      const { id } = campaign;
      const cached = memory.get(id);
      if (cached?.key === key) return apply(cached.summary);
      const job = { id, key, input, apply };
      waiting.set(card, job);
      void cache
        .read(id, key)
        .catch(() => undefined)
        .then((summary) => {
          if (waiting.get(card) !== job) return;
          if (validSummary(summary, input)) {
            waiting.delete(card);
            memory.set(id, { key, summary });
            apply(summary);
          } else if (observer) observer.observe(card);
          else {
            visible.add(card);
            pump();
          }
        });
    },
    rememberWorld(campaign, world) {
      const key = JSON.stringify(campaignWorldInput(campaign));
      if (memory.get(campaign.id)?.key !== key) remember(campaign.id, key, campaignSummary(world));
    },
    forget(id) {
      memory.delete(id);
      void cache.forget(id);
    },
    clear,
    dispose() {
      clear();
      cache.close();
    },
  };
}
