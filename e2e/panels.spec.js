import { goToHex, expectSelection } from './map-navigation.js';
import { seedCampaigns } from './data.js';
import { test, expect } from '@playwright/test';

const visiblePanels = (page) => page.locator('.hp-side-panels > section:visible');
const mapResize = (page) =>
  page.getByRole('separator', { name: 'Resize map and side panels', exact: true });
async function enter(page) {
  await page.goto('/?seed=heliotest&generator=10');
  await expect(page.locator('#hp-scene canvas')).toBeVisible();
}
async function order(page) {
  return visiblePanels(page).evaluateAll((nodes) => nodes.map((node) => node.dataset.panel));
}

test('desktop map divider batches movement and commits the last position on release', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop divider');
  await enter(page);
  const handle = mapResize(page);
  await handle.evaluate((node) => {
    node.addEventListener(
      'pointerdown',
      (event) => {
        node.dataset.pointer = String(event.pointerId);
        node.dataset.start = String(event.clientX);
      },
      { once: true },
    );
  });
  await handle.hover();
  await page.mouse.down();
  const result = await handle.evaluate(async (node) => {
    const root = node.closest('#campaign-workspace');
    const width = () => node.closest('.hp-map-panel').getBoundingClientRect().width;
    const dispatch = (type, delta) =>
      node.dispatchEvent(
        new PointerEvent(type, {
          pointerId: Number(node.dataset.pointer),
          clientX: Number(node.dataset.start) + delta,
        }),
      );
    const initial = width();
    for (let delta = -10; delta >= -60; delta -= 10) dispatch('pointermove', delta);
    const beforeFrame = width();
    await new Promise(requestAnimationFrame);
    const afterFrame = width();
    dispatch('pointermove', -105);
    dispatch('pointerup', -105);
    const released = width();
    const available = root.clientWidth - parseFloat(getComputedStyle(root).columnGap);
    const percent = Number(node.getAttribute('aria-valuenow'));
    return { initial, beforeFrame, afterFrame, released, available, percent };
  });
  await page.mouse.up();
  expect(result.beforeFrame).toBe(result.initial);
  expect(result.afterFrame).toBeCloseTo(result.initial - 60, 0);
  expect(result.released).toBeCloseTo(result.initial - 105, 0);
  expect(result.percent).toBe(Math.round((100 * result.released) / result.available));
});

