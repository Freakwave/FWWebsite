import { expect, test } from '@playwright/test';
import { tentsPuzzle } from '../../src/games/tents/puzzle.js';
import { akariPuzzle } from '../../src/games/akari/puzzle.js';
import { shikakuPuzzle } from '../../src/games/shikaku/puzzle.js';
import { kuromasuPuzzle } from '../../src/games/kuromasu/puzzle.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function solveTents(page) {
  await page.goto('/#zeltplatz');
  await page.locator('#play').tap();
  await expect(page.locator('#tentsGrid')).toBeVisible();
  await expect(page.locator('#tentsGrid .is-conflict')).toHaveCount(0);

  const day = page.url().split('/').pop();
  const grid = tentsPuzzle(day, 0);
  expect(grid).toBeTruthy();

  await page.locator('#giveHint').tap();
  await expect(page.locator('#tentsGrid .hint-target')).toHaveCount(1);
  await page.locator('#giveHint').tap();

  for (let i = 0; i < grid.n; i++) {
    if (grid.solution[i] === 1) {
      await page.locator(`#tentsGrid button.tents-cell[data-cell="${i}"]`).tap();
    }
  }
  return grid;
}

async function solveAkari(page) {
  await page.goto('/#laternenhof');
  await page.locator('#play').tap();
  await expect(page.locator('#akariGrid')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = akariPuzzle(day, 0);
  expect(grid).toBeTruthy();

  await page.locator('#giveHint').tap();
  await expect(page.locator('#akariGrid .hint-target')).toHaveCount(1);
  await page.locator('#giveHint').tap();

  for (let i = 0; i < grid.n; i++) {
    if (grid.walls[i] === -2 && grid.solution[i] === 1) {
      await page.locator(`#akariGrid button.akari-cell[data-cell="${i}"]`).tap();
    }
  }
  return grid;
}

async function solveShikaku(page) {
  await page.goto('/#gartenbeete');
  await page.locator('#play').tap();
  await expect(page.locator('#shikakuGrid')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = shikakuPuzzle(day, 0);
  expect(grid).toBeTruthy();

  await page.locator('#giveHint').tap();
  await expect(page.locator('#shikakuGrid .shikaku-hint-rect')).toHaveCount(1);
  await page.locator('#giveHint').tap();

  const box = await page.locator('#shikakuGrid').boundingBox();
  expect(box).toBeTruthy();
  const cellX = x => box.x + ((x + 0.5) / grid.w) * box.width;
  const cellY = y => box.y + ((y + 0.5) / grid.h) * box.height;

  for (const r of grid.solution) {
    await page.mouse.move(cellX(r.x1), cellY(r.y1));
    await page.mouse.down();
    await page.mouse.move(cellX(r.x2), cellY(r.y2), { steps: 3 });
    await page.mouse.up();
  }
  return grid;
}

async function solveKuromasu(page) {
  await page.goto('/#schaefchenblick');
  await page.locator('#play').tap();
  await expect(page.locator('#kuromasuGrid')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = kuromasuPuzzle(day, 0);
  expect(grid).toBeTruthy();

  await page.locator('#giveHint').tap();
  await expect(page.locator('#kuromasuGrid .hint-target')).toHaveCount(1);
  await page.locator('#giveHint').tap();

  for (let i = 0; i < grid.n; i++) {
    if (grid.solution[i] === 1) {
      await page.locator(`#kuromasuGrid button.kuromasu-cell[data-cell="${i}"]`).tap();
    }
  }
  return grid;
}

test('plays, hints, solves, and animates Zeltplatz win screen', async ({ page }) => {
  const grid = await solveTents(page);
  await expect(page.getByRole('status')).toContainText('Geschafft');
  const overlay = page.locator('#tentsGrid .tents-win-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveClass(/\bwin-overlay\b/);

  const overlayBox = await overlay.boundingBox();
  const ratio = overlayBox.width / overlayBox.height;
  expect(Math.abs(ratio - grid.w / grid.h)).toBeLessThan(0.08);
  const firstCellBox = await page.locator('#tentsGrid .tents-cell[data-cell="0"]').boundingBox();
  expect(Math.abs(firstCellBox.x - overlayBox.x)).toBeLessThan(2);
  expect(Math.abs(firstCellBox.y - overlayBox.y)).toBeLessThan(2);
  const lastCellBox = await page.locator(`#tentsGrid .tents-cell[data-cell="${grid.n - 1}"]`).boundingBox();
  expect(Math.abs((lastCellBox.x + lastCellBox.width) - (overlayBox.x + overlayBox.width))).toBeLessThan(2);
  expect(Math.abs((lastCellBox.y + lastCellBox.height) - (overlayBox.y + overlayBox.height))).toBeLessThan(2);

  const firefly = overlay.locator('.tents-win-firefly').first();
  await expect(firefly).toBeVisible();
  const t1 = await firefly.getAttribute('transform');
  await page.waitForTimeout(350);
  const t2 = await firefly.getAttribute('transform');
  expect(t2).not.toBe(t1);
});

test('plays, hints, solves, and animates Laternenhof win screen', async ({ page }) => {
  const grid = await solveAkari(page);
  await expect(page.getByRole('status')).toContainText('Geschafft');
  const overlay = page.locator('#akariGrid .akari-win-overlay');
  await expect(overlay).toBeVisible();

  const overlayBox = await overlay.boundingBox();
  const ratio = overlayBox.width / overlayBox.height;
  expect(Math.abs(ratio - grid.w / grid.h)).toBeLessThan(0.08);

  const halo = overlay.locator('.akari-win-halo').first();
  await expect(halo).toBeVisible();
  const t1 = await halo.getAttribute('transform');
  await page.waitForTimeout(350);
  const t2 = await halo.getAttribute('transform');
  expect(t2).not.toBe(t1);
});

test('plays, hints, solves, and animates Gartenbeete win screen', async ({ page }) => {
  const grid = await solveShikaku(page);
  await expect(page.getByRole('status')).toContainText('Geschafft');
  const overlay = page.locator('#shikakuGrid .shikaku-win-overlay');
  await expect(overlay).toBeVisible();

  const overlayBox = await overlay.boundingBox();
  const ratio = overlayBox.width / overlayBox.height;
  expect(Math.abs(ratio - grid.w / grid.h)).toBeLessThan(0.08);

  const butterfly = overlay.locator('.shikaku-win-butterfly').first();
  await expect(butterfly).toBeVisible();
  const t1 = await butterfly.getAttribute('transform');
  await page.waitForTimeout(350);
  const t2 = await butterfly.getAttribute('transform');
  expect(t2).not.toBe(t1);
});

test('plays, hints, solves, and animates Schäfchenblick win screen', async ({ page }) => {
  const grid = await solveKuromasu(page);
  await expect(page.getByRole('status')).toContainText('Geschafft');
  const overlay = page.locator('#kuromasuGrid .kuromasu-win-overlay');
  await expect(overlay).toBeVisible();

  const overlayBox = await overlay.boundingBox();
  const ratio = overlayBox.width / overlayBox.height;
  expect(Math.abs(ratio - grid.w / grid.h)).toBeLessThan(0.08);

  const sheep = overlay.locator('.kuromasu-win-sheep').first();
  await expect(sheep).toBeVisible();
  const t1 = await sheep.getAttribute('transform');
  await page.waitForTimeout(350);
  const t2 = await sheep.getAttribute('transform');
  expect(t2).not.toBe(t1);
});

test('keeps calm win animations running under prefers-reduced-motion: reduce for Zeltplatz, Laternenhof, Gartenbeete, and Schäfchenblick', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await solveTents(page);
  const firefly = page.locator('#tentsGrid .tents-win-overlay .tents-win-firefly').first();
  await expect(firefly).toBeVisible();
  const f1 = await firefly.getAttribute('transform');
  await page.waitForTimeout(350);
  const f2 = await firefly.getAttribute('transform');
  expect(f2).not.toBe(f1);

  await solveAkari(page);
  const halo = page.locator('#akariGrid .akari-win-overlay .akari-win-halo').first();
  await expect(halo).toBeVisible();
  const h1 = await halo.getAttribute('transform');
  await page.waitForTimeout(350);
  const h2 = await halo.getAttribute('transform');
  expect(h2).not.toBe(h1);

  await solveShikaku(page);
  const butterfly = page.locator('#shikakuGrid .shikaku-win-overlay .shikaku-win-butterfly').first();
  await expect(butterfly).toBeVisible();
  const b1 = await butterfly.getAttribute('transform');
  await page.waitForTimeout(350);
  const b2 = await butterfly.getAttribute('transform');
  expect(b2).not.toBe(b1);

  await solveKuromasu(page);
  const sheep = page.locator('#kuromasuGrid .kuromasu-win-overlay .kuromasu-win-sheep').first();
  await expect(sheep).toBeVisible();
  const s1 = await sheep.getAttribute('transform');
  await page.waitForTimeout(350);
  const s2 = await sheep.getAttribute('transform');
  expect(s2).not.toBe(s1);
});
