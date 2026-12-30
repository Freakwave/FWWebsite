/**
 * Shared puzzle-state merge logic, storage-key validation, and sync-code formatting
 * used by both the browser sync client and the Node sync API.
 */

export const VALID_STORAGE_PREFIXES = new Set([
  'flussschleife',
  'gleiswechsel',
  'farbfelder',
  'schlangenring',
  'zoodoku',
  'aquarium',
  'sonnenpfad',
  'inselbruecken',
  'zeltplatz',
  'laternenhof',
  'gartenbeete',
  'schaefchenblick',
]);

const STORAGE_KEY_RE = /^([a-z]+):(\d+):(\d{4}-\d{2}-\d{2}):([0-2])$/;

/**
 * Validates that a localStorage key belongs to a known Giemsa puzzle save slot.
 */
export function isValidSyncStateKey(key) {
  if (typeof key !== 'string' || key.length > 64) return false;
  const match = STORAGE_KEY_RE.exec(key);
  if (!match) return false;
  return VALID_STORAGE_PREFIXES.has(match[1]);
}

/**
 * Extracts a safe numeric timestamp from a puzzle state object.
 */
function stateUpdated(state) {
  return typeof state?.updated === 'number' && Number.isFinite(state.updated) && state.updated > 0
    ? Math.floor(state.updated)
    : 0;
}

function stateSeconds(state) {
  return typeof state?.seconds === 'number' && Number.isFinite(state.seconds) && state.seconds >= 0
    ? state.seconds
    : Infinity;
}

function stateHints(state) {
  return typeof state?.hintsUsed === 'number' && Number.isFinite(state.hintsUsed) && state.hintsUsed >= 0
    ? Math.floor(state.hintsUsed)
    : 0;
}

function stateMoves(state) {
  return typeof state?.movesCount === 'number' && Number.isFinite(state.movesCount) && state.movesCount >= 0
    ? Math.floor(state.movesCount)
    : 0;
}

function stateResetAt(state) {
  return typeof state?.resetAt === 'number' && Number.isFinite(state.resetAt) && state.resetAt > 0
    ? Math.floor(state.resetAt)
    : 0;
}

/**
 * Deterministically merges two saved states for the same (game, date, level).
 *
 * Rules:
 * 1. An explicit restart (`resetAt`) supersedes states from before that restart,
 *    including older solved states (unless a solve happened after `resetAt`).
 * 2. A solved state always beats an unsolved state within the same attempt.
 * 3. Between two solved states:
 *    - Prefer solved without hints (`hintsUsed === 0`) over solved with hints.
 *    - Prefer shorter `seconds` (when both are finite and > 0).
 *    - Tie-break by newer `updated` timestamp.
 * 4. Between two unsolved states:
 *    - Prefer newer `updated` timestamp.
 *    - Tie-break by higher `movesCount`.
 */
export function mergePuzzleState(localState, remoteState) {
  if (!localState || typeof localState !== 'object') return remoteState ?? null;
  if (!remoteState || typeof remoteState !== 'object') return localState;

  const localSolved = Boolean(localState.solved);
  const remoteSolved = Boolean(remoteState.solved);
  const localReset = stateResetAt(localState);
  const remoteReset = stateResetAt(remoteState);

  if (localReset !== remoteReset) {
    if (localReset > remoteReset) {
      if (remoteSolved && stateUpdated(remoteState) > localReset) return remoteState;
      return localState;
    }
    if (localSolved && stateUpdated(localState) > remoteReset) return localState;
    return remoteState;
  }

  if (localSolved && !remoteSolved) return localState;
  if (remoteSolved && !localSolved) return remoteState;

  if (localSolved && remoteSolved) {
    const localNoHint = stateHints(localState) === 0;
    const remoteNoHint = stateHints(remoteState) === 0;
    if (localNoHint !== remoteNoHint) {
      return localNoHint ? localState : remoteState;
    }

    const localSec = stateSeconds(localState);
    const remoteSec = stateSeconds(remoteState);
    if (localSec !== remoteSec && Number.isFinite(localSec) && Number.isFinite(remoteSec)) {
      if (localSec === 0) return remoteState;
      if (remoteSec === 0) return localState;
      return localSec < remoteSec ? localState : remoteState;
    }

    return stateUpdated(remoteState) > stateUpdated(localState) ? remoteState : localState;
  }

  const localUpd = stateUpdated(localState);
  const remoteUpd = stateUpdated(remoteState);
  if (localUpd !== remoteUpd) {
    return remoteUpd > localUpd ? remoteState : localState;
  }

  return stateMoves(remoteState) > stateMoves(localState) ? remoteState : localState;
}

/**
 * Merges two state maps (`{ [storageKey]: stateObj }`).
 * Returns the merged map along with lists of keys that changed on each side.
 */
export function mergeStateMaps(localMap = {}, remoteMap = {}) {
  const merged = {};
  const localChangedKeys = [];
  const remoteChangedKeys = [];
  const allKeys = new Set([...Object.keys(localMap), ...Object.keys(remoteMap)]);

  for (const key of allKeys) {
    if (!isValidSyncStateKey(key)) continue;
    const localVal = localMap[key];
    const remoteVal = remoteMap[key];

    if (localVal && !remoteVal) {
      merged[key] = localVal;
      remoteChangedKeys.push(key);
      continue;
    }
    if (!localVal && remoteVal) {
      merged[key] = remoteVal;
      localChangedKeys.push(key);
      continue;
    }

    const winner = mergePuzzleState(localVal, remoteVal);
    merged[key] = winner;
    const winnerJson = JSON.stringify(winner);
    if (JSON.stringify(localVal) !== winnerJson) localChangedKeys.push(key);
    if (JSON.stringify(remoteVal) !== winnerJson) remoteChangedKeys.push(key);
  }

  return { merged, localChangedKeys, remoteChangedKeys };
}

/**
 * Normalizes a human-typed 4-word sync code to lowercase hyphen-separated ASCII words.
 * Returns null if the input does not match 4 valid words.
 */
export function normalizeSyncCode(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return null;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length !== 4) return null;
  if (!parts.every((part) => /^[a-z]{3,16}$/.test(part))) return null;
  return parts.join('-');
}
