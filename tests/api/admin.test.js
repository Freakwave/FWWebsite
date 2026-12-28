import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateTotpCode, hashPassword, verifyPassword, verifyTotp } from '../../server/admin-auth.js';
import { createApp } from '../../server/app.js';

describe('Admin & anonymous telemetry API', () => {
  let staticDirectory;

  beforeEach(async () => {
    staticDirectory = await mkdtemp(path.join(os.tmpdir(), 'fwwebsite-admin-'));
    await writeFile(path.join(staticDirectory, 'index.html'), '<!doctype html><title>Giemsa</title>');
    await writeFile(path.join(staticDirectory, 'admin.html'), '<!doctype html><title>Admin – Giemsa</title>');
  });

  afterEach(async () => {
    await rm(staticDirectory, { recursive: true, force: true });
  });

  it('hashes and verifies passwords and TOTP codes', () => {
    const hash = hashPassword('super-secret-pass');
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword('super-secret-pass', hash)).toBe(true);
    expect(verifyPassword('wrong-pass', hash)).toBe(false);

    const secret = 'JBSWY3DPEHPK3PXP';
    const fixedTime = 1_700_000_000_000;
    const code = generateTotpCode(secret, fixedTime);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotp(code, secret, fixedTime)).toBe(true);
    expect(verifyTotp('000000', secret, fixedTime)).toBe(false);
  });

  it('reports unconfigured admin access safely when no password is set', async () => {
    const app = createApp({ staticDirectory, admin: { passwordHash: '', password: '' } });

    const sessionRes = await request(app).get('/api/admin/session').expect(200);
    expect(sessionRes.body).toMatchObject({
      configured: false,
      authenticated: false,
      totpRequired: false,
    });

    await request(app)
      .post('/api/admin/login')
      .set('X-Requested-With', 'fetch')
      .send({ password: 'anything' })
      .expect(503);

    await request(app).get('/api/admin/dashboard').expect(503);
    app.locals.adminStore.close();
  });

  it('serves /admin with no-store and noindex headers', async () => {
    const app = createApp({ staticDirectory, admin: { password: 'secret' } });

    const res = await request(app).get('/admin').expect(200);
    expect(res.text).toContain('Admin – Giemsa');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
    app.locals.adminStore.close();
  });

  it('enforces CSRF, TOTP 2FA, login rate-limiting, session auth, and logout', async () => {
    const totpSecret = 'JBSWY3DPEHPK3PXP';
    const fixedNowMs = 1_766_850_000_000;
    const app = createApp({
      staticDirectory,
      admin: {
        passwordHash: hashPassword('correct-horse'),
        totpSecret,
        nowMs: () => fixedNowMs,
        now: () => new Date(fixedNowMs),
      },
    });

    // Missing CSRF header & Origin
    await request(app)
      .post('/api/admin/login')
      .send({ password: 'correct-horse' })
      .expect(403);

    // Unauthenticated access blocked
    await request(app).get('/api/admin/dashboard').expect(401);

    // Missing TOTP rejected
    await request(app)
      .post('/api/admin/login')
      .set('X-Requested-With', 'fetch')
      .send({ password: 'correct-horse', totpCode: '000000' })
      .expect(401);

    // Valid password + TOTP succeeds
    const validTotp = generateTotpCode(totpSecret, fixedNowMs);
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/admin/login')
      .set('X-Requested-With', 'fetch')
      .send({ password: 'correct-horse', totpCode: validTotp })
      .expect(200);

    expect(loginRes.body.authenticated).toBe(true);
    const setCookie = loginRes.headers['set-cookie']?.[0] ?? '';
    expect(setCookie).toContain('giemsa_admin_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');

    // Authenticated requests succeed
    const sysRes = await agent.get('/api/admin/system').expect(200);
    expect(sysRes.body.auth.totpRequired).toBe(true);
    expect(sysRes.body.puzzles.gamesCount).toBe(12);

    // Logout revokes session
    await agent.post('/api/admin/logout').set('X-Requested-With', 'fetch').expect(200);
    await agent.get('/api/admin/dashboard').expect(401);

    // 5 failed attempts trigger rate limit (429)
    for (let i = 0; i < 5; i += 1) {
      await request(app)
        .post('/api/admin/login')
        .set('X-Requested-With', 'fetch')
        .send({ password: 'wrong', totpCode: validTotp })
        .expect(401);
    }
    await request(app)
      .post('/api/admin/login')
      .set('X-Requested-With', 'fetch')
      .send({ password: 'correct-horse', totpCode: validTotp })
      .expect(429);

    app.locals.adminStore.close();
  });

  it('ingests anonymous telemetry and aggregates KPIs, medians, hint rules, and archive counts', async () => {
    const fixedDate = new Date('2026-12-27T12:00:00.000Z');
    const app = createApp({
      staticDirectory,
      admin: {
        password: 'secret',
        now: () => fixedDate,
        nowMs: () => fixedDate.getTime(),
      },
    });

    // Reject invalid payloads
    await request(app).post('/api/telemetry').send({ type: 'solve', gameId: 'unknown', puzzleDate: '2026-12-27', level: 0 }).expect(400);
    await request(app).post('/api/telemetry').send({ type: 'solve', gameId: 'river', puzzleDate: 'invalid', level: 0 }).expect(400);

    // Record anonymous events (today + archive)
    const events = [
      { type: 'start', gameId: 'river', puzzleDate: '2026-12-27', level: 0 },
      { type: 'start', gameId: 'river', puzzleDate: '2026-12-27', level: 0 },
      { type: 'start', gameId: 'river', puzzleDate: '2026-12-27', level: 0 },
      { type: 'hint', gameId: 'river', puzzleDate: '2026-12-27', level: 0, hintRule: 'Sackgasse vermeiden' },
      { type: 'solve', gameId: 'river', puzzleDate: '2026-12-27', level: 0, durationSec: 120, hintsUsed: 1 },
      { type: 'solve', gameId: 'river', puzzleDate: '2026-12-20', level: 1, durationSec: 240, hintsUsed: 0 },
    ];
    for (const ev of events) {
      await request(app).post('/api/telemetry').send(ev).expect(204);
    }

    const agent = request.agent(app);
    await agent.post('/api/admin/login').set('X-Requested-With', 'fetch').send({ password: 'secret' }).expect(200);

    const dash = await agent.get('/api/admin/dashboard?days=7').expect(200);
    expect(dash.body.today).toMatchObject({
      date: '2026-12-27',
      starts: 3,
      solves: 2,
      hints: 1,
      archiveSolves: 1,
      solveRate: 67,
    });
    const river = dash.body.perGame.find((g) => g.gameId === 'river');
    expect(river).toMatchObject({
      starts: 3,
      solves: 2,
      hints: 1,
      medianSeconds: 180,
      noHintRate: 50,
      archiveSolves: 1,
    });
    expect(dash.body.topHintRules).toEqual([
      { gameId: 'river', title: 'Flussschleife', rule: 'Sackgasse vermeiden', count: 1 },
    ]);
    expect(dash.body.lowestSolveRatePuzzles[0]).toMatchObject({
      puzzleDate: '2026-12-27',
      gameId: 'river',
      level: 0,
      solveRate: 33,
    });

    app.locals.adminStore.close();
  });

  it('computes duration box-plot stats, all hint rules without truncation, unique visitors, and drop-off patterns', async () => {
    const fixedDate = new Date('2026-12-27T12:00:00.000Z');
    const app = createApp({
      staticDirectory,
      admin: {
        password: 'secret',
        now: () => fixedDate,
        nowMs: () => fixedDate.getTime(),
      },
    });

    const send = (ev) => request(app).post('/api/telemetry').send(ev).expect(204);

    // 3 unique visitors: v1 visits only, v2 solves 5 river puzzles, v3 starts 2 puzzles and abandons after hints/reset
    await send({ type: 'visit', visitorId: 'visitor_one_001', puzzleDate: '2026-12-27' });
    await send({ type: 'visit', visitorId: 'visitor_two_002', puzzleDate: '2026-12-27' });
    await send({ type: 'visit', visitorId: 'visitor_three_03', puzzleDate: '2026-12-27' });

    const durations = [60, 120, 180, 240, 600];
    for (let i = 0; i < durations.length; i += 1) {
      const pDate = `2026-12-${String(23 + i).padStart(2, '0')}`;
      await send({ type: 'start', visitorId: 'visitor_two_002', gameId: 'river', puzzleDate: pDate, level: 0 });
      await send({
        type: 'solve',
        visitorId: 'visitor_two_002',
        gameId: 'river',
        puzzleDate: pDate,
        level: 0,
        durationSec: durations[i],
        hintsUsed: 0,
        movesCount: 15 + i,
        filledCount: 15 + i,
      });
    }

    // 14 distinct hint rules on v2's solved river puzzle to verify allHintRules does NOT truncate at 12
    for (let i = 1; i <= 14; i += 1) {
      await send({
        type: 'hint',
        visitorId: 'visitor_two_002',
        gameId: 'river',
        puzzleDate: '2026-12-27',
        level: 0,
        hintRule: `Regel ${i}`,
      });
    }

    // v3 abandons two bridges puzzles right after the same hint rule and resets once
    await send({ type: 'start', visitorId: 'visitor_three_03', gameId: 'bridges', puzzleDate: '2026-12-27', level: 1 });
    await send({ type: 'hint', visitorId: 'visitor_three_03', gameId: 'bridges', puzzleDate: '2026-12-27', level: 1, hintRule: 'Insel voll' });
    await send({
      type: 'progress',
      visitorId: 'visitor_three_03',
      gameId: 'bridges',
      puzzleDate: '2026-12-27',
      level: 1,
      movesCount: 7,
      filledCount: 5,
      durationSec: 95,
      hintsUsed: 1,
      lastHintRule: 'Insel voll',
      trigger: 'pause',
    });

    await send({ type: 'start', visitorId: 'visitor_three_03', gameId: 'bridges', puzzleDate: '2026-12-26', level: 1 });
    await send({ type: 'hint', visitorId: 'visitor_three_03', gameId: 'bridges', puzzleDate: '2026-12-26', level: 1, hintRule: 'Insel voll' });
    await send({
      type: 'reset',
      visitorId: 'visitor_three_03',
      gameId: 'bridges',
      puzzleDate: '2026-12-26',
      level: 1,
      movesCount: 12,
      filledCount: 8,
      durationSec: 150,
      hintsUsed: 1,
      lastHintRule: 'Insel voll',
      trigger: 'reset',
    });

    // Reject invalid visitorId
    await request(app).post('/api/telemetry').send({ type: 'visit', visitorId: 'bad' }).expect(400);

    const agent = request.agent(app);
    await agent.post('/api/admin/login').set('X-Requested-With', 'fetch').send({ password: 'secret' }).expect(200);
    const dash = await agent.get('/api/admin/dashboard?days=14').expect(200);

    expect(dash.body.visitors.period).toMatchObject({
      uniqueVisitors: 3,
      startedAtLeastOne: 2,
      activationRate: 67,
      solvedAtLeastOne: 1,
    });

    const river = dash.body.perGame.find((g) => g.gameId === 'river');
    expect(river.durationStats).toMatchObject({
      count: 5,
      min: 60,
      q1: 120,
      median: 180,
      mean: 240,
      q3: 240,
      p95: 528,
      max: 600,
    });

    expect(dash.body.allHintRules).toHaveLength(15); // 14 river + 1 bridges rule
    expect(dash.body.topHintRules).toHaveLength(12);
    expect(dash.body.puzzleDurations.length).toBe(5);

    const dropoff = dash.body.dropoffAnalysis;
    expect(dropoff.totalAbandoned).toBe(2);
    expect(dropoff.totalResets).toBe(1);
    expect(dropoff.commonPatterns.some((p) => p.type === 'stuck_after_hint' && p.gameId === 'bridges')).toBe(true);
    expect(dropoff.moveBuckets.find((b) => b.key === '4-10').count).toBe(1);
    expect(dropoff.moveBuckets.find((b) => b.key === '11-20').count).toBe(1);
    expect(dropoff.recentAbandoned).toHaveLength(2);

    app.locals.adminStore.close();
  });

  it('tracks retention, cross-game flow, heatmap, device classes, undo/help/share, server health, client errors, and pruning', async () => {
    let currentNow = new Date('2026-12-27T14:30:00.000Z');
    const app = createApp({
      staticDirectory,
      admin: {
        password: 'secret',
        now: () => currentNow,
        nowMs: () => currentNow.getTime(),
      },
    });

    const send = (ev) => request(app).post('/api/telemetry').send(ev).expect(204);

    // Day 1 (2026-12-26) for returning visitor v1 on mobile
    currentNow = new Date('2026-12-26T10:15:00.000Z');
    await send({ type: 'visit', visitorId: 'ret_visitor_001', deviceClass: 'mobile', puzzleDate: '2026-12-26' });
    await send({ type: 'start', visitorId: 'ret_visitor_001', deviceClass: 'mobile', gameId: 'river', puzzleDate: '2026-12-26', level: 0 });
    await send({ type: 'undo', visitorId: 'ret_visitor_001', deviceClass: 'mobile', gameId: 'river', puzzleDate: '2026-12-26', level: 0 });
    await send({
      type: 'solve',
      visitorId: 'ret_visitor_001',
      deviceClass: 'mobile',
      gameId: 'river',
      puzzleDate: '2026-12-26',
      level: 0,
      durationSec: 180,
      hintsUsed: 0,
      movesCount: 14,
      filledCount: 14,
      undoCount: 1,
    });
    await send({ type: 'help_open', visitorId: 'ret_visitor_001', deviceClass: 'mobile', gameId: 'river', source: 'rules', puzzleDate: '2026-12-26', level: 0 });
    await send({ type: 'share', visitorId: 'ret_visitor_001', deviceClass: 'mobile', gameId: 'river', puzzleDate: '2026-12-26', level: 0 });
    await send({ type: 'start', visitorId: 'ret_visitor_001', deviceClass: 'mobile', gameId: 'tracks', puzzleDate: '2026-12-26', level: 0 });
    await send({ type: 'next_game', visitorId: 'ret_visitor_001', deviceClass: 'mobile', gameId: 'river', source: 'tracks', puzzleDate: '2026-12-26' });

    // Very old event (> 90 days) for prune test
    currentNow = new Date('2026-06-01T08:00:00.000Z');
    await send({ type: 'visit', visitorId: 'old_visitor_999', deviceClass: 'desktop', puzzleDate: '2026-06-01' });

    // Day 2 (2026-12-27) return of v1 on desktop + chunk recovery + client error
    currentNow = new Date('2026-12-27T14:30:00.000Z');
    await send({ type: 'visit', visitorId: 'ret_visitor_001', deviceClass: 'desktop', puzzleDate: '2026-12-27' });
    await send({ type: 'chunk_recovery', visitorId: 'ret_visitor_001', deviceClass: 'desktop', source: '/river' });
    await request(app).post('/api/client-error').send({
      message: 'Failed to load chunk xyz',
      route: '/river',
      code: 'chunk_error',
    }).expect(204);

    const agent = request.agent(app);
    await agent.post('/api/admin/login').set('X-Requested-With', 'fetch').send({ password: 'secret' }).expect(200);

    const dash = await agent.get('/api/admin/dashboard?days=14').expect(200);
    expect(dash.body.retention).toMatchObject({
      returningVisitors: 1,
      d1Eligible: 1,
      d1Returned: 1,
      d1Rate: 100,
    });
    expect(dash.body.crossGameFlow.avgPuzzlesPerSession).toBe(2);
    expect(dash.body.crossGameFlow.transitions[0]).toMatchObject({
      fromGameId: 'river',
      toGameId: 'tracks',
    });
    expect(dash.body.heatmap.max).toBeGreaterThan(0);
    expect(dash.body.hintDepth.find((h) => h.key === '0').count).toBe(1);
    expect(dash.body.deviceStats.find((d) => d.deviceClass === 'mobile')).toMatchObject({
      starts: 2,
      solves: 1,
      solveRate: 50,
    });
    expect(dash.body.engagement).toMatchObject({
      cleanSolveRate: 100,
      totalUndos: 1,
      undoRate: 100,
      totalShares: 1,
      chunkRecoveries: 1,
    });
    expect(dash.body.engagement.helpOpens).toMatchObject({ total: 1, rules: 1, card: 0 });

    const sys = await agent.get('/api/admin/system').expect(200);
    expect(sys.body.health.http.totalRequests).toBeGreaterThan(0);
    expect(sys.body.health.recentErrors[0]).toMatchObject({
      source: 'client',
      route: '/river',
      code: 'chunk_error',
      message: 'Failed to load chunk xyz',
    });
    expect(typeof sys.body.puzzles.daysRemaining).toBe('number');
    expect(['ok', 'warn', 'danger']).toContain(sys.body.puzzles.runwayStatus);
    expect(sys.body.database.oldestTelemetryAt).toContain('2026-06-01');

    // Prune events older than 90 days
    const prune = await agent
      .post('/api/admin/maintenance/prune')
      .set('X-Requested-With', 'fetch')
      .send({ days: 90 })
      .expect(200);
    expect(prune.body.deletedCount).toBe(1);

    app.locals.serverMetrics?.close();
    app.locals.adminStore.close();
  });

  it('manages puzzle overrides, announcement banner, feature flags, and audit log', async () => {
    const app = createApp({
      staticDirectory,
      admin: { password: 'secret' },
    });
    const agent = request.agent(app);
    await agent.post('/api/admin/login').set('X-Requested-With', 'fetch').send({ password: 'secret' }).expect(200);

    // Fetch puzzle calendar
    const cal = await agent.get('/api/admin/puzzles').expect(200);
    expect(cal.body.dates.length).toBeGreaterThan(0);
    expect(cal.body.games).toHaveLength(12);
    const chosenDate = cal.body.selectedDate;

    // Set hotfix lock override
    await agent
      .put('/api/admin/puzzles/override')
      .set('X-Requested-With', 'fetch')
      .send({
        puzzleDate: chosenDate,
        gameId: 'river',
        level: 0,
        status: 'disabled',
        reason: 'Wird geprüft',
      })
      .expect(200);

    // Reject javascript: banner link
    await agent
      .put('/api/admin/settings')
      .set('X-Requested-With', 'fetch')
      .send({
        announcement: { enabled: true, text: 'Test', tone: 'info', link: 'javascript:alert(1)' },
      })
      .expect(400);

    // Save valid banner and disable telemetry
    await agent
      .put('/api/admin/settings')
      .set('X-Requested-With', 'fetch')
      .send({
        announcement: { enabled: true, text: 'Neues Spiel live!', tone: 'celebration', link: '#kuromasu' },
        featureFlags: { telemetryEnabled: false },
      })
      .expect(200);

    // Public site-config reflects banner, override, and telemetry flag
    const cfg = await request(app).get('/api/site-config').expect(200);
    expect(cfg.body.announcement).toMatchObject({
      enabled: true,
      text: 'Neues Spiel live!',
      tone: 'celebration',
      link: '#kuromasu',
    });
    expect(cfg.body.telemetryEnabled).toBe(false);
    expect(cfg.body.overrides).toHaveLength(1);
    expect(cfg.body.overrides[0]).toMatchObject({
      puzzleDate: chosenDate,
      gameId: 'river',
      level: 0,
      status: 'disabled',
      reason: 'Wird geprüft',
    });

    // Telemetry is ignored when telemetryEnabled is false
    await request(app)
      .post('/api/telemetry')
      .send({ type: 'start', gameId: 'river', puzzleDate: chosenDate, level: 0 })
      .expect(204);
    const sys = await agent.get('/api/admin/system').expect(200);
    expect(sys.body.database.telemetryEvents).toBe(0);

    // Remove override
    await agent
      .delete('/api/admin/puzzles/override')
      .set('X-Requested-With', 'fetch')
      .send({ puzzleDate: chosenDate, gameId: 'river', level: 0 })
      .expect(200, { removed: true });

    // Audit log recorded all actions
    const audit = await agent.get('/api/admin/audit?limit=10').expect(200);
    const actions = audit.body.entries.map((e) => e.action);
    expect(actions).toContain('login.success');
    expect(actions).toContain('puzzle.override');
    expect(actions).toContain('settings.update');
    expect(actions).toContain('puzzle.override.delete');

    app.locals.adminStore.close();
  });
});
