import { expect, test } from '@playwright/test';
import { dayKey } from '../../src/games/river/puzzle.js';
import { tentsPuzzle } from '../../src/games/tents/puzzle.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('shares spoiler-free results, tracks local statistics, and supports archive calendar & filters', async ({ page }) => {
  const today = dayKey();
  const grid = tentsPuzzle(today, 0);
  expect(grid).toBeTruthy();

  // Pre-seed all tents except the last one so we trigger the real win flow in 1 tap
  const tentCells = [];
  for (let i = 0; i < grid.n; i++) {
    if (grid.solution[i] === 1) tentCells.push(i);
  }
  const lastTent = tentCells.pop();
  const seededCells = Object.fromEntries(tentCells.map(i => [i, 'T']));

  await page.addInitScript(({ date, cells }) => {
    window.__copiedShare = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async text => { window.__copiedShare = text; },
      },
    });
    const key = `zeltplatz:5:${date}:0`;
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({
        cells,
        seconds: 42,
        hintsUsed: 0,
        solved: false,
        updated: Date.now(),
      }));
    }
  }, { date: today, cells: seededCells });

  // 1. Open today's Zeltplatz Leicht and place the final tent to solve
  await page.goto(`/zeltplatz/${today}`);
  await expect(page.locator('#tentsGrid')).toBeVisible();
  await page.locator(`#tentsGrid button.tents-cell[data-cell="${lastTent}"]`).tap();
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
  await page.goto('/zeltplatz/archiv');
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

test('opens game help dialogs with illustrated deduction techniques from start-page ? buttons and in-game rules', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lexiconBtn')).toHaveCount(0);
  await expect(page.locator('#lexicon')).toHaveCount(0);
  await expect(page.locator('#gameCards .game-card-help')).toHaveCount(12);

  // Open Gleiswechsel help directly from the start-page card's ? button without leaving overview
  await page.locator('#gameCards .game-card-help[data-help-game="tracks"]').tap();
  const dialog = page.locator('#guideDialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#guideTitle')).toHaveText('So geht Gleiswechsel');
  await expect(dialog.locator('.guide-techniques .lex-card')).toHaveCount(5);
  await expect(dialog.locator('.guide-techniques .lex-diagram svg.lex-svg').first()).toBeVisible();
  await expect(page.locator('#overview')).toBeVisible();

  await dialog.locator('.dialog-close').tap();
  await expect(dialog).toBeHidden();

  // Open help from inside a game (Gartenbeete) and verify integrated deduction techniques
  await page.goto('/gartenbeete');
  await page.locator('#rules').tap();
  await expect(dialog).toBeVisible();
  await expect(page.locator('#guideTitle')).toHaveText('So geht Gartenbeete');
  await expect(dialog.locator('.guide-techniques .lex-card')).toHaveCount(4);
  await expect(dialog.locator('.guide-techniques .lex-diagram svg.lex-svg').first()).toBeVisible();
});

test('confirms puzzle restart dialog and validates privacy contact page', async ({ page }) => {
  await page.goto('/farbfelder');
  await page.locator('#play').tap();
  await expect(page.locator('#fieldGrid')).toBeVisible();

  const cell = page.locator('#fieldGrid button:enabled').first();
  await cell.tap();
  await expect(cell).toHaveClass(/color-g/);

  // Cancel restart keeps board state
  await page.locator('#restart').tap();
  const confirmDialog = page.locator('#confirmDialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.locator('button.secondary').tap();
  await expect(confirmDialog).toBeHidden();
  await expect(cell).toHaveClass(/color-g/);

  // Confirm restart clears board state
  await page.locator('#restart').tap();
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Neu starten' }).tap();
  await expect(cell).not.toHaveClass(/color-g|color-b/);

  // Privacy & contact page renders form cleanly
  await page.route('**/api/altcha/challenge', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ algorithm: 'SHA-256', challenge: 'abc', salt: 'def', signature: 'ghi' }) }),
  );
  await page.goto('/datenschutz.html');
  await expect(page.locator('#contact-form')).toBeVisible();
  await expect(page.locator('#contact-submit')).toBeVisible();
});
