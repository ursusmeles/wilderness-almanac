// Keep unchanged controls in the document so focus, open details and artwork
// survive updates. Remove obsolete rows first to avoid moving their successors.
export function reconcileRows(host, rows) {
  const keep = new Set(rows);
  for (const child of [...host.children]) if (!keep.has(child)) child.remove();
  let next = host.firstElementChild;
  for (const row of rows) {
    if (row === next) next = next.nextElementSibling;
    else host.insertBefore(row, next);
  }
}

const PAGE_SIZE = 50;
const MAX_VISIBLE = PAGE_SIZE * 3;

// Keep adjacent pages for continuous reading, trimming the distant end.
// An explicit jump only needs one page, even for a very old discovery.
export function journalWindow(entries, previous, { page, anchor, revealId } = {}) {
  const count = entries.length;
  if (page === 'reset' || !previous) {
    const index = revealId === undefined ? -1 : entries.findIndex((row) => row.id === revealId);
    const end = index < 0 ? count : Math.min(count, index + PAGE_SIZE);
    return { start: Math.max(0, end - PAGE_SIZE), end };
  }
  if (page === 'older') {
    const start = Math.max(0, previous.start - PAGE_SIZE);
    return { start, end: Math.min(previous.end, start + MAX_VISIBLE) };
  }
  if (page === 'newer') {
    const end = Math.min(count, previous.end + PAGE_SIZE);
    return { start: Math.max(previous.start, end - MAX_VISIBLE), end };
  }
  const size = Math.max(PAGE_SIZE, previous.end - previous.start);
  const index = anchor ? entries.findIndex((row) => row.id === anchor.id) : -1;
  const preferred = index < 0 ? previous.start : index - anchor.index;
  const start = Math.max(0, Math.min(preferred, count - size));
  return { start, end: Math.min(count, start + size) };
}
