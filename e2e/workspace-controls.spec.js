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
  await expect(page.locator('#hp-selection')).toHaveValue('__party__');
  await expect(canvas).toHaveAttribute('data-zoom', zoom);
  expect((await library(page)).campaigns[0].hexEdits.cells[destination.key].visited).toBe(true);

  await page.locator('#hp-party-name').focus();
  await page.keyboard.press('w');
  await page.keyboard.press('Escape');
  await canvas.dispatchEvent('keydown', { key: 'w', repeat: true });
  await canvas.dispatchEvent('keydown', { key: 'w', ctrlKey: true });
  expect((await library(page)).campaigns[0].partyToken.key).toBe(destination.key);

  await page.locator('#hp-party-locate-position').click();
  await expect(page.locator('#hp-selection')).toHaveValue(destination.key);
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
  await expect(page.locator('#hp-selection')).toHaveValue('0,0');
  await page.locator('#hp-find-party').click();
  await dialog.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await expect(page.locator('#hp-selection')).toHaveValue('__party__');
  await expect(canvas).toBeFocused();

  const time = page.locator('#hp-time-of-day');
  await expect(page.locator('.hp-palette #hp-time-of-day')).toBeVisible();
  await time.focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.hp-palette #hp-time-of-day')).toBeVisible();
  await expect(time).toBeFocused();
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
  const destination = await page.locator('#hp-selection').inputValue();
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
  await page.locator('#hp-selection').selectOption('-1,1');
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
    await expect(page.locator('#hp-selection')).toHaveValue('-1,1');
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
