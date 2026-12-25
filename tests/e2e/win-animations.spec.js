import { expect, test } from '@playwright/test';
import { aquariumPuzzle } from '../../src/js/aquarium.js';
import { zoodokuPuzzle } from '../../src/js/zoodoku.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('animates the fish jumping from basin to basin on the Aquarium win screen', async ({ page }) => {
  await page.goto('/#aquarium');
  await page.locator('#play').tap();
  await expect(page.locator('#aquariumGrid')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = aquariumPuzzle(day, 0);
  expect(grid).toBeTruthy();

  for (let i = 0; i < grid.w * grid.h; i++) {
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
  await page.waitForTimeout(350);
  const t2 = await fish.getAttribute('transform');
  expect(t2).not.toBe(t1);
});

test('animates the thief with the golden apple fleeing from Pippa on the Zoodoku win screen', async ({ page }) => {
  await page.goto('/#zoodoku');
  await page.locator('#play').tap();
  await expect(page.locator('#zooBoard')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = zoodokuPuzzle(day, 0);
  expect(grid).toBeTruthy();

  // Switch to place tool and place every animal at its solved cell.
  await page.locator('#zooTools .zoo-tool[data-tool="place"]').tap();
  for (let a = 0; a < grid.animals.length; a++) {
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
  await page.waitForTimeout(350);
  const c2 = await culprit.getAttribute('transform');
  const p2 = await pippa.getAttribute('transform');
  expect(c2).not.toBe(c1);
  expect(p2).not.toBe(p1);
});

test('still plays calm Aquarium and Zoodoku win animations under prefers-reduced-motion: reduce', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.goto('/#aquarium');
  await page.locator('#play').tap();
  await expect(page.locator('#aquariumGrid')).toBeVisible();
  const aqDay = page.url().split('/').pop();
  const aqGrid = aquariumPuzzle(aqDay, 0);
  for (let i = 0; i < aqGrid.w * aqGrid.h; i++) {
    if (aqGrid.solution[i] === 1) {
      await page.locator(`#aquariumGrid button.aq-cell[data-cell="${i}"]`).tap();
    }
  }
  const fish = page.locator('#aquariumGrid .aquarium-win-overlay .aq-win-fish');
  await expect(fish).toBeVisible();
  const f1 = await fish.getAttribute('transform');
  await page.waitForTimeout(400);
  const f2 = await fish.getAttribute('transform');
  expect(f2).not.toBe(f1);

  await page.goto('/#zoodoku');
  await page.locator('#play').tap();
  await expect(page.locator('#zooBoard')).toBeVisible();
  const zDay = page.url().split('/').pop();
  const zGrid = zoodokuPuzzle(zDay, 0);
  await page.locator('#zooTools .zoo-tool[data-tool="place"]').tap();
  for (let a = 0; a < zGrid.animals.length; a++) {
    await page.locator('#zooCards .zoo-card').nth(a).tap();
    await page.locator(`#zooBoard button.zoo-cell[data-cell="${zGrid.solution[a]}"]`).tap();
  }
  const culprit = page.locator('#zooBoard .zoo-win-overlay .zoo-win-culprit');
  await expect(culprit).toBeVisible();
  const c1 = await culprit.getAttribute('transform');
  await page.waitForTimeout(400);
  const c2 = await culprit.getAttribute('transform');
  expect(c2).not.toBe(c1);
});
