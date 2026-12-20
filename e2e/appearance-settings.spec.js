import { test, expect } from '@playwright/test';

const open = (page) => page.getByRole('button', { name: 'Appearance', exact: true }).click();
const choose = (page, group, value) =>
  page.locator(`#settings-${group} input[value="${value}"]`).check();
const savedUI = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('wilderness-almanac:ui-v1')));

async function enter(page, variant = 0) {
  await page.goto(`/?seed=heliotest&generator=10&variant=${variant}`);
  await expect(page.locator('#hp-scene canvas')).toBeVisible();
}
async function alphaAtCorner(image) {
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', /^data:image\/png/);
  return image.evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, 1, 1).data[3];
  });
}

test('Appearance applies immediately and keeps campaign choices separate from defaults', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enter(page);
  expect(await alphaAtCorner(page.locator('#hp-find-party-preview'))).toBe(0);
  const before = await page.locator('#hp-scene canvas').evaluate((x) => x.clientHeight);
  await expect(page.locator('#hp-toggle-settings')).toHaveCount(0);
  await expect(page.locator('#hp-preset option[value="save-new"]')).toHaveCount(0);
  await open(page);
  await expect(page.locator('#settings-title')).toHaveText('Appearance');
  await expect(page.locator('#settings-dialog input[type=file]')).toHaveCount(0);
  await expect(page.locator('#settings-regenerate, #settings-panel-order')).toHaveCount(0);
  await expect(page.locator('#settings-motion')).toBeChecked();
  const surface = (node) => getComputedStyle(node).getPropertyValue('--c-surface');
  expect(await page.locator('#settings-dialog').evaluate(surface)).toBe(
    await page.locator('#campaign-workspace').evaluate(surface),
  );
  await expect(page.locator('#settings-dialog .dialog-actions')).toHaveCount(0);
  const message = page.locator('#settings-message');
  await choose(page, 'theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(message).toHaveText('Theme changed to light.');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await open(page);
  await expect(message).toBeEmpty();
  await page.locator('#settings-motion').uncheck();
  await expect(message).toHaveText('Animation turned off.');
  await choose(page, 'time-increment', 'day');
  await expect(message).toHaveText('Time increment changed to day.');
  await choose(page, 'time', 'night');
  await expect(message).toHaveText('Time of day changed to night.');
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-time-of-day', 'night');
  await choose(page, 'art-style', 'pixelart');
  await expect(message).toHaveText('Map art style changed to Pixelart.');
  await expect(page.locator('#hp-scene canvas')).toHaveAttribute('data-art-style', 'pixelart');
  await page.locator('#settings-palette').selectOption('moss');
  await expect(message).toHaveText('Palette changed to Moss & bone.');
  await expect(page.locator('#hp-preset')).toHaveValue('moss');
  await expect(page.locator('#settings-dialog')).toBeVisible();
  await page.locator('#settings-close').click();
  expect(await page.locator('#hp-scene canvas').evaluate((x) => x.clientHeight)).toBe(before);
  const prefs = await savedUI(page),
    id = Object.keys(prefs.campaignSettings)[0];
  expect(prefs.campaignSettings[id]).toEqual({
    motion: false,
    timeIncrement: 'day',
  });
  expect(prefs.motion).toBe(true);
  expect(prefs.timeIncrement).toBe('week');
  expect(prefs.journalFirst).toBeUndefined();
  expect(await alphaAtCorner(page.locator('#hp-find-party-preview'))).toBe(0);
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: 'Open Hex Explorer', exact: true }).click();
  expect(await alphaAtCorner(page.locator('#hp-hex-preview'))).toBe(0);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await open(page);
  await expect(page.locator('#settings-motion')).not.toBeChecked();
  await page.locator('#settings-close').click();
  await page.locator('#hp-back-menu').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('#open-settings').click();
  await expect(page.locator('#settings-palette')).toHaveValue('classic');
  await expect(page.locator('#settings-time input[value="dawn"]')).toBeChecked();
  await expect(page.locator('#settings-art-style input[value="low-poly"]')).toBeChecked();
  await expect(page.locator('#settings-motion')).toBeChecked();
  await expect(page.locator('#settings-title')).toHaveText('Appearance');
  await page.locator('#settings-close').click();
  await enter(page, 2);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await open(page);
  await expect(page.locator('#settings-time-increment input[value="week"]')).toBeChecked();
  await page.locator('#settings-close').click();
  const dimensions = await page.evaluate(() => ({
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBe(dimensions.width);
  expect(errors).toEqual([]);
});

test('built-in swatches create editable copies and campaign palette selection leaves defaults intact', async ({
  page,
}) => {
  await enter(page);
  await open(page);
  await page.locator('#open-palette-manager').click();
  await expect(page.locator('#default-palette')).toHaveText('Use palette');
  const row = page.locator('.palette-row[data-id="forbidden"]');
  const swatch = row.locator('input[type="color"]').first();
  const original = await swatch.inputValue();
  await swatch.evaluate((x) => {
    x.value = '#abcdef';
    x.dispatchEvent(new Event('input', { bubbles: true }));
    x.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(row.locator('input[type="color"]').first()).toHaveValue(original);
  const copy = page.locator('.palette-row.is-custom').last();
  await expect(copy.locator('input[type="color"]').first()).toHaveValue('#abcdef');
  const id = await copy.getAttribute('data-id');
  await copy
    .locator('input[type="color"]')
    .nth(1)
    .evaluate((x) => {
      x.value = '#123456';
      x.dispatchEvent(new Event('input', { bubbles: true }));
      x.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await expect(page.locator('.palette-row.is-custom')).toHaveCount(1);
  await page.locator('#close-palette-manager').click();
  await expect(page.locator('#settings-palette')).toHaveValue(id);
  await expect(page.locator('#settings-palette option[value="custom"]')).toHaveCount(0);
  await page.locator('#settings-close').click();
  await expect(page.locator('#settings-dialog')).toBeHidden();
  await expect(page.locator('#hp-preset')).toHaveValue(id);
  await page.locator('#hp-back-menu').click();
  await page.locator('#open-settings').click();
  await expect(page.locator('#settings-palette')).toHaveValue('classic');
});

test('animation alone leaves the journal unit inherited', async ({ page }) => {
  await enter(page);
  await open(page);
  await page.locator('#settings-motion').uncheck();
  await page.locator('#settings-close').click();
  await expect(page.locator('#settings-dialog')).toBeHidden();
  expect(Object.values((await savedUI(page)).campaignSettings)).toEqual([{ motion: false }]);
});
