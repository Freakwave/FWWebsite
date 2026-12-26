import { expect, test } from '@playwright/test';
import { dayKey, puzzle } from '../../src/games/river/puzzle.js';
import { firstGeneratedDay } from '../../src/shared/calendar.js';
import { gameDate } from './date.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('start page displays cards for all games and navigates to each game page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#overview')).toBeVisible();
  await expect(page.locator('#gameCards .game-card')).toHaveCount(11);
  await expect(page.locator('#dailySummary')).toContainText('0 / 11');
  await page.locator('#gameCards .game-card[data-game="zoodoku"]').tap();
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#home h1')).toHaveText('Zoodoku');
  await page.locator('#navStart').tap();
  await expect(page.locator('#overview')).toBeVisible();
});

test('draws, erases, marks and resumes each day separately', async ({ page }) => {
  await page.goto('/');
  await page.locator('#gameCards .game-card[data-game="river"]').tap();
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
  const archiveLength = Math.floor((Date.parse(dayKey()) - Date.parse(firstGeneratedDay)) / 86400000);
  await expect(page.locator('.card')).toHaveCount(archiveLength);
  if (archiveLength) {
    const card = page.locator('.card').first();
    const expectedDate = gameDate(await card.getAttribute('href'));
    await card.tap();
    await expect(page.locator('#board')).toBeVisible();
    await expect(page.locator('#date')).toHaveText(expectedDate);
    await expect(page.locator('.mark')).toHaveCount(0);
  }
});

test('hints explain the next edge without drawing it, and the player completes the loop', async ({ page }) => {
  await page.goto('/#heute');
  await page.locator('#play').tap();
  await expect(page.locator('#board')).toBeVisible();
  const { solution, edges } = puzzle(page.url().split('/').pop());
  const hint = page.locator('#giveHint');
  await hint.tap();
  await expect(page.getByRole('status')).toContainText('Lokale Knotendeduktion');
  await expect(page.locator('#undoMove')).toBeDisabled();
  // Tapping Tipp again hides the hint highlight.
  await hint.tap();
  await expect(page.locator('.suggestion, .suggestion-exclude')).toHaveCount(0);
  const preview = page.locator('.suggestion');
  for (let attempt = 0; attempt < solution.size + edges.length; attempt++) {
    if (await page.locator('.stream').count() === solution.size) break;
    const count = await page.locator('.stream').count();
    await hint.tap();
    const excluded = page.locator('.suggestion-exclude');
    if (await excluded.count()) {
      const [x, y] = await excluded.evaluate(path => {
        const point = path.getPointAtLength(0);
        const center = new DOMPoint(point.x + 6, point.y + 6).matrixTransform(path.getScreenCTM());
        return [center.x, center.y];
      });
      // First tap on the board dismisses the hint without placing a mark; second tap places ×.
      await page.touchscreen.tap(x, y);
      await expect(excluded).toHaveCount(0);
      await page.touchscreen.tap(x, y);
      continue;
    }
    await expect(page.locator('.stream')).toHaveCount(count);
    const [start, end] = await preview.evaluate(path => {
      const transform = path.getScreenCTM();
      return [0, path.getTotalLength()].map(distance => {
        const point = path.getPointAtLength(distance).matrixTransform(transform);
        return [point.x, point.y];
      });
    });
    await hint.tap();
    await expect(preview).toHaveCount(0);
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...end);
    await page.mouse.up();
    await expect(preview).toHaveCount(0);
  }
  await expect(page.locator('.stream')).toHaveCount(solution.size);
  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#winNextGames')).toBeVisible();
  await expect(page.locator('#winGameList .win-game-chip')).toHaveCount(10);
  await page.reload();
  await expect(page.locator('#streak')).toHaveText('1 Tag');
  await expect(page.locator('#more')).toBeVisible();
  await page.locator('#winGameList .win-game-chip[data-game="tracks"]').tap();
  await expect(page.locator('#game h1')).toHaveText('Gleiswechsel');
  await expect(page.locator('#railway')).toBeVisible();
});
