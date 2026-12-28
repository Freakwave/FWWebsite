import express from 'express';
import { KNOWN_GAME_IDS } from './db.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VISITOR_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const ALLOWED_TYPES = new Set([
  'visit',
  'start',
  'solve',
  'hint',
  'reset',
  'progress',
  'undo',
  'help_open',
  'share',
  'next_game',
  'chunk_recovery',
]);
const ALLOWED_TRIGGERS = new Set(['pause', 'leave', 'reset']);
const ALLOWED_DEVICE_CLASSES = new Set(['mobile', 'tablet', 'desktop']);
const TELEMETRY_WINDOW_MS = 60_000;
const TELEMETRY_MAX_PER_WINDOW = 240;
const CLIENT_ERROR_MAX_PER_WINDOW = 20;

function parseBoundedInt(value, min, max) {
  if (value === undefined || value === null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Math.floor(n);
}

export function validateTelemetryPayload(body) {
  if (!body || typeof body !== 'object') return null;
  const {
    type,
    gameId,
    puzzleDate,
    level,
    durationSec,
    hintsUsed,
    hintRule,
    visitorId,
    movesCount,
    filledCount,
    lastHintRule,
    trigger,
    deviceClass,
    undoCount,
    source,
  } = body;

  if (!ALLOWED_TYPES.has(type)) return null;

  let cleanVisitorId = null;
  if (visitorId !== undefined && visitorId !== null) {
    if (typeof visitorId !== 'string' || !VISITOR_ID_RE.test(visitorId)) return null;
    cleanVisitorId = visitorId;
  }

  let cleanDeviceClass = null;
  if (deviceClass !== undefined && deviceClass !== null) {
    if (typeof deviceClass === 'string' && ALLOWED_DEVICE_CLASSES.has(deviceClass)) {
      cleanDeviceClass = deviceClass;
    }
  }

  let cleanSource = null;
  if (typeof source === 'string') {
    const trimmed = source.trim().slice(0, 40);
    if (trimmed) cleanSource = trimmed;
  }

  // Page-level events do not require a gameId/level.
  if (type === 'visit' || type === 'chunk_recovery') {
    const cleanDate = typeof puzzleDate === 'string' && DATE_RE.test(puzzleDate) ? puzzleDate : null;
    return {
      type,
      gameId: '',
      puzzleDate: cleanDate,
      level: 0,
      durationSec: null,
      hintsUsed: null,
      hintRule: null,
      visitorId: cleanVisitorId,
      movesCount: null,
      filledCount: null,
      lastHintRule: null,
      trigger: null,
      deviceClass: cleanDeviceClass,
      undoCount: null,
      source: cleanSource,
    };
  }

  if (typeof gameId !== 'string' || !KNOWN_GAME_IDS.has(gameId)) return null;

  if (type === 'help_open' || type === 'share' || type === 'next_game') {
    const cleanDate = typeof puzzleDate === 'string' && DATE_RE.test(puzzleDate) ? puzzleDate : null;
    const parsedLevel = Number.isInteger(Number(level)) && Number(level) >= 0 && Number(level) <= 2
      ? Number(level)
      : 0;
    return {
      type,
      gameId,
      puzzleDate: cleanDate,
      level: parsedLevel,
      durationSec: null,
      hintsUsed: null,
      hintRule: null,
      visitorId: cleanVisitorId,
      movesCount: null,
      filledCount: null,
      lastHintRule: null,
      trigger: null,
      deviceClass: cleanDeviceClass,
      undoCount: null,
      source: type === 'next_game' && (!cleanSource || !KNOWN_GAME_IDS.has(cleanSource)) ? null : cleanSource,
    };
  }

  if (typeof puzzleDate !== 'string' || !DATE_RE.test(puzzleDate)) return null;
  const parsedLevel = Number(level);
  if (!Number.isInteger(parsedLevel) || parsedLevel < 0 || parsedLevel > 2) return null;

  let cleanDuration = null;
  if (type === 'solve' || type === 'progress' || type === 'reset') {
    const d = parseBoundedInt(durationSec, 0, 86_400);
    if (d === undefined) return null;
    cleanDuration = d;
  }

  let cleanHints = null;
  if (type === 'solve' || type === 'progress' || type === 'reset') {
    const h = parseBoundedInt(hintsUsed, 0, 500);
    if (h === undefined) return null;
    cleanHints = h;
  }

  let cleanMoves = null;
  let cleanFilled = null;
  let cleanUndos = null;
  if (type === 'progress' || type === 'reset' || type === 'solve') {
    const m = parseBoundedInt(movesCount, 0, 100_000);
    if (m === undefined) return null;
    cleanMoves = m;
    const f = parseBoundedInt(filledCount, 0, 10_000);
    if (f === undefined) return null;
    cleanFilled = f;
    const u = parseBoundedInt(undoCount, 0, 10_000);
    if (u === undefined) return null;
    cleanUndos = u;
  }

  let cleanRule = null;
  if (type === 'hint' && typeof hintRule === 'string') {
    const trimmed = hintRule.trim().slice(0, 80);
    if (trimmed) cleanRule = trimmed;
  }

  let cleanLastRule = null;
  if ((type === 'progress' || type === 'reset' || type === 'solve') && typeof lastHintRule === 'string') {
    const trimmed = lastHintRule.trim().slice(0, 80);
    if (trimmed) cleanLastRule = trimmed;
  }

  let cleanTrigger = null;
  if ((type === 'progress' || type === 'reset') && typeof trigger === 'string' && ALLOWED_TRIGGERS.has(trigger)) {
    cleanTrigger = trigger;
  } else if (type === 'reset') {
    cleanTrigger = 'reset';
  }

  return {
    type,
    gameId,
    puzzleDate,
    level: parsedLevel,
    durationSec: cleanDuration,
    hintsUsed: cleanHints,
    hintRule: cleanRule,
    visitorId: cleanVisitorId,
    movesCount: cleanMoves,
    filledCount: cleanFilled,
    lastHintRule: cleanLastRule,
    trigger: cleanTrigger,
    deviceClass: cleanDeviceClass,
    undoCount: cleanUndos,
    source: cleanSource,
  };
}

export function createTelemetryRouter({ store, metrics = null, now = () => Date.now() }) {
  const router = express.Router();
  const rateBuckets = new Map();
  const errorRateBuckets = new Map();

  function isRateAllowed(buckets, ip, limit) {
    const current = now();
    const recent = (buckets.get(ip) ?? []).filter((ts) => current - ts < TELEMETRY_WINDOW_MS);
    if (recent.length >= limit) {
      buckets.set(ip, recent);
      return false;
    }
    recent.push(current);
    buckets.set(ip, recent);
    if (buckets.size > 1000) {
      for (const [key, list] of buckets.entries()) {
        const filtered = list.filter((ts) => current - ts < TELEMETRY_WINDOW_MS);
        if (filtered.length) buckets.set(key, filtered);
        else buckets.delete(key);
      }
    }
    return true;
  }

  router.use(express.json({ limit: '4kb' }));

  router.post('/telemetry', (request, response) => {
    const ip = request.ip || 'unknown';
    if (!isRateAllowed(rateBuckets, ip, TELEMETRY_MAX_PER_WINDOW)) {
      metrics?.recordRateLimit('telemetry');
      return response.status(429).end();
    }
    const settings = store.getSettings();
    if (!settings.featureFlags.telemetryEnabled) {
      return response.status(204).end();
    }
    const event = validateTelemetryPayload(request.body);
    if (!event) {
      return response.status(400).json({ error: 'Ungültiges Telemetrie-Ereignis.' });
    }
    store.recordTelemetryEvent(event);
    return response.status(204).end();
  });

  router.post('/client-error', (request, response) => {
    const ip = request.ip || 'unknown';
    if (!isRateAllowed(errorRateBuckets, ip, CLIENT_ERROR_MAX_PER_WINDOW)) {
      metrics?.recordRateLimit('clientError');
      return response.status(429).end();
    }
    const settings = store.getSettings();
    if (!settings.featureFlags.telemetryEnabled) {
      return response.status(204).end();
    }
    const { message, route, code } = request.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      return response.status(400).json({ error: 'Fehlermeldung fehlt.' });
    }
    metrics?.recordError({
      source: 'client',
      route: typeof route === 'string' ? route.slice(0, 120) : '',
      code: typeof code === 'string' ? code.slice(0, 40) : 'js_error',
      message: message.slice(0, 240),
    });
    return response.status(204).end();
  });

  router.get('/site-config', (_request, response) => {
    response.setHeader('Cache-Control', 'no-cache');
    const settings = store.getSettings();
    const overrides = store.listOverrides();
    return response.status(200).json({
      announcement: settings.announcement.enabled && settings.announcement.text.trim()
        ? settings.announcement
        : null,
      telemetryEnabled: Boolean(settings.featureFlags.telemetryEnabled),
      overrides,
    });
  });

  return router;
}
