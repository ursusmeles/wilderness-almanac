import { goToHex, expectSelection } from './map-navigation.js';
import { test, expect } from '@playwright/test';

async function showEntryActions(target, isMobile) {
  if (isMobile) await target.tap();
  else await target.hover();
}

const commands = [
  '/help',
  '/clear',
  '/abstract',
  '/explore',
  '/oracle',
  '/d4',
  '/d6',
  '/d8',
  '/d10',
  '/d12',
  '/d20',
];

test('map and Journal reveal the same Arcana and oracle results without duplicate entries', async ({
  page,
  isMobile,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const diceRequests = new Set();
  page.on('request', (request) => {
    if (request.url().includes('/images/oracle-dice/')) diceRequests.add(request.url());
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?seed=heliotest&generator=10');
  const root = page.locator('#campaign-workspace');
  const tools = root.locator('.hp-journal-tools');
  const journal = root.locator('.hp-journal');
  const dialog = root.locator('#hp-journal-reveal[open]');
  const title = dialog.locator('h2');
  const description = dialog.locator('.hp-reveal-description');
  const prompts = dialog.locator('#hp-reveal-world');
  const sparks = dialog.locator('.hp-reveal-sparks i').first();
  const copy = dialog.locator('.hp-reveal-copy');
  const proceed = dialog.getByRole('button', { name: 'Continue' });
  const input = page.locator('#hp-journal-input');
  await expect(page.locator('#hp-scene canvas')).toHaveAttribute('data-render-state', 'ready');
  await expect.poll(() => diceRequests.size).toBe(6);
  if (isMobile) {
    await expect(tools).toBeHidden();
    await page.locator('#hp-find-party').click();
  } else {
    await expect(tools).toBeVisible();
    await page.screenshot({ path: info.outputPath('map-shortcuts.png') });
  }
  const source = isMobile ? journal : tools;
  // Hold a cold face request to catch the back flipping before the art is ready.
  let releaseFace;
  const pendingFace = new Promise((resolve) => {
    releaseFace = resolve;
  });
  await page.route('**/images/major-arcana/the-fool.png', async (route) => {
    await pendingFace;
    await route.continue();
  });
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await source.getByRole('button', { name: 'Draw an abstract' }).click();
  await expect(root).toHaveAttribute('data-journal-reveal', 'preparing');
  await expect(title).toBeHidden();
  await expect(prompts).toBeHidden();
  const back = dialog.locator('.hp-reveal-back');
  const front = dialog.locator('.hp-reveal-front');
  await expect(back).toHaveAttribute('src', '/images/major-arcana/back.png');
  await back.evaluate((image) => image.decode());
  await expect(back).toBeVisible();
  await expect(front).toBeHidden();
  releaseFace();
  await expect(root).toHaveAttribute('data-journal-reveal', '');
  await expect(sparks).toHaveCSS('animation-name', 'hp-reveal-burst');
  const sides = await dialog.locator('.hp-reveal-card').evaluate((card) => {
    const turns = card.getAnimations({ subtree: true });
    const sideAt = (fraction) => {
      for (const turn of turns) turn.currentTime = turn.effect.getTiming().duration * fraction;
      return [...card.querySelectorAll('img')]
        .filter((img) => getComputedStyle(img).visibility === 'visible')
        .map((img) => img.className);
    };
    return [sideAt(0.1), sideAt(0.35), sideAt(0.37), sideAt(0.65)];
  });
  expect(sides).toEqual([
    ['hp-reveal-back'],
    ['hp-reveal-back'],
    ['hp-reveal-front'],
    ['hp-reveal-front'],
  ]);
  await expect(title).toBeVisible();
  await expect(title).toHaveText('The Fool');
  await expect(description).toHaveText('Beginnings · innocence · recklessness');
  await expect(prompts).toHaveText('Bare feet\nA dare\nSeeds on the wind');
  await expect(proceed).toBeInViewport({ ratio: 1 });
  await expect(front).toHaveAttribute('src', '/images/major-arcana/the-fool.png');
  await expect(copy).toHaveCSS('opacity', '1');
  await page.screenshot({
    path: info.outputPath('arcana.png'),
    scale: 'css',
    animations: 'disabled',
  });
  await page.evaluate(() => {
    Math.random = () => 0.999;
  });
  await dialog.getByRole('button', { name: 'Draw again' }).click();
  await expect(title).toHaveText('The World');
  await expect(description).toHaveText('Belonging · completion · anxiety');
  await expect(prompts).toHaveText('An eclipse\nA ring of islands\nSalt on the lips');
  await proceed.click();
  await source.getByRole('button', { name: 'Ask oracle' }).click();
  await expect(title).toHaveText('6 Yes, and…');
  await expect(description).toBeEmpty();
  await expect(prompts).toBeEmpty();
  const die = dialog.locator('.hp-reveal-die img').first();
  await expect(die).toHaveAttribute('src', '/images/oracle-dice/d6-6.png');
  await expect(sparks).toHaveCSS('animation-name', 'hp-reveal-burst');
  await expect(title).toBeVisible();
  await expect(die).toBeInViewport();
  await expect(copy).toHaveCSS('opacity', '1');
  await page.screenshot({
    path: info.outputPath('oracle.png'),
    scale: 'css',
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  if (!isMobile) {
    await expectSelection(page, '0,0');
    await page.locator('#hp-find-party').click();
  }
  await expect(journal.locator('.hp-journal-abstract')).toHaveCount(1);
  const abstract = journal.locator('.hp-journal-abstract .hp-journal-entry-text');
  const draw =
    'Abstract: The World.\nBelonging, completion, anxiety.\nAn eclipse, a ring of islands, salt on the lips.';
  await expect(abstract).toHaveText(draw);
  await expect(journal.locator('.hp-journal-oracle')).toHaveCount(1);
  await input.fill('/oracle -2 Is the pass clear?');
  await input.press('Enter');
  await expect(description).toHaveText('Is the pass clear?');
  await expect(title).toHaveText('4 Yes, but…');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await dialog.getByRole('button', { name: 'Roll again' }).click();
  await expect(root).not.toHaveAttribute('data-journal-reveal', '');
  await expect(die).toHaveAttribute('src', '/images/oracle-dice/d6-4.png');
  await expect(sparks).toHaveCount(0);
  await proceed.click();
  await page.reload();
  await page.locator('#hp-find-party').click();
  await expect(dialog).toHaveCount(0);
  await expect(abstract).toHaveText(draw);
  await expect(journal.locator('.hp-journal-oracle kbd')).toHaveText(['6', '4']);
  expect(errors).toEqual([]);
});

test('new journal entries collapse earlier oracle and abstract artwork, including reopened results', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/?seed=heliotest&generator=10');
  await page.locator('#hp-find-party').click();
  const log = page.locator('#hp-journal-entries');
  const oracle = log.locator('.hp-journal-oracle');
  const draw = log.locator('.hp-journal-abstract');
  const art = (row) => row.locator('.hp-journal-artwork');
  const toggle = async (row) => {
    const text = row.locator('.hp-journal-entry-text');
    if (isMobile) await text.tap();
    else await text.click();
  };
  async function add(text) {
    await page.locator('#hp-journal-input').fill(text);
    await page.locator('#hp-journal-add').click();
    if (text.startsWith('/')) await page.locator('#hp-journal-reveal .primary-button').click();
  }
  await add('/oracle');
  await expect(art(oracle)).toBeVisible();
  await add('/abstract');
  await expect(art(oracle)).toBeHidden();
  await expect(art(draw)).toBeVisible();
  await toggle(oracle);
  await expect(art(oracle)).toBeVisible();
  await add('We reach the old ford.');
  await add('We cross at dawn.');
  await page.screenshot({ path: info.outputPath('journal-spacing.png'), scale: 'css' });
  await expect(art(oracle)).toBeHidden();
  await expect(art(draw)).toBeHidden();
  await toggle(draw);
  await expect(art(draw)).toBeVisible();
  await page.screenshot({ path: info.outputPath('journal-expanded.png'), scale: 'css' });
  await toggle(draw);
  await expect(art(draw)).toBeHidden();
  await toggle(oracle);
  await expect(art(oracle)).toBeVisible();
});

test('oracle entries show a single result badge with modifiers, copy and reroll preserved', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?seed=heliotest&generator=10');
  await page.locator('#hp-find-party').click();
  const input = page.locator('#hp-journal-input'),
    entries = page.locator('#hp-journal-entries .hp-journal-oracle');
  await page.evaluate(() => {
    window.journalRandom = Math.random;
    Math.random = () => 0.99;
  });
  for (const command of ['/oracle', '/oracle -1 Is it safe?', '/oracle -100']) {
    await input.fill(command);
    await page.locator('#hp-journal-add').click();
    await page.locator('#hp-journal-reveal .primary-button').click();
  }
  await expect(entries.locator('kbd')).toHaveText(['6', '5', '1']);
  await expect(entries.first().locator('.hp-journal-entry-text')).toHaveText('Oracle: 6 Yes, and…');
  await expect(page.locator('#hp-journal-entries')).not.toContainText('d6:');
  await expect(entries.nth(1)).toContainText('Is it safe?');
  await entries.nth(1).focus();
  await entries.nth(1).getByRole('button', { name: 'Copy journal entry' }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replaceAll('\r\n', '\n')).toBe('Is it safe?\nOracle: 5 Yes.');
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await entries.nth(1).focus();
  await entries.nth(1).getByRole('button', { name: 'Reroll journal entry' }).click();
  await page.locator('#hp-journal-reveal .primary-button').click();
  await expect(entries.nth(1).locator('kbd')).toHaveText('1');
  await expect(entries.nth(1)).toContainText('Is it safe?');
  await page.evaluate(() => {
    Math.random = window.journalRandom;
  });
  await page.screenshot({ path: info.outputPath('oracle-results.png'), fullPage: true });
  await page.reload();
  await page.locator('#hp-find-party').click();
  await expect(entries.locator('kbd')).toHaveText(['6', '1', '1']);
  await expect(page.locator('#hp-journal-entries')).not.toContainText('d6:');
  expect(errors).toEqual([]);
});

test('starting a new period shows its name once and clears without confirmation', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?seed=heliotest&generator=10');
  await page.locator('#hp-find-party').click();
  const reveal = page.locator('.hp-period-reveal');
  const last = page.locator('[data-week-page="last"]');
  const start = page.locator('#hp-journal-start');
  for (const [unit, period] of [
    ['week', 'Week 2'],
    ['day', 'Day 3'],
    ['session', 'Session 4'],
  ]) {
    if (unit !== 'week') {
      await page.locator('#hp-appearance-settings').click();
      await page.locator('#settings-time-increment label').filter({ hasText: unit }).click();
      await page.locator('#settings-save').click();
      await expect(page.locator('#settings-dialog')).toBeHidden();
    }
    await last.click();
    await expect(reveal).toHaveCount(0);
    await start.click();
    await expect(reveal).toHaveText(period);
    await expect(reveal).toBeInViewport();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('#hp-journal-input')).toBeEnabled();
    if (unit === 'week') {
      const frames = await reveal.evaluate((node) => {
        const title = node.firstElementChild;
        const stage = node.getBoundingClientRect();
        const duration = node.getAnimations()[0].effect.getTiming().duration;
        const animations = node.getAnimations({ subtree: true });
        for (const animation of animations) animation.pause();
        function frame(progress) {
          for (const animation of animations) animation.currentTime = duration * progress;
          const box = title.getBoundingClientRect();
          return {
            offset: box.left + box.width / 2 - (stage.left + stage.width / 2),
            opacity: Number(getComputedStyle(title).opacity),
          };
        }
        return {
          start: frame(0),
          entering: frame(0.12),
          leaving: frame(0.9),
          end: frame(1),
          center: frame(0.5),
          width: stage.width,
        };
      });
      expect(frames.start.offset).toBeGreaterThan(-frames.width / 4);
      expect(frames.end.offset).toBeLessThan(frames.width / 4);
      expect(frames.entering.offset).toBeLessThan(0);
      expect(frames.leaving.offset).toBeGreaterThan(0);
      for (const frame of [frames.entering, frames.leaving]) {
        expect(frame.opacity).toBeGreaterThan(0);
        expect(frame.opacity).toBeLessThan(1);
      }
      expect(frames.center.offset).toBeCloseTo(0, 0);
      expect(frames.center.opacity).toBe(1);
      await page.screenshot({ path: info.outputPath('period.png'), scale: 'css' });
      await reveal.evaluate((node) =>
        node.getAnimations({ subtree: true }).forEach((a) => a.play()),
      );
    }
    await expect(reveal).toHaveCount(0);
    await expect(page.locator('#hp-journal-week')).toHaveText(period);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await last.click();
  await start.click();
  await expect(page.locator('#hp-journal-week')).toHaveText('Session 5');
  await expect(reveal).toHaveCount(0);
});

test('journal selection, week pages, commands, mentions and entry actions work on desktop and mobile', async ({
  page,
  isMobile,
}, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?seed=heliotest&generator=10');
  const workspace = page.locator('#campaign-workspace'),
    title = page.locator('#hp-inspector-title');
  const input = page.locator('#hp-journal-input'),
    entries = page.locator('#hp-journal-entries');
  const add = page.locator('#hp-journal-add'),
    week = page.locator('#hp-journal-week');
  const nav = (name) => page.locator(`[data-week-page="${name}"]`);
  async function write(text) {
    await input.fill(text);
    await add.click();
    if (text.startsWith('/oracle'))
      await page.locator('#hp-journal-reveal .primary-button').click();
  }
  await expect(workspace).toHaveAttribute('data-hex-count', '7');
  await expect(title).not.toHaveText('Hex Explorer');
  await expect(input).toBeHidden();
  await page.locator('#hp-find-party').click();
  await expect(page.locator('.hp-party-panel')).toBeVisible();
  await expect(page.locator('#hp-party-name')).toHaveValue('Adventurers');
  await expect(input).toBeVisible();
  await expect(input).toHaveAttribute('placeholder', 'Write a note or type / for commands');
  await expect(page.locator('.hp-journal h3')).toHaveCount(0);
  await expect(page.locator('.hp-journal-input-meta')).toHaveCount(0);
  await expect(page.locator('#hp-party-keyboard-help')).toHaveCount(0);
  await expect(page.locator('.hp-journal-pagination [data-tooltip]')).toHaveCount(0);
  await expect(page.locator('#hp-journal-count')).toHaveCSS('position', 'absolute');
  expect(await page.locator('.hp-journal-input-wrap').locator('#hp-journal-count').count()).toBe(1);
  const positions = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    return {
      log: box('#hp-journal-log').x,
      panel: box('.hp-party-panel').x,
      logBottom: box('#hp-journal-log').bottom,
      logTop: box('#hp-journal-log').top,
      metadataBottom: box('.hp-party-overview').bottom,
      rolls: box('.hp-journal-actions').top,
      rollHeight: box('.hp-journal-actions button').height,
      normalHeight: box('#hp-find-party').height,
      input: box('#hp-journal-form').top,
    };
  });
  expect(Math.abs(positions.log - positions.panel)).toBeLessThan(2);
  expect(Math.abs(positions.logTop - positions.metadataBottom)).toBeLessThan(2);
  expect(positions.rollHeight).toBe(positions.normalHeight);
  expect(positions.rolls).toBeGreaterThanOrEqual(positions.logBottom);
  expect(positions.input).toBeGreaterThan(positions.rolls);
  if (testInfo.project.name === 'desktop') {
    async function aligned() {
      return page.evaluate(() =>
        Math.abs(
          document.querySelector('#hp-journal-input').getBoundingClientRect().top -
            document.querySelector('#hp-map-options').getBoundingClientRect().top,
        ),
      );
    }
    await expect.poll(aligned).toBeLessThan(2);
    await page.locator('#hp-appearance-settings').click();
    await expect.poll(aligned).toBeLessThan(2);
    await page.locator('#settings-cancel').click();
    await expect.poll(aligned).toBeLessThan(2);
  }
  await input.fill('/');
  const suggested = await page.locator('#hp-journal-suggestions [role="option"]').allTextContents();
  expect(suggested.map((text) => text.split(' · ')[0])).toEqual(commands);
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await input.press('Tab');
  await expect(input).toHaveValue('/abstract ');
  await add.click();
  await page.locator('#hp-journal-reveal .primary-button').click();
  const abstract = entries.locator('.hp-journal-abstract');
  await expect(abstract).toContainText('Abstract:');
  await expect(abstract.locator('.hp-journal-entry-text')).toHaveText(/\.$/);
  await expect(abstract.locator('.hp-journal-entry-text')).toHaveCSS('text-wrap-style', 'pretty');
  await abstract.focus();
  const reroll = abstract.getByRole('button', { name: 'Reroll journal entry', exact: true });
  await expect(reroll).toHaveAttribute('data-tooltip', 'Reroll');
  await expect(abstract.getByRole('button', { name: 'Edit journal entry' })).toBeHidden();
  await abstract.getByRole('button', { name: 'Copy journal entry' }).click();
  await expect(abstract.locator('.hp-journal-entry-controls')).toHaveCSS('opacity', '0');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await abstract.locator('.hp-journal-entry-text').textContent(),
  );
  await abstract.focus();
  await reroll.click();
  await page.locator('#hp-journal-reveal .primary-button').click();
  await expect(abstract.locator('.hp-journal-entry-controls')).toHaveCSS('opacity', '0');
  await expect(abstract).not.toBeFocused();

  await write('/help');
  await expect(entries.locator('.hp-journal-help')).toBeVisible();
  await expect(entries.locator('.hp-journal-help p')).toHaveCount(5);
  for (const symbol of ['@party', '#week', '$hex']) {
    const token = entries.locator('.hp-journal-help-symbol').filter({ hasText: symbol });
    await expect(token).toHaveCount(1);
    expect(await token.evaluate((node) => getComputedStyle(node).color)).not.toBe(
      await token.evaluate((node) => getComputedStyle(node.parentElement).color),
    );
  }
  await page.screenshot({ path: testInfo.outputPath('journal-help.png'), fullPage: true });
  await write('<img src=x onerror=alert(1)>');
  await expect(entries.locator('.hp-journal-help')).toHaveCount(0);
  const note = entries.locator('.hp-journal-note').first();
  await expect(note.locator('img')).toHaveCount(0);
  await expect(note).toContainText('<img src=x onerror=alert(1)>');
  const noteId = await note.getAttribute('data-entry-id');
  const actions = note.locator('.hp-journal-entry-controls');
  const trigger = note.locator(isMobile ? '.hp-note-more' : '.hp-journal-entry-text');
  if (isMobile) await expect(actions).toBeHidden();
  await expect(actions).toHaveCSS('opacity', '0');
  await expect(actions).toHaveCSS('pointer-events', 'none');
  await showEntryActions(trigger, isMobile);
  await expect(actions).toHaveCSS('opacity', '1');
  await expect(actions).toHaveCSS('pointer-events', 'auto');
  await showEntryActions(input, isMobile);
  await expect(actions).toHaveCSS('opacity', '0');
  await showEntryActions(trigger, isMobile);
  await expect(note.getByRole('button', { name: 'Reroll journal entry' })).toBeHidden();
  await note.getByRole('button', { name: 'Edit journal entry' }).click();
  await expect(input).toHaveValue('<img src=x onerror=alert(1)>');
  await input.fill('A revised manual note.');
  await add.click();
  await expect(note).toContainText('A revised manual note.');
  await expect(note).toHaveAttribute('data-entry-id', noteId);
  await expect(add).toHaveText('Add to Journal');

  await goToHex(page, '1,0');
  await expect(title).not.toHaveText('Hex Explorer');
  await expect(input).toBeHidden();
  const inspectorName = await page.locator('#hp-inspector-title').textContent();
  await page.locator('#hp-find-party').click();
  await expect(page.locator('.hp-party-panel')).toBeVisible();
  await expect(page.locator('#hp-party-name')).toHaveValue('Adventurers');
  await input.fill('$1,0');
  await input.press('Tab');
  await expect(input).toHaveValue(`${inspectorName} `);
  await add.click();
  const hex = entries.locator('[data-mention-type="hex"]').last();
  await expect(hex).toHaveText(inspectorName);
  await expect(hex).toHaveCSS('text-decoration-line', 'none');
  expect(await hex.textContent()).not.toMatch(/[$]|Region|1,0/);
  await input.fill('See #1');
  await input.press('Tab');
  await add.click();
  await expect(entries.locator('[data-mention-type="week"]')).toHaveText('Week 1');
  await input.fill('x'.repeat(301));
  await expect(add).toBeDisabled();
  await input.fill('🌿'.repeat(300));
  await expect(add).toBeEnabled();
  await input.fill('');
  await page.evaluate(() => {
    window.journalRandom = Math.random;
    Math.random = () => 0;
  });
  await write('/2d6+1 1d20-d4');
  await page.evaluate(() => {
    Math.random = window.journalRandom;
  });
  const roll = entries.locator('.hp-journal-roll');
  await expect(roll.locator('kbd')).toHaveText(['1', '1', '1', '1']);
  await expect(roll.locator('.hp-journal-entry-text')).toHaveText(
    '2d6+1: 1 + 1 + 1 = 3\n1d20-d4: 1 − 1 = 0.',
  );
  await roll.focus();
  await expect(roll.getByRole('button', { name: 'Edit journal entry' })).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('journal-controls.png'), fullPage: true });

  await nav('last').click();
  await expect(week).toHaveText('Week 2');
  await expect(entries.locator('.hp-journal-entry')).toHaveCount(0);
  await expect(input).toBeDisabled();
  await expect(input).toHaveCSS('border-top-style', 'dashed');
  await expect(input).toHaveCSS('opacity', '0.55');
  await expect(input).toHaveAttribute('placeholder', 'Start this week to write in the journal');
  await expect(add).toBeDisabled();
  for (const button of await page.locator('[data-journal-command]').all())
    await expect(button).toBeDisabled();
  await expect(page.locator('#hp-journal-start')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('new-week.png'), fullPage: true });
  await page.locator('#hp-journal-start').click();
  await expect(week).toHaveText('Week 2');
  await expect(input).toBeEnabled();
  await expect(entries.locator('.hp-journal-entry-text')).toHaveText(
    'Adventurers lived another week.',
  );
  await expect(entries.locator('[data-entry-action="regenerate"]')).toBeHidden();
  await expect(entries.locator('[data-entry-action="edit"]')).toBeHidden();
  await expect(entries.locator('[data-entry-action="delete"]')).toBeHidden();
  await expect(page.locator('#hp-party-weeks')).toHaveText('2');
  await input.fill('Go to #1');
  await input.press('Tab');
  await add.click();
  await entries.locator('[data-mention-type="week"]').click();
  await expect(week).toHaveText('Week 1');
  await expect(entries.locator('.hp-journal-week')).toHaveCount(0);
  await write('A later note in Week 1.');
  await abstract.focus();
  await abstract.getByRole('button', { name: 'Delete journal entry' }).click();
  await expect(entries.locator('.hp-journal-abstract')).toHaveCount(0);
  await nav('next').click();
  await expect(week).toHaveText('Week 2');
  await expect(entries).not.toContainText('A later note in Week 1.');
  await nav('next').click();
  await expect(week).toHaveText('Week 3');
  await expect(input).toBeDisabled();
  await nav('first').click();
  await expect(week).toHaveText('Week 1');
  await expect(input).toBeEnabled();

  await page.locator('#hp-back-menu').click();
  await expect(page.locator('.campaign-week')).toHaveText('2');
  await page.reload();
  await page
    .getByRole('button', { name: /^Enter/ })
    .first()
    .click();
  await page.locator('#hp-find-party').click();
  await expect(week).toHaveText('Week 2');
  await entries.locator('[data-mention-type="week"]').click();
  await expect(week).toHaveText('Week 1');
  await expect(entries).toContainText('A revised manual note.');
  await expect(entries).toContainText('A later note in Week 1.');
  await expect(entries.locator('.hp-journal-abstract')).toHaveCount(0);
  await expect(entries.locator('.hp-journal-roll kbd')).toHaveCount(4);
  await nav('next').click();
  await write('/oracle Will we find shelter?');
  await write('/oracle -1');
  await write('/d4');
  await write('/help');
  await expect(entries.locator('.hp-journal-help')).toBeVisible();
  await write('/clear');
  await expect(entries.locator('.hp-journal-help')).toHaveCount(0);
  await expect(entries.locator('.hp-journal-roll')).toHaveCount(0);
  await expect(entries.locator('.hp-journal-oracle')).toHaveCount(1);
  await expect(entries.locator('.hp-journal-oracle')).toContainText('Will we find shelter?');
  await expect(entries.locator('.hp-journal-week')).toHaveCount(1);
  await nav('first').click();
  await expect(entries.locator('.hp-journal-roll')).toHaveCount(0);
  await expect(entries).toContainText('A later note in Week 1.');
  await write('/help');
  await write('/clear');
  await expect(entries.locator('.hp-journal-help')).toHaveCount(0);
  await page.reload();
  await page.locator('#hp-find-party').click();
  await expect(entries.locator('.hp-journal-oracle')).toHaveCount(1);
  await expect(entries.locator('.hp-journal-roll')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('the map action follows hex and party selection and clears on empty clicks', async ({
  page,
  isMobile,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?seed=heliotest&generator=10');
  const root = page.locator('#campaign-workspace');
  const action = page.locator('#hp-explore-map');
  const canvas = page.locator('#hp-scene canvas');
  const outside = page.locator('.hp-title');
  const clear = async () => {
    await expect(root).toHaveAttribute('data-selected', '');
    await expect(root).toHaveAttribute('data-selection-count', '0');
    await expectSelection(page, '');
    await expect(action).toBeHidden();
    await expect(page.locator('#hp-inspector-title')).toHaveText('Hex Explorer');
    await expect(page.locator('#hp-tracker-body .hp-hex-toolbar')).toBeHidden();
  };
  await expect(action).toHaveAccessibleName('Explore');
  await expect(canvas).toHaveAttribute('data-render-state', 'ready');
  // The seven-hex fixture has empty canvas above and left of the island.
  const position = { x: 24, y: 100 };
  if (isMobile) await canvas.tap({ position });
  else await canvas.click({ position });
  await clear();
  if (isMobile) await page.locator('#hp-inspector-title').tap();
  const empty = page.locator('#hp-tracker-body .hp-hex-empty');
  await expect(empty.locator('h3')).toHaveText('No hex selected');
  await expect(empty.locator('p')).toHaveText('Select a hex to inspect it.');
  await page.screenshot({ path: info.outputPath('no-active-hex.png'), scale: 'css' });
  if (isMobile) await page.locator('#hp-inspector-title').tap();
  await goToHex(page, '0,0');
  await action.click();
  await page.locator('#exploration-continue').click();
  await expect(action).toHaveAccessibleName('View discoveries');
  if (isMobile) {
    await page.locator('#hp-appearance-settings').tap();
    await page.locator('#settings-cancel').tap();
  } else await page.locator('#hp-time-of-day').click();
  await expect(action).toBeVisible();
  await outside.click();
  await clear();
  await page.locator('#hp-find-party').click();
  await expectSelection(page, '__party__');
  await expect(action).toHaveAccessibleName('View discoveries');
  await expect(action).toBeVisible();
  await goToHex(page, '0,0');
  await expect(action).toHaveAccessibleName('View discoveries');
  await expect(action).toBeVisible();
  if (!isMobile) {
    await page.locator('#hp-hex-edit').click();
    await page.locator('#hp-batch-terrain').selectOption('meadow');
    await page.locator('#hp-close-edit').click();
    const guard = page.getByRole('dialog', { name: 'Unsaved edits' });
    await guard.getByRole('button', { name: 'Keep editing' }).click();
    await expectSelection(page, '0,0');
    await page.locator('#hp-batch-off').click();
    await guard.getByRole('button', { name: 'Discard changes' }).click();
    await outside.click();
    await clear();
  }
  expect(errors).toEqual([]);
});

test('map exploration regenerates the set, preserves notes and reloads the new results', async ({
  page,
  isMobile,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?seed=heliotest&generator=10');
  const action = page.locator('#hp-explore-map');
  const result = page.locator('#exploration-window[open]');
  const descriptions = result.locator('.hp-discovery-list > li > p');
  const attached = result.locator('.hp-discovery-list > li').first().locator('.hp-hex-note > p');
  const text = 'Meet here before leaving town.';
  await expect(action).toHaveAccessibleName('Explore');
  await expect(action).toBeInViewport();
  const position = await action.boundingBox();
  if (isMobile) await action.tap();
  else await action.click();
  const trace = page.locator('.hp-hex-trace');
  await expect(trace).toBeVisible();
  const bounds = await trace.boundingBox();
  expect(position.y - (bounds.y + bounds.height)).toBeCloseTo(12, 0);
  await expect(result).toHaveCount(0);
  await expect(descriptions.first()).toHaveText(/.+/);
  const original = await descriptions.allTextContents();
  await result.getByRole('button', { name: 'Add note' }).click();
  const note = page.locator('.hp-note-dialog[open]');
  await note.getByRole('combobox', { name: 'Attach to' }).selectOption({ index: 1 });
  await expect(note.locator('.hp-note-source')).toContainText(original[0]);
  await note.locator('textarea').fill(text);
  await note.getByRole('button', { name: 'Add note' }).click();
  await expect(attached).toHaveText(text);
  const controls = attached.locator('..');
  if (!isMobile) await controls.hover();
  await controls.getByRole('button', { name: 'Edit' }).click();
  await note.locator('textarea').fill('Return at sunset.');
  await note.getByRole('button', { name: 'Save' }).click();
  await expect(attached).toHaveText('Return at sunset.');
  await result.getByRole('button', { name: 'Regenerate' }).click();
  await expect(trace).toBeVisible();
  await expect(descriptions.first()).toBeVisible();
  const regenerated = await descriptions.allTextContents();
  expect(regenerated).not.toEqual(original);
  const saved = result.locator('section > .hp-hex-note');
  await expect(saved).toContainText('Return at sunset.');
  await page.screenshot({ path: info.outputPath('regenerated.png') });
  await result.getByRole('button', { name: 'Continue' }).click();
  await expect(action).toHaveAccessibleName('View discoveries');
  await page.reload();
  await expect(action).toHaveAccessibleName('View discoveries');
  await action.click();
  await expect(descriptions).toHaveText(regenerated);
  await expect(saved).toContainText('Return at sunset.');
  await saved.getByRole('button', { name: 'Remove' }).click();
  await page.locator('.hp-hex-dialog[open]').getByRole('button', { name: 'Remove' }).click();
  await expect(saved).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(result).toHaveCount(0);
  await page.locator('#hp-find-party').click();
  await expect(page.locator('#hp-journal-entries .hp-journal-explore')).toHaveCount(1);
});

test('exploration links both Journals, protects drafts and saves edits with Undo', async ({
  page,
  isMobile,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?seed=heliotest&generator=10');
  const party = page.locator('#hp-find-party');
  const input = page.locator('#hp-journal-input');
  const log = page.locator('#hp-journal-entries .hp-journal-explore');
  const explore = page.locator('[data-journal-command="/explore"]');
  const hex = page.locator('#hp-tracker-body');
  const modal = page.locator('dialog.hp-hex-dialog');
  const result = page.locator('#exploration-window[open]');
  await party.click();
  await expect(page.locator('#hp-party-visited')).toHaveText('1');
  await expect(page.locator('#hp-party-explored')).toHaveText('0');
  await input.fill('Keep this draft');
  await explore.click();
  await expect(log).toHaveCount(1);
  await expect(page.locator('#hp-party-explored')).toHaveText('1');
  await expect(input).toHaveValue('Keep this draft');
  const first = log.locator('.hp-discovery-list li > p').first();
  await expect(first).toBeHidden();
  await expect(first).toHaveText(/.+/);
  const original = await first.innerText();
  await expect(result).toContainText(original);
  await expect(result.getByRole('button', { name: 'Regenerate' })).toBeVisible();
  await result.getByRole('button', { name: 'Continue' }).click();
  await input.fill('/explore');
  await page.locator('#hp-journal-add').click();
  await expect(result).toContainText(original);
  await result.getByRole('button', { name: 'Continue' }).click();
  await expect(log).toHaveCount(1);
  await log.getByText('Show discoveries').click();
  await expect(first).toHaveText(original);
  await page.screenshot({ path: info.outputPath('party-explore.png'), fullPage: true });
  await log.locator('[data-mention-type="hex"]').click();
  await expect(hex).toBeVisible();
  await expect(hex).toContainText(original);
  const discovery = hex.locator('.hp-discovery-list > li').first();
  await showEntryActions(discovery.locator('.hp-discovery-category'), isMobile);
  await discovery.getByRole('button', { name: 'Edit', exact: true }).click();
  await modal.locator('textarea').fill('A secret society meets at the old town gate.');
  await modal.getByRole('button', { name: 'Save' }).click();
  await expect(discovery).toContainText('A secret society');
  await hex.getByRole('button', { name: /^Undo / }).click();
  await expect(discovery).toContainText(original);
  await hex.getByRole('button', { name: 'Add discovery' }).click();
  await modal.locator('select').selectOption('item');
  await modal.locator('textarea').fill('A brass key with three teeth.');
  await modal.getByRole('button', { name: 'Add discovery' }).click();
  const manual = hex.locator('.hp-discovery-list > li').last();
  await expect(manual).toContainText('A brass key');
  await expect(result.locator('li')).toHaveCount(1);
  await expect(result).toContainText('A brass key');
  await result.getByRole('button', { name: 'Continue' }).click();
  await expect(hex.getByRole('button', { name: 'Undo added discovery' })).toHaveCount(0);
  await showEntryActions(manual.locator('.hp-discovery-category'), isMobile);
  await manual.getByRole('button', { name: 'Add note' }).click();
  await expect(modal.locator('.hp-note-source')).toContainText('A brass key with three teeth.');
  await modal.locator('textarea').fill('The lock is still missing.');
  const destination = modal.getByRole('combobox', { name: 'Attach to' });
  const key = await destination.inputValue();
  await destination.selectOption('');
  await expect(modal.locator('.hp-note-source')).toBeHidden();
  await destination.selectOption(key);
  await expect(modal.locator('textarea')).toHaveValue('The lock is still missing.');
  await modal.locator('textarea').press('Control+Enter');
  await expect(manual).toContainText('The lock is still missing.');
  await expect(manual.locator('.hp-hex-note').getByRole('button', { name: 'Edit' })).toBeFocused();
  const attached = manual.locator('.hp-hex-note');
  const parentActions = manual.locator(':scope > .hp-hex-heading .hp-hex-actions');
  await showEntryActions(attached.locator('p'), isMobile);
  await expect(attached.locator('.hp-hex-actions')).toHaveCSS('opacity', '1');
  await expect(parentActions).toHaveCSS('opacity', '0');
  await showEntryActions(manual.locator('.hp-discovery-category'), isMobile);
  await expect(parentActions).toHaveCSS('opacity', '1');
  await expect(attached.locator('.hp-hex-actions')).toHaveCSS('opacity', '0');
  await page.screenshot({ path: info.outputPath('hex-journal.png'), fullPage: true });
  expect(await hex.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await party.click();
  await expect(log).toContainText('A brass key');
  await page.reload();
  await party.click();
  await expect(log).toHaveCount(1);
  await expect(log).toContainText('A brass key');
  await expect(first).toHaveText(original);
  await log.getByText('Show discoveries').click();
  const loggedKey = log.locator('.hp-discovery-list > li').filter({ hasText: 'A brass key' });
  await showEntryActions(loggedKey.locator('.hp-discovery-category'), isMobile);
  await loggedKey.getByRole('button', { name: 'Add note' }).click();
  await expect(modal.locator('.hp-note-source')).toContainText('A brass key');
  await modal.locator('textarea').fill('Look in the tower.');
  await modal.getByRole('button', { name: 'Add note' }).click();
  await log.locator('[data-mention-type="hex"]').click();
  await expect(manual).toContainText('The lock is still missing.');
  await expect(manual).toContainText('Look in the tower.');
  await party.click();
  await showEntryActions(loggedKey.locator('.hp-discovery-category'), isMobile);
  await loggedKey.getByRole('button', { name: 'Remove' }).click();
  await modal.getByRole('button', { name: 'Remove' }).click();
  await expect(loggedKey).toHaveCount(0);
  await log.locator('[data-mention-type="hex"]').click();
  await expect(hex).not.toContainText('A brass key');
  await expect(hex.locator(':scope > .hp-hex-note')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('discovery pins outline only exposed visited edges in fog and brighten revisits', async ({
  page,
}, info) => {
  await page.goto('/?seed=heliotest&generator=10');
  const pins = page.locator('#hp-discovery-pins');
  const fog = page.locator('#hp-fog');
  const paths = page.locator('.hp-visit-trail path');
  const origin = page.locator('.hp-visit-trail path[data-key="0,0"]');
  const next = page.locator('.hp-visit-trail path[data-key="1,0"]');
  const edges = (path) => path.evaluate((node) => node.getAttribute('d').split('M').length - 1);
  const brightness = (path) => path.evaluate((node) => Number(getComputedStyle(node).opacity));

  await pins.click();
  await expect(paths).toHaveCount(0);
  await fog.click();
  await expect(paths).toHaveCount(1);
  expect(await edges(origin)).toBe(6);
  await page.locator('#hp-find-party').click();
  await page.keyboard.press('d');
  await expect(paths).toHaveCount(2);
  expect(await edges(origin)).toBe(5);
  expect(await edges(next)).toBe(5);
  expect(await brightness(next)).toBeGreaterThan(await brightness(origin));
  await page.keyboard.press('q');
  await expect.poll(async () => (await brightness(origin)) > (await brightness(next))).toBe(true);
  await page.keyboard.press('q');
  await expect(paths).toHaveCount(3);
  await expect(page.locator('#hp-scene canvas')).toHaveAttribute('data-render-state', 'ready');
  await page.locator('.hp-map-stage').screenshot({ path: info.outputPath('trail.png') });
  await pins.click();
  await expect(paths).toHaveCount(0);
  await pins.click();
  await expect(paths).toHaveCount(3);
  await fog.click();
  await expect(paths).toHaveCount(0);
});

test('GM preparation stays out of the party log and fog hides unvisited discoveries', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?seed=heliotest&generator=10');
  const party = page.locator('#hp-find-party');
  const hex = page.locator('#hp-tracker-body');
  const fog = page.locator('#hp-fog');
  const log = page.locator('#hp-journal-entries .hp-journal-explore');
  const explore = page.locator('[data-journal-command="/explore"]');
  const proceed = page.locator('#exploration-continue');
  await goToHex(page, '1,0');
  if (!(await hex.isVisible()))
    await page.locator('[data-collapse][aria-controls="hp-inspector-body"]').click();
  await hex.getByRole('button', { name: 'Explore hex' }).click();
  await proceed.click();
  const results = hex.locator('.hp-discovery-list li > p');
  await expect(results.first()).toHaveText(/.+/);
  const original = await results.allInnerTexts();
  await hex.getByRole('button', { name: 'Re-explore hex' }).click();
  const confirm = page.locator('.hp-hex-dialog[open]');
  const surface = (node) => getComputedStyle(node).getPropertyValue('--c-surface');
  expect(await confirm.evaluate(surface)).toBe(await hex.evaluate(surface));
  await page
    .locator('dialog.hp-hex-dialog')
    .getByRole('button', { name: 'Re-explore', exact: true })
    .click();
  await proceed.click();
  await hex.getByRole('button', { name: 'Undo re-exploration' }).click();
  expect(await results.allInnerTexts()).toEqual(original);
  await page.locator('#hp-discovery-pins').click();
  const marker = page.locator('.hp-hex-markers [data-key="1,0"]');
  await expect(marker).toBeVisible();
  await fog.click();
  await expect(marker).toBeHidden();
  await expect(page.locator('#hp-explore-map')).toBeHidden();
  await expect(hex).toContainText('Visit this hex');
  await expect(results).toHaveCount(0);
  await party.click();
  await expect(log).toHaveCount(0);
  await explore.click();
  await proceed.click();
  await expect(log).toHaveCount(1);
  await log.focus();
  await log.getByRole('button', { name: 'Undo exploration' }).click();
  await expect(log).toHaveCount(0);
  await goToHex(page, '1,0');
  await fog.click();
  await expect(results.first()).toHaveText(original[0]);
  expect(errors).toEqual([]);
});

test('visited discoveries stay editable, copyable and regenerable under fog in both Journals', async ({
  page,
  isMobile,
}, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?seed=heliotest&generator=10');
  await page.locator('#hp-fog').click();
  await expect(page.locator('#campaign-workspace')).toHaveAttribute('data-fog-of-war', 'true');
  await page.locator('#hp-explore-map').click();
  const result = page.locator('#exploration-window[open]');
  const title = await result.locator('h2').innerText();
  const regenerate = result.getByRole('button', { name: 'Regenerate' });
  const proceed = result.getByRole('button', { name: 'Continue' });
  const descriptions = result.locator('li > p');
  const previous = await descriptions.allTextContents();
  await expect(regenerate.locator('span')).toBeVisible();
  await regenerate.click();
  await expect(result.locator('li').first()).toBeVisible();
  expect(await descriptions.allTextContents()).not.toEqual(previous);
  await page.screenshot({ path: info.outputPath('fog-regenerate.png') });
  await proceed.click();
  await page.locator('#hp-find-party').click();
  const log = page.locator('.hp-journal-explore');
  const origin = log.locator('[data-mention-type="hex"]');
  await expect(origin).toHaveText(title);
  const prompt = page.locator('.hp-hex-dialog[open]');
  await log.getByRole('button', { name: 'Add discovery' }).click();
  await prompt.locator('textarea').fill('A sealed letter.');
  await prompt.getByRole('button', { name: 'Add discovery' }).click();
  await expect(result.locator('li')).toHaveCount(1);
  await regenerate.click();
  await prompt.getByRole('button', { name: 'Cancel' }).click();
  await expect(descriptions).toHaveText('A sealed letter.');
  await regenerate.click();
  await prompt.getByRole('button', { name: 'Regenerate' }).click();
  await expect(descriptions).toHaveCount(1);
  await expect(descriptions).not.toHaveText('A sealed letter.');
  await proceed.click();
  await log.getByText('Show discoveries').click();
  const manual = log.locator('li').filter({ has: page.locator('.hp-hex-period') });
  await showEntryActions(manual.locator('.hp-discovery-category'), isMobile);
  await expect(manual.locator('.hp-hex-actions')).toHaveCSS('opacity', '1');
  await expect(log.locator('.hp-journal-entry-controls')).toHaveCSS('opacity', '0');
  await manual.getByRole('button', { name: 'Edit', exact: true }).click();
  const text = prompt.locator('textarea');
  await text.fill('Return to $');
  const option = prompt.getByRole('option').filter({ hasText: title }).first();
  await option.click();
  await prompt.getByRole('button', { name: 'Save' }).click();
  const expected = 'Return to ' + title;
  await expect(manual.locator('p')).toHaveText(expected);
  await showEntryActions(manual.locator('.hp-discovery-category'), isMobile);
  const copy = manual.getByRole('button', { name: 'Copy', exact: true });
  await copy.click();
  await expect(copy).toHaveAttribute('data-copy-confirmed', '');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  await page.screenshot({ path: info.outputPath('party-actions.png'), scale: 'css' });
  const copyEntry = log.getByRole('button', { name: 'Copy journal entry' });
  const heading = log.locator('.hp-journal-entry-text > span');
  if (isMobile) await heading.tap({ position: { x: 2, y: 6 } });
  else await heading.hover();
  await expect(log.locator('.hp-journal-entry-controls')).toHaveCSS('opacity', '1');
  await copyEntry.click();
  await expect(copyEntry).toHaveAttribute('data-copy-confirmed', '');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(expected);
  expect(copied).not.toContain('Add discovery');
  await origin.click();
  const hex = page.locator('#hp-tracker-body');
  await expect(hex.getByRole('button', { name: 'Add discovery' })).toBeVisible();
  const record = hex.locator('li').filter({ hasText: expected });
  await showEntryActions(record.locator('.hp-discovery-category'), isMobile);
  await expect(record.locator('.hp-hex-actions')).toHaveCSS('opacity', '1');
  await record.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(record.locator('[data-copy-confirmed]')).toHaveCount(1);
  await record.getByRole('button', { name: 'Remove' }).click();
  await prompt.getByRole('button', { name: 'Remove' }).click();
  await expect(record).toHaveCount(0);
  await page.reload();
  await page.locator('#hp-find-party').click();
  await expect(origin).toHaveText(title);
  await expect(manual).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('keyboard note actions keep focus and retain the hex Journal controls', async ({ page }) => {
  await page.goto('/?seed=heliotest&generator=10');
  await expect(page.locator('#hp-scene canvas')).toBeVisible();
  await expect(page.locator('#campaign-workspace')).not.toHaveAttribute('inert');
  const hex = page.locator('#hp-tracker-body');
  if (!(await hex.isVisible()))
    await page.locator('[data-collapse][aria-controls="hp-inspector-body"]').press('Enter');
  const add = hex.locator('.hp-hex-footer').getByRole('button', { name: 'Add note' });
  const note = hex.locator('.hp-hex-note');
  const edit = note.getByRole('button', { name: 'Edit', exact: true });
  const dialog = page.locator('.hp-hex-dialog');
  const toolbar = await hex.locator('.hp-hex-toolbar').elementHandle();
  async function save(text) {
    await expect(dialog.locator('textarea')).toBeFocused();
    await page.keyboard.press('Control+a');
    await page.keyboard.type(text);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
  }
  await expect(hex.getByRole('heading', { name: 'Unexplored hex' })).toBeVisible();
  await add.press('Enter');
  await expect(dialog.locator('.hp-note-location')).toContainText('Region #');
  await expect(dialog.locator('.hp-note-source')).toHaveCount(0);
  await dialog.locator('textarea').fill('   ');
  await expect(dialog.getByRole('button', { name: 'Add note' })).toBeDisabled();
  await save('Watch the gate.');
  await expect(add).toBeFocused();
  await expect(hex.getByRole('button', { name: 'Explore hex' })).toBeVisible();
  await expect(note).toContainText('Watch the gate.');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(edit).toBeFocused();
  await expect(note.locator('.hp-hex-actions')).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await save('Watch the bridge.');
  await expect(edit).toBeFocused();
  await expect(note).toContainText('Watch the bridge.');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(note).toHaveCount(0);
  await expect(add).toBeFocused();
  await expect(add).toBeInViewport();
  expect(await toolbar.evaluate((node) => node.isConnected)).toBe(true);
});

test('manual discoveries can be drafted before exploring and reference the campaign after reload', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/?seed=heliotest&generator=10');
  const hex = page.locator('#hp-tracker-body');
  const add = hex.getByRole('button', { name: 'Add discovery' });
  const dialog = page.locator('.hp-discovery-dialog[open]');
  const text = dialog.locator('textarea');
  const result = page.locator('#exploration-window[open]');
  const submit = dialog.getByRole('button', { name: 'Add discovery' });
  const rows = hex.locator('.hp-discovery-list > li');
  async function openJournal() {
    await expect(page.locator('#hp-scene canvas')).toBeVisible();
    if (!(await hex.isVisible()))
      await page.locator('[data-collapse][aria-controls="hp-inspector-body"]').click();
    await expect(add).toBeVisible();
  }
  await openJournal();
  await page.screenshot({ path: info.outputPath('unexplored.png'), fullPage: true });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await add.click();
  await dialog.getByRole('button', { name: 'Generate' }).click();
  await expect(text).toHaveValue(/.+/);
  const draft = await text.inputValue();
  await submit.click();
  await expect(page.locator('.hp-hex-trace')).toBeVisible();
  await expect(result).toContainText(draft);
  await expect(result.locator('#exploration-caption')).toContainText('Week 1');
  await result.getByRole('button', { name: 'Continue' }).click();
  await expect(hex.getByRole('button', { name: 'Explore hex' })).toBeVisible();
  await page.locator('#hp-find-party').click();
  await page.locator('[data-week-page="last"]').click();
  await page.locator('#hp-journal-start').click();
  await goToHex(page, '0,0');
  await openJournal();
  await add.click();
  for (const query of ['@party', '$1,0', '#1', '@item']) {
    await text.pressSequentially(query);
    const option = dialog.getByRole('listbox').getByRole('option').first();
    await expect(option).toBeVisible();
    if (isMobile) await option.tap();
    else await text.press('Tab');
  }
  await text.pressSequentially('connected.');
  await submit.click();
  await expect(result.locator('li')).toHaveCount(1);
  await expect(result.locator('li .hp-journal-mention')).toHaveCount(4);
  await expect(result.locator('#exploration-caption')).toContainText('Week 2');
  await result.getByRole('button', { name: 'Continue' }).click();
  await page.reload();
  await openJournal();
  await expect(rows.locator('.hp-hex-period')).toHaveText(['Week 1', 'Week 2']);
  const refs = rows.last().locator('.hp-journal-mention');
  await expect(refs).toHaveCount(4);
  await expect(refs.nth(1)).not.toHaveText(/Region #|-?\d+,\s*-?\d+/);
  await expect(refs.last()).not.toHaveText(/Region #|-?\d+,\s*-?\d+/);
  await refs.last().click();
  await expect(rows.first()).toBeFocused();
  await refs.nth(2).click();
  await expect(page.locator('#hp-journal-week')).toHaveText('Week 1');
});
