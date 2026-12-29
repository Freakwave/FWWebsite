import { expect, test } from '@playwright/test';
import { dayKey } from '../../src/games/river/puzzle.js';
import { pieces, trackPuzzle } from '../../src/games/tracks/puzzle.js';
import { firstGeneratedDay } from '../../src/shared/calendar.js';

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
  const archiveLength = Math.floor((Date.parse(dayKey()) - Date.parse(firstGeneratedDay)) / 86400000);
  await expect(page.locator('.card')).toHaveCount(archiveLength);
  if (archiveLength) {
    await page.locator('.card').first().tap();
    await expect(page.locator('#game h1')).toHaveText('Gleiswechsel');
    await expect(empty).toHaveText('');
    await page.locator('#back').tap();
  } else {
    await page.goto('/gleiswechsel');
  }
  await page.getByRole('link', { name: 'Flussschleife' }).tap();
  await expect(page).toHaveURL(/\/flussschleife/);
  await page.locator('#navToday').tap();
  await expect(page.locator('#play')).toContainText('Jetzt spielen');
  await page.getByRole('link', { name: 'Gleiswechsel' }).tap();
  await expect(page).toHaveURL(/\/gleiswechsel/);
  await expect(page.locator('#play')).toContainText('Weiterspielen');
});

test('starts with fresh progress instead of carrying over an old save version', async ({ page }) => {
  const date = dayKey();
  await page.addInitScript(day => {
    localStorage.setItem(`gleiswechsel:3:${day}:0`, JSON.stringify({
      tiles: {}, seconds: 120, solved: true, updated: Date.now(),
    }));
  }, date);
  await page.goto('/gleiswechsel');
  await expect(page.locator('#play')).toContainText('Jetzt spielen');
});

test('explains a move without placing it and accepts the complete track without crosses', async ({ page }) => {
  await page.goto('/gleiswechsel');
  await page.locator('#play').tap();
  await page.locator('#giveHint').tap();
  await expect(page.locator('#railway .suggested')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('Vorschlag');
  await expect(page.locator('#undoMove')).toBeDisabled();
  await page.locator('#giveHint').tap();
  await expect(page.locator('#railway .suggested')).toHaveCount(0);
  const { given, solution } = trackPuzzle(page.url().split('/').pop());
  for (const [i, piece] of solution.entries()) {
    if (!piece || given[i]) continue;
    await page.locator('#palette').getByRole('button', { name: pieces[piece] }).tap();
    await page.locator('#railway button').nth(i).tap();
  }
  await expect(page.getByRole('status')).toContainText('Geschafft');
  await expect(page.locator('#railway .track-win-overlay')).toBeVisible();
  await expect(page.locator('#railway .track-win-overlay .train-loco')).toBeVisible();
  await page.reload();
  await expect(page.locator('#palette')).toBeHidden();
});
