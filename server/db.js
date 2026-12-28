import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');

export const KNOWN_GAMES = [
  { id: 'river', title: 'Flussschleife' },
  { id: 'tracks', title: 'Gleiswechsel' },
  { id: 'fields', title: 'Farbfelder' },
  { id: 'snake', title: 'Schlangenring' },
  { id: 'zoodoku', title: 'Zoodoku' },
  { id: 'aquarium', title: 'Aquarium' },
  { id: 'sunpath', title: 'Sonnenpfad' },
  { id: 'bridges', title: 'Inselbrücken' },
  { id: 'tents', title: 'Zeltplatz' },
  { id: 'akari', title: 'Laternenhof' },
  { id: 'shikaku', title: 'Gartenbeete' },
  { id: 'kuromasu', title: 'Schäfchenblick' },
];

export const KNOWN_GAME_IDS = new Set(KNOWN_GAMES.map((game) => game.id));

export const LEVEL_NAMES = ['Leicht', 'Mittel', 'Knifflig'];

export const DEFAULT_ANNOUNCEMENT = {
  enabled: false,
  text: '',
  tone: 'info',
  link: '',
};

export const DEFAULT_FEATURE_FLAGS = {
  telemetryEnabled: true,
  showArchiveBanner: false,
};

const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_admin_and_telemetry',
    sql: `
      CREATE TABLE IF NOT EXISTS telemetry_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        event_date TEXT NOT NULL,
        event_type TEXT NOT NULL,
        game_id TEXT NOT NULL,
        puzzle_date TEXT NOT NULL,
        level INTEGER NOT NULL,
        duration_sec INTEGER,
        hints_used INTEGER,
        hint_rule TEXT,
        is_archive INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_telemetry_event_date
        ON telemetry_events(event_date);
      CREATE INDEX IF NOT EXISTS idx_telemetry_game_level_type
        ON telemetry_events(game_id, level, event_type);
      CREATE INDEX IF NOT EXISTS idx_telemetry_puzzle
        ON telemetry_events(puzzle_date, game_id, level);

      CREATE TABLE IF NOT EXISTS puzzle_overrides (
        puzzle_date TEXT NOT NULL,
        game_id TEXT NOT NULL,
        level INTEGER NOT NULL,
        status TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (puzzle_date, game_id, level)
      );

      CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        action TEXT NOT NULL,
        actor TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '{}'
      );

      CREATE INDEX IF NOT EXISTS idx_audit_created_at
        ON admin_audit_log(created_at DESC);

      CREATE TABLE IF NOT EXISTS admin_sessions (
        token_hash TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );
    `,
  },
];

