import { test, expect } from '@playwright/test';
import { goToHex } from './map-navigation.js';
test('Hex Explorer merges metadata and exploration, and edits one or more hexes', async ({
  page,
  isMobile,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=heliotest&generator=10');
  const root = page.locator('#campaign-workspace');
  await expect(page.locator('#hp-scene canvas')).toHaveAttribute('data-render-state', 'ready');
  if (isMobile) await page.locator('#hp-inspector-title').tap();
  await expect(page.locator('#hp-inspector-title')).toHaveText(/Town/i);
  await expect(page.locator('#hp-hex-elevation')).toHaveText(/\d/);
  await expect(page.locator('#hp-inspector-body .hp-journal-divider')).toHaveText('Exploration');
  await expect(page.locator('#hp-tracker-body')).toBeVisible();
  await expect(page.locator('#hp-hex-preview')).toBeVisible();
  await page.screenshot({ path: info.outputPath('explorer.png'), scale: 'css' });
  await page.locator('#hp-hex-reveal').click();
  await expect(page.locator('#hp-hex-icon')).toBeVisible();
  await page.locator('#hp-hex-edit').click();
  await expect(page.locator('#hp-inspector-title')).toHaveText('Edit mode');
  await expect(page.locator('#hp-batch-count')).toHaveText('1 hex selected');
  await page.screenshot({ path: info.outputPath('edit.png'), scale: 'css' });
  await page.locator('#hp-batch-terrain').selectOption('meadow');
  await page.locator('#hp-close-edit').click();
  const guard = page.getByRole('dialog', { name: 'Unsaved edits' });
  await guard.getByText('Keep editing').click();
  await page.locator('#hp-batch-cancel').click();
  await goToHex(page, '1,0');
  await expect(page.locator('#hp-batch-count')).toHaveText('2 hexes selected');
  await page.locator('#hp-batch-shuffle').click();
  await expect(page.locator('#hp-batch-undo')).toBeEnabled();
  await page.locator('#hp-batch-undo').click();
  await expect(root).not.toHaveAttribute('aria-busy', 'true');
  await page.locator('#hp-batch-off').click();
  await expect(page.locator('#hp-inspector-title')).not.toHaveText('Edit mode');
  expect(errors).toEqual([]);
});
test('Party Journal shows and hides discoveries in place without replacing map View', async ({
  page,
}, info) => {
  await page.goto('/?seed=heliotest&generator=10');
  await page.locator('#hp-explore-map').click();
  await page.locator('#exploration-continue').click();
  await page.locator('#hp-find-party').click();
  const row = page.locator('.hp-journal-explore');
  const list = row.locator('.hp-discovery-list');
  await expect(list).toBeHidden();
  await expect(row.getByText('View discoveries')).toHaveCount(0);
  await row.getByText('Show discoveries').click();
  await expect(list).toBeVisible();
  await page.screenshot({ path: info.outputPath('party.png'), scale: 'css' });
  await row.getByText('Hide discoveries').click();
  await expect(list).toBeHidden();
  await page.locator('#hp-explore-map').click();
  await expect(page.locator('#exploration-window')).toBeVisible();
});
