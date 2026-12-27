import { expect, test } from '@playwright/test';
import { aquariumPuzzle } from '../../src/games/aquarium/puzzle.js';
import { zoodokuPuzzle } from '../../src/games/zoodoku/puzzle.js';
import { bridgesPuzzle } from '../../src/games/bridges/puzzle.js';
import { BRIDGE_PAD, BRIDGE_STEP } from '../../src/games/bridges/board.js';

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

async function solveBridgesLevel0(page) {
  await page.goto('/#inselbruecken');
  await page.locator('#play').tap();
  await expect(page.locator('#bridgesBoard')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = bridgesPuzzle(day, 0);
  expect(grid).toBeTruthy();

  const box = await page.locator('#bridgesBoard').boundingBox();
  const vbW = (grid.w - 1) * BRIDGE_STEP + BRIDGE_PAD * 2;
  const vbH = (grid.h - 1) * BRIDGE_STEP + BRIDGE_PAD * 2;
  const toScreen = (sx, sy) => [
    box.x + (sx / vbW) * box.width,
    box.y + (sy / vbH) * box.height,
  ];

  // Click half-grid offset from island a for every solution bridge (never lands on an integer crossing)
  for (const [edgeId, count] of Object.entries(grid.solution)) {
    const edge = grid.edgeById.get(edgeId);
    const a = grid.islands[edge.a];
    const mx = BRIDGE_PAD + (edge.dir === 'H' ? a.x + 0.5 : a.x) * BRIDGE_STEP;
    const my = BRIDGE_PAD + (edge.dir === 'V' ? a.y + 0.5 : a.y) * BRIDGE_STEP;
    const [tx, ty] = toScreen(mx, my);
    for (let k = 0; k < count; k++) {
      await page.mouse.click(tx, ty);
    }
  }
}

test('animates the lighthouse beam, bridge lanterns, and strolling lantern-keeper on the Inselbrücken win screen', async ({ page }) => {
  await solveBridgesLevel0(page);

  await expect(page.getByRole('status')).toContainText('Geschafft');
  const layer = page.locator('#bridgesBoard .bridges-win-layer');
  await expect(layer).toBeVisible();
  await expect(layer.locator('.bridges-win-lighthouse')).toBeVisible();
  await expect(layer.locator('.bridges-win-lantern-core').first()).toBeVisible();

  const keeper = layer.locator('.bridges-win-keeper');
  const beam = layer.locator('.bridges-win-beam-rotator');
  await expect(keeper).toBeVisible();

  const k1 = await keeper.getAttribute('transform');
  const b1 = await beam.getAttribute('transform');
  await page.waitForTimeout(320);
  const k2 = await keeper.getAttribute('transform');
  const b2 = await beam.getAttribute('transform');
  expect(k2).not.toBe(k1);
  expect(b2).not.toBe(b1);
});

test('still plays calm Aquarium, Zoodoku, and Inselbrücken win animations under prefers-reduced-motion: reduce', async ({ page }) => {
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

  await solveBridgesLevel0(page);
  const keeper = page.locator('#bridgesBoard .bridges-win-layer .bridges-win-keeper');
  await expect(keeper).toBeVisible();
  const k1 = await keeper.getAttribute('transform');
  await page.waitForTimeout(400);
  const k2 = await keeper.getAttribute('transform');
  expect(k2).not.toBe(k1);
});
