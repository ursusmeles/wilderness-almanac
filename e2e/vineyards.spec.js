import { goToHex } from './map-navigation.js';
import { test, expect, openCampaign, library } from './fixtures.js';

test('Edit mode offers vineyards for one or more hexes and preserves saves after shuffling', async ({
  page,
}) => {
  await openCampaign(page);
  await page.locator('#hp-hex-edit').click();
  const terrain = page.locator('#hp-batch-terrain');
  const options = await terrain
    .locator('option')
    .evaluateAll((nodes) => nodes.map((node) => node.value));
  expect(options[options.indexOf('farmlands') + 1]).toBe('vineyards');
  await terrain.selectOption('vineyards');
  await page.locator('#hp-batch-elevation').selectOption('0');
  await page.locator('#hp-batch-settlement').selectOption('');
  await page.locator('#hp-batch-poi').selectOption('');
  await page.locator('#hp-batch-apply').click();
  await expect(terrain.locator('option').first()).toHaveText(/vineyards/i);
  await expect
    .poll(async () => (await library(page)).campaigns[0].hexEdits?.cells['0,0']?.cropStyle)
    .toBe('vineyard');
  await page.locator('#hp-batch-shuffle').click();
  await expect(terrain.locator('option').first()).toHaveText(/farmlands/i);
  await expect
    .poll(async () => (await library(page)).campaigns[0].hexEdits?.cells['0,0']?.cropStyle)
    .toBeUndefined();
  await goToHex(page, '1,0');
  await expect(page.locator('#hp-batch-count')).toHaveText('2 hexes selected');
  await page.locator('#hp-batch-terrain').selectOption('vineyards');
  await page.locator('#hp-batch-elevation').selectOption('1');
  await page.locator('#hp-batch-settlement').selectOption('');
  await page.locator('#hp-batch-poi').selectOption('');
  await page.locator('#hp-batch-apply').click();
  for (const key of ['0,0', '1,0']) {
    await expect
      .poll(async () => (await library(page)).campaigns[0].hexEdits?.cells[key]?.cropStyle)
      .toBe('vineyard');
  }
  await page.locator('#hp-batch-off').click();
  await expect(page.locator('#hp-inspector-title')).toHaveText(/vineyards/i);
  await page.reload();
  await expect(page.locator('#hp-scene canvas')).toBeVisible();
  await goToHex(page, '0,0');
  await expect(page.locator('#hp-inspector-title')).toHaveText(/vineyards/i);
});
