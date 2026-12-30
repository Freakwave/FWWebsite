import { test, expect } from '@playwright/test';
import { dayKey } from '../../src/shared/calendar.js';

function createMockSyncBackend() {
  let profile = null;
  let states = {};

  return async function handleRoute(route) {
    const url = new URL(route.request().url());
    const method = route.request().method();

    if (url.pathname === '/api/sync/session' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(profile
          ? {
              authenticated: true,
              profileId: profile.id,
              lastSyncAt: profile.lastSyncAt,
              passkeysCount: profile.passkeys.length,
              passkeys: profile.passkeys,
            }
          : { authenticated: false }),
      });
    }

    if (url.pathname === '/api/sync/code/create' && method === 'POST') {
      profile = {
        id: 'prof-e2e-1',
        code: 'fuchs-fluss-laterne-mond',
        lastSyncAt: new Date().toISOString(),
        passkeys: [],
      };
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          profileId: profile.id,
          syncCode: profile.code,
          lastSyncAt: profile.lastSyncAt,
          passkeysCount: 0,
          passkeys: [],
        }),
      });
    }

    if (url.pathname === '/api/sync/code/connect' && method === 'POST') {
      const body = route.request().postDataJSON();
      if (!profile || body?.code !== profile.code) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Dieser Sync-Code wurde nicht gefunden.' }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          profileId: profile.id,
          lastSyncAt: profile.lastSyncAt,
          passkeysCount: profile.passkeys.length,
          passkeys: profile.passkeys,
        }),
      });
    }

    if (url.pathname === '/api/sync/code/rotate' && method === 'POST') {
      profile.code = 'apfel-birke-insel-sonne';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ syncCode: profile.code }),
      });
    }

    if (url.pathname === '/api/sync/push' && method === 'POST') {
      const body = route.request().postDataJSON();
      states = { ...states, ...(body?.states ?? {}) };
      profile.lastSyncAt = new Date().toISOString();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          states,
          lastSyncAt: profile.lastSyncAt,
          changedCount: Object.keys(body?.states ?? {}).length,
        }),
      });
    }

    if (url.pathname === '/api/sync/logout' && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ authenticated: false }),
      });
    }

    if (url.pathname === '/api/sync/profile' && method === 'DELETE') {
      profile = null;
      states = {};
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ deleted: true, authenticated: false }),
      });
    }

    return route.fallback();
  };
}