export function computeMedian(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function isoDateUtc(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function shiftIsoDate(isoDate, deltaDays) {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function createAdminStore({ dbPath = ':memory:', now = () => new Date() } = {}) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((row) => row.version),
  );
  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.exec(migration.sql);
    insertMigration.run(migration.version, migration.name, now().toISOString());
  }

  const stmts = {
    insertTelemetry: db.prepare(`
      INSERT INTO telemetry_events (
        created_at, event_date, event_type, game_id, puzzle_date,
        level, duration_sec, hints_used, hint_rule, is_archive
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    getSetting: db.prepare('SELECT value, updated_at FROM site_settings WHERE key = ?'),
    upsertSetting: db.prepare(`
      INSERT INTO site_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `),
    listOverrides: db.prepare(`
      SELECT puzzle_date, game_id, level, status, reason, updated_at
      FROM puzzle_overrides
      ORDER BY puzzle_date DESC, game_id ASC, level ASC
    `),
    listOverridesForDate: db.prepare(`
      SELECT puzzle_date, game_id, level, status, reason, updated_at
      FROM puzzle_overrides
      WHERE puzzle_date = ?
      ORDER BY game_id ASC, level ASC
    `),
    upsertOverride: db.prepare(`
      INSERT INTO puzzle_overrides (puzzle_date, game_id, level, status, reason, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(puzzle_date, game_id, level)
      DO UPDATE SET status = excluded.status, reason = excluded.reason, updated_at = excluded.updated_at
    `),
    deleteOverride: db.prepare(`
      DELETE FROM puzzle_overrides
      WHERE puzzle_date = ? AND game_id = ? AND level = ?
    `),
    insertAudit: db.prepare(`
      INSERT INTO admin_audit_log (created_at, action, actor, target, details)
      VALUES (?, ?, ?, ?, ?)
    `),
    listAudit: db.prepare(`
      SELECT id, created_at, action, actor, target, details
      FROM admin_audit_log
      ORDER BY id DESC
      LIMIT ?
    `),
    insertSession: db.prepare(`
      INSERT INTO admin_sessions (token_hash, created_at, expires_at, last_seen_at)
      VALUES (?, ?, ?, ?)
    `),
    getSession: db.prepare(`
      SELECT token_hash, created_at, expires_at, last_seen_at
      FROM admin_sessions
      WHERE token_hash = ?
    `),
    touchSession: db.prepare(`
      UPDATE admin_sessions SET last_seen_at = ? WHERE token_hash = ?
    `),
    deleteSession: db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?'),
    pruneSessions: db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?'),
    countActiveSessions: db.prepare('SELECT COUNT(*) AS count FROM admin_sessions WHERE expires_at > ?'),
    countTelemetry: db.prepare('SELECT COUNT(*) AS count FROM telemetry_events'),
    countOverrides: db.prepare('SELECT COUNT(*) AS count FROM puzzle_overrides'),
    countAudit: db.prepare('SELECT COUNT(*) AS count FROM admin_audit_log'),
  };

  function getJsonSetting(key, fallback) {
    const row = stmts.getSetting.get(key);
    if (!row) return { ...fallback };
    try {
      return { ...fallback, ...JSON.parse(row.value) };
    } catch {
      return { ...fallback };
    }
  }

  function setJsonSetting(key, value) {
    stmts.upsertSetting.run(key, JSON.stringify(value), now().toISOString());
  }

  function recordTelemetryEvent(event) {
    const timestamp = now();
    const eventDate = isoDateUtc(timestamp);
    const isArchive = event.puzzleDate !== eventDate ? 1 : 0;
    stmts.insertTelemetry.run(
      timestamp.toISOString(),
      eventDate,
      event.type,
      event.gameId,
      event.puzzleDate,
      event.level,
      event.durationSec ?? null,
      event.hintsUsed ?? null,
      event.hintRule ?? null,
      isArchive,
    );
  }

  function getDashboardMetrics(days = 14) {
    const clampedDays = Math.min(90, Math.max(1, Number(days) || 14));
    const today = isoDateUtc(now());
    const startDate = shiftIsoDate(today, -(clampedDays - 1));

    const rows = db.prepare(`
      SELECT event_date, event_type, game_id, puzzle_date, level,
             duration_sec, hints_used, hint_rule, is_archive
      FROM telemetry_events
      WHERE event_date >= ?
    `).all(startDate);

    const todaySummary = {
      date: today,
      starts: 0,
      solves: 0,
      hints: 0,
      resets: 0,
      archiveSolves: 0,
      solveRate: null,
    };

    const dailyMap = new Map();
    for (let i = 0; i < clampedDays; i += 1) {
      const date = shiftIsoDate(startDate, i);
      dailyMap.set(date, { date, starts: 0, solves: 0, hints: 0, archiveSolves: 0 });
    }

    const perGameMap = new Map();
    for (const game of KNOWN_GAMES) {
      perGameMap.set(game.id, {
        gameId: game.id,
        title: game.title,
        starts: 0,
        solves: 0,
        hints: 0,
        resets: 0,
        archiveSolves: 0,
        durations: [],
        noHintSolves: 0,
        levels: LEVEL_NAMES.map((name, level) => ({
          level,
          name,
          starts: 0,
          solves: 0,
          hints: 0,
          durations: [],
          noHintSolves: 0,
        })),
      });
    }

    const hintRuleCounts = new Map();
    const puzzleStats = new Map();

    for (const row of rows) {
      const daily = dailyMap.get(row.event_date);
      const gameEntry = perGameMap.get(row.game_id);
      const levelEntry = gameEntry?.levels[row.level];
      const pKey = `${row.puzzle_date}|${row.game_id}|${row.level}`;
      if (!puzzleStats.has(pKey)) {
        puzzleStats.set(pKey, {
          puzzleDate: row.puzzle_date,
          gameId: row.game_id,
          level: row.level,
          starts: 0,
          solves: 0,
          hints: 0,
          durations: [],
        });
      }
      const pEntry = puzzleStats.get(pKey);

      if (row.event_type === 'start') {
        if (row.event_date === today) todaySummary.starts += 1;
        if (daily) daily.starts += 1;
        if (gameEntry) gameEntry.starts += 1;
        if (levelEntry) levelEntry.starts += 1;
        pEntry.starts += 1;
      } else if (row.event_type === 'solve') {
        if (row.event_date === today) {
          todaySummary.solves += 1;
          if (row.is_archive) todaySummary.archiveSolves += 1;
        }
        if (daily) {
          daily.solves += 1;
          if (row.is_archive) daily.archiveSolves += 1;
        }
        if (gameEntry) {
          gameEntry.solves += 1;
          if (row.is_archive) gameEntry.archiveSolves += 1;
          if (typeof row.duration_sec === 'number') gameEntry.durations.push(row.duration_sec);
          if ((row.hints_used ?? 0) === 0) gameEntry.noHintSolves += 1;
        }
        if (levelEntry) {
          levelEntry.solves += 1;
          if (typeof row.duration_sec === 'number') levelEntry.durations.push(row.duration_sec);
          if ((row.hints_used ?? 0) === 0) levelEntry.noHintSolves += 1;
        }
        pEntry.solves += 1;
        if (typeof row.duration_sec === 'number') pEntry.durations.push(row.duration_sec);
      } else if (row.event_type === 'hint') {
        if (row.event_date === today) todaySummary.hints += 1;
        if (daily) daily.hints += 1;
        if (gameEntry) gameEntry.hints += 1;
        if (levelEntry) levelEntry.hints += 1;
        pEntry.hints += 1;
        if (row.hint_rule) {
          const rKey = `${row.game_id}|${row.hint_rule}`;
          const prev = hintRuleCounts.get(rKey) ?? {
            gameId: row.game_id,
            title: gameEntry?.title ?? row.game_id,
            rule: row.hint_rule,
            count: 0,
          };
          prev.count += 1;
          hintRuleCounts.set(rKey, prev);
        }
      } else if (row.event_type === 'reset') {
        if (row.event_date === today) todaySummary.resets += 1;
        if (gameEntry) gameEntry.resets += 1;
      }
    }

    todaySummary.solveRate = todaySummary.starts > 0
      ? Math.min(100, Math.round((todaySummary.solves / todaySummary.starts) * 100))
      : null;

    const perGame = [...perGameMap.values()].map((entry) => ({
      gameId: entry.gameId,
      title: entry.title,
      starts: entry.starts,
      solves: entry.solves,
      hints: entry.hints,
      resets: entry.resets,
      archiveSolves: entry.archiveSolves,
      solveRate: entry.starts > 0 ? Math.min(100, Math.round((entry.solves / entry.starts) * 100)) : null,
      medianSeconds: computeMedian(entry.durations),
      noHintRate: entry.solves > 0 ? Math.round((entry.noHintSolves / entry.solves) * 100) : null,
      levels: entry.levels.map((lvl) => ({
        level: lvl.level,
        name: lvl.name,
        starts: lvl.starts,
        solves: lvl.solves,
        hints: lvl.hints,
        solveRate: lvl.starts > 0 ? Math.min(100, Math.round((lvl.solves / lvl.starts) * 100)) : null,
        medianSeconds: computeMedian(lvl.durations),
        noHintRate: lvl.solves > 0 ? Math.round((lvl.noHintSolves / lvl.solves) * 100) : null,
      })),
    }));

    const topHintRules = [...hintRuleCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const lowestSolveRatePuzzles = [...puzzleStats.values()]
      .filter((p) => p.starts >= 3)
      .map((p) => ({
        puzzleDate: p.puzzleDate,
        gameId: p.gameId,
        title: perGameMap.get(p.gameId)?.title ?? p.gameId,
        level: p.level,
        levelName: LEVEL_NAMES[p.level] ?? String(p.level),
        starts: p.starts,
        solves: p.solves,
        hints: p.hints,
        solveRate: Math.min(100, Math.round((p.solves / p.starts) * 100)),
        medianSeconds: computeMedian(p.durations),
      }))
      .sort((a, b) => a.solveRate - b.solveRate || b.starts - a.starts)
      .slice(0, 8);

    const periodTotals = {
      starts: perGame.reduce((sum, g) => sum + g.starts, 0),
      solves: perGame.reduce((sum, g) => sum + g.solves, 0),
      hints: perGame.reduce((sum, g) => sum + g.hints, 0),
      archiveSolves: perGame.reduce((sum, g) => sum + g.archiveSolves, 0),
    };

    return {
      days: clampedDays,
      startDate,
      endDate: today,
      today: todaySummary,
      periodTotals,
      dailySeries: [...dailyMap.values()],
      perGame,
      topHintRules,
      lowestSolveRatePuzzles,
    };
  }

  function getPuzzleTelemetryForDate(puzzleDate) {
    const rows = db.prepare(`
      SELECT game_id, level, event_type, duration_sec, hints_used
      FROM telemetry_events
      WHERE puzzle_date = ?
    `).all(puzzleDate);

    const map = new Map();
    for (const row of rows) {
      const key = `${row.game_id}|${row.level}`;
      if (!map.has(key)) {
        map.set(key, { starts: 0, solves: 0, hints: 0, durations: [] });
      }
      const entry = map.get(key);
      if (row.event_type === 'start') entry.starts += 1;
      else if (row.event_type === 'solve') {
        entry.solves += 1;
        if (typeof row.duration_sec === 'number') entry.durations.push(row.duration_sec);
      } else if (row.event_type === 'hint') entry.hints += 1;
    }

    const result = {};
    for (const [key, entry] of map.entries()) {
      result[key] = {
        starts: entry.starts,
        solves: entry.solves,
        hints: entry.hints,
        solveRate: entry.starts > 0 ? Math.min(100, Math.round((entry.solves / entry.starts) * 100)) : null,
        medianSeconds: computeMedian(entry.durations),
      };
    }
    return result;
  }

  function getPuzzleSolveCountsByDate() {
    const rows = db.prepare(`
      SELECT puzzle_date,
        SUM(CASE WHEN event_type = 'start' THEN 1 ELSE 0 END) AS starts,
        SUM(CASE WHEN event_type = 'solve' THEN 1 ELSE 0 END) AS solves
      FROM telemetry_events
      GROUP BY puzzle_date
    `).all();
    const map = {};
    for (const row of rows) {
      map[row.puzzle_date] = { starts: Number(row.starts) || 0, solves: Number(row.solves) || 0 };
    }
    return map;
  }

  function getSettings() {
    return {
      announcement: getJsonSetting('announcement', DEFAULT_ANNOUNCEMENT),
      featureFlags: getJsonSetting('feature_flags', DEFAULT_FEATURE_FLAGS),
    };
  }

  function updateSettings({ announcement, featureFlags }) {
    if (announcement) setJsonSetting('announcement', announcement);
    if (featureFlags) setJsonSetting('feature_flags', featureFlags);
    return getSettings();
  }

  function listOverrides(puzzleDate = null) {
    const rows = puzzleDate ? stmts.listOverridesForDate.all(puzzleDate) : stmts.listOverrides.all();
    return rows.map((row) => ({
      puzzleDate: row.puzzle_date,
      gameId: row.game_id,
      level: row.level,
      status: row.status,
      reason: row.reason,
      updatedAt: row.updated_at,
    }));
  }

  function setOverride({ puzzleDate, gameId, level, status, reason = '' }) {
    const updatedAt = now().toISOString();
    stmts.upsertOverride.run(puzzleDate, gameId, level, status, reason, updatedAt);
    return { puzzleDate, gameId, level, status, reason, updatedAt };
  }

  function removeOverride({ puzzleDate, gameId, level }) {
    const info = stmts.deleteOverride.run(puzzleDate, gameId, level);
    return info.changes > 0;
  }

  function recordAudit({ action, actor = 'admin', target = '', details = {} }) {
    stmts.insertAudit.run(
      now().toISOString(),
      action,
      actor,
      target,
      JSON.stringify(details),
    );
  }

  function listAudit(limit = 50) {
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
    return stmts.listAudit.all(safeLimit).map((row) => {
      let parsed = {};
      try {
        parsed = JSON.parse(row.details);
      } catch {
        parsed = {};
      }
      return {
        id: row.id,
        createdAt: row.created_at,
        action: row.action,
        actor: row.actor,
        target: row.target,
        details: parsed,
      };
    });
  }

  function createSession(tokenHash, ttlMs) {
    const createdAt = now();
    const expiresAt = new Date(createdAt.getTime() + ttlMs);
    stmts.pruneSessions.run(createdAt.toISOString());
    stmts.insertSession.run(
      tokenHash,
      createdAt.toISOString(),
      expiresAt.toISOString(),
      createdAt.toISOString(),
    );
    return { createdAt: createdAt.toISOString(), expiresAt: expiresAt.toISOString() };
  }

  function validateSession(tokenHash) {
    const row = stmts.getSession.get(tokenHash);
    if (!row) return null;
    const currentIso = now().toISOString();
    if (row.expires_at <= currentIso) {
      stmts.deleteSession.run(tokenHash);
      return null;
    }
    stmts.touchSession.run(currentIso, tokenHash);
    return {
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      lastSeenAt: currentIso,
    };
  }

  function deleteSession(tokenHash) {
    stmts.deleteSession.run(tokenHash);
  }

  function getDatabaseStats() {
    const currentIso = now().toISOString();
    let fileSizeBytes = null;
    if (dbPath !== ':memory:') {
      try {
        fileSizeBytes = fs.statSync(dbPath).size;
      } catch {
        fileSizeBytes = null;
      }
    }
    return {
      dbPath: dbPath === ':memory:' ? ':memory:' : path.basename(dbPath),
      fileSizeBytes,
      telemetryEvents: Number(stmts.countTelemetry.get().count) || 0,
      puzzleOverrides: Number(stmts.countOverrides.get().count) || 0,
      auditEntries: Number(stmts.countAudit.get().count) || 0,
      activeSessions: Number(stmts.countActiveSessions.get(currentIso).count) || 0,
    };
  }

  function close() {
    db.close();
  }

  return {
    recordTelemetryEvent,
    getDashboardMetrics,
    getPuzzleTelemetryForDate,
    getPuzzleSolveCountsByDate,
    getSettings,
    updateSettings,
    listOverrides,
    setOverride,
    removeOverride,
    recordAudit,
    listAudit,
    createSession,
    validateSession,
    deleteSession,
    getDatabaseStats,
    close,
  };
}
