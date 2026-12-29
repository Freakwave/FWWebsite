import { expect, test } from '@playwright/test';
import { sunpathPuzzle } from '../../src/games/sunpath/puzzle.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('renders uniform border clues, rainbow ray overlay, toolbar, help guide, and solves Sonnenpfad', async ({ page }) => {
  await page.goto('/sonnenpfad');
  await page.locator('#play').tap();
  await expect(page.locator('#sunpathBoard')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = sunpathPuzzle(day, 0);
  expect(grid).toBeTruthy();

  // Verify all 4 sides of border clues have identical square dimensions.
  const boxes = await page.locator('#sunpathBoard .sp-clue').evaluateAll(els =>
    els.map(el => {
      const r = el.getBoundingClientRect();
      return { ray: el.dataset.ray, w: r.width, h: r.height };
    })
  );
  expect(boxes.length).toBe(2 * (grid.w + grid.h));
  const refW = boxes[0].w;
  const refH = boxes[0].h;
  expect(Math.abs(refW - refH)).toBeLessThan(1.5);
  for (const b of boxes) {
    expect(Math.abs(b.w - refW)).toBeLessThan(1.5);
    expect(Math.abs(b.h - refH)).toBeLessThan(1.5);
  }

  // Tap a cloud-reflecting ray clue and verify userSpaceOnUse rainbow gradient & active state.
  const cloudRay = grid.rays.find(r => r.hasCloud);
  const clueBtn = page.locator(`#sunpathBoard .sp-clue[data-ray="${cloudRay.id}"]`);
  await clueBtn.tap();
  await expect(clueBtn).toHaveClass(/active/);
  await expect(page.locator('.sp-ray-overlay .sp-beam-rainbow-band')).toHaveCount(1);
  const gradUnits = await page.locator('.sp-ray-overlay linearGradient').getAttribute('gradientUnits');
  expect(gradUnits).toBe('userSpaceOnUse');

  // Verify toolbar labels do not overflow their buttons.
  const overflows = await page.locator('#sunpathTools .sp-tool').evaluateAll(els =>
    els.map(el => el.scrollWidth > el.clientWidth + 1)
  );
  expect(overflows.every(o => !o)).toBe(true);

  // Verify help dialog explains goal and border numbers.
  await page.locator('#rules').tap();
  await expect(page.locator('#sunpathGuide')).toBeVisible();
  await expect(page.locator('#sunpathGuide')).toContainText('Ziel:');
  await expect(page.locator('#sunpathGuide')).toContainText('Was bedeuten die Randzahlen?');
  await page.locator('dialog button.primary').tap();

  // Place a note, undo: the active ray must stay visible through toolbar selection and placement.
  const firstEmpty = grid.clouds.findIndex(c => !c);
  await page.locator('#sunpathTools .sp-tool[data-tool="note"]').tap();
  await expect(clueBtn).toHaveClass(/active/);
  await expect(page.locator(`.sp-ray-overlay[data-ray="${cloudRay.id}"]`)).toHaveCount(1);

  await page.locator(`#sunpathBoard button.sp-cell[data-cell="${firstEmpty}"]`).tap();
  await expect(page.locator(`#sunpathBoard button.sp-cell[data-cell="${firstEmpty}"] .sp-notes-grid`)).toBeVisible();
  await expect(clueBtn).toHaveClass(/active/);
  await expect(page.locator(`.sp-ray-overlay[data-ray="${cloudRay.id}"]`)).toHaveCount(1);

  await page.locator('#undoMove').tap();
  await expect(page.locator(`#sunpathBoard button.sp-cell[data-cell="${firstEmpty}"] .sp-notes-grid`)).toHaveCount(0);
  await expect(clueBtn).toHaveClass(/active/);
  await expect(page.locator(`.sp-ray-overlay[data-ray="${cloudRay.id}"]`)).toHaveCount(1);

  // Tapping another clue switches the ray; tapping the same clue again hides it.
  const otherRay = grid.rays.find(r => r.id !== cloudRay.id);
  const otherClueBtn = page.locator(`#sunpathBoard .sp-clue[data-ray="${otherRay.id}"]`);
  await otherClueBtn.tap();
  await expect(clueBtn).not.toHaveClass(/active/);
  await expect(otherClueBtn).toHaveClass(/active/);
  await expect(page.locator(`.sp-ray-overlay[data-ray="${otherRay.id}"]`)).toHaveCount(1);
  await otherClueBtn.tap();
  await expect(otherClueBtn).not.toHaveClass(/active/);
  await expect(page.locator('.sp-ray-overlay')).toHaveCount(0);

  // Turn off note mode, verify hint toggle, and fill every empty cell with the solution.
  await page.locator('#sunpathTools .sp-tool[data-tool="note"]').tap();
  await page.locator('#giveHint').tap();
  await expect(page.locator('#sunpathBoard .hint-target')).toHaveCount(1);
  await page.locator('#giveHint').tap();
  await expect(page.locator('#sunpathBoard .hint-target')).toHaveCount(0);
  for (const obj of ['S', 'K', 'T']) {
    const tool = page.locator(`#sunpathTools .sp-tool[data-tool="${obj}"]`);
    if (await tool.getAttribute('aria-pressed') !== 'true') {
      await tool.tap();
    }
    for (let i = 0; i < grid.w * grid.h; i++) {
      if (!grid.clouds[i] && grid.solution[i] === obj) {
        await page.locator(`#sunpathBoard button.sp-cell[data-cell="${i}"]`).tap();
      }
    }
  }

  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#sunpathBoard .sunpath-win-overlay')).toBeVisible();
  await expect(page.locator('#more')).toBeVisible();
});