test('desktop map divider resizes both columns, folds rails and restores defaults', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop divider');
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  const map = page.locator('.hp-map-panel'),
    side = page.locator('.hp-side-panels'),
    handle = mapResize(page);
  const initial = await map.boundingBox();
  const grab = await handle.boundingBox();
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
  await page.mouse.down();
  await page.mouse.move(380, grab.y + grab.height / 2, { steps: 8 });
  await page.mouse.up();
  expect((await map.boundingBox()).width).toBeLessThan(initial.width - 100);
  expect((await map.boundingBox()).width).toBeGreaterThanOrEqual(320);
  await handle.press('Home');
  expect((await map.boundingBox()).width).toBeGreaterThanOrEqual(320);
  await expect(page.locator('#hp-back-menu')).toBeInViewport();
  for (const id of ['preset', 'time-of-day', 'appearance-settings']) {
    const box = await page.locator(`#hp-${id}`).boundingBox(),
      container = await map.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(container.x);
    expect(box.x + box.width).toBeLessThanOrEqual(container.x + container.width);
  }
  const narrow = await handle.boundingBox();
  await page.mouse.move(narrow.x + narrow.width / 2, narrow.y + narrow.height / 2);
  await page.mouse.down();
  await page.mouse.move(1235, narrow.y + narrow.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '1');
  await expect(page.locator('#hp-inspector-body')).toBeHidden();
  expect((await side.boundingBox()).width).toBeLessThan(120);
  expect(await map.evaluate((node) => node.scrollLeft)).toBe(0);
  await expect(page.locator('#hp-back-menu')).toBeInViewport();
  await expect(page.locator('.hp-title')).toHaveText('Heliotest');
  await handle.press('ArrowLeft');
  expect((await side.boundingBox()).width).toBeGreaterThanOrEqual(300);
  await handle.press('End');
  await expect(page.locator('.hp-title')).toBeInViewport();
  await page.locator('.hp-top').screenshot({ path: info.outputPath('map-header.png') });
  await page.screenshot({ path: info.outputPath('folded-panels.png'), fullPage: true });
  await page.reload();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '1');
  await mapResize(page).dblclick();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '0');
  expect(Math.abs((await map.boundingBox()).width - initial.width)).toBeLessThan(2);
  await mapResize(page).dblclick();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '1');
  await mapResize(page).press('Enter');
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '0');
  await page.screenshot({ path: info.outputPath('default-panels.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('Party replaces Hex Explorer, edits its header, toggles markers and retains drafts', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: 'Open Hex Explorer', exact: true }).click();
  await page.locator('#hp-hex-edit').click();
  await page.locator('#hp-batch-terrain').selectOption('light forest');
  await page.locator('#hp-find-party').click();
  const draft = page.getByRole('dialog', { name: 'Unsaved edits', exact: true });
  await expect(draft).toBeVisible();
  await draft.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(page.locator('.hp-party-panel')).toBeHidden();
  await page.locator('#hp-find-party').click();
  await draft.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await expect.poll(() => order(page)).toEqual(['party']);
  await expect(page.locator('.hp-panel-bar button:visible')).toHaveCount(
    info.project.name === 'mobile' ? (await order(page)).length : 0,
  );
  await expect(page.locator('#hp-party-name')).toHaveCount(1);
  if (info.project.name === 'mobile') {
    const name = await page.locator('#hp-party-name-form').boundingBox(),
      disclosure = await page
        .getByRole('button', { name: 'Collapse Party panel', exact: true })
        .boundingBox();
    expect(name.x + name.width).toBeLessThanOrEqual(disclosure.x);
  }
  await expect(page.locator('.hp-party-overview input')).toHaveCount(0);
  await expect(page.locator('.hp-party-overview dt')).toHaveText([
    'Location',
    'Nearest settlement',
    'Nearest POI',
    'Hexes visited / explored',
    'Week',
  ]);
  await expect(page.locator('.hp-party-overview dl .icon-button')).toHaveCount(0);
  const coverage = page.locator('#hp-party-locate-visited');
  const markers = page.locator('#hp-discovery-pins');
  await coverage.click();
  await expect(markers).toHaveAttribute('aria-pressed', 'true');
  await expectSelection(page, '__party__');
  await markers.click();
  await expect(coverage).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-multi-edit', 'false');
  await page.locator('#hp-party-name').fill('Ash walkers');
  await page.locator('#hp-party-name').press('Enter');
  await expect(page.locator('.hp-journal-rename')).toContainText(
    'Adventurers changed name to Ash walkers.',
  );
  await page.locator('[data-week-page="last"]').click();
  await page.locator('#hp-journal-start').click();
  await page.locator('[data-week-page="first"]').click();
  await expect(page.locator('#hp-journal-week')).toHaveText('Week 1');
  await page.locator('#hp-party-weeks').click();
  await expect(page.locator('#hp-journal-week')).toHaveText('Week 1');
  await page.locator('[data-week-page="next"]').click();
  await expect(page.locator('#hp-journal-week')).toHaveText('Week 2');
  await page.locator('#hp-journal-input').fill('A draft to keep');
  if (info.project.name === 'desktop') {
    const input = page.locator('#hp-journal-input');
    await expect(input).toHaveCSS('resize', 'vertical');
    const before = await input.boundingBox();
    await page.mouse.move(before.x + before.width - 3, before.y + before.height - 3);
    await page.mouse.down();
    await page.mouse.move(before.x + before.width - 3, before.y + before.height + 60, { steps: 8 });
    await page.mouse.up();
    expect((await input.boundingBox()).height).toBeGreaterThan(before.height + 30);
    expect((await input.boundingBox()).height).toBeGreaterThanOrEqual(
      Number.parseFloat(await input.evaluate((node) => getComputedStyle(node).minHeight)),
    );
    const party = await page.locator('.hp-party-panel').boundingBox(),
      side = await page.locator('.hp-side-panels').boundingBox();
    expect(Math.abs(party.height - side.height)).toBeLessThan(1);
    await mapResize(page).dblclick();
    await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '1');
    await mapResize(page).dblclick();
  }
  await page.screenshot({ path: info.outputPath('party-panel.png'), fullPage: true });
  await goToHex(page, '1,0');
  await expect.poll(() => order(page)).toEqual(['inspector']);
  await page.locator('#hp-find-party').click();
  await expect(page.locator('#hp-party-name')).toHaveValue('Ash walkers');
  await expect(page.locator('#hp-journal-input')).toHaveValue('A draft to keep');
  await page.reload();
  await page.locator('#hp-find-party').click();
  await expect(page.locator('#hp-party-name')).toHaveValue('Ash walkers');
  expect(errors).toEqual([]);
});

