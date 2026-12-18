import { expect, test } from '@playwright/test';
import { pieces, trackPuzzle } from '../../src/js/tracks.js';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test('keeps train notes separate from river saves and archived days', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Gleiswechsel' }).tap();
  await page.locator('#play').tap();
  const empty = page.locator('#railway button:enabled').first();
  await empty.tap();
  await expect(empty).toHaveText('?');
  await page.reload();
  await expect(empty).toHaveText('?');
  await page.getByRole('button', { name: 'Leer', exact: true }).tap();
  await empty.tap();
  await expect(empty).toHaveText('×');
  await page.locator('#undoMove').tap();
  await expect(empty).toHaveText('?');
  await page.locator('#back').tap();
  await page.getByText('Ganzes Archiv').tap();
  await expect(page.locator('.card')).toHaveCount(30);
  await page.locator('.card').first().tap();
  await expect(page.locator('#game h1')).toHaveText('Gleiswechsel');
  await expect(empty).toHaveText('');
  await page.locator('#back').tap();
  await page.getByRole('link', { name: 'Flussschleife' }).tap();
  await page.locator('nav a').first().tap();
  await expect(page.locator('#play')).toContainText('Jetzt spielen');
  await page.getByRole('link', { name: 'Gleiswechsel' }).tap();
  await expect(page.locator('#play')).toContainText('Weiterspielen');
});

test('explains a move without placing it and accepts the complete track without crosses', async ({ page }) => {
  await page.goto('/#gleiswechsel');
  await page.locator('#play').tap();
  await page.locator('#giveHint').tap();
  await expect(page.locator('#railway .suggested')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('Vorschlag');
  await expect(page.locator('#undoMove')).toBeDisabled();
  const { given, solution } = trackPuzzle(page.url().split('/').pop());
  for (const [i, piece] of solution.entries()) {
    if (!piece || given[i]) continue;
    await page.locator('#palette').getByRole('button', { name: pieces[piece] }).tap();
    await page.locator('#railway button').nth(i).tap();
  }
  await expect(page.getByRole('status')).toContainText('Geschafft');
  await page.reload();
  await expect(page.locator('#streak')).toHaveText('1 Tag');
  await expect(page.locator('#palette')).toBeHidden();
});
