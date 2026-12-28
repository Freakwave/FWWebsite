import { expect, test } from '@playwright/test';

test('auto-reloads once on failed game chunk load and opens the clicked game', async ({ page }) => {
  let attempts = 0;
  await page.route('**/src/games/snake/index.js*', route => {
    attempts++;
    if (attempts === 1) {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' });
    }
    return route.continue();
  });

  await page.goto('/');
  await page.locator('.game-card[data-game="snake"] .game-card-link').click();

  await expect(page).toHaveURL(/\/schlangenring$/);
  await expect(page.locator('#home h1')).toHaveText('Schlangenring');
  expect(attempts).toBeGreaterThanOrEqual(2);
});

test('shows a visible top warning with reload button when a game fails to load persistently', async ({ page }) => {
  await page.route('**/src/games/snake/index.js*', route =>
    route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }),
  );

  await page.goto('/');
  await page.locator('.game-card[data-game="snake"] .game-card-link').click();

  const warning = page.locator('#warning');
  await expect(warning).toBeVisible();
  await expect(warning).toBeInViewport();
  await expect(warning).toContainText('Das Spiel konnte nicht geladen werden');
  await expect(warning.getByRole('button', { name: 'Seite neu laden' })).toBeVisible();
});
