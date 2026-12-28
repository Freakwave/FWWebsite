let telemetryEnabled = true;
let announcement = null;
const overrides = new Map();
const sentStarts = new Set();
const sentSolves = new Set();

function overrideKey(puzzleDate, gameId, level) {
  return `${puzzleDate}|${gameId}|${level}`;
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

function postEvent(payload) {
  if (!telemetryEnabled) return;
  try {
    fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore offline / unsupported errors
  }
}

export function trackStart(gameId, puzzleDate, level) {
  const key = overrideKey(puzzleDate, gameId, level);
  if (sentStarts.has(key)) return;
  sentStarts.add(key);
  postEvent({ type: 'start', gameId, puzzleDate, level });
}

export function trackSolve(gameId, puzzleDate, level, durationSec, hintsUsed) {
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

export function trackReset(gameId, puzzleDate, level) {
  postEvent({ type: 'reset', gameId, puzzleDate, level });
}
