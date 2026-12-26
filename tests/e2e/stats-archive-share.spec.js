import { expect, test } from '@playwright/test';
import { tentsPuzzle } from '../../src/games/tents/puzzle.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('shares spoiler-free results, tracks local statistics, and supports archive calendar & filters', async ({ page }) => {
  // Stub clipboard.writeText to capture copied share card deterministically
  await page.addInitScript(() => {
    window.__copiedShare = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async text => { window.__copiedShare = text; },
      },
    });
  });

  // 1. Solve today's Zeltplatz Leicht without hints
  await page.goto('/#zeltplatz');
  await page.locator('#play').tap();
  await expect(page.locator('#tentsGrid')).toBeVisible();

  const day = page.url().split('/').pop();
  const grid = tentsPuzzle(day, 0);
  expect(grid).toBeTruthy();

  for (let i = 0; i < grid.n; i++) {
    if (grid.solution[i] === 1) {
      await page.locator(`#tentsGrid button.tents-cell[data-cell="${i}"]`).tap();
    }
  }
  await expect(page.getByRole('status')).toContainText('Geschafft');

  // 2. Test spoiler-free share button
  const shareBtn = page.locator('#shareResult');
  await expect(shareBtn).toBeVisible();
  await shareBtn.tap();
  await expect(page.locator('#shareFeedback')).toContainText('spoilerfrei kopiert');
  const copied = await page.evaluate(() => window.__copiedShare);
  expect(copied).toContain('Giemsa');
  expect(copied).toContain('Zeltplatz · Leicht');
  expect(copied).toContain('ohne Tipps');
  expect(copied).toContain('🟢⚪⚪');

  // 3. Open Statistics page via header button and verify KPIs, heatmap, and game row
  await page.locator('#statsBtn').tap();
  await expect(page.locator('#stats')).toBeVisible();
  await expect(page.locator('#statsKpis .stat-kpi').first()).toContainText('1');
  await expect(page.locator('#statsHeatmap .hm-cell.l1')).toHaveCount(1);
  await expect(page.locator('#statsGames .stat-game-row[data-game="tents"]')).toContainText('1 gelöst');

  // 4. Open Zeltplatz full archive and verify month calendar, filters, and random unsolved button
  await page.goto('/#zeltarchiv');
  await expect(page.locator('#archiveCalendar')).toBeVisible();
  await expect(page.locator('#archiveCalendar .cal-cell.is-today')).toHaveClass(/is-partial/);
  await expect(page.locator('#archiveToolbar .filter-pill')).toHaveCount(4);

  // Filter to "Gelöst" (none fully solved across all 3 levels yet -> empty message)
  await page.locator('#archiveToolbar .filter-pill[data-filter="solved"]').tap();
  await expect(page.locator('#days .archive-empty')).toBeVisible();

  // Switch back to "Alle" and use random unsolved puzzle button
  await page.locator('#archiveToolbar .filter-pill[data-filter="all"]').tap();
  const randomBtn = page.locator('#randomArchiveBtn');
  await expect(randomBtn).toBeEnabled();
  await randomBtn.tap();
  await expect(page.locator('#tentsGrid')).toBeVisible();
});

test('opens the Rätsel-Lexikon / Deduktions-Schule from header and game guide dialog', async ({ page }) => {
  await page.goto('/');
  await page.locator('#lexiconBtn').tap();
  await expect(page.locator('#lexicon')).toBeVisible();
  await expect(page.locator('#lexiconGames .lex-tab')).toHaveCount(11);
  await expect(page.locator('#lexiconContent .lex-card')).toHaveCount(4);
  await expect(page.locator('#lexiconContent .lex-diagram svg').first()).toBeVisible();

  // Switch to Laternenhof inside lexicon
  await page.locator('#lexiconGames .lex-tab[data-game="akari"]').tap();
  await expect(page.locator('#lexiconContent h2')).toHaveText('Laternenhof');
  await expect(page.locator('#lexiconContent .lex-card')).toHaveCount(4);

  // Jump from a game's help dialog straight to that game's deduction school
  await page.goto('/#gartenbeete');
  await page.locator('#rules').tap();
  await expect(page.locator('#guideLexiconLink')).toContainText('Gartenbeete');
  await page.locator('#guideLexiconLink').tap();
  await expect(page.locator('#lexicon')).toBeVisible();
  await expect(page.locator('#lexiconContent h2')).toHaveText('Gartenbeete');
});
