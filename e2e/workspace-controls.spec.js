import { goToHex, expectSelection } from './map-navigation.js';
import { test, expect, library, openCampaign } from './fixtures.js';
import { partyDestinations } from '../src/application/party-navigation.js';
import { createTopology } from '../src/map-data.js';

test('fog toggles keep their label, framing, focus and unrelated controls stable', async ({
  page,
}) => {
  await openCampaign(page, { expandInspector: false });
  const fog = page.getByRole('switch', { name: 'Fog of war', exact: true });
  await fog.focus();
  await page.evaluate(() => {
    const fog = document.querySelector('#hp-fog');
    const controls = ['#hp-fog', '#hp-back-menu', '#hp-find-party', '#hp-time-of-day'].map(
      (selector) => document.querySelector(selector),
    );
    const content = [...fog.childNodes];
    const sample = () => ({
      label: fog.textContent.trim(),
      sameNodes: content.every((node, index) => fog.childNodes[index] === node),
      busy: fog.getAttribute('aria-busy'),
      controls: controls.map((control) => ({
        bounds: control.getBoundingClientRect().toJSON(),
        disabled: control.disabled,
        opacity: getComputedStyle(control).opacity,
      })),
    });
    window.fogFeedback = { before: sample(), samples: [] };
    const observer = new MutationObserver(() => {
      window.fogFeedback.samples.push(sample());
    });
    observer.observe(fog, { subtree: true, childList: true, attributes: true });
  });
  const canvas = page.locator('#hp-scene canvas');
  const zoom = await canvas.getAttribute('data-zoom');
  const announcement = await page.locator('#hp-announcement').textContent();
  for (const enabled of [true, false]) {
    await fog.press('Space');
    await expect(fog).toHaveAttribute('aria-checked', String(enabled));
    await expect(fog).not.toHaveAttribute('aria-busy');
    await expect(fog).toBeFocused();
    await expect(canvas).toHaveAttribute('data-zoom', zoom);
    await expect(page.locator('#hp-announcement')).toHaveText(announcement);
  }
  const { before, samples } = await page.evaluate(() => window.fogFeedback);
  expect(before.label).toBe('Fog of war');
  expect(samples.length).toBeGreaterThan(0);
  for (const sample of samples) {
    expect(sample.label).toBe(before.label);
    expect(sample.sameNodes).toBe(true);
    expect(sample.busy).toBeNull();
    expect(sample.controls).toEqual(before.controls);
  }
});

test('party shortcuts preserve framing, ignore editing and repeated keys, and retain Inspector navigation', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop keyboard controls');
  await openCampaign(page);
  await page.locator('#hp-find-party').click();
  const canvas = page.locator('#hp-scene canvas');
  const initial = (await library(page)).campaigns[0].partyToken.key;
  const destination = partyDestinations(initial, createTopology().cells)[0];
  const zoom = await canvas.getAttribute('data-zoom');
  await page.keyboard.press(destination.shortcut);
  await expect
    .poll(async () => (await library(page)).campaigns[0].partyToken.key)
    .toBe(destination.key);
  await expectSelection(page, '__party__');
  await expect(canvas).toHaveAttribute('data-zoom', zoom);
  expect((await library(page)).campaigns[0].hexEdits.cells[destination.key].visited).toBe(true);

  await page.locator('#hp-party-name').focus();
  await page.keyboard.press('w');
  await page.keyboard.press('Escape');
  await canvas.dispatchEvent('keydown', { key: 'w', repeat: true });
  await canvas.dispatchEvent('keydown', { key: 'w', ctrlKey: true });
  expect((await library(page)).campaigns[0].partyToken.key).toBe(destination.key);

  await page.locator('#hp-party-locate-position').click();
  await expectSelection(page, destination.key);
  await expect(page.locator('#hp-announcement')).toContainText('Showing');
});

