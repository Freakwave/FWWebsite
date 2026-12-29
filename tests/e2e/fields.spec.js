import { expect, test } from '@playwright/test';
import { fieldsPuzzle } from '../../src/games/fields/puzzle.js';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('cycles cell colors, undoes, persists, hints, and solves Farbfelder', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Farbfelder' }).tap();
  await page.locator('#play').tap();
  await expect(page.locator('#fieldGrid')).toBeVisible();

  const date = page.url().split('/').pop();
  const grid = fieldsPuzzle(date, 0);
  await expect(page.locator('#fieldGrid button')).toHaveCount(grid.w * grid.h);

  const cell = page.locator('#fieldGrid button:enabled').first();
  await cell.tap();
  await expect(cell).toHaveClass(/color-g/);
  await cell.tap();
  await expect(cell).toHaveClass(/color-b/);
  await page.locator('#undoMove').tap();
  await expect(cell).toHaveClass(/color-g/);
  await page.reload();
  await expect(cell).toHaveClass(/color-g/);
  await cell.tap();
  await cell.tap();
  await expect(cell).not.toHaveClass(/color-g|color-b/);

  await page.locator('#giveHint').tap();
  await expect(page.locator('#fieldGrid .hint-target')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('Vorschlag');
  await page.locator('#giveHint').tap();
  await expect(page.locator('#fieldGrid .hint-target')).toHaveCount(0);

  const clueSet = new Set(grid.clues.map(c => c.cell));
  for (let i = 0; i < grid.solution.length; i++) {
    if (clueSet.has(i)) continue;
    const btn = page.locator('#fieldGrid button').nth(i);
    await btn.tap();
    if (grid.solution[i] === 'B') await btn.tap();
  }

  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#more')).toBeVisible();
  await expect(page.locator('#fieldGrid')).toHaveClass(/solved/);
  await expect(page.locator('#fieldGrid .fields-win-overlay')).toBeVisible();
  await page.reload();
  await expect(page.locator('#fieldGrid')).toHaveClass(/solved/);
});