test('party links replace the previous Inspector tile with the destination preview', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: 'Open Hex Explorer', exact: true }).click();
  const preview = page.locator('#hp-hex-preview');
  async function showPreviousTile() {
    await goToHex(page, '0,1');
    await expect(preview).toHaveAttribute('alt', /Open water/);
    const source = await preview.getAttribute('src');
    await page.locator('#hp-find-party').click();
    return source;
  }
  async function expectDestination(key, previous) {
    await expectSelection(page, key);
    await expect(page.locator('[data-hex-key]')).toHaveAttribute('data-hex-key', key);
    const name = await page.locator('#hp-inspector-title').textContent();
    await expect(preview).toHaveAttribute('alt', `Isometric view of ${name}`);
    await expect.poll(async () => (await preview.getAttribute('src')) !== previous).toBe(true);
    await expect.poll(() => preview.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  }
  for (const [control, key] of [
    ['poi', '-1,0'],
    ['settlement', '0,0'],
    ['position', '0,0'],
  ]) {
    const previous = await showPreviousTile();
    const canvas = page.locator('#hp-scene canvas');
    const partyZoom = await canvas.getAttribute('data-zoom');
    await page.locator('#hp-out').click();
    await expect(canvas).not.toHaveAttribute('data-zoom', partyZoom);
    await page.locator(`#hp-party-locate-${control}`).click();
    await expectDestination(key, previous);
    await expect(canvas).toHaveAttribute('data-zoom', partyZoom);
  }
  const previous = await showPreviousTile();
  const input = page.locator('#hp-journal-input');
  await input.fill('$1,0');
  await input.press('Tab');
  await page.locator('#hp-journal-add').click();
  await page.locator('#hp-journal-entries [data-mention-type="hex"]').click();
  await expectDestination('1,0', previous);
  await showPreviousTile();
  const beforeSearch = await preview.getAttribute('src');
  await goToHex(page, '0,-1');
  await expectDestination('0,-1', beforeSearch);
  expect(errors).toEqual([]);
});

test('folding and map widths remain campaign-local', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop saved column layouts');
  await page.addInitScript(() => {
    if (sessionStorage.getItem('test:panel-layout')) return;
    localStorage.setItem(
      'wilderness-almanac:ui-v1',
      JSON.stringify({
        version: 1,
        campaignPanels: {
          one: { sidePanelsFolded: true },
          two: { mapSplit: 0.5, sidePanelsFolded: false },
        },
      }),
    );
    sessionStorage.setItem('test:panel-layout', '1');
  });
  await page.goto('/');
  const base = {
    seed: 'heliotest',
    generatorVersion: 10,
    variant: 0,
    createdAt: '2026-10-28T12:00:00.000Z',
    colors: ['#cdab8f', '#0b365e', '#11b329'],
    paletteName: 'Forbidden Lands',
    iconKey: '0,0',
  };
  await seedCampaigns(page, [
    { ...base, id: 'one', name: 'One' },
    { ...base, id: 'two', name: 'Two' },
  ]);
  await page.goto('/');
  await page.getByRole('button', { name: 'Enter One', exact: true }).click();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '1');
  await expect.poll(() => order(page)).toEqual(['inspector']);
  await mapResize(page).press('Enter');
  await mapResize(page).press('Home');
  const first = (await page.locator('.hp-map-panel').boundingBox()).width;
  await page.locator('#hp-back-menu').click();
  await page.getByRole('button', { name: 'Enter Two', exact: true }).click();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '0');
  await expect.poll(() => order(page)).toEqual(['inspector']);
  expect((await page.locator('.hp-map-panel').boundingBox()).width).toBeGreaterThan(first + 50);
  await page.locator('#hp-back-menu').click();
  await page.getByRole('button', { name: 'Enter One', exact: true }).click();
  await expect
    .poll(async () => Math.abs((await page.locator('.hp-map-panel').boundingBox()).width - first))
    .toBeLessThan(2);
  await page.reload();
  await expect(page.locator('#hp-scene canvas')).toBeVisible();
  await expect
    .poll(async () => Math.abs((await page.locator('.hp-map-panel').boundingBox()).width - first))
    .toBeLessThan(2);
});
