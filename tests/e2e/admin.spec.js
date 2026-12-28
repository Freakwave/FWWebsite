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
            dailySeries: [
              { date: '2026-12-26', starts: 10, solves: 8, hints: 2, archiveSolves: 1 },
              { date: '2026-12-27', starts: 12, solves: 9, hints: 3, archiveSolves: 2 },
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
                noHintRate: 75,
                levels: [
                  { level: 0, name: 'Leicht', starts: 20, solves: 18, hints: 1, solveRate: 90, medianSeconds: 110, noHintRate: 90 },
                  { level: 1, name: 'Mittel', starts: 12, solves: 9, hints: 2, solveRate: 75, medianSeconds: 195, noHintRate: 67 },
                  { level: 2, name: 'Knifflig', starts: 8, solves: 5, hints: 3, solveRate: 63, medianSeconds: 320, noHintRate: 40 },
                ],
              },
            ],
            topHintRules: [{ gameId: 'river', title: 'Flussschleife', rule: 'Sackgasse vermeiden', count: 4 }],
            lowestSolveRatePuzzles: [],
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
            auth: { totpRequired: false },
          }),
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
    await expect(page.locator('#gamesTableBody')).toContainText('Flussschleife');
    await expect(page.locator('#hintRulesList')).toContainText('Sackgasse vermeiden');

    // Toggle level rows
    await page.check('#showLevelsToggle');
    await expect(page.locator('#gamesTableBody')).toContainText('Knifflig');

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
    await expect.poll(() => telemetryEvents.length).toBeGreaterThan(0);
    expect(telemetryEvents[0]).toMatchObject({
      type: 'start',
      gameId: 'river',
      puzzleDate: '2026-12-27',
      level: 0,
    });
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
            dailySeries: Array.from({ length: 14 }, (_, i) => ({
              date: `2026-12-${String(i + 14).padStart(2, '0')}`,
              starts: 10 + i,
              solves: 8 + i,
              hints: 2,
              archiveSolves: 1,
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
                noHintRate: 75,
                levels: [],
              },
            ],
            topHintRules: [],
            lowestSolveRatePuzzles: [],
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
            auth: { totpRequired: false },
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

    for (const tab of ['dashboard', 'puzzles', 'settings', 'system']) {
      await page.click(`[data-tab="${tab}"]`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Tab ${tab} should not overflow horizontally on 375px viewport`).toBeLessThanOrEqual(1);
    }
  });
});
