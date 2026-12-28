import express from 'express';
import { KNOWN_GAME_IDS } from './db.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_TYPES = new Set(['start', 'solve', 'hint', 'reset']);
const TELEMETRY_WINDOW_MS = 60_000;
const TELEMETRY_MAX_PER_WINDOW = 120;

export function validateTelemetryPayload(body) {
  if (!body || typeof body !== 'object') return null;
  const { type, gameId, puzzleDate, level, durationSec, hintsUsed, hintRule } = body;
  if (!ALLOWED_TYPES.has(type)) return null;
  if (typeof gameId !== 'string' || !KNOWN_GAME_IDS.has(gameId)) return null;
  if (typeof puzzleDate !== 'string' || !DATE_RE.test(puzzleDate)) return null;
  const parsedLevel = Number(level);
  if (!Number.isInteger(parsedLevel) || parsedLevel < 0 || parsedLevel > 2) return null;

  let cleanDuration = null;
  if (type === 'solve' && durationSec !== undefined && durationSec !== null) {
    const d = Number(durationSec);
    if (!Number.isFinite(d) || d < 0 || d > 86_400) return null;
    cleanDuration = Math.floor(d);
  }

  let cleanHints = null;
  if (type === 'solve' && hintsUsed !== undefined && hintsUsed !== null) {
    const h = Number(hintsUsed);
    if (!Number.isInteger(h) || h < 0 || h > 500) return null;
    cleanHints = h;
  }

  let cleanRule = null;
  if (type === 'hint' && typeof hintRule === 'string') {
    const trimmed = hintRule.trim().slice(0, 80);
    if (trimmed) cleanRule = trimmed;
  }

  return {
    type,
    gameId,
    puzzleDate,
    level: parsedLevel,
    durationSec: cleanDuration,
    hintsUsed: cleanHints,
    hintRule: cleanRule,
  };
}

export function createTelemetryRouter({ store, now = () => Date.now() }) {
  const router = express.Router();
  const rateBuckets = new Map();

  function isRateAllowed(ip) {
    const current = now();
    const recent = (rateBuckets.get(ip) ?? []).filter((ts) => current - ts < TELEMETRY_WINDOW_MS);
    if (recent.length >= TELEMETRY_MAX_PER_WINDOW) {
      rateBuckets.set(ip, recent);
      return false;
    }
    recent.push(current);
    rateBuckets.set(ip, recent);
    if (rateBuckets.size > 1000) {
      for (const [key, list] of rateBuckets.entries()) {
        const filtered = list.filter((ts) => current - ts < TELEMETRY_WINDOW_MS);
        if (filtered.length) rateBuckets.set(key, filtered);
        else rateBuckets.delete(key);
      }
    }
    return true;
  }

  router.use(express.json({ limit: '4kb' }));

  router.post('/telemetry', (request, response) => {
    const ip = request.ip || 'unknown';
    if (!isRateAllowed(ip)) {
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
