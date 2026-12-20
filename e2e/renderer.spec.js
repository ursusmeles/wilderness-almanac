import { test, expect, openCampaign } from './fixtures.js';

test('pinching over Explore zooms only the map and leaves the action tappable', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Requires a touch viewport');
  await page.goto('/?seed=heliotest&generator=10');
  const canvas = page.locator('#hp-scene canvas');
  const action = page.locator('#hp-explore-map');
  await expect(canvas).toHaveAttribute('data-render-state', 'ready');
  await expect(action).toBeVisible();
  const box = await action.boundingBox();
  const zoom = async () => Number(await canvas.getAttribute('data-zoom'));
  const initial = await zoom();
  const session = await page.context().newCDPSession(page);
  const pinch = async (distances) => {
    for (const [index, distance] of distances.entries())
      await session.send('Input.dispatchTouchEvent', {
        type: index ? 'touchMove' : 'touchStart',
        touchPoints: [-1, 1].map((sign, id) => ({
          id,
          x: box.x + box.width / 2 + sign * distance,
          y: box.y + box.height / 2,
        })),
      });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  for (let i = 0; i < 3; i++) {
    // Both fingers start on the action, then return from the surrounding map.
    await pinch([24, 36, 48, 60]);
    await expect.poll(zoom).toBeCloseTo(initial * 2.5);
    await pinch([60, 48, 36, 24]);
    await expect.poll(zoom).toBeCloseTo(initial);
    await expect(action).toBeVisible();
    expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
  }
  await session.detach();
  await action.tap();
  await page.locator('#exploration-continue').tap();
  await expect(action).toHaveAccessibleName('View discoveries');
  await action.tap();
  await expect(page.locator('#exploration-window[open]')).toBeVisible();
});

test('renderer controls preserve selection during pan/pinch, clamp zoom and respect focus and reduced motion', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCampaign(page, { expandInspector: false });
  const canvas = page.locator('#hp-scene canvas');
  const selection = page.locator('#campaign-workspace');
  const selected = await selection.getAttribute('data-selected');
  const rect = await canvas.boundingBox();
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  const before = await canvas.screenshot();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y + 20, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(0, 0);
  expect(await selection.getAttribute('data-selected')).toBe(selected);
  expect(await canvas.screenshot(), 'pan changes the rendered viewpoint').not.toEqual(before);

  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -10000);
  await expect(canvas).toHaveAttribute('data-zoom', '12');
  await page.mouse.wheel(0, 10000);
  await expect(canvas).toHaveAttribute('data-zoom', '0.7');
  await page.keyboard.press('=');
  await expect(canvas).toHaveAttribute('data-zoom', '0.84');
  if (testInfo.project.name === 'mobile') {
    await page.locator('#hp-go-to').tap();
    await page.locator('#hp-go-to-query').focus();
  } else await page.locator('#hp-preset').focus();
  await page.keyboard.press('-');
  await expect(canvas).toHaveAttribute('data-zoom', '0.84');
  if (testInfo.project.name === 'mobile') await page.locator('#hp-go-to-close').tap();
  await page.locator(testInfo.project.name === 'mobile' ? '#hp-expand-map' : '#hp-fog').focus();
  await page.keyboard.press('-');
  await expect(canvas).toHaveAttribute('data-zoom', '0.7');

  await expect(canvas).toHaveAttribute('data-motion', 'still');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(canvas).toHaveAttribute('data-motion', 'ambient');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(canvas).toHaveAttribute('data-motion', 'still');

  if (testInfo.project.name === 'mobile') {
    const active = await selection.getAttribute('data-selected');
    const session = await page.context().newCDPSession(page);
    const points = (distance) => [
      { id: 0, x: x - distance / 2, y },
      { id: 1, x: x + distance / 2, y },
    ];
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points(80),
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points(120),
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Number(await canvas.getAttribute('data-zoom'))).toBeCloseTo(1.05);
    expect(await selection.getAttribute('data-selected')).toBe(active);
    await session.detach();
  }
});
