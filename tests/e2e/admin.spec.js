import { test, expect } from '@playwright/test';

test.describe('Admin dashboard & runtime site config', () => {
  test('admin login flow, tabs, and puzzle override UI work smoothly', async ({ page }) => {
    let authenticated = false;
    let overrideActive = false;

    await page.route('**/api/admin/**', async (route) => {
      const url = new URL(route.request().url());
      const method = route.request().method();

      if (url.pathname === '/api/admin/session') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            configured: true,
            authenticated,
            totpRequired: false,
            expiresAt: authenticated ? '2026-12-27T23:00:00.000Z' : null,
          }),
        });
      }

      if (url.pathname === '/api/admin/login' && method === 'POST') {
        const body = route.request().postDataJSON();
        if (body.password !== 'secret') {
          return route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Passwort ungültig.' }),
          });
        }
        authenticated = true;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ authenticated: true, expiresAt: '2026-12-27T23:00:00.000Z' }),
        });
      }

      if (url.pathname === '/api/admin/logout' && method === 'POST') {
        authenticated = false;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ authenticated: false }),
        });
      }

      if (url.pathname === '/api/admin/dashboard') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            days: 14,
            startDate: '2026-12-14',
            endDate: '2026-12-27',
            today: { date: '2026-12-27', starts: 12, solves: 9, hints: 3, resets: 1, archiveSolves: 2, solveRate: 75 },
            periodTotals: { starts: 120, solves: 95, hints: 24, archiveSolves: 18 },
            visitors: {
              today: { uniqueVisitors: 18, startedAtLeastOne: 12, activationRate: 67, solvedAtLeastOne: 9, solveActivationRate: 50 },
              period: { uniqueVisitors: 64, startedAtLeastOne: 48, activationRate: 75, solvedAtLeastOne: 39, solveActivationRate: 61 },
            },
            dailySeries: [
              { date: '2026-12-26', starts: 10, solves: 8, hints: 2, archiveSolves: 1, uniqueVisitors: 14, activeStarters: 10 },
              { date: '2026-12-27', starts: 12, solves: 9, hints: 3, archiveSolves: 2, uniqueVisitors: 18, activeStarters: 12 },
            ],
            perGame: [
              {
                gameId: 'river',
                title: 'Flussschleife',
                starts: 40,
                solves: 32,
                hints: 6,
                resets: 2,
                archiveSolves: 5,
                solveRate: 80,
                medianSeconds: 185,
                durationStats: { count: 32, min: 75, q1: 140, median: 185, mean: 210, q3: 260, p95: 420, max: 510 },
                noHintRate: 75,
                levels: [
                  {
                    level: 0,
                    name: 'Leicht',
                    starts: 20,
                    solves: 18,
                    hints: 1,
                    solveRate: 90,
                    medianSeconds: 110,
                    durationStats: { count: 18, min: 75, q1: 95, median: 110, mean: 120, q3: 145, p95: 190, max: 210 },
                    noHintRate: 90,
                  },
                  {
                    level: 1,
                    name: 'Mittel',
                    starts: 12,
                    solves: 9,
                    hints: 2,
                    solveRate: 75,
                    medianSeconds: 195,
                    durationStats: { count: 9, min: 150, q1: 170, median: 195, mean: 205, q3: 230, p95: 290, max: 310 },
                    noHintRate: 67,
                  },
                  {
                    level: 2,
                    name: 'Knifflig',
                    starts: 8,
                    solves: 5,
                    hints: 3,
                    solveRate: 63,
                    medianSeconds: 320,
                    durationStats: { count: 5, min: 250, q1: 280, median: 320, mean: 340, q3: 410, p95: 495, max: 510 },
                    noHintRate: 40,
                  },
                ],
              },
            ],
            perLevel: [
              {
                level: 0,
                name: 'Leicht',
                starts: 30,
                solves: 25,
                hints: 2,
                solveRate: 83,
                medianSeconds: 115,
                durationStats: { count: 25, min: 70, q1: 95, median: 115, mean: 125, q3: 150, p95: 195, max: 220 },
              },
              {
                level: 1,
                name: 'Mittel',
                starts: 18,
                solves: 14,
                hints: 3,
                solveRate: 78,
                medianSeconds: 200,
                durationStats: { count: 14, min: 145, q1: 170, median: 200, mean: 210, q3: 240, p95: 300, max: 330 },
              },
              {
                level: 2,
                name: 'Knifflig',
                starts: 12,
                solves: 8,
                hints: 5,
                solveRate: 67,
                medianSeconds: 335,
                durationStats: { count: 8, min: 240, q1: 280, median: 335, mean: 355, q3: 420, p95: 500, max: 540 },
              },
            ],
            puzzleDurations: [
              {
                puzzleDate: '2026-12-27',
                gameId: 'river',
                title: 'Flussschleife',
                level: 0,
                levelName: 'Leicht',
                starts: 10,
                solves: 9,
                hints: 1,
                durationStats: { count: 9, min: 75, q1: 95, median: 110, mean: 120, q3: 145, p95: 185, max: 200 },
              },
            ],
            topHintRules: [{ gameId: 'river', title: 'Flussschleife', rule: 'Sackgasse vermeiden', count: 4 }],
            allHintRules: [
              { gameId: 'river', title: 'Flussschleife', rule: 'Sackgasse vermeiden', count: 4, sharePct: 67, byLevel: [1, 2, 1] },
              { gameId: 'river', title: 'Flussschleife', rule: 'Kreis schließen', count: 2, sharePct: 33, byLevel: [0, 1, 1] },
            ],
            lowestSolveRatePuzzles: [],
            dropoffAnalysis: {
              totalStartedAttempts: 12,
              totalAbandoned: 3,
              totalResets: 1,
              moveBuckets: [
                { key: '0', label: '0 Züge', count: 1 },
                { key: '1-3', label: '1-3 Züge', count: 0 },
                { key: '4-10', label: '4-10 Züge', count: 2 },
                { key: '11-20', label: '11-20 Züge', count: 0 },
                { key: '21-40', label: '21-40 Züge', count: 0 },
                { key: '41+', label: '41+ Züge', count: 0 },
              ],
              perGame: [
                {
                  gameId: 'river',
                  title: 'Flussschleife',
                  abandonedCount: 3,
                  resetCount: 1,
                  zeroMoveRate: 33,
                  medianMoves: 6,
                  avgMoves: 5.3,
                  medianDurationSec: 80,
                  avgHintsUsed: 0.7,
                  topLastHintRule: { rule: 'Sackgasse vermeiden', count: 2 },
                },
              ],
              commonPatterns: [
                {
                  type: 'stuck_after_hint',
                  severity: 'danger',
                  gameId: 'river',
                  title: 'Flussschleife',
                  text: '2× abgebrochen direkt nach Tipp „Sackgasse vermeiden“.',
                },
              ],
              recentAbandoned: [
                {
                  status: 'in Bearbeitung',
                  lastSeenAt: '2026-12-27T11:45:00.000Z',
                  puzzleDate: '2026-12-27',
                  gameId: 'river',
                  title: 'Flussschleife',
                  level: 1,
                  levelName: 'Mittel',
                  movesCount: 7,
                  filledCount: 5,
                  durationSec: 85,
                  hintsUsed: 1,
                  lastHintRule: 'Sackgasse vermeiden',
                  resets: 0,
                },
              ],
            },
          }),
        });
      }

      if (url.pathname === '/api/admin/puzzles') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            dates: [{ date: '2026-12-27', gamesCount: 12, overridesCount: overrideActive ? 1 : 0, starts: 12, solves: 9 }],
            selectedDate: '2026-12-27',
            games: [
              {
                gameId: 'river',
                title: 'Flussschleife',
                levels: [
                  {
                    level: 0,
                    name: 'Leicht',
                    available: true,
                    summary: { dimensions: '6 × 8', seed: 1, extra: {} },
                    stats: { starts: 5, solves: 4, hints: 1, solveRate: 80, medianSeconds: 120 },
                    override: overrideActive
                      ? { puzzleDate: '2026-12-27', gameId: 'river', level: 0, status: 'disabled', reason: 'Hotfix aktiv' }
                      : null,
                  },
                ],
              },
            ],
          }),
        });
      }

      if (url.pathname === '/api/admin/puzzles/override' && method === 'PUT') {
        overrideActive = true;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
      }

      if (url.pathname === '/api/admin/settings') {
        if (method === 'PUT') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(route.request().postDataJSON()),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            announcement: { enabled: false, text: '', tone: 'info', link: '' },
            featureFlags: { telemetryEnabled: true },
          }),
        });
      }

      if (url.pathname === '/api/admin/system') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            version: '1.0.0',
            nodeVersion: 'v22.0.0',
            environment: 'test',
            uptimeSeconds: 125,
            memory: { rssMb: 42.1, heapUsedMb: 18.4, heapTotalMb: 24.0 },
            database: { dbPath: ':memory:', fileSizeBytes: null, telemetryEvents: 12, puzzleOverrides: 0, auditEntries: 2, activeSessions: 1 },
            puzzles: { totalDays: 14, firstDate: '2026-12-20', lastDate: '2027-01-02', gamesCount: 12 },
            auth: { totpRequired: false, passkeyCount: 0 },
          }),
        });
      }

      if (url.pathname === '/api/admin/passkeys') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ passkeys: [] }),
        });
      }

      if (url.pathname === '/api/admin/audit') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            entries: [
              { id: 1, createdAt: '2026-12-27T12:00:00.000Z', action: 'login.success', actor: 'admin', target: 'admin', details: {} },
            ],
          }),
        });
      }

      return route.fulfill({ status: 404, body: '{}' });
    });

    await page.goto('/admin.html');
    await expect(page.locator('#loginView')).toBeVisible();

    // Wrong password shows error
    await page.fill('#adminPassword', 'wrong');
    await page.click('#loginSubmit');
    await expect(page.locator('#loginError')).toContainText('Passwort ungültig');

    // Correct password opens dashboard
    await page.fill('#adminPassword', 'secret');
    await page.click('#loginSubmit');
    await expect(page.locator('#adminApp')).toBeVisible();
    await expect(page.locator('#todayKpis')).toContainText('75 %');
    await expect(page.locator('#todayKpis')).toContainText('18');
    await expect(page.locator('#todayKpis')).toContainText('48 (75 %)');
    await expect(page.locator('#popularGamesChart .bar-col')).toHaveCount(1);
    await expect(page.locator('#popularGamesChart')).toContainText('Flussschleife');
    await expect(page.locator('#popularGamesChart .bar.starts')).toHaveCount(1);
    await expect(page.locator('#popularGamesChart .bar.solves')).toHaveCount(1);
    await expect(page.locator('#popularLevelsChart .bar-col')).toHaveCount(3);
    await expect(page.locator('#popularLevelsChart')).toContainText('Leicht');
    await expect(page.locator('#popularLevelsChart')).toContainText('Mittel');
    await expect(page.locator('#popularLevelsChart')).toContainText('Knifflig');
    await page.selectOption('#popularityLevelGameFilter', 'river');
    await expect(page.locator('#popularLevelsChart .bar.starts')).toHaveCount(3);
    await expect(page.locator('#popularLevelsChart .bar.solves')).toHaveCount(3);

    // Tab: Spielzeiten & Spiele
    await page.click('[data-tab="games"]');
    await expect(page.locator('#durationBoxplot .boxplot-svg')).toHaveCount(1);
    const firstBoxStats = page.locator('#durationBoxplot .boxplot-stats').first();
    const firstBoxToggle = page.locator('#durationBoxplot .boxplot-toggle').first();
    await expect(firstBoxStats).toBeHidden();
    await firstBoxToggle.click();
    await expect(firstBoxToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(firstBoxStats).toBeVisible();
    await expect(firstBoxStats).toContainText('Min');
    await expect(firstBoxStats).toContainText('Q1');
    await expect(firstBoxStats).toContainText('Med');
    await expect(firstBoxStats).toContainText('Q3');
    await expect(firstBoxStats).toContainText('P95');
    await expect(firstBoxStats).toContainText('Max');
    await firstBoxToggle.click();
    await expect(firstBoxToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(firstBoxStats).toBeHidden();
    await page.selectOption('#boxModeSelect', 'difficulty');
    await expect(page.locator('#boxGameFilter')).toBeHidden();
    await expect(page.locator('#durationBoxplot .boxplot-svg')).toHaveCount(3);
    await expect(page.locator('#durationBoxplot')).toContainText('Leicht');
    await expect(page.locator('#durationBoxplot')).toContainText('Mittel');
    await expect(page.locator('#durationBoxplot')).toContainText('Knifflig');
    await expect(page.locator('#durationBoxplot')).toContainText('n = 25 · alle Spiele');
    await page.selectOption('#boxModeSelect', 'levels');
    await expect(page.locator('#boxGameFilter')).toBeVisible();
    await expect(page.locator('#durationBoxplot .boxplot-svg')).toHaveCount(3);
    await page.selectOption('#boxModeSelect', 'puzzles');
    await expect(page.locator('#durationBoxplot .boxplot-row')).toContainText('2026-12-27');
    await expect(page.locator('#gamesTableBody')).toContainText('Flussschleife');

    // Toggle level rows
    await page.check('#showLevelsToggle');
    await expect(page.locator('#gamesTableBody')).toContainText('Knifflig');

    // Tab: Tipps & Abbrüche
    await page.click('[data-tab="difficulty"]');
    await expect(page.locator('#hintRulesList')).toContainText('Sackgasse vermeiden');
    await expect(page.locator('#hintRulesList')).toContainText('Kreis schließen');
    await page.fill('#hintSearchInput', 'Kreis');
    await expect(page.locator('#hintRulesList .hint-item')).toHaveCount(1);
    await page.fill('#hintSearchInput', '');
    await expect(page.locator('#dropoffPatterns')).toContainText('Sackgasse vermeiden');
    await expect(page.locator('#recentAbandonedBody')).toContainText('in Bearbeitung');

    // Tab: Nutzer & Nutzung
    await page.click('[data-tab="users"]');
    await expect(page.locator('#retentionCards')).toBeVisible();
    await expect(page.locator('#activityHeatmap')).toBeVisible();

    // Switch to Puzzle calendar & apply hotfix lock
    await page.click('[data-tab="puzzles"]');
    await expect(page.locator('#puzzleCalendarGrid')).toContainText('Flussschleife');
    await page.click('[data-override-game="river"]');
    await expect(page.locator('#overrideDialog')).toBeVisible();
    await page.selectOption('#overrideStatus', 'disabled');
    await page.fill('#overrideReason', 'Hotfix aktiv');
    await page.click('#overrideForm button[type="submit"]');
    await expect(page.locator('#puzzleCalendarGrid')).toContainText('Gesperrt');

    // Switch to Settings & preview announcement banner
    await page.click('[data-tab="settings"]');
    await page.check('#bannerEnabled');
    await page.fill('#bannerText', 'Wartung um 22 Uhr');
    await expect(page.locator('#bannerPreview')).toContainText('Wartung um 22 Uhr');
    await page.click('#settingsForm button[type="submit"]');
    await expect(page.locator('#settingsFeedback')).toContainText('Gespeichert.');

    // Switch to System & Audit
    await page.click('[data-tab="system"]');
    await expect(page.locator('#systemCards')).toContainText('v1.0.0');
    await expect(page.locator('#auditTableBody')).toContainText('login.success');

    // Logout returns to login screen
    await page.click('#logoutBtn');
    await expect(page.locator('#loginView')).toBeVisible();
  });

  test('main site displays admin announcement banner and respects disabled puzzle override', async ({ page }) => {
    await page.route('**/api/site-config', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        announcement: { enabled: true, text: 'Neues Wochenrätsel online!', tone: 'celebration', link: '/' },
        telemetryEnabled: false,
        overrides: [
          { puzzleDate: '2026-12-27', gameId: 'river', level: 0, status: 'disabled', reason: 'Dieses Rätsel wird kurz geprüft.' },
        ],
      }),
    }));

    await page.goto('/flussschleife/2026-12-27');
    await expect(page.locator('#siteBanner')).toBeVisible();
    await expect(page.locator('#siteBanner')).toContainText('Neues Wochenrätsel online!');
    await expect(page.locator('#feedback')).toContainText('Dieses Rätsel wird kurz geprüft.');
    await expect(page.locator('#controls')).toBeHidden();
  });

  test('sends anonymous start telemetry immediately when opening a puzzle even before site-config resolves', async ({ page }) => {
    const telemetryEvents = [];
    await page.route('**/api/site-config', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ announcement: null, telemetryEnabled: true, overrides: [] }),
      });
    });
    await page.route('**/api/telemetry', async (route) => {
      telemetryEvents.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });

    await page.goto('/flussschleife/2026-12-27');
    await expect(page.locator('#board')).toBeVisible();
    await expect.poll(() => telemetryEvents.some((ev) => ev.type === 'visit')).toBe(true);
    expect(telemetryEvents.some((ev) => ev.type === 'start')).toBe(false);

    const box = await page.locator('#board').boundingBox();
    const step = box.width / 6;
    await page.mouse.move(box.x + step * 0.5, box.y + step * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + step * 1.5, box.y + step * 0.5);
    await page.mouse.up();

    await expect.poll(() => telemetryEvents.some((ev) => ev.type === 'start')).toBe(true);
    const visitEvent = telemetryEvents.find((ev) => ev.type === 'visit');
    expect(visitEvent?.visitorId).toMatch(/^[a-zA-Z0-9_-]{8,64}$/);
    const startEvent = telemetryEvents.find((ev) => ev.type === 'start');
    expect(startEvent).toMatchObject({
      type: 'start',
      gameId: 'river',
      puzzleDate: '2026-12-27',
      level: 0,
    });
    expect(startEvent.visitorId).toBe(visitEvent.visitorId);
  });

  test('admin dashboard has no horizontal overflow on mobile viewport (375px)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.route('**/api/admin/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/admin/session') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ configured: true, authenticated: true, totpRequired: false }),
        });
      }
      if (url.pathname === '/api/admin/dashboard') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            days: 14,
            startDate: '2026-12-14',
            endDate: '2026-12-27',
            today: { date: '2026-12-27', starts: 12, solves: 9, hints: 3, resets: 1, archiveSolves: 2, solveRate: 75 },
            periodTotals: { starts: 120, solves: 95, hints: 24, archiveSolves: 18 },
            visitors: {
              today: { uniqueVisitors: 18, startedAtLeastOne: 12, activationRate: 67, solvedAtLeastOne: 9, solveActivationRate: 50 },
              period: { uniqueVisitors: 64, startedAtLeastOne: 48, activationRate: 75, solvedAtLeastOne: 39, solveActivationRate: 61 },
            },
            dailySeries: Array.from({ length: 14 }, (_, i) => ({
              date: `2026-12-${String(i + 14).padStart(2, '0')}`,
              starts: 10 + i,
              solves: 8 + i,
              hints: 2,
              archiveSolves: 1,
              uniqueVisitors: 15 + i,
              activeStarters: 10 + i,
            })),
            perGame: [
              {
                gameId: 'river',
                title: 'Flussschleife',
                starts: 40,
                solves: 32,
                hints: 6,
                resets: 2,
                archiveSolves: 5,
                solveRate: 80,
                medianSeconds: 185,
                durationStats: { count: 32, min: 75, q1: 140, median: 185, mean: 210, q3: 260, p95: 420, max: 510 },
                noHintRate: 75,
                levels: [],
              },
            ],
            puzzleDurations: [],
            topHintRules: [],
            allHintRules: [
              { gameId: 'river', title: 'Flussschleife', rule: 'Sackgasse vermeiden mit sehr langem Regelnamen', count: 4, sharePct: 100, byLevel: [1, 2, 1] },
            ],
            lowestSolveRatePuzzles: [],
            dropoffAnalysis: {
              totalStartedAttempts: 12,
              totalAbandoned: 3,
              totalResets: 1,
              moveBuckets: [
                { key: '0', label: '0 Züge', count: 1 },
                { key: '1-3', label: '1-3 Züge', count: 1 },
                { key: '4-10', label: '4-10 Züge', count: 1 },
                { key: '11-20', label: '11-20 Züge', count: 0 },
                { key: '21-40', label: '21-40 Züge', count: 0 },
                { key: '41+', label: '41+ Züge', count: 0 },
              ],
              perGame: [
                {
                  gameId: 'river',
                  title: 'Flussschleife',
                  abandonedCount: 3,
                  resetCount: 1,
                  zeroMoveRate: 33,
                  medianMoves: 4,
                  avgMoves: 4.0,
                  medianDurationSec: 60,
                  avgHintsUsed: 0.3,
                  topLastHintRule: { rule: 'Sackgasse vermeiden', count: 2 },
                },
              ],
              commonPatterns: [
                {
                  type: 'stuck_after_hint',
                  severity: 'danger',
                  gameId: 'river',
                  title: 'Flussschleife',
                  text: '2× abgebrochen direkt nach Tipp „Sackgasse vermeiden“.',
                },
              ],
              recentAbandoned: [
                {
                  status: 'in Bearbeitung',
                  lastSeenAt: '2026-12-27T11:45:00.000Z',
                  puzzleDate: '2026-12-27',
                  gameId: 'river',
                  title: 'Flussschleife',
                  level: 1,
                  levelName: 'Mittel',
                  movesCount: 7,
                  filledCount: 5,
                  durationSec: 85,
                  hintsUsed: 1,
                  lastHintRule: 'Sackgasse vermeiden',
                  resets: 0,
                },
              ],
            },
          }),
        });
      }
      if (url.pathname === '/api/admin/puzzles') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            dates: [{ date: '2026-12-27', gamesCount: 12, overridesCount: 0, starts: 12, solves: 9 }],
            selectedDate: '2026-12-27',
            games: [
              {
                gameId: 'river',
                title: 'Flussschleife',
                levels: [
                  {
                    level: 0,
                    name: 'Leicht',
                    available: true,
                    summary: { dimensions: '6 × 8', seed: 1, extra: {} },
                    stats: { starts: 5, solves: 4, hints: 1, solveRate: 80, medianSeconds: 120 },
                    override: null,
                  },
                ],
              },
            ],
          }),
        });
      }
      if (url.pathname === '/api/admin/settings') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            announcement: { enabled: false, text: '', tone: 'info', link: '' },
            featureFlags: { telemetryEnabled: true },
          }),
        });
      }
      if (url.pathname === '/api/admin/system') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            version: '1.0.0',
            nodeVersion: 'v22.0.0',
            environment: 'test',
            uptimeSeconds: 125,
            memory: { rssMb: 42.1, heapUsedMb: 18.4, heapTotalMb: 24.0 },
            database: { dbPath: 'admin.sqlite', fileSizeBytes: 24576, telemetryEvents: 12, puzzleOverrides: 0, auditEntries: 2, activeSessions: 1 },
            puzzles: { totalDays: 14, firstDate: '2026-12-20', lastDate: '2027-01-02', gamesCount: 12 },
            auth: { totpRequired: false, passkeyCount: 0 },
          }),
        });
      }
      if (url.pathname === '/api/admin/passkeys') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            passkeys: [
              {
                credentialId: 'demo-cred-1',
                name: 'MacBook Touch ID',
                transports: ['internal'],
                backedUp: true,
                createdAt: '2026-12-27T10:00:00.000Z',
                lastUsedAt: '2026-12-27T12:00:00.000Z',
              },
            ],
          }),
        });
      }
      if (url.pathname === '/api/admin/audit') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            entries: [
              { id: 1, createdAt: '2026-12-27T12:00:00.000Z', action: 'settings.update', actor: 'admin', target: 'site_settings', details: { announcementEnabled: true, telemetryEnabled: true } },
            ],
          }),
        });
      }
      return route.fulfill({ status: 404, body: '{}' });
    });

    await page.goto('/admin.html');
    await expect(page.locator('#adminApp')).toBeVisible();

    for (const tab of ['dashboard', 'games', 'difficulty', 'users', 'puzzles', 'settings', 'system']) {
      await page.click(`[data-tab="${tab}"]`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Tab ${tab} should not overflow horizontally on 375px viewport`).toBeLessThanOrEqual(1);
      if (tab === 'games') {
        const box = page.locator('#durationBoxplot');
        if (await box.locator('.boxplot-toggle').count()) {
          const closedBoxOverflow = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
          expect(closedBoxOverflow, 'Boxplot should not scroll horizontally when collapsed on 375px').toBeLessThanOrEqual(1);
          await box.locator('.boxplot-toggle').first().click();
          await expect(box.locator('.boxplot-stats').first()).toBeVisible();
          const openBoxOverflow = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
          expect(openBoxOverflow, 'Boxplot should not scroll horizontally when expanded on 375px').toBeLessThanOrEqual(1);
        }
      }
    }
  });

  test('supports logging in with a passkey instead of TOTP and managing passkeys', async ({ page }) => {
    let authenticated = false;
    let passkeys = [
      {
        credentialId: 'cred-initial-1',
        name: 'iPhone Face ID',
        transports: ['internal'],
        backedUp: true,
        createdAt: '2026-12-26T10:00:00.000Z',
        lastUsedAt: null,
      },
    ];

    await page.addInitScript(() => {
      const dummyBytes = (n) => new Uint8Array([n, 2, 3, 4]).buffer;
      if (!window.PublicKeyCredential) {
        window.PublicKeyCredential = function PublicKeyCredential() {};
      }
      Object.defineProperty(navigator, 'credentials', {
        configurable: true,
        value: {
          async get() {
            return {
              id: 'cred-initial-1',
              rawId: dummyBytes(1),
              type: 'public-key',
              response: {
                clientDataJSON: dummyBytes(2),
                authenticatorData: dummyBytes(3),
                signature: dummyBytes(4),
              },
            };
          },
          async create() {
            return {
              id: 'cred-new-2',
              rawId: dummyBytes(5),
              type: 'public-key',
              response: {
                clientDataJSON: dummyBytes(6),
                attestationObject: dummyBytes(7),
                getTransports: () => ['internal'],
              },
            };
          },
        },
      });
    });

    await page.route('**/api/admin/**', async (route) => {
      const url = new URL(route.request().url());
      const method = route.request().method();

      if (url.pathname === '/api/admin/session') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            configured: true,
            authenticated,
            totpRequired: true,
            passkeysAvailable: passkeys.length > 0,
            expiresAt: authenticated ? '2026-12-28T23:00:00.000Z' : null,
          }),
        });
      }

      if (url.pathname === '/api/admin/passkey/login/options' && method === 'POST') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            options: {
              challenge: 'dGVzdC1jaGFsbGVuZ2U',
              rpId: 'localhost',
              timeout: 60000,
              userVerification: 'preferred',
              allowCredentials: [{ type: 'public-key', id: 'cred-initial-1', transports: ['internal'] }],
            },
          }),
        });
      }

      if (url.pathname === '/api/admin/passkey/login/verify' && method === 'POST') {
        authenticated = true;
        passkeys[0].lastUsedAt = '2026-12-28T10:00:00.000Z';
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ authenticated: true, expiresAt: '2026-12-28T23:00:00.000Z' }),
        });
      }

      if (url.pathname === '/api/admin/dashboard') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            days: 14,
            startDate: '2026-12-14',
            endDate: '2026-12-28',
            today: { date: '2026-12-28', starts: 0, solves: 0, hints: 0, resets: 0, archiveSolves: 0, solveRate: null },
            periodTotals: { starts: 0, solves: 0, hints: 0, archiveSolves: 0 },
            visitors: { today: { uniqueVisitors: 0, startedAtLeastOne: 0, activationRate: null }, period: { uniqueVisitors: 0, startedAtLeastOne: 0, activationRate: null } },
            dailySeries: [],
            perGame: [],
            puzzleDurations: [],
            topHintRules: [],
            allHintRules: [],
            lowestSolveRatePuzzles: [],
            dropoffAnalysis: { totalStartedAttempts: 0, totalAbandoned: 0, totalResets: 0, moveBuckets: [], perGame: [], commonPatterns: [], recentAbandoned: [] },
          }),
        });
      }

      if (url.pathname === '/api/admin/system') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            version: '1.0.0',
            nodeVersion: 'v22.0.0',
            environment: 'test',
            uptimeSeconds: 60,
            memory: { rssMb: 40, heapUsedMb: 18, heapTotalMb: 24 },
            database: { dbPath: ':memory:', fileSizeBytes: null, telemetryEvents: 0, puzzleOverrides: 0, auditEntries: 1, activeSessions: 1 },
            puzzles: { totalDays: 14, firstDate: '2026-12-20', lastDate: '2027-01-02', gamesCount: 12 },
            auth: { totpRequired: true, passkeyCount: passkeys.length },
          }),
        });
      }

      if (url.pathname === '/api/admin/passkeys' && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ passkeys }),
        });
      }

      if (url.pathname === '/api/admin/passkey/register/options' && method === 'POST') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            options: {
              challenge: 'cmVnLWNoYWxsZW5nZQ',
              rp: { name: 'Giemsa Admin', id: 'localhost' },
              user: { id: 'dXNlci1pZA', name: 'admin', displayName: 'Giemsa Admin' },
              pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
              excludeCredentials: [],
            },
          }),
        });
      }

      if (url.pathname === '/api/admin/passkey/register/verify' && method === 'POST') {
        const body = route.request().postDataJSON();
        const created = {
          credentialId: body.credential.id,
          name: body.name || 'Passkey 2',
          transports: ['internal'],
          backedUp: true,
          createdAt: '2026-12-28T10:05:00.000Z',
          lastUsedAt: null,
        };
        passkeys = [created, ...passkeys];
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ passkey: created }),
        });
      }

      if (url.pathname.startsWith('/api/admin/passkeys/') && method === 'DELETE') {
        const id = decodeURIComponent(url.pathname.split('/').pop());
        passkeys = passkeys.filter((pk) => pk.credentialId !== id);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ removed: true }) });
      }

      if (url.pathname === '/api/admin/audit') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [] }) });
      }

      return route.fulfill({ status: 404, body: '{}' });
    });

    await page.goto('/admin.html');
    await expect(page.locator('#passkeyLoginBtn')).toBeVisible();
    await expect(page.locator('#totpField')).toBeVisible();

    // Sign in directly with Passkey (skipping password & TOTP)
    await page.click('#passkeyLoginBtn');
    await expect(page.locator('#adminApp')).toBeVisible();

    // Manage passkeys in System & Audit tab
    await page.click('[data-tab="system"]');
    await expect(page.locator('#systemCards')).toContainText('Passkey + 2FA');
    await expect(page.locator('#passkeysList')).toContainText('iPhone Face ID');

    // Add a second passkey
    await page.fill('#passkeyNameInput', 'MacBook Touch ID');
    await page.click('#passkeyAddBtn');
    await expect(page.locator('#passkeysList')).toContainText('MacBook Touch ID');

    // Delete the newly added passkey
    page.once('dialog', (dialog) => dialog.accept());
    await page.click('[data-delete-passkey="cred-new-2"]');
    await expect(page.locator('#passkeysList')).not.toContainText('MacBook Touch ID');
  });

  test('syncs boxplot view when browser restores #boxModeSelect value without firing change', async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const sel = document.querySelector('#boxModeSelect');
        if (sel) sel.value = 'levels';
      });
    });

    await page.route('**/api/admin/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/admin/session') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ configured: true, authenticated: true, totpRequired: false }),
        });
      }
      if (url.pathname === '/api/admin/dashboard') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            days: 14,
            startDate: '2026-12-14',
            endDate: '2026-12-27',
            today: { date: '2026-12-27', starts: 10, solves: 8, hints: 1, resets: 0, archiveSolves: 0, solveRate: 80 },
            periodTotals: { starts: 10, solves: 8, hints: 1, archiveSolves: 0 },
            visitors: {
              today: { uniqueVisitors: 5, startedAtLeastOne: 5, activationRate: 100 },
              period: { uniqueVisitors: 5, startedAtLeastOne: 5, activationRate: 100 },
            },
            dailySeries: [],
            perGame: [
              {
                gameId: 'river',
                title: 'Flussschleife',
                starts: 10,
                solves: 8,
                hints: 1,
                resets: 0,
                archiveSolves: 0,
                solveRate: 80,
                medianSeconds: 180,
                durationStats: { count: 8, min: 90, q1: 120, median: 180, mean: 185, q3: 240, p95: 300, max: 320 },
                noHintRate: 88,
                levels: [
                  {
                    level: 0,
                    name: 'Leicht',
                    starts: 5,
                    solves: 4,
                    hints: 0,
                    solveRate: 80,
                    medianSeconds: 110,
                    durationStats: { count: 4, min: 90, q1: 100, median: 110, mean: 115, q3: 130, p95: 140, max: 145 },
                    noHintRate: 100,
                  },
                  {
                    level: 1,
                    name: 'Mittel',
                    starts: 3,
                    solves: 2,
                    hints: 1,
                    solveRate: 67,
                    medianSeconds: 200,
                    durationStats: { count: 2, min: 180, q1: 190, median: 200, mean: 200, q3: 210, p95: 220, max: 220 },
                    noHintRate: 50,
                  },
                  {
                    level: 2,
                    name: 'Knifflig',
                    starts: 2,
                    solves: 2,
                    hints: 0,
                    solveRate: 100,
                    medianSeconds: 300,
                    durationStats: { count: 2, min: 280, q1: 290, median: 300, mean: 300, q3: 310, p95: 320, max: 320 },
                    noHintRate: 100,
                  },
                ],
              },
            ],
            perLevel: [],
            puzzleDurations: [],
            topHintRules: [],
            allHintRules: [],
            lowestSolveRatePuzzles: [],
          }),
        });
      }
      return route.fulfill({ status: 404, body: '{}' });
    });

    await page.goto('/admin.html');
    await expect(page.locator('#adminApp')).toBeVisible();
    await page.click('[data-tab="games"]');
    await expect(page.locator('#boxModeSelect')).toHaveValue('levels');
    await expect(page.locator('#durationBoxplot .boxplot-row')).toHaveCount(3);
    await expect(page.locator('#durationBoxplot')).toContainText('Flussschleife · Leicht');
    await expect(page.locator('#durationBoxplot')).toContainText('Flussschleife · Mittel');
    await expect(page.locator('#durationBoxplot')).toContainText('Flussschleife · Knifflig');
  });

  test('restores active admin tab after page reload via URL hash', async ({ page }) => {
    await page.route('**/api/admin/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/admin/session') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ configured: true, authenticated: true, totpRequired: false }),
        });
      }
      if (url.pathname === '/api/admin/dashboard') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            days: 14,
            startDate: '2026-12-14',
            endDate: '2026-12-27',
            today: { date: '2026-12-27', starts: 10, solves: 8, hints: 1, resets: 0, archiveSolves: 0, solveRate: 80 },
            periodTotals: { starts: 10, solves: 8, hints: 1, archiveSolves: 0 },
            visitors: {
              today: { uniqueVisitors: 5, startedAtLeastOne: 5, activationRate: 100 },
              period: { uniqueVisitors: 5, startedAtLeastOne: 5, activationRate: 100 },
            },
            dailySeries: [],
            perGame: [],
            perLevel: [],
            puzzleDurations: [],
            topHintRules: [],
            allHintRules: [],
            lowestSolveRatePuzzles: [],
          }),
        });
      }
      return route.fulfill({ status: 404, body: '{}' });
    });

    await page.goto('/admin.html');
    await expect(page.locator('#tab-dashboard')).toBeVisible();

    await page.click('[data-tab="games"]');
    await expect(page).toHaveURL(/#games$/);
    await expect(page.locator('#tab-games')).toBeVisible();

    await page.reload();
    await expect(page.locator('#adminApp')).toBeVisible();
    await expect(page).toHaveURL(/#games$/);
    await expect(page.locator('[data-tab="games"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#tab-games')).toBeVisible();
    await expect(page.locator('#tab-dashboard')).toBeHidden();

    // Returning to overview clears the hash cleanly
    await page.click('[data-tab="dashboard"]');
    await expect(page).toHaveURL(/\/admin\.html$/);
    await expect(page.locator('#tab-dashboard')).toBeVisible();
  });
});
