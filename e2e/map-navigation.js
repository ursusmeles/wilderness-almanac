import { expect } from '@playwright/test';

export async function goToHex(page, key) {
  await page.locator('#hp-go-to').click();
  // Keys are axial, whereas the search box takes region-local coordinates.
  await page.locator('#hp-go-to-query').fill('Region #');
  await page.locator(`#hp-go-to-results button[data-key="${key}"]`).click();
}
export async function expectSelection(page, key) {
  const root = page.locator('#campaign-workspace');
  if (key === '__party__') await expect(root).toHaveAttribute('data-inspector-mode', 'party');
  else {
    await expect(root).toHaveAttribute('data-inspector-mode', 'hex');
    await expect(root).toHaveAttribute('data-selected', key);
  }
}

export async function setVisited(page, visited) {
  await page.locator('#hp-hex-edit').click();
  await page.locator('#hp-batch-visited').selectOption(String(visited));
  await page.locator('#hp-batch-apply').click();
  await expect(page.locator('#campaign-workspace')).not.toHaveAttribute('aria-busy', 'true');
  await page.locator('#hp-batch-off').click();
}
