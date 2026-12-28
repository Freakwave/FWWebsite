import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KNOWN_GAMES, KNOWN_GAME_IDS, LEVEL_NAMES } from './db.js';
import {
  SUPPORTED_COSE_ALGS,
  base64urlEncode,
  resolveRpContext,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from './webauthn.js';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(serverDir, '..');
const defaultPuzzlesPath = path.join(projectRoot, 'src', 'shared', 'daily-puzzles.json');
const packageJsonPath = path.join(projectRoot, 'package.json');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_OVERRIDE_STATUS = new Set(['disabled', 'notice']);
const ALLOWED_TONES = new Set(['info', 'warning', 'celebration']);

function readAppVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    return pkg.version ?? '1.0.0';
  } catch {
    return 'unknown';
  }
}

function summarizeRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object') return null;
  const rows = recipe.rows ?? recipe.size ?? recipe.height ?? null;
  const cols = recipe.cols ?? recipe.size ?? recipe.width ?? null;
  const seed = recipe.seed ?? null;
  const extra = {};
  if (Array.isArray(recipe.clues)) extra.clues = recipe.clues.length;
  else if (typeof recipe.clues === 'object' && recipe.clues) extra.clues = Object.keys(recipe.clues).length;
  if (Array.isArray(recipe.islands)) extra.islands = recipe.islands.length;
  if (Array.isArray(recipe.regions)) extra.regions = recipe.regions.length;
  if (Array.isArray(recipe.trees)) extra.trees = recipe.trees.length;
  if (Array.isArray(recipe.walls)) extra.walls = recipe.walls.length;
  return {
    dimensions: rows && cols ? `${rows} × ${cols}` : null,
    seed,
    extra,
  };
}