test.describe('Device sync (Passkey + Sync-Code & QR pairing)', () => {
  test('creates sync profile, renders QR + 4-word code, rotates code, and deletes server profile', async ({ page }) => {
    await page.route('**/api/sync/**', createMockSyncBackend());
    await page.goto('/');

    await page.locator('#syncBtn').click();
    const dialog = page.locator('#syncDialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Aktuell nur lokal in diesem Browser gespeichert');
    await expect(dialog).toContainText('Mit Passkey sichern');

    // Start code-only sync
    await dialog.getByRole('button', { name: /ohne Passkey sichern/i }).click();
    await expect(dialog).toContainText('Online-Sicherung & Sync aktiv');
    await expect(dialog.locator('#syncCodeDisplay')).toHaveText('fuchs-fluss-laterne-mond');
    await expect(dialog.locator('svg.sync-qr')).toBeVisible();
    await expect(page.locator('#syncBtn')).toHaveClass(/is-synced/);

    // Rotate code
    await dialog.getByRole('button', { name: 'Neuen Code erzeugen' }).click();
    await expect(dialog.locator('#syncCodeDisplay')).toHaveText('apfel-birke-insel-sonne');

    // Delete server profile (2-step confirm)
    await dialog.getByRole('button', { name: 'Alle Sync-Daten vom Server löschen' }).click();
    await dialog.getByRole('button', { name: 'Endgültig vom Server löschen' }).click();
    await expect(dialog).toContainText('Alle Sync-Daten wurden vom Server gelöscht');
    await expect(page.locator('#syncBtn')).not.toHaveClass(/is-synced/);
  });

  test('auto-connects via QR pairing link (?sync=...) and merges remote solved puzzles into local stats', async ({ page }) => {
    const today = dayKey();
    const remoteStates = {
      [`flussschleife:5:${today}:0`]: {
        paths: ['0,0-0,1'],
        marks: [],
        seconds: 73,
        hintsUsed: 0,
        solved: true,
        updated: Date.now(),
      },
    };

    await page.route('**/api/sync/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/sync/code/connect') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            authenticated: true,
            profileId: 'prof-qr',
            lastSyncAt: new Date().toISOString(),
            passkeysCount: 0,
            passkeys: [],
          }),
        });
      }
      if (url.pathname === '/api/sync/push') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            states: remoteStates,
            lastSyncAt: new Date().toISOString(),
            changedCount: 0,
          }),
        });
      }
      return route.fallback();
    });

    await page.goto('/?sync=fuchs-fluss-laterne-mond');

    // Query param must be stripped immediately from URL
    await expect(page).toHaveURL(/\/$/);

    const dialog = page.locator('#syncDialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Gerät verbunden und Spielstände zusammengeführt');
    await expect(dialog).toContainText('Passkey auch auf diesem Gerät speichern?');

    // Close dialog and verify merged solved puzzle is reflected in localStorage and overview
    await dialog.locator('.dialog-close').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || 'null'), `flussschleife:5:${today}:0`);
    expect(stored?.solved).toBe(true);
    expect(stored?.seconds).toBe(73);
    await expect(page.locator('#dailySummary')).toContainText('1');
  });

  test('does not reset Gleiswechsel tool, scroll position, or active board when background sync returns an older solved state', async ({ page }) => {
    const today = dayKey();
    const stateKey = `gleiswechsel:5:${today}:0`;
    let pushCount = 0;

    await page.route('**/api/sync/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/sync/session') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            authenticated: true,
            profileId: 'prof-active',
            lastSyncAt: new Date().toISOString(),
            passkeys: [],
          }),
        });
      }
      if (url.pathname === '/api/sync/push') {
        pushCount += 1;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            states: pushCount >= 2 ? {
              [stateKey]: {
                tiles: {},
                seconds: 42,
                hintsUsed: 0,
                solved: true,
                updated: Date.now() - 60_000,
              },
            } : {},
            lastSyncAt: new Date().toISOString(),
            changedCount: 0,
          }),
        });
      }
      return route.fallback();
    });

    await page.setViewportSize({ width: 1280, height: 520 });
    await page.goto('/');
    await page.getByRole('link', { name: 'Gleiswechsel' }).click();
    await page.locator('#play').click();
    await expect(page.locator('#railway')).toBeVisible();
    // Wait for initial session sync to finish
    await expect.poll(() => pushCount).toBeGreaterThanOrEqual(1);

    // Select a non-'?' tool (× mark) and place it on an editable cell
    const markTool = page.locator('#palette button[data-tool="mark"]');
    await markTool.click();
    await expect(markTool).toHaveAttribute('aria-pressed', 'true');

    const editableCell = page.locator('#railway button[data-cell]:not(:disabled)').first();
    await editableCell.click();

    // Scroll down after placing the mark
    const scrollBefore = await page.evaluate(() => {
      window.scrollTo(0, 140);
      return window.scrollY;
    });

    // Wait for the debounced push (2.5s) triggered by the move
    const countBeforeWait = pushCount;
    await expect.poll(() => pushCount, { timeout: 6000 }).toBeGreaterThan(countBeforeWait);

    // Tool selection, scroll position, and active unsolved board must all remain intact
    await expect(markTool).toHaveAttribute('aria-pressed', 'true');
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(scrollAfter).toBe(scrollBefore);
    await expect(page.locator('#game')).not.toHaveClass(/solved/);
    await expect(page.locator('#palette')).toBeVisible();

    // Restarting the puzzle must also stay unsolved when sync returns the older solved state
    const countBeforeRestart = pushCount;
    await page.locator('#restart').click();
    await page.locator('#confirmDialog button[value="confirm"]').click();
    await expect.poll(() => pushCount, { timeout: 6000 }).toBeGreaterThan(countBeforeRestart);
    await expect(page.locator('#game')).not.toHaveClass(/solved/);
    await expect(page.locator('#palette')).toBeVisible();
  });
});
