import { test, expect, openCampaign } from './fixtures.js';

const controlGeometry = (page) =>
  page.locator('.icon-button').evaluateAll((buttons) =>
    buttons
      .filter((button) => button.getClientRects().length && !button.closest('[hidden]'))
      .map((button) => {
        const rect = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        const icon = button.querySelector('.ui-icon')?.getBoundingClientRect();
        return {
          name: button.id || button.getAttribute('aria-label'),
          width: rect.width,
          height: rect.height,
          padding: style.padding,
          iconFits:
            !icon ||
            (icon.left >= rect.left &&
              icon.right <= rect.right &&
              icon.top >= rect.top &&
              icon.bottom <= rect.bottom),
        };
      }),
  );

async function expectSquareControls(page) {
  for (const button of await controlGeometry(page)) {
    expect(button.width, `${button.name} is square`).toBeCloseTo(button.height, 1);
    expect(button.padding, `${button.name} has no padding`).toBe('0px');
    expect(button.iconFits, `${button.name} contains its icon`).toBe(true);
  }
}

test('Edit mode keeps two rows of three equal-width actions', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?seed=heliotest&generator=10');
  if (isMobile) await page.locator('#hp-inspector-title').tap();
  await page.locator('#hp-hex-edit').click();
  const sizes = isMobile
    ? [
        [320, 844, 16],
        [390, 844, 16],
      ]
    : [
        [761, 900, 16],
        [1280, 900, 16],
        [1920, 1080, 32],
      ];
  for (const [width, height, fontSize] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = `${size}px`;
    }, fontSize);
    const rows = page.locator('.hp-inspector-edit-actions:visible');
    await expect(rows).toHaveCount(2);
    for (const row of await rows.all()) {
      const boxes = await row
        .locator('button')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()));
      expect(boxes).toHaveLength(3);
      for (const box of boxes) {
        expect(box.width).toBeCloseTo(boxes[0].width, 1);
        expect(box.y).toBeCloseTo(boxes[0].y, 1);
      }
    }
    await expectSquareControls(page);
  }
  if (isMobile) return;
  await page.evaluate(() => (document.documentElement.style.fontSize = '16px'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#hp-batch-off').click();
  await page
    .getByRole('separator', { name: 'Resize map and side panels', exact: true })
    .press('End');
  await expect(page.locator('.hp-inspector-panel')).toHaveClass(/is-side-collapsed/);
  await expectSquareControls(page);
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-panel-rails', '1');
});

test('mobile fixed appearance bar survives viewport boundaries', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'touch workspace geometry');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCampaign(page, { expandInspector: false });
  for (const [width, height] of [
    [320, 844],
    [390, 844],
    [640, 900],
    [760, 900],
    [1024, 500],
  ]) {
    await page.setViewportSize({ width, height });
    {
      const palette = await page.locator('.hp-palette').boundingBox();
      for (const selector of ['#hp-preset', '#hp-time-of-day', '#hp-appearance-settings']) {
        const box = await page.locator(selector).boundingBox();
        expect(box.x, selector).toBeGreaterThanOrEqual(palette.x);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(palette.x + palette.width);
      }
      await expectSquareControls(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
  await page.locator('#hp-expand-map').click();
  await expect(page.locator('.hp-side-panels')).toBeHidden();
  await expect(page.locator('.hp-map-options')).toBeHidden();
  await expect(page.locator('#hp-expand-map')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.hp-side-panels')).toBeVisible();
});

test('shared icon controls preserve disabled, keyboard-focus and hidden states', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCampaign(page);
  const out = page.locator('#hp-out');
  await page.keyboard.press('Tab');
  await out.focus();
  await expect(out).toHaveCSS('outline-style', 'solid');
  await expect(out).toHaveCSS('outline-width', '2px');
  await expect(page.locator('#hp-loading')).toBeHidden();
  await page.locator('#hp-back-menu').click();
  await page.locator('#open-settings').click();
  await page.locator('#open-palette-manager').click();
  const remove = page.locator('#delete-palette');
  await expect(remove).toBeDisabled();
  await expect(remove).toHaveCSS('opacity', '0.45');
  await expect(page.locator('#palette-manager-message')).toBeHidden();
  await expect(page.locator('#close-palette-manager')).toHaveCSS('padding', '0px');
});
