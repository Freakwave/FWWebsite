import { expect, test } from '@playwright/test';
import { aquariumPuzzle } from '../../src/games/aquarium/puzzle.js';
import { zoodokuPuzzle } from '../../src/games/zoodoku/puzzle.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('plays, hints, undoes, persists, and animates the jumping fish on the Aquarium win screen', async ({ page }) => {
  await page.goto('/aquarium');
  await page.locator('#play').tap();
  await expect(page.locator('#aquariumGrid')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = aquariumPuzzle(day, 0);
  expect(grid).toBeTruthy();

  // Cycle water -> X, undo back to water, verify reload persistence, then clear
  const firstWaterIdx = grid.solution.findIndex(v => v === 1);
  const firstCell = page.locator(`#aquariumGrid button.aq-cell[data-cell="${firstWaterIdx}"]`);
  await firstCell.tap();
  await expect(firstCell).toHaveClass(/water/);
  await firstCell.tap();
  await expect(firstCell).toHaveClass(/empty-mark/);
  await page.locator('#undoMove').tap();
  await expect(firstCell).toHaveClass(/water/);
  await page.reload();
  await expect(firstCell).toHaveClass(/water/);

  // Hint highlights a cell without mutating the board, second tap dismisses
  await page.locator('#giveHint').tap();
  await expect(page.locator('#aquariumGrid .hint-target')).toHaveCount(1);
  await page.locator('#giveHint').tap();
  await expect(page.locator('#aquariumGrid .hint-target')).toHaveCount(0);

  for (let i = 0; i < grid.w * grid.h; i++) {
    if (i === firstWaterIdx) continue;
    if (grid.solution[i] === 1) {
      await page.locator(`#aquariumGrid button.aq-cell[data-cell="${i}"]`).tap();
    }
  }

  await expect(page.getByRole('status')).toContainText('Geschafft');
  const overlay = page.locator('#aquariumGrid .aquarium-win-overlay');
  await expect(overlay).toBeVisible();

  // Verify the SVG overlay covers the w x h cell grid cleanly (not squashed to 1:1).
  const overlayBox = await overlay.boundingBox();
  expect(overlayBox).toBeTruthy();
  const ratio = overlayBox.width / overlayBox.height;
  expect(Math.abs(ratio - grid.w / grid.h)).toBeLessThan(0.08);

  const fish = overlay.locator('.aq-win-fish');
  await expect(fish).toBeVisible();
  const t1 = await fish.getAttribute('transform');
  await expect.poll(() => fish.getAttribute('transform')).not.toBe(t1);
});

test('plays, hints, undoes, persists, and animates the chase on the Zoodoku win screen', async ({ page }) => {
  await page.goto('/zoodoku');
  await page.locator('#play').tap();
  await expect(page.locator('#zooBoard')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = zoodokuPuzzle(day, 0);
  expect(grid).toBeTruthy();

  // Hint highlights target without mutating board; second tap dismisses
  await page.locator('#giveHint').tap();
  await expect(page.locator('#zooCards .zoo-card.hinted')).toHaveCount(1);
  await expect(page.getByRole('status')).not.toHaveText('');
  await page.locator('#giveHint').tap();
  await expect(page.locator('#zooCards .zoo-card.hinted')).toHaveCount(0);

  // Switch to place tool, place first animal, verify undo & reload persistence
  await page.locator('#zooTools .zoo-tool[data-tool="place"]').tap();
  await page.locator('#zooCards .zoo-card').nth(0).tap();
  const firstCell = page.locator(`#zooBoard button.zoo-cell[data-cell="${grid.solution[0]}"]`);
  await firstCell.tap();
  await expect(firstCell).toHaveClass(/placed/);
  await page.locator('#undoMove').tap();
  await expect(firstCell).not.toHaveClass(/placed/);
  await firstCell.tap();
  await page.reload();
  await expect(firstCell).toHaveClass(/placed/);

  // Place remaining animals at their solved cells
  await page.locator('#zooTools .zoo-tool[data-tool="place"]').tap();
  for (let a = 1; a < grid.animals.length; a++) {
    await page.locator('#zooCards .zoo-card').nth(a).tap();
    await page.locator(`#zooBoard button.zoo-cell[data-cell="${grid.solution[a]}"]`).tap();
  }

  await expect(page.getByRole('status')).toContainText('Geschafft');
  const overlay = page.locator('#zooBoard .zoo-win-overlay');
  await expect(overlay).toBeVisible();

  const culprit = overlay.locator('.zoo-win-culprit');
  const pippa = overlay.locator('.zoo-win-pippa');
  const apple = culprit.locator('.zoo-win-apple');
  await expect(culprit).toBeVisible();
  await expect(pippa).toBeVisible();
  await expect(apple).toBeVisible();

  const c1 = await culprit.getAttribute('transform');
  const p1 = await pippa.getAttribute('transform');
  await expect.poll(() => culprit.getAttribute('transform')).not.toBe(c1);
  await expect.poll(() => pippa.getAttribute('transform')).not.toBe(p1);
});
