import { expect, test } from '@playwright/test';
import { gameDate } from './date.js';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

for (const railway of [false, true]) {
  test(`${railway ? 'Gleiswechsel' : 'Flussschleife'} offers all sizes today and in the archive`, async ({ page }) => {
    await page.goto(railway ? '/gleiswechsel' : '/flussschleife');
    const select = page.getByRole('combobox', { name: 'Schwierigkeitsstufe' });
    await expect(page.locator('#play')).toHaveAttribute('href', /.+/);
    const links = [page.locator('#play')];
    if (await page.locator('.card').count()) links.push(page.locator('.card').first());
    for (const link of links) {
      await expect(link).toHaveAttribute('href', /.+/);
      const expectedDate = gameDate(await link.getAttribute('href'));
      await link.tap();
      await expect(select).toBeVisible();
      await expect(page.locator('#date')).toHaveText(expectedDate);
      const date = await page.locator('#date').textContent();
      for (const [level, w, h] of [['Leicht', 6, 8], ['Mittel', 8, 10], ['Knifflig', 12, 14]]) {
        await select.selectOption({ label: `${level} · ${w} × ${h}` });
        const board = page.locator(railway ? '#railway' : '#board');
        if (railway) {
          await expect(board.locator('button')).toHaveCount(w * h);
          await expect(board.locator('span')).toHaveCount(w + h);
          const cells = await board.locator('button').evaluateAll(buttons =>
            buttons.map(b => b.getBoundingClientRect().toJSON()));
          const size = cells[0].width;
          for (const [i, cell] of cells.entries()) {
            expect(Math.abs(cell.width - size)).toBeLessThan(0.1);
            expect(Math.abs(cell.height - size)).toBeLessThan(0.1);
            if (i % w) expect(cell.left).toBe(cells[i - 1].right);
            if (i >= w) expect(cell.top).toBe(cells[i - w].bottom);
          }
        } else {
          await expect(board).toHaveAttribute('viewBox', `0 0 ${w * 50} ${h * 50}`);
          const box = await board.boundingBox();
          expect(box.width / box.height).toBeCloseTo(w / h);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
        await expect(page.locator('#date')).toHaveText(date);
      }
      await page.locator('#back').tap();
    }
  });
}

test('keeps progress separate by level across switches and reloads', async ({ page }) => {
  await page.goto('/gleiswechsel');
  await page.locator('#play').tap();
  const field = page.locator('#railway button:enabled').first();
  await field.tap();
  await page.locator('#level').selectOption('2');
  await expect(page.locator('#railway button')).toHaveCount(168);
  await expect(field).toHaveText('');
  await page.getByRole('button', { name: 'Leer', exact: true }).tap();
  await field.tap();
  await page.reload();
  await expect(page.locator('#level')).toHaveValue('2');
  await expect(field).toHaveText('×');
  await page.locator('#level').selectOption('0');
  await expect(field).toHaveText('?');
});
