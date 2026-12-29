import { expect, test } from '@playwright/test';
import { bridgesPuzzle } from '../../src/games/bridges/puzzle.js';
import { BRIDGE_PAD, BRIDGE_STEP } from '../../src/games/bridges/board.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('plays Inselbrücken via drag, tap, hints, and persists solved state across reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('#gameCards .game-card[data-game="bridges"]').tap();
  await expect(page.locator('#home h1')).toHaveText('Inselbrücken');
  await page.locator('#play').tap();
  await expect(page.locator('#bridgesBoard')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = bridgesPuzzle(day, 0);
  expect(grid).toBeTruthy();

  const box = await page.locator('#bridgesBoard').boundingBox();
  const vbW = (grid.w - 1) * BRIDGE_STEP + BRIDGE_PAD * 2;
  const vbH = (grid.h - 1) * BRIDGE_STEP + BRIDGE_PAD * 2;
  const islandScreen = isl => [
    box.x + ((BRIDGE_PAD + isl.x * BRIDGE_STEP) / vbW) * box.width,
    box.y + ((BRIDGE_PAD + isl.y * BRIDGE_STEP) / vbH) * box.height,
  ];
  const corridorScreen = edge => {
    const a = grid.islands[edge.a];
    // Offset 0.5 from island a stays outside island hit radius (27 > 18.5) and
    // strictly between integer grid lines so it never lands on a crossing corridor.
    const sx = BRIDGE_PAD + (edge.dir === 'H' ? a.x + 0.5 : a.x) * BRIDGE_STEP;
    const sy = BRIDGE_PAD + (edge.dir === 'V' ? a.y + 0.5 : a.y) * BRIDGE_STEP;
    return [
      box.x + (sx / vbW) * box.width,
      box.y + (sy / vbH) * box.height,
    ];
  };

  // Drag from an island toward a connected neighbor to build 1 bridge, then again for 2, then 3rd time removes it
  const firstEdgeId = Object.keys(grid.solution)[0];
  const firstEdge = grid.edgeById.get(firstEdgeId);
  const [sx, sy] = islandScreen(grid.islands[firstEdge.a]);
  const [ex, ey] = islandScreen(grid.islands[firstEdge.b]);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(ex, ey, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#bridgesBoard .bridge-span')).toHaveCount(1);

  // Undo removes the bridge
  await page.locator('#undoMove').tap();
  await expect(page.locator('#bridgesBoard .bridge-span')).toHaveCount(0);

  // Hint highlights a deductive next step without mutating the board (1 line for single, 2 for double bridge)
  await page.locator('#giveHint').tap();
  expect(await page.locator('#bridgesBoard .bridge-hint-line, #bridgesBoard .bridge-hint-exclude').count()).toBeGreaterThan(0);
  await expect(page.locator('#bridgesBoard .bridge-span')).toHaveCount(0);
  // Dismiss hint
  await page.locator('#giveHint').tap();
  await expect(page.locator('#bridgesBoard .bridge-hint-line, #bridgesBoard .bridge-hint-exclude')).toHaveCount(0);

  // Solve the puzzle by clicking each solution bridge corridor the required number of times
  for (const [edgeId, count] of Object.entries(grid.solution)) {
    const edge = grid.edgeById.get(edgeId);
    const [cx, cy] = corridorScreen(edge);
    for (let k = 0; k < count; k++) {
      await page.mouse.click(cx, cy);
    }
  }

  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#winBadge')).toContainText('Alle Inseln verbunden!');
  await expect(page.locator('#more')).toBeVisible();

  const layer = page.locator('#bridgesBoard .bridges-win-layer');
  await expect(layer).toBeVisible();
  await expect(layer.locator('.bridges-win-lighthouse')).toBeVisible();
  await expect(layer.locator('.bridges-win-lantern-core').first()).toBeVisible();

  const keeper = layer.locator('.bridges-win-keeper');
  const beam = layer.locator('.bridges-win-beam-rotator');
  await expect(keeper).toBeVisible();
  const k1 = await keeper.getAttribute('transform');
  const b1 = await beam.getAttribute('transform');
  await expect.poll(() => keeper.getAttribute('transform')).not.toBe(k1);
  await expect.poll(() => beam.getAttribute('transform')).not.toBe(b1);

  await page.reload();
  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#bridgesBoard .bridges-win-layer')).toBeVisible();
});
