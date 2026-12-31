const ANON_ID_KEY = 'giemsa:anon_id';
const VISIT_KEY_PREFIX = 'giemsa:visit_sent:';
const STARTS_KEY = 'giemsa:starts_sent';
const MAX_PERSISTED_STARTS = 200;

let telemetryEnabled = true;
let announcement = null;
const overrides = new Map();
const sentStarts = new Set();
let startsHydrated = false;
const sentSolves = new Set();
const sentProgressSnapshots = new Map();
const sentVisits = new Set();
let memoryVisitorId = null;

function overrideKey(puzzleDate, gameId, level) {
  return `${puzzleDate}|${gameId}|${level}`;
}

function generateVisitorId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getVisitorId() {
  if (memoryVisitorId) return memoryVisitorId;
  try {
    const existing = window.localStorage?.getItem(ANON_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      memoryVisitorId = existing;
      return existing;
    }
    const created = generateVisitorId();
    window.localStorage?.setItem(ANON_ID_KEY, created);
    memoryVisitorId = created;
    return created;
  } catch {
    memoryVisitorId = generateVisitorId();
    return memoryVisitorId;
  }
}

export async function loadSiteConfig() {
  try {
    const response = await fetch('/api/site-config', {
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (typeof data?.telemetryEnabled === 'boolean') {
      telemetryEnabled = data.telemetryEnabled;
    }
    announcement = data?.announcement ?? null;
    overrides.clear();
    if (Array.isArray(data?.overrides)) {
      for (const ov of data.overrides) {
        if (ov?.puzzleDate && ov?.gameId && Number.isInteger(ov?.level)) {
          overrides.set(overrideKey(ov.puzzleDate, ov.gameId, ov.level), ov);
        }
      }
    }
    return { announcement, telemetryEnabled, overrides };
  } catch {
    return null;
  }
}

export function getAnnouncement() {
  return announcement;
}

export function getPuzzleOverride(puzzleDate, gameId, level) {
  return overrides.get(overrideKey(puzzleDate, gameId, level)) ?? null;
}

const sentClientErrors = new Set();

export function getDeviceClass() {
  if (typeof window === 'undefined') return null;
  const w = window.innerWidth || 0;
  if (w > 0 && w < 768) return 'mobile';
  if (w >= 768 && w < 1024) return 'tablet';
  if (w >= 1024) return 'desktop';
  return null;
}

function postEvent(payload) {
  if (!telemetryEnabled) return;
  const deviceClass = getDeviceClass();
  const enriched = {
    visitorId: getVisitorId(),
    ...(deviceClass ? { deviceClass } : {}),
    ...payload,
  };
  try {
    fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(enriched),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore offline / unsupported errors
  }
}

export function trackVisit(dateStr = new Date().toISOString().slice(0, 10)) {
  if (sentVisits.has(dateStr)) return;
  try {
    if (window.localStorage?.getItem(`${VISIT_KEY_PREFIX}${dateStr}`)) {
      sentVisits.add(dateStr);
      return;
    }
    window.localStorage?.setItem(`${VISIT_KEY_PREFIX}${dateStr}`, '1');
  } catch {
    // ignore storage errors
  }
  sentVisits.add(dateStr);
  postEvent({ type: 'visit', puzzleDate: dateStr });
}

function hydrateSentStarts() {
  if (startsHydrated) return;
  startsHydrated = true;
  try {
    const raw = window.localStorage?.getItem(STARTS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string' && item) sentStarts.add(item);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistSentStarts() {
  try {
    const entries = [...sentStarts];
    const trimmed = entries.length > MAX_PERSISTED_STARTS
      ? entries.slice(entries.length - MAX_PERSISTED_STARTS)
      : entries;
    window.localStorage?.setItem(STARTS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function trackStart(gameId, puzzleDate, level) {
  hydrateSentStarts();
  const key = overrideKey(puzzleDate, gameId, level);
  if (sentStarts.has(key)) return;
  sentStarts.add(key);
  persistSentStarts();
  postEvent({ type: 'start', gameId, puzzleDate, level });
}

export function trackSolve(gameId, puzzleDate, level, durationSec, hintsUsed, extras = {}) {
  const key = overrideKey(puzzleDate, gameId, level);
  if (sentSolves.has(key)) return;
  sentSolves.add(key);
  postEvent({
    type: 'solve',
    gameId,
    puzzleDate,
    level,
    durationSec: Math.max(0, Math.floor(durationSec || 0)),
    hintsUsed: Math.max(0, Math.floor(hintsUsed || 0)),
    ...(extras.movesCount !== undefined ? { movesCount: Math.max(0, Math.floor(extras.movesCount || 0)) } : {}),
    ...(extras.filledCount !== undefined ? { filledCount: Math.max(0, Math.floor(extras.filledCount || 0)) } : {}),
    ...(extras.undoCount !== undefined ? { undoCount: Math.max(0, Math.floor(extras.undoCount || 0)) } : {}),
    ...(extras.lastHintRule ? { lastHintRule: String(extras.lastHintRule).slice(0, 80) } : {}),
  });
}

export function trackHint(gameId, puzzleDate, level, hintRule = null) {
  postEvent({
    type: 'hint',
    gameId,
    puzzleDate,
    level,
    ...(hintRule ? { hintRule: String(hintRule).slice(0, 80) } : {}),
  });
}

export function trackUndo(gameId, puzzleDate, level) {
  postEvent({ type: 'undo', gameId, puzzleDate, level });
}

export function trackHelpOpen(gameId, source = 'rules', puzzleDate = null, level = 0) {
  postEvent({
    type: 'help_open',
    gameId,
    source: source === 'card' ? 'card' : 'rules',
    ...(puzzleDate ? { puzzleDate } : {}),
    level,
  });
}

export function trackShare(gameId, puzzleDate = null, level = 0) {
  postEvent({
    type: 'share',
    gameId,
    ...(puzzleDate ? { puzzleDate } : {}),
    level,
  });
}

export function trackNextGame(fromGameId, toGameId, puzzleDate = null) {
  postEvent({
    type: 'next_game',
    gameId: fromGameId,
    source: toGameId,
    ...(puzzleDate ? { puzzleDate } : {}),
  });
}

export function trackChunkRecovery(route = '') {
  postEvent({
    type: 'chunk_recovery',
    source: String(route || '').slice(0, 40),
  });
}

export function reportClientError({ message, route = '', code = 'js_error' } = {}) {
  if (!telemetryEnabled) return;
  const cleanMsg = String(message || '').trim().slice(0, 240);
  if (!cleanMsg) return;
  const key = `${code}|${cleanMsg}`;
  if (sentClientErrors.has(key) || sentClientErrors.size >= 10) return;
  sentClientErrors.add(key);
  try {
    fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: cleanMsg,
        route: String(route || '').slice(0, 120),
        code: String(code || 'js_error').slice(0, 40),
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

export function trackProgress(gameId, puzzleDate, level, {
  movesCount = 0,
  filledCount = 0,
  durationSec = 0,
  hintsUsed = 0,
  undoCount = 0,
  lastHintRule = null,
  trigger = 'pause',
} = {}) {
  const key = overrideKey(puzzleDate, gameId, level);
  const cleanMoves = Math.max(0, Math.floor(movesCount || 0));
  const cleanFilled = Math.max(0, Math.floor(filledCount || 0));
  const cleanDuration = Math.max(0, Math.floor(durationSec || 0));
  const cleanHints = Math.max(0, Math.floor(hintsUsed || 0));
  const cleanUndos = Math.max(0, Math.floor(undoCount || 0));
  const cleanRule = lastHintRule ? String(lastHintRule).slice(0, 80) : null;

  if (cleanMoves === 0 && cleanFilled === 0 && cleanHints === 0 && cleanDuration < 5) {
    return;
  }

  const fingerprint = `${cleanMoves}|${cleanFilled}|${cleanHints}|${cleanUndos}|${cleanRule ?? ''}|${Math.floor(cleanDuration / 15)}`;
  if (sentProgressSnapshots.get(key) === fingerprint) return;
  sentProgressSnapshots.set(key, fingerprint);

  postEvent({
    type: 'progress',
    gameId,
    puzzleDate,
    level,
    movesCount: cleanMoves,
    filledCount: cleanFilled,
    durationSec: cleanDuration,
    hintsUsed: cleanHints,
    undoCount: cleanUndos,
    ...(cleanRule ? { lastHintRule: cleanRule } : {}),
    trigger,
  });
}

export function trackReset(gameId, puzzleDate, level, extras = {}) {
  const key = overrideKey(puzzleDate, gameId, level);
  sentProgressSnapshots.delete(key);
  postEvent({
    type: 'reset',
    gameId,
    puzzleDate,
    level,
    ...(extras.movesCount !== undefined ? { movesCount: Math.max(0, Math.floor(extras.movesCount || 0)) } : {}),
    ...(extras.filledCount !== undefined ? { filledCount: Math.max(0, Math.floor(extras.filledCount || 0)) } : {}),
    ...(extras.durationSec !== undefined ? { durationSec: Math.max(0, Math.floor(extras.durationSec || 0)) } : {}),
    ...(extras.hintsUsed !== undefined ? { hintsUsed: Math.max(0, Math.floor(extras.hintsUsed || 0)) } : {}),
    ...(extras.undoCount !== undefined ? { undoCount: Math.max(0, Math.floor(extras.undoCount || 0)) } : {}),
    ...(extras.lastHintRule ? { lastHintRule: String(extras.lastHintRule).slice(0, 80) } : {}),
    trigger: 'reset',
  });
}
