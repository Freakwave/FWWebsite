import crypto from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateTotpCode, hashPassword, verifyPassword, verifyTotp } from '../../server/admin-auth.js';
import { createApp } from '../../server/app.js';
import { base64urlEncode } from '../../server/webauthn.js';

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

    // Add a second game solve on level 0 & level 1 to verify cross-game perLevel aggregation
    await send({ type: 'start', visitorId: 'visitor_two_002', gameId: 'tracks', puzzleDate: '2026-12-27', level: 0 });
    await send({
      type: 'solve',
      visitorId: 'visitor_two_002',
      gameId: 'tracks',
      puzzleDate: '2026-12-27',
      level: 0,
      durationSec: 300,
      hintsUsed: 0,
      movesCount: 10,
      filledCount: 10,
    });
    await send({ type: 'start', visitorId: 'visitor_two_002', gameId: 'tracks', puzzleDate: '2026-12-27', level: 1 });
    await send({
      type: 'solve',
      visitorId: 'visitor_two_002',
      gameId: 'tracks',
      puzzleDate: '2026-12-27',
      level: 1,
      durationSec: 400,
      hintsUsed: 0,
      movesCount: 12,
      filledCount: 12,
    });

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

    // perLevel aggregates across all games by difficulty level
    expect(dash.body.perLevel).toHaveLength(3);
    expect(dash.body.perLevel[0]).toMatchObject({
      level: 0,
      name: 'Leicht',
      solves: 6,
      medianSeconds: 210,
      durationStats: {
        count: 6,
        min: 60,
        q1: 135,
        median: 210,
        mean: 250,
        q3: 285,
        p95: 525,
        max: 600,
      },
    });
    expect(dash.body.perLevel[1]).toMatchObject({
      level: 1,
      name: 'Mittel',
      solves: 1,
      medianSeconds: 400,
      durationStats: { count: 1, min: 400, q1: 400, median: 400, mean: 400, q3: 400, p95: 400, max: 400 },
    });
    expect(dash.body.perLevel[2]).toMatchObject({ level: 2, name: 'Knifflig', solves: 0, durationStats: null });

    expect(dash.body.allHintRules).toHaveLength(15); // 14 river + 1 bridges rule
    expect(dash.body.topHintRules).toHaveLength(12);
    expect(dash.body.puzzleDurations.length).toBe(7);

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

  it('registers, authenticates, validates security constraints, and deletes passkeys as alternative to TOTP', async () => {
    function encodeCborHeader(majorType, length) {
      const prefix = majorType << 5;
      if (length < 24) return Buffer.from([prefix | length]);
      if (length <= 0xff) return Buffer.from([prefix | 24, length]);
      if (length <= 0xffff) {
        const b = Buffer.alloc(3);
        b[0] = prefix | 25;
        b.writeUInt16BE(length, 1);
        return b;
      }
      const b = Buffer.alloc(5);
      b[0] = prefix | 26;
      b.writeUInt32BE(length, 1);
      return b;
    }

    function encodeCbor(value) {
      if (typeof value === 'number') {
        if (value >= 0) return encodeCborHeader(0, value);
        return encodeCborHeader(1, -1 - value);
      }
      if (Buffer.isBuffer(value)) {
        return Buffer.concat([encodeCborHeader(2, value.length), value]);
      }
      if (typeof value === 'string') {
        const strBuf = Buffer.from(value, 'utf8');
        return Buffer.concat([encodeCborHeader(3, strBuf.length), strBuf]);
      }
      if (value instanceof Map) {
        const parts = [encodeCborHeader(5, value.size)];
        for (const [k, v] of value.entries()) {
          parts.push(encodeCbor(k), encodeCbor(v));
        }
        return Buffer.concat(parts);
      }
      throw new Error(`Unsupported CBOR test type: ${typeof value}`);
    }

    function buildRegistrationPayload({ keyPair, credentialIdBuf, rpId, origin, challenge, signCount = 0, flags = 0x5d }) {
      const jwk = keyPair.publicKey.export({ format: 'jwk' });
      const coseMap = new Map([
        [1, 2], // EC2
        [3, -7], // ES256
        [-1, 1], // P-256
        [-2, Buffer.from(jwk.x, 'base64url')],
        [-3, Buffer.from(jwk.y, 'base64url')],
      ]);
      const rpIdHash = crypto.createHash('sha256').update(rpId).digest();
      const counterBuf = Buffer.alloc(4);
      counterBuf.writeUInt32BE(signCount, 0);
      const aaguid = Buffer.alloc(16);
      const credIdLenBuf = Buffer.alloc(2);
      credIdLenBuf.writeUInt16BE(credentialIdBuf.length, 0);
      const authData = Buffer.concat([
        rpIdHash,
        Buffer.from([flags]),
        counterBuf,
        aaguid,
        credIdLenBuf,
        credentialIdBuf,
        encodeCbor(coseMap),
      ]);
      const attestationObject = encodeCbor(new Map([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authData],
      ]));
      const clientDataJSON = Buffer.from(JSON.stringify({
        type: 'webauthn.create',
        challenge,
        origin,
      }));
      return {
        id: base64urlEncode(credentialIdBuf),
        rawId: base64urlEncode(credentialIdBuf),
        type: 'public-key',
        response: {
          clientDataJSON: base64urlEncode(clientDataJSON),
          attestationObject: base64urlEncode(attestationObject),
          transports: ['internal'],
        },
      };
    }

    function buildAssertionPayload({ keyPair, credentialIdBuf, rpId, origin, challenge, signCount = 1, flags = 0x1d }) {
      const rpIdHash = crypto.createHash('sha256').update(rpId).digest();
      const counterBuf = Buffer.alloc(4);
      counterBuf.writeUInt32BE(signCount, 0);
      const authData = Buffer.concat([rpIdHash, Buffer.from([flags]), counterBuf]);
      const clientDataJSON = Buffer.from(JSON.stringify({
        type: 'webauthn.get',
        challenge,
        origin,
      }));
      const clientDataHash = crypto.createHash('sha256').update(clientDataJSON).digest();
      const signedData = Buffer.concat([authData, clientDataHash]);
      const signature = crypto.sign('sha256', signedData, keyPair.privateKey);
      return {
        id: base64urlEncode(credentialIdBuf),
        rawId: base64urlEncode(credentialIdBuf),
        type: 'public-key',
        response: {
          clientDataJSON: base64urlEncode(clientDataJSON),
          authenticatorData: base64urlEncode(authData),
          signature: base64urlEncode(signature),
        },
      };
    }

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

    const origin = 'http://localhost:3000';
    const host = 'localhost:3000';
    const rpId = 'localhost';

    // Initially no passkeys registered
    const initialSession = await request(app).get('/api/admin/session').expect(200);
    expect(initialSession.body.passkeysAvailable).toBe(false);
    expect(initialSession.body.totpRequired).toBe(true);

    // Unauthenticated user cannot list or register passkeys
    await request(app).get('/api/admin/passkeys').expect(401);
    await request(app)
      .post('/api/admin/passkey/register/options')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(401);

    // Log in with password + TOTP to register a passkey
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/admin/login')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .send({ password: 'correct-horse', totpCode: generateTotpCode(totpSecret, fixedNowMs) })
      .expect(200);

    const regOptRes = await adminAgent
      .post('/api/admin/passkey/register/options')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(200);
    expect(regOptRes.body.options.rp.id).toBe(rpId);

    const keyPair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const credentialIdBuf = crypto.randomBytes(32);
    const regCredential = buildRegistrationPayload({
      keyPair,
      credentialIdBuf,
      rpId,
      origin,
      challenge: regOptRes.body.options.challenge,
      signCount: 1,
    });

    const regVerifyRes = await adminAgent
      .post('/api/admin/passkey/register/verify')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .send({ challenge: regOptRes.body.options.challenge, name: 'MacBook Touch ID', credential: regCredential })
      .expect(201);

    expect(regVerifyRes.body.passkey).toMatchObject({
      credentialId: base64urlEncode(credentialIdBuf),
      name: 'MacBook Touch ID',
      backedUp: true,
    });
    expect(regVerifyRes.body.passkey.publicKeyPem).toBeUndefined();

    // System endpoint reports passkeyCount = 1
    const sysRes = await adminAgent.get('/api/admin/system').expect(200);
    expect(sysRes.body.auth).toEqual({ totpRequired: true, passkeyCount: 1 });

    // Log out and verify session reports passkeysAvailable = true
    await adminAgent
      .post('/api/admin/logout')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(200);
    const afterRegSession = await request(app).get('/api/admin/session').expect(200);
    expect(afterRegSession.body.passkeysAvailable).toBe(true);

    // Reject wrong signature
    const badOpt = await request(app)
      .post('/api/admin/passkey/login/options')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(200);
    const wrongKeyPair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    await request(app)
      .post('/api/admin/passkey/login/verify')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .send({
        challenge: badOpt.body.options.challenge,
        credential: buildAssertionPayload({
          keyPair: wrongKeyPair,
          credentialIdBuf,
          rpId,
          origin,
          challenge: badOpt.body.options.challenge,
          signCount: 2,
        }),
      })
      .expect(401);

    // Reusing the same challenge fails
    await request(app)
      .post('/api/admin/passkey/login/verify')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .send({
        challenge: badOpt.body.options.challenge,
        credential: buildAssertionPayload({
          keyPair,
          credentialIdBuf,
          rpId,
          origin,
          challenge: badOpt.body.options.challenge,
          signCount: 2,
        }),
      })
      .expect(401);

    // Valid passkey login succeeds WITHOUT password or TOTP!
    const loginOpt = await request(app)
      .post('/api/admin/passkey/login/options')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(200);
    expect(loginOpt.body.options.allowCredentials).toEqual([
      { type: 'public-key', id: base64urlEncode(credentialIdBuf), transports: ['internal'] },
    ]);

    const passkeyAgent = request.agent(app);
    const loginVerify = await passkeyAgent
      .post('/api/admin/passkey/login/verify')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .send({
        challenge: loginOpt.body.options.challenge,
        credential: buildAssertionPayload({
          keyPair,
          credentialIdBuf,
          rpId,
          origin,
          challenge: loginOpt.body.options.challenge,
          signCount: 2,
        }),
      })
      .expect(200);
    expect(loginVerify.body.authenticated).toBe(true);

    // Cloned authenticator (non-increasing signCount) is rejected
    const cloneOpt = await request(app)
      .post('/api/admin/passkey/login/options')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(200);
    await request(app)
      .post('/api/admin/passkey/login/verify')
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .send({
        challenge: cloneOpt.body.options.challenge,
        credential: buildAssertionPayload({
          keyPair,
          credentialIdBuf,
          rpId,
          origin,
          challenge: cloneOpt.body.options.challenge,
          signCount: 2,
        }),
      })
      .expect(401);

    // Delete passkey & check audit log
    await passkeyAgent
      .delete(`/api/admin/passkeys/${encodeURIComponent(base64urlEncode(credentialIdBuf))}`)
      .set('Origin', origin)
      .set('Host', host)
      .set('X-Requested-With', 'fetch')
      .expect(200, { removed: true });

    const listAfterDelete = await passkeyAgent.get('/api/admin/passkeys').expect(200);
    expect(listAfterDelete.body.passkeys).toEqual([]);

    const audit = await passkeyAgent.get('/api/admin/audit?limit=20').expect(200);
    const actions = audit.body.entries.map((e) => e.action);
    expect(actions).toContain('passkey.register');
    expect(actions).toContain('login.passkey.success');
    expect(actions).toContain('login.passkey.failed');
    expect(actions).toContain('passkey.delete');

    app.locals.adminStore.close();
  });
});
