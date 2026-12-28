import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KNOWN_GAMES, KNOWN_GAME_IDS, LEVEL_NAMES } from './db.js';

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
    return response.status(200).json({
      configured,
      authenticated: Boolean(session),
      totpRequired: auth.isTotpRequired(),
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
      },
    });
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