test('Find party retains the dirty-draft guard and viewport controls restore focus and layout', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop Inspector draft');
  await openCampaign(page);
  await page.locator('#hp-hex-edit').click();
  const terrain = page.getByRole('combobox', { name: 'Terrain', exact: true });
  await terrain.selectOption((await terrain.inputValue()) === 'meadow' ? 'wetlands' : 'meadow');
  const canvas = page.locator('#hp-scene canvas');
  const zoom = await canvas.getAttribute('data-zoom');
  await page.locator('#hp-find-party').click();
  const dialog = page.getByRole('dialog', { name: 'Unsaved edits', exact: true });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('-');
  await expect(canvas).toHaveAttribute('data-zoom', zoom);
  await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expectSelection(page, '0,0');
  await page.locator('#hp-find-party').click();
  await dialog.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await expectSelection(page, '__party__');
  await expect(canvas).toBeFocused();
  for (const key of ['+', '-', 'ArrowLeft']) {
    await page.keyboard.press(key);
    await expect(canvas).toHaveCSS('outline-style', 'none');
  }

  const time = page.locator('#hp-time-of-day');
  await expect(page.locator('.hp-palette #hp-time-of-day')).toBeVisible();
  await time.focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(time).toBeHidden();
  await expect(page.locator('.hp-mobile-map-controls #hp-appearance-settings')).toBeFocused();
  await page.locator('#hp-expand-map').click();
  await expect(page.locator('.hp-side-panels')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.hp-side-panels')).toBeVisible();
});

test('mobile party placement selects first and moves only after tapping the token and confirming', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'mobile party placement');
  await openCampaign(page, { expandInspector: false });
  const initial = (await library(page)).campaigns[0].partyToken.key;
  const canvas = page.locator('#hp-scene canvas');
  const dialog = page.locator('#hp-move-party-dialog');
  const move = page.getByRole('button', { name: 'Move party here' });
  const tapDestination = async () => {
    await page.locator('#hp-find-party').click();
    await expect(move).toBeHidden();
    const box = await canvas.boundingBox();
    await canvas.tap({ position: { x: box.width * 0.78, y: box.height / 2 } });
    await expect(move).toBeVisible();
    await expect(dialog).toBeHidden();
    expect((await library(page)).campaigns[0].partyToken.key).toBe(initial);
    await move.tap();
    await expect(dialog).toBeVisible();
  };
  await tapDestination();
  await page.locator('#hp-move-party-confirm').dispatchEvent('click', { detail: 1 });
  await expect(dialog).toBeVisible();
  expect((await library(page)).campaigns[0].partyToken.key).toBe(initial);
  await page.locator('#hp-move-party-cancel').click();
  await expect(dialog).toBeHidden();
  const destination = await page.locator('#campaign-workspace').getAttribute('data-selected');
  expect(destination).not.toBe(initial);
  expect(destination).not.toBe('__party__');
  expect((await library(page)).campaigns[0].partyToken.key).toBe(initial);

  await page.locator('#hp-fog').click();
  await tapDestination();
  await page.locator('#hp-move-party-confirm').focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect
    .poll(async () => (await library(page)).campaigns[0].partyToken.key)
    .toBe(destination);
  expect((await library(page)).campaigns[0].hexEdits.cells[destination].visited).toBe(true);
  await expect(move).toBeHidden();
  await expect(canvas).toBeFocused();
});

