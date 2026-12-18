import { expect, test } from '@playwright/test';
import { puzzle } from '../../src/js/river.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('draws, erases, marks and resumes each day separately', async ({ page }) => {
  await page.goto('/');
  await page.locator('#play').tap();
  await expect(page.locator('#board')).toBeVisible();
  const { solution, w } = puzzle(page.url().split('/').pop());
  const [a, b] = [...solution][0].split(':').map(Number);
  const box = await page.locator('#board').boundingBox();
  const x = i => box.x + (i % w + .5) * box.width / w;
  const y = i => box.y + (Math.floor(i / w) + .5) * box.width / w;
  await page.mouse.move(x(a), y(a));
  await page.mouse.down();
  await page.mouse.move(x(b), y(b));
  await expect(page.locator('.stream')).toHaveCount(1);
  await page.mouse.move(x(a), y(a));
  await page.mouse.up();
  await expect(page.locator('.stream')).toHaveCount(0);
  await page.touchscreen.tap((x(a) + x(b)) / 2, (y(a) + y(b)) / 2);
  await expect(page.locator('.mark')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.mark')).toHaveCount(1);
  await page.locator('#giveHint').tap();
  await expect(page.locator('.mark')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('Prüfe das ×');
  await page.locator('#back').tap();
  await page.getByText('Ganzes Archiv').tap();
  await expect(page.locator('.card')).toHaveCount(30);
  await page.locator('.card').first().tap();
  await expect(page.locator('#board')).toBeVisible();
  await expect(page.locator('.mark')).toHaveCount(0);
});

test('hints explain the next edge without drawing it, and the player completes the loop', async ({ page }) => {
  await page.goto('/');
  await page.locator('#play').tap();
  await expect(page.locator('#board')).toBeVisible();
  const { solution } = puzzle(page.url().split('/').pop());
  const hint = page.locator('#giveHint');
  await hint.tap();
  await expect(page.getByRole('status')).toContainText('zwei Anschlüsse');
  await expect(page.locator('#undoMove')).toBeDisabled();
  const preview = page.locator('.suggestion');
  for (let i = 0; i < solution.size; i++) {
    await hint.tap();
    await expect(page.locator('.stream')).toHaveCount(i);
    const [start, end] = await preview.evaluate(path => {
      const transform = path.getScreenCTM();
      return [0, path.getTotalLength()].map(distance => {
        const point = path.getPointAtLength(distance).matrixTransform(transform);
        return [point.x, point.y];
      });
    });
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...end);
    await page.mouse.up();
    await expect(preview).toHaveCount(0);
  }
  await expect(page.getByRole('status')).toContainText('Geschafft');
  await page.reload();
  await expect(page.locator('#streak')).toHaveText('1 Tag');
  await expect(page.locator('#more')).toBeVisible();
});