function loadDailyPuzzles(puzzlesPath) {
  try {
    const raw = fs.readFileSync(puzzlesPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function createAdminRouter({
  store,
  auth,
  metrics = null,
  puzzlesPath = defaultPuzzlesPath,
} = {}) {
  const router = express.Router();
  const appVersion = readAppVersion();

  router.use((_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  router.use(express.json({ limit: '16kb' }));
  router.use(auth.requireCsrf);

  router.get('/session', (request, response) => {
    const configured = auth.isConfigured();
    const session = configured ? auth.getSessionFromRequest(request) : null;
    const passkeysAvailable = configured && store.countPasskeys() > 0;
    return response.status(200).json({
      configured,
      authenticated: Boolean(session),
      totpRequired: auth.isTotpRequired(),
      passkeysAvailable,
      expiresAt: session?.expiresAt ?? null,
    });
  });

  router.post('/login', (request, response) => {
    const { password, totpCode } = request.body ?? {};
    const result = auth.authenticate({
      password: typeof password === 'string' ? password : '',
      totpCode: typeof totpCode === 'string' ? totpCode : '',
      ip: request.ip || 'unknown',
    });
    if (!result.ok) {
      if (result.status === 429) metrics?.recordRateLimit('adminLogin');
      return response.status(result.status).json({ error: result.error });
    }
    auth.setSessionCookie(response, request, result.token);
    return response.status(200).json({
      authenticated: true,
      expiresAt: result.session.expiresAt,
    });
  });

  router.post('/passkey/login/options', (request, response) => {
    if (!auth.isConfigured()) {
      return response.status(503).json({ error: 'Admin-Zugang ist auf diesem Server nicht konfiguriert.' });
    }
    const ip = request.ip || 'unknown';
    if (!auth.checkRateLimit(ip)) {
      metrics?.recordRateLimit('adminLogin');
      store.recordAudit({ action: 'login.rate_limited', actor: 'anonymous', target: 'admin', details: { method: 'passkey' } });
      return response.status(429).json({ error: 'Zu viele fehlgeschlagene Anmeldeversuche. Bitte warte 15 Minuten.' });
    }
    const passkeys = store.listPasskeys();
    if (!passkeys.length) {
      return response.status(404).json({ error: 'Es ist noch kein Passkey registriert.' });
    }
    const { rpId, origin } = resolveRpContext(request);
    const challenge = auth.createPasskeyChallenge('login', { rpId, origin });
    return response.status(200).json({
      options: {
        challenge,
        rpId,
        timeout: 60_000,
        userVerification: 'preferred',
        allowCredentials: passkeys.map((pk) => ({
          type: 'public-key',
          id: pk.credentialId,
          ...(pk.transports.length ? { transports: pk.transports } : {}),
        })),
      },
    });
  });

  router.post('/passkey/login/verify', (request, response) => {
    if (!auth.isConfigured()) {
      return response.status(503).json({ error: 'Admin-Zugang ist auf diesem Server nicht konfiguriert.' });
    }
    const ip = request.ip || 'unknown';
    if (!auth.checkRateLimit(ip)) {
      metrics?.recordRateLimit('adminLogin');
      store.recordAudit({ action: 'login.rate_limited', actor: 'anonymous', target: 'admin', details: { method: 'passkey' } });
      return response.status(429).json({ error: 'Zu viele fehlgeschlagene Anmeldeversuche. Bitte warte 15 Minuten.' });
    }

    const { challenge, credential } = request.body ?? {};
    const challengeEntry = auth.consumePasskeyChallenge(challenge, 'login');
    if (!challengeEntry) {
      auth.recordFailure(ip);
      store.recordAudit({ action: 'login.passkey.failed', actor: 'anonymous', target: 'admin', details: { reason: 'challenge' } });
      return response.status(401).json({ error: 'Anmelde-Challenge ungültig oder abgelaufen. Bitte versuche es erneut.' });
    }

    const credentialId = typeof credential?.id === 'string' ? credential.id : '';
    const storedPasskey = credentialId ? store.getPasskey(credentialId) : null;
    if (!storedPasskey) {
      auth.recordFailure(ip);
      store.recordAudit({ action: 'login.passkey.failed', actor: 'anonymous', target: 'admin', details: { reason: 'unknown_credential' } });
      return response.status(401).json({ error: 'Dieser Passkey ist nicht registriert.' });
    }

    const verification = verifyAuthenticationResponse({
      credential,
      expectedChallenge: challenge,
      expectedOrigin: challengeEntry.origin,
      expectedRpId: challengeEntry.rpId,
      storedPasskey,
    });

    if (!verification.ok) {
      auth.recordFailure(ip);
      store.recordAudit({
        action: 'login.passkey.failed',
        actor: 'anonymous',
        target: 'admin',
        details: { reason: 'verification', passkey: storedPasskey.name },
      });
      return response.status(401).json({ error: verification.error });
    }

    store.updatePasskeyUsage(storedPasskey.credentialId, verification.newSignCount, verification.backedUp);
    const { token, session } = auth.createSessionForAdmin(ip, 'login.passkey.success', {
      passkey: storedPasskey.name,
    });
    auth.setSessionCookie(response, request, token);
    return response.status(200).json({
      authenticated: true,
      expiresAt: session.expiresAt,
    });
  });

  router.post('/logout', (request, response) => {
    const session = auth.getSessionFromRequest(request);
    if (session) {
      store.deleteSession(session.tokenHash);
      store.recordAudit({ action: 'logout', actor: 'admin', target: 'admin' });
    }
    auth.clearSessionCookie(response, request);
    return response.status(200).json({ authenticated: false });
  });

  // Everything below requires an authenticated admin session.
  router.use(auth.requireAdmin);

  router.get('/dashboard', (request, response) => {
    const days = Number.parseInt(String(request.query.days ?? '14'), 10);
    const metrics = store.getDashboardMetrics(Number.isFinite(days) ? days : 14);
    return response.status(200).json(metrics);
  });

  router.get('/puzzles', (request, response) => {
    const puzzlesData = loadDailyPuzzles(puzzlesPath);
    const dates = Object.keys(puzzlesData).filter((key) => DATE_RE.test(key)).sort().reverse();
    const allOverrides = store.listOverrides();
    const overridesByDate = new Map();
    for (const ov of allOverrides) {
      overridesByDate.set(ov.puzzleDate, (overridesByDate.get(ov.puzzleDate) ?? 0) + 1);
    }
    const countsByDate = store.getPuzzleSolveCountsByDate();

    const requestedDate = typeof request.query.date === 'string' && DATE_RE.test(request.query.date)
      ? request.query.date
      : null;
    const today = new Date().toISOString().slice(0, 10);
    const selectedDate = requestedDate && puzzlesData[requestedDate]
      ? requestedDate
      : (puzzlesData[today] ? today : (dates[0] ?? null));

    const dateList = dates.map((date) => ({
      date,
      gamesCount: Object.keys(puzzlesData[date] ?? {}).length,
      overridesCount: overridesByDate.get(date) ?? 0,
      starts: countsByDate[date]?.starts ?? 0,
      solves: countsByDate[date]?.solves ?? 0,
    }));

    if (!selectedDate) {
      return response.status(200).json({ dates: dateList, selectedDate: null, games: [] });
    }

    const dayRecipes = puzzlesData[selectedDate] ?? {};
    const dayOverrides = store.listOverrides(selectedDate);
    const overrideLookup = new Map(
      dayOverrides.map((ov) => [`${ov.gameId}|${ov.level}`, ov]),
    );
    const telemetry = store.getPuzzleTelemetryForDate(selectedDate);

    const games = KNOWN_GAMES.map((game) => {
      const recipes = Array.isArray(dayRecipes[game.id]) ? dayRecipes[game.id] : [];
      const levels = LEVEL_NAMES.map((name, levelIndex) => {
        const recipe = recipes[levelIndex] ?? null;
        const tKey = `${game.id}|${levelIndex}`;
        const stats = telemetry[tKey] ?? { starts: 0, solves: 0, hints: 0, solveRate: null, medianSeconds: null };
        const override = overrideLookup.get(tKey) ?? null;
        return {
          level: levelIndex,
          name,
          available: Boolean(recipe),
          summary: summarizeRecipe(recipe),
          stats,
          override,
        };
      });
      return {
        gameId: game.id,
        title: game.title,
        levels,
      };
    });

    return response.status(200).json({
      dates: dateList,
      selectedDate,
      games,
    });
  });

  router.put('/puzzles/override', (request, response) => {
    const { puzzleDate, gameId, level, status, reason } = request.body ?? {};
    if (typeof puzzleDate !== 'string' || !DATE_RE.test(puzzleDate)) {
      return response.status(400).json({ error: 'Ungültiges Datum (YYYY-MM-DD erwartet).' });
    }
    if (typeof gameId !== 'string' || !KNOWN_GAME_IDS.has(gameId)) {
      return response.status(400).json({ error: 'Unbekanntes Spiel.' });
    }
    const parsedLevel = Number(level);
    if (!Number.isInteger(parsedLevel) || parsedLevel < 0 || parsedLevel > 2) {
      return response.status(400).json({ error: 'Ungültige Schwierigkeitsstufe (0–2).' });
    }
    if (!ALLOWED_OVERRIDE_STATUS.has(status)) {
      return response.status(400).json({ error: 'Ungültiger Status (disabled oder notice).' });
    }
    const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 280) : '';
    const saved = store.setOverride({
      puzzleDate,
      gameId,
      level: parsedLevel,
      status,
      reason: cleanReason,
    });
    store.recordAudit({
      action: 'puzzle.override',
      actor: 'admin',
      target: `${puzzleDate}/${gameId}/${parsedLevel}`,
      details: { status, reason: cleanReason },
    });
    return response.status(200).json(saved);
  });

  router.delete('/puzzles/override', (request, response) => {
    const { puzzleDate, gameId, level } = request.body ?? {};
    if (typeof puzzleDate !== 'string' || !DATE_RE.test(puzzleDate)) {
      return response.status(400).json({ error: 'Ungültiges Datum.' });
    }
    if (typeof gameId !== 'string' || !KNOWN_GAME_IDS.has(gameId)) {
      return response.status(400).json({ error: 'Unbekanntes Spiel.' });
    }
    const parsedLevel = Number(level);
    if (!Number.isInteger(parsedLevel) || parsedLevel < 0 || parsedLevel > 2) {
      return response.status(400).json({ error: 'Ungültige Schwierigkeitsstufe.' });
    }
    const removed = store.removeOverride({ puzzleDate, gameId, level: parsedLevel });
    store.recordAudit({
      action: 'puzzle.override.delete',
      actor: 'admin',
      target: `${puzzleDate}/${gameId}/${parsedLevel}`,
      details: { removed },
    });
    return response.status(200).json({ removed });
  });

  router.get('/settings', (_request, response) => {
    return response.status(200).json(store.getSettings());
  });

  router.put('/settings', (request, response) => {
    const { announcement, featureFlags } = request.body ?? {};
    const current = store.getSettings();
    let nextAnnouncement = current.announcement;
    let nextFlags = current.featureFlags;

    if (announcement && typeof announcement === 'object') {
      const tone = ALLOWED_TONES.has(announcement.tone) ? announcement.tone : 'info';
      const link = typeof announcement.link === 'string' ? announcement.link.trim().slice(0, 200) : '';
      if (link && !/^(\/|#|https?:\/\/)/.test(link)) {
        return response.status(400).json({ error: 'Ankündigungs-Link muss mit /, # oder https:// beginnen.' });
      }
      nextAnnouncement = {
        enabled: Boolean(announcement.enabled),
        text: typeof announcement.text === 'string' ? announcement.text.trim().slice(0, 280) : '',
        tone,
        link,
      };
    }

    if (featureFlags && typeof featureFlags === 'object') {
      nextFlags = {
        ...current.featureFlags,
        telemetryEnabled: Boolean(featureFlags.telemetryEnabled ?? current.featureFlags.telemetryEnabled),
        showArchiveBanner: Boolean(featureFlags.showArchiveBanner ?? current.featureFlags.showArchiveBanner),
      };
    }

    const updated = store.updateSettings({
      announcement: nextAnnouncement,
      featureFlags: nextFlags,
    });

    store.recordAudit({
      action: 'settings.update',
      actor: 'admin',
      target: 'site_settings',
      details: {
        announcementEnabled: updated.announcement.enabled,
        telemetryEnabled: updated.featureFlags.telemetryEnabled,
      },
    });

    return response.status(200).json(updated);
  });

  router.get('/system', (_request, response) => {
    const puzzlesData = loadDailyPuzzles(puzzlesPath);
    const puzzleDates = Object.keys(puzzlesData).filter((k) => DATE_RE.test(k)).sort();
    const lastDate = puzzleDates[puzzleDates.length - 1] ?? null;
    const todayStr = new Date().toISOString().slice(0, 10);
    const daysRemaining = lastDate
      ? Math.max(0, Math.floor((Date.parse(`${lastDate}T00:00:00Z`) - Date.parse(`${todayStr}T00:00:00Z`)) / 86_400_000))
      : 0;
    const runwayStatus = daysRemaining < 3 ? 'danger' : daysRemaining < 7 ? 'warn' : 'ok';
    const memory = process.memoryUsage();
    const database = store.getDatabaseStats();
    return response.status(200).json({
      version: appVersion,
      nodeVersion: process.version,
      environment: process.env.NODE_ENV ?? 'development',
      uptimeSeconds: Math.floor(process.uptime()),
      memory: {
        rssMb: Math.round((memory.rss / 1024 / 1024) * 10) / 10,
        heapUsedMb: Math.round((memory.heapUsed / 1024 / 1024) * 10) / 10,
        heapTotalMb: Math.round((memory.heapTotal / 1024 / 1024) * 10) / 10,
      },
      database,
      health: metrics ? metrics.getSnapshot(database.dbDir) : null,
      puzzles: {
        totalDays: puzzleDates.length,
        firstDate: puzzleDates[0] ?? null,
        lastDate,
        daysRemaining,
        runwayStatus,
        gamesCount: KNOWN_GAMES.length,
      },
      auth: {
        totpRequired: auth.isTotpRequired(),
        passkeyCount: store.countPasskeys(),
      },
    });
  });

  router.get('/passkeys', (_request, response) => {
    const passkeys = store.listPasskeys().map((pk) => ({
      credentialId: pk.credentialId,
      name: pk.name,
      transports: pk.transports,
      backedUp: pk.backedUp,
      createdAt: pk.createdAt,
      lastUsedAt: pk.lastUsedAt,
    }));
    return response.status(200).json({ passkeys });
  });

  router.post('/passkey/register/options', (request, response) => {
    const { rpId, origin } = resolveRpContext(request);
    const challenge = auth.createPasskeyChallenge('register', { rpId, origin });
    const existing = store.listPasskeys();
    return response.status(200).json({
      options: {
        challenge,
        rp: {
          name: 'Giemsa Admin',
          id: rpId,
        },
        user: {
          id: base64urlEncode(crypto.createHash('sha256').update('giemsa-admin').digest().subarray(0, 16)),
          name: 'admin',
          displayName: 'Giemsa Admin',
        },
        pubKeyCredParams: SUPPORTED_COSE_ALGS,
        timeout: 60_000,
        attestation: 'none',
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
        },
        excludeCredentials: existing.map((pk) => ({
          type: 'public-key',
          id: pk.credentialId,
          ...(pk.transports.length ? { transports: pk.transports } : {}),
        })),
      },
    });
  });

  router.post('/passkey/register/verify', (request, response) => {
    const { challenge, credential, name } = request.body ?? {};
    const challengeEntry = auth.consumePasskeyChallenge(challenge, 'register');
    if (!challengeEntry) {
      return response.status(400).json({ error: 'Registrierungs-Challenge ungültig oder abgelaufen.' });
    }

    const verification = verifyRegistrationResponse({
      credential,
      expectedChallenge: challenge,
      expectedOrigin: challengeEntry.origin,
      expectedRpId: challengeEntry.rpId,
    });
    if (!verification.ok) {
      return response.status(400).json({ error: verification.error });
    }

    if (store.getPasskey(verification.credentialId)) {
      return response.status(409).json({ error: 'Dieser Passkey ist bereits registriert.' });
    }

    const count = store.countPasskeys();
    const rawName = typeof name === 'string' ? name.trim().slice(0, 60) : '';
    const label = rawName || `Passkey ${count + 1}`;
    const saved = store.createPasskey({
      credentialId: verification.credentialId,
      name: label,
      publicKeyPem: verification.publicKeyPem,
      algorithm: verification.algorithm,
      signCount: verification.signCount,
      transports: verification.transports,
      backedUp: verification.backedUp,
    });

    store.recordAudit({
      action: 'passkey.register',
      actor: 'admin',
      target: label,
      details: { backedUp: saved.backedUp, transports: saved.transports },
    });

    return response.status(201).json({
      passkey: {
        credentialId: saved.credentialId,
        name: saved.name,
        transports: saved.transports,
        backedUp: saved.backedUp,
        createdAt: saved.createdAt,
        lastUsedAt: saved.lastUsedAt,
      },
    });
  });

  router.delete('/passkeys/:id', (request, response) => {
    const credentialId = String(request.params.id ?? '');
    const existing = credentialId ? store.getPasskey(credentialId) : null;
    if (!existing) {
      return response.status(404).json({ error: 'Passkey nicht gefunden.' });
    }
    const removed = store.deletePasskey(credentialId);
    if (removed) {
      store.recordAudit({
        action: 'passkey.delete',
        actor: 'admin',
        target: existing.name,
      });
    }
    return response.status(200).json({ removed });
  });

  router.post('/maintenance/prune', (request, response) => {
    const rawDays = Number.parseInt(String(request.body?.days ?? '90'), 10);
    const retentionDays = Number.isFinite(rawDays) ? Math.min(365, Math.max(7, rawDays)) : 90;
    const result = store.pruneOldTelemetry(retentionDays);
    store.recordAudit({
      action: 'telemetry.prune',
      actor: 'admin',
      target: 'telemetry_events',
      details: result,
    });
    return response.status(200).json(result);
  });

  router.get('/audit', (request, response) => {
    const limit = Number.parseInt(String(request.query.limit ?? '50'), 10);
    return response.status(200).json({
      entries: store.listAudit(Number.isFinite(limit) ? limit : 50),
    });
  });

  return router;
}