test('mobile map actions follow zoom and expanded map shortcuts stay usable', async ({
  page,
  isMobile,
}, info) => {
  test.skip(!isMobile, 'mobile map controls');
  await page.goto('/?seed=heliotest&generator=10');
  const tools = page.locator('.hp-journal-tools');
  const explore = page.locator('#hp-explore-map');
  const move = page.locator('#hp-move-map');
  await expect(explore).toBeVisible();
  await expect(move).toBeHidden();
  await expect(tools).toBeHidden();
  await goToHex(page, '-1,1');
  await expect(move.locator('img')).toBeVisible();
  expect((await move.boundingBox()).x).toBeLessThan((await explore.boundingBox()).x);
  for (let i = 0; i < 3; i++) await page.locator('#hp-out').tap();
  await expect(explore).toBeHidden();
  await expect(move).toBeHidden();
  await page.locator('#hp-in').tap();
  await expect(explore).toBeVisible();
  await page.locator('#hp-expand-map').tap();
  await expect(tools).toBeVisible();
  await expect(move).toBeVisible();
  await page.screenshot({ path: info.outputPath('expanded-actions.png') });
  for (const name of ['Ask oracle', 'Draw an abstract']) {
    await tools.getByRole('button', { name }).tap();
    await page.locator('#hp-journal-reveal[open] .primary-button').tap();
    await expectSelection(page, '-1,1');
  }
  await page.locator('#hp-expand-map').tap();
  await expect(tools).toBeHidden();
});

test('touch help keeps adjacent controls clear while warnings and keyboard help stay available', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile', 'touch input');
  await openCampaign(page, { expandInspector: false });
  const tooltip = page.locator('#control-tooltip');
  const party = page.locator('#hp-find-party');
  for (const control of [party, page.locator('#hp-fog'), page.locator('#hp-in')]) {
    await control.tap();
    await expect(tooltip).toBeHidden();
  }
  await page.keyboard.press('Tab');
  await party.focus();
  await expect(tooltip).toBeVisible();
  await expect(party).toHaveAttribute('aria-describedby', /control-tooltip/);
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();

  await page.locator('#hp-back-menu').tap();
  await expect(page.locator('.campaign-enter')).toBeFocused();
  await page.locator('#open-settings').tap();
  const save = page.locator('#settings-save');
  await expect(save).toBeDisabled();
  await save.scrollIntoViewIfNeeded();
  const bounds = await save.boundingBox();
  await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText('No changes made');
  await page.locator('#settings-art-style input[value="pixelart"]').tap();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText('Warning: uses more resources.');
  await expect(page.locator('#settings-art-style input[value="pixelart"]')).toHaveAttribute(
    'aria-describedby',
    'settings-pixelart-warning',
  );
});

test('search below discovery markers opens Party and visited hexes and navigates by name or coordinates', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/?seed=heliotest&generator=10');
  const search = page.locator('#hp-go-to');
  const input = page.locator('#hp-go-to-query');
  const results = page.locator('#hp-go-to-results');
  await expect(page.locator('#hp-scene canvas')).toHaveAttribute('data-render-state', 'ready');
  const pins = await page.locator('#hp-discovery-pins').boundingBox();
  const box = await search.boundingBox();
  expect(box.x).toBe(pins.x);
  expect(box.y).toBeGreaterThanOrEqual(pins.y + pins.height);
  if (isMobile) await page.locator('#hp-expand-map').tap();
  await search.click();
  if (isMobile) await expect(input).not.toBeFocused();
  else await expect(input).toBeFocused();
  await expect(page.locator('#hp-selection')).toHaveCount(0);
  const surface = (node) => getComputedStyle(node).getPropertyValue('--c-surface');
  expect(await page.locator('#hp-go-to-dialog').evaluate(surface)).toBe(
    await page.locator('#campaign-workspace').evaluate(surface),
  );
  await expect(results).toContainText('Party');
  await expect(results).toContainText('Last visited');
  await page.screenshot({ path: info.outputPath('search.png'), scale: 'css' });
  await input.fill('town');
  await expect(results.locator('button').first()).toContainText(/Town/i);
  await input.fill('Region');
  const label = await results.locator('[data-key="1,0"]').textContent();
  await input.fill(label.split(' · ')[1].replace(' ', ''));
  await results.getByText(label, { exact: true }).click();
  await expectSelection(page, '1,0');
  await expect(input).toBeHidden();
  const canvas = page.locator('#hp-scene canvas');
  const zoom = await canvas.getAttribute('data-zoom');
  await page.locator('#hp-out').click();
  await expect(canvas).not.toHaveAttribute('data-zoom', zoom);
  await search.click();
  await results.getByText(/^Party/).click();
  await expect(canvas).toHaveAttribute('data-zoom', zoom);
  await expectSelection(page, '__party__');
  if (isMobile) {
    await page.locator('#hp-expand-map').tap();
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [640, 360],
    ]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(async () => {
          const button = await search.boundingBox();
          const expand = await page.locator('#hp-expand-map').boundingBox();
          return (
            button.y + button.height + 2 <= expand.y &&
            button.width === expand.width &&
            button.height === expand.height &&
            button.x === expand.x
          );
        })
        .toBe(true);
    }
    await page.screenshot({ path: info.outputPath('short-landscape.png'), scale: 'css' });
  }
});

