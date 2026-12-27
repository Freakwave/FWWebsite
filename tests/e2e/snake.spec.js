import { expect, test } from '@playwright/test';
import { snakePuzzle } from '../../src/games/snake/puzzle.js';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('places snake segments, marks exclusions, undoes, persists, hints, and solves Schlangenring', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Schlangenring' }).tap();
  await page.locator('#play').tap();
  await expect(page.locator('#snakeBoard')).toBeVisible();

  const date = page.url().split('/').pop();
  const grid = snakePuzzle(date, 0);
  await expect(page.locator('#snakeBoard .snake-hit')).toHaveCount(grid.geom.edgeCount);

  const tapEdge = async e => {
    const line = page.locator(`#snakeBoard .snake-hit[data-edge="${e}"]`);
    const box = await line.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };

  const [firstEdge] = [...grid.solution];
  await tapEdge(firstEdge);
  await expect(page.locator('#snakeBoard .snake-seg-body')).toHaveCount(1);

  // Tapping an existing snake segment turns it into a × mark, third tap clears it.
  await tapEdge(firstEdge);
  await expect(page.locator('#snakeBoard .snake-seg-body')).toHaveCount(0);
  await expect(page.locator('#snakeBoard .snake-mark')).toHaveCount(1);

  await page.locator('#undoMove').tap();
  await expect(page.locator('#snakeBoard .snake-seg-body')).toHaveCount(1);
  await expect(page.locator('#snakeBoard .snake-mark')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('#snakeBoard .snake-seg-body')).toHaveCount(1);

  await page.locator('#giveHint').tap();
  await expect(page.getByRole('status')).toContainText('Vorschlag');
  await page.locator('#giveHint').tap();
  await expect(page.locator('#snakeBoard .snake-hint-on, #snakeBoard .snake-hint-off')).toHaveCount(0);

  // Remove firstEdge if needed or place the rest of the solution edges.
  for (const e of grid.solution) {
    if (e === firstEdge) continue;
    await tapEdge(e);
  }

  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#more')).toBeVisible();
  await expect(page.locator('#snakeBoard')).toHaveClass(/solved/);
  await expect(page.locator('#snakeBoard .snake-win-layer .snake-head')).toHaveCount(1);
  await expect(page.locator('#snakeBoard .snake-win-layer .snake-tail')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#snakeBoard')).toHaveClass(/solved/);
});