test('mobile headers reveal content and a long press starts Edit mode with one hex', async ({
  page,
  isMobile,
}, info) => {
  test.skip(!isMobile, 'touch layout');
  await page.goto('/?seed=heliotest&generator=10');
  await expect(page.locator('#hp-scene canvas')).toHaveAttribute('data-render-state', 'ready');
  await page.locator('#hp-inspector-title').tap();
  await expect(page.locator('#hp-inspector-body')).toBeInViewport();
  await expectSelection(page, '0,0');
  await page.locator('#hp-inspector-title').tap();
  await expect(page.locator('#hp-scene canvas')).toBeInViewport({ ratio: 0.99 });
  await page.locator('#hp-expand-map').tap();
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 249, y: 441 }],
  });
  await expect(page.locator('#hp-mobile-count')).toHaveText('1 selected');
  await expect(page.locator('#campaign-workspace')).not.toHaveAttribute('data-selected', '0,0');
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.screenshot({ path: info.outputPath('multiselect.png'), scale: 'css' });
  await expect(page.locator('#hp-mobile-batch')).toBeVisible();
  await page.locator('#hp-mobile-edit').tap();
  await expect(page.locator('#hp-batch-count')).toBeInViewport();
  await expect(page.locator('#hp-batch-count')).toHaveText('1 hex selected');
  await page.locator('#hp-inspector-title').tap();
  await page.locator('#hp-expand-map').tap();
  await page.locator('#hp-mobile-done').tap();
  await expect(page.locator('#hp-mobile-batch')).toBeHidden();
  await expect(page.locator('#hp-expand-map')).toHaveAttribute('aria-pressed', 'true');
});

test('search finds public discoveries and notes while fog protects unvisited hexes', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/?seed=heliotest&generator=10');
  const hex = page.locator('#hp-tracker-body');
  await goToHex(page, '1,0');
  if (isMobile) await page.locator('#hp-inspector-title').tap();
  const dialog = page.locator('.hp-hex-dialog[open]');
  for (const [action, text] of [
    ['Add note', 'Sunken barge'],
    ['Add discovery', 'A lost signet ring.'],
  ]) {
    await hex.getByRole('button', { name: action, exact: true }).click();
    await dialog.locator('textarea').fill(text);
    await dialog.getByRole('button', { name: action, exact: true }).click();
    if (action === 'Add discovery') await page.locator('#exploration-continue').click();
  }
  await goToHex(page, '0,0');
  for (const fog of [false, true]) {
    if (fog) await page.locator('#hp-fog').click();
    await page.locator('#hp-go-to').click();
    for (const text of ['barge', 'signet']) {
      await page.locator('#hp-go-to-query').fill(text);
      const results = page.locator('#hp-go-to-results');
      if (fog) await expect(results).toHaveText('No matching hexes.');
      else await expect(results.locator('button[data-key="1,0"]')).toContainText(text);
    }
    if (!fog)
      await page.screenshot({ path: info.outputPath('search-discovery.png'), scale: 'css' });
    await page.locator('#hp-go-to-close').click();
  }
});
