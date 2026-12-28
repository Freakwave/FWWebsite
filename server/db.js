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
  {
    version: 2,
    name: 'visitor_and_progress_telemetry',
    sql: `
      ALTER TABLE telemetry_events ADD COLUMN visitor_id TEXT;
      ALTER TABLE telemetry_events ADD COLUMN moves_count INTEGER;
      ALTER TABLE telemetry_events ADD COLUMN filled_count INTEGER;
      ALTER TABLE telemetry_events ADD COLUMN last_hint_rule TEXT;
      ALTER TABLE telemetry_events ADD COLUMN event_trigger TEXT;

      CREATE INDEX IF NOT EXISTS idx_telemetry_visitor_date
        ON telemetry_events(event_date, visitor_id);
      CREATE INDEX IF NOT EXISTS idx_telemetry_visitor_puzzle
        ON telemetry_events(visitor_id, puzzle_date, game_id, level);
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

export function computePercentile(sortedValues, percentile) {
  if (!sortedValues.length) return null;
  if (sortedValues.length === 1) return sortedValues[0];
  const rank = (percentile / 100) * (sortedValues.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  if (low === high) return sortedValues[low];
  const weight = rank - low;
  return Math.round(sortedValues[low] + (sortedValues[high] - sortedValues[low]) * weight);
}

export function computeDurationStats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    min: sorted[0],
    q1: computePercentile(sorted, 25),
    median: computeMedian(sorted),
    mean: Math.round(sum / sorted.length),
    q3: computePercentile(sorted, 75),
    p95: computePercentile(sorted, 95),
    max: sorted[sorted.length - 1],
  };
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
        level, duration_sec, hints_used, hint_rule, is_archive,
        visitor_id, moves_count, filled_count, last_hint_rule, event_trigger
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    const puzzleDate = event.puzzleDate || eventDate;
    const isArchive = event.type !== 'visit' && puzzleDate !== eventDate ? 1 : 0;
    stmts.insertTelemetry.run(
      timestamp.toISOString(),
      eventDate,
      event.type,
      event.gameId ?? '',
      puzzleDate,
      event.level ?? 0,
      event.durationSec ?? null,
      event.hintsUsed ?? null,
      event.hintRule ?? null,
      isArchive,
      event.visitorId ?? null,
      event.movesCount ?? null,
      event.filledCount ?? null,
      event.lastHintRule ?? null,
      event.trigger ?? null,
    );
  }

  function bucketForMoves(moves) {
    if (moves <= 0) return '0';
    if (moves <= 3) return '1-3';
    if (moves <= 10) return '4-10';
    if (moves <= 20) return '11-20';
    if (moves <= 40) return '21-40';
    return '41+';
  }

  function getDashboardMetrics(days = 14) {
    const clampedDays = Math.min(90, Math.max(1, Number(days) || 14));
    const today = isoDateUtc(now());
    const startDate = shiftIsoDate(today, -(clampedDays - 1));

    const rows = db.prepare(`
      SELECT created_at, event_date, event_type, game_id, puzzle_date, level,
             duration_sec, hints_used, hint_rule, is_archive,
             visitor_id, moves_count, filled_count, last_hint_rule, event_trigger
      FROM telemetry_events
      WHERE event_date >= ?
      ORDER BY id ASC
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
    const dailyVisitorSets = new Map();
    for (let i = 0; i < clampedDays; i += 1) {
      const date = shiftIsoDate(startDate, i);
      dailyMap.set(date, { date, starts: 0, solves: 0, hints: 0, archiveSolves: 0, uniqueVisitors: 0, activeStarters: 0 });
      dailyVisitorSets.set(date, { all: new Set(), starters: new Set(), solvers: new Set() });
    }

    const periodVisitorSets = { all: new Set(), starters: new Set(), solvers: new Set() };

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
    let totalHintsWithRule = 0;
    let totalHintsWithoutRule = 0;
    const puzzleStats = new Map();
    // Tracks per (visitor_id, puzzle_date, game_id, level) attempt status for drop-off analysis.
    const visitorAttempts = new Map();
    const resetEvents = [];

    for (const row of rows) {
      const daily = dailyMap.get(row.event_date);
      const dailyV = dailyVisitorSets.get(row.event_date);
      const visitorId = row.visitor_id || null;

      if (visitorId) {
        periodVisitorSets.all.add(visitorId);
        if (dailyV) dailyV.all.add(visitorId);
        if (row.event_type === 'start' || row.event_type === 'progress' || row.event_type === 'hint' || row.event_type === 'solve') {
          periodVisitorSets.starters.add(visitorId);
          if (dailyV) dailyV.starters.add(visitorId);
        }
        if (row.event_type === 'solve') {
          periodVisitorSets.solvers.add(visitorId);
          if (dailyV) dailyV.solvers.add(visitorId);
        }
      }

      if (row.event_type === 'visit') continue;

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

      if (visitorId && gameEntry) {
        const aKey = `${visitorId}|${row.puzzle_date}|${row.game_id}|${row.level}`;
        let attempt = visitorAttempts.get(aKey);
        if (!attempt) {
          attempt = {
            gameId: row.game_id,
            title: gameEntry.title,
            puzzleDate: row.puzzle_date,
            level: row.level,
            levelName: LEVEL_NAMES[row.level] ?? String(row.level),
            startedAt: row.created_at,
            lastSeenAt: row.created_at,
            solved: false,
            movesCount: 0,
            filledCount: 0,
            durationSec: 0,
            hintsUsed: 0,
            lastHintRule: null,
            resets: 0,
            lastTrigger: null,
          };
          visitorAttempts.set(aKey, attempt);
        }
        attempt.lastSeenAt = row.created_at;
        if (typeof row.moves_count === 'number' && row.moves_count >= attempt.movesCount) {
          attempt.movesCount = row.moves_count;
        }
        if (typeof row.filled_count === 'number') {
          attempt.filledCount = row.filled_count;
        }
        if (typeof row.duration_sec === 'number' && row.duration_sec >= attempt.durationSec) {
          attempt.durationSec = row.duration_sec;
        }
        if (typeof row.hints_used === 'number' && row.hints_used > attempt.hintsUsed) {
          attempt.hintsUsed = row.hints_used;
        }
        if (row.event_trigger) {
          attempt.lastTrigger = row.event_trigger;
        }
        if (row.event_type === 'hint') {
          attempt.hintsUsed += 1;
          if (row.hint_rule) attempt.lastHintRule = row.hint_rule;
        } else if (row.last_hint_rule) {
          attempt.lastHintRule = row.last_hint_rule;
        }
        if (row.event_type === 'reset') {
          attempt.resets += 1;
        }
        if (row.event_type === 'solve') {
          attempt.solved = true;
        }
      }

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
        const ruleName = row.hint_rule || '(ohne Regelname)';
        if (row.hint_rule) totalHintsWithRule += 1;
        else totalHintsWithoutRule += 1;
        const rKey = `${row.game_id}|${ruleName}`;
        const prev = hintRuleCounts.get(rKey) ?? {
          gameId: row.game_id,
          title: gameEntry?.title ?? row.game_id,
          rule: ruleName,
          count: 0,
          byLevel: [0, 0, 0],
        };
        prev.count += 1;
        if (row.level >= 0 && row.level <= 2) prev.byLevel[row.level] += 1;
        hintRuleCounts.set(rKey, prev);
      } else if (row.event_type === 'reset') {
        if (row.event_date === today) todaySummary.resets += 1;
        if (gameEntry) gameEntry.resets += 1;
        resetEvents.push({
          createdAt: row.created_at,
          gameId: row.game_id,
          title: gameEntry?.title ?? row.game_id,
          puzzleDate: row.puzzle_date,
          level: row.level,
          levelName: LEVEL_NAMES[row.level] ?? String(row.level),
          movesCount: row.moves_count ?? 0,
          filledCount: row.filled_count ?? 0,
          durationSec: row.duration_sec ?? 0,
          hintsUsed: row.hints_used ?? 0,
          lastHintRule: row.last_hint_rule ?? null,
        });
      }
    }

    for (const [date, daily] of dailyMap.entries()) {
      const sets = dailyVisitorSets.get(date);
      daily.uniqueVisitors = sets.all.size;
      daily.activeStarters = sets.starters.size;
    }

    todaySummary.solveRate = todaySummary.starts > 0
      ? Math.min(100, Math.round((todaySummary.solves / todaySummary.starts) * 100))
      : null;

    const todayV = dailyVisitorSets.get(today) ?? { all: new Set(), starters: new Set(), solvers: new Set() };
    const visitors = {
      today: {
        uniqueVisitors: todayV.all.size,
        startedAtLeastOne: todayV.starters.size,
        activationRate: todayV.all.size > 0 ? Math.round((todayV.starters.size / todayV.all.size) * 100) : null,
        solvedAtLeastOne: todayV.solvers.size,
        solveActivationRate: todayV.all.size > 0 ? Math.round((todayV.solvers.size / todayV.all.size) * 100) : null,
      },
      period: {
        uniqueVisitors: periodVisitorSets.all.size,
        startedAtLeastOne: periodVisitorSets.starters.size,
        activationRate: periodVisitorSets.all.size > 0
          ? Math.round((periodVisitorSets.starters.size / periodVisitorSets.all.size) * 100)
          : null,
        solvedAtLeastOne: periodVisitorSets.solvers.size,
        solveActivationRate: periodVisitorSets.all.size > 0
          ? Math.round((periodVisitorSets.solvers.size / periodVisitorSets.all.size) * 100)
          : null,
      },
    };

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
      durationStats: computeDurationStats(entry.durations),
      noHintRate: entry.solves > 0 ? Math.round((entry.noHintSolves / entry.solves) * 100) : null,
      levels: entry.levels.map((lvl) => ({
        level: lvl.level,
        name: lvl.name,
        starts: lvl.starts,
        solves: lvl.solves,
        hints: lvl.hints,
        solveRate: lvl.starts > 0 ? Math.min(100, Math.round((lvl.solves / lvl.starts) * 100)) : null,
        medianSeconds: computeMedian(lvl.durations),
        durationStats: computeDurationStats(lvl.durations),
        noHintRate: lvl.solves > 0 ? Math.round((lvl.noHintSolves / lvl.solves) * 100) : null,
      })),
    }));

    const totalHintsCount = totalHintsWithRule + totalHintsWithoutRule;
    const allHintRules = [...hintRuleCounts.values()]
      .map((item) => ({
        ...item,
        sharePct: totalHintsCount > 0 ? Math.round((item.count / totalHintsCount) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title) || a.rule.localeCompare(b.rule));

    const topHintRules = allHintRules
      .filter((item) => item.rule !== '(ohne Regelname)')
      .map(({ gameId, title, rule, count }) => ({ gameId, title, rule, count }))
      .slice(0, 12);

    const puzzleDurations = [...puzzleStats.values()]
      .filter((p) => p.durations.length > 0)
      .map((p) => ({
        puzzleDate: p.puzzleDate,
        gameId: p.gameId,
        title: perGameMap.get(p.gameId)?.title ?? p.gameId,
        level: p.level,
        levelName: LEVEL_NAMES[p.level] ?? String(p.level),
        starts: p.starts,
        solves: p.solves,
        hints: p.hints,
        durationStats: computeDurationStats(p.durations),
      }))
      .sort((a, b) => b.durationStats.count - a.durationStats.count || b.puzzleDate.localeCompare(a.puzzleDate))
      .slice(0, 60);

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

    // Drop-off / in-progress analysis
    const abandonedAttempts = [...visitorAttempts.values()].filter((a) => !a.solved);
    const bucketLabels = ['0', '1-3', '4-10', '11-20', '21-40', '41+'];
    const bucketMap = new Map(bucketLabels.map((label) => [label, 0]));
    for (const attempt of abandonedAttempts) {
      const label = bucketForMoves(attempt.movesCount);
      bucketMap.set(label, (bucketMap.get(label) ?? 0) + 1);
    }
    const moveBuckets = bucketLabels.map((label) => ({
      label: label === '0' ? '0 Züge' : `${label} Züge`,
      key: label,
      count: bucketMap.get(label) ?? 0,
    }));

    const dropoffGameMap = new Map();
    for (const attempt of abandonedAttempts) {
      if (!dropoffGameMap.has(attempt.gameId)) {
        dropoffGameMap.set(attempt.gameId, {
          gameId: attempt.gameId,
          title: attempt.title,
          abandonedCount: 0,
          resetCount: 0,
          zeroMoveCount: 0,
          movesList: [],
          durationsList: [],
          hintsSum: 0,
          lastHintCounts: new Map(),
        });
      }
      const dg = dropoffGameMap.get(attempt.gameId);
      dg.abandonedCount += 1;
      dg.resetCount += attempt.resets;
      if (attempt.movesCount === 0) dg.zeroMoveCount += 1;
      dg.movesList.push(attempt.movesCount);
      dg.durationsList.push(attempt.durationSec);
      dg.hintsSum += attempt.hintsUsed;
      if (attempt.lastHintRule) {
        dg.lastHintCounts.set(attempt.lastHintRule, (dg.lastHintCounts.get(attempt.lastHintRule) ?? 0) + 1);
      }
    }

    const dropoffPerGame = [...dropoffGameMap.values()].map((dg) => {
      const topLastHint = [...dg.lastHintCounts.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
      const movesSum = dg.movesList.reduce((acc, v) => acc + v, 0);
      return {
        gameId: dg.gameId,
        title: dg.title,
        abandonedCount: dg.abandonedCount,
        resetCount: dg.resetCount,
        zeroMoveRate: dg.abandonedCount > 0 ? Math.round((dg.zeroMoveCount / dg.abandonedCount) * 100) : 0,
        medianMoves: computeMedian(dg.movesList),
        avgMoves: dg.abandonedCount > 0 ? Math.round((movesSum / dg.abandonedCount) * 10) / 10 : 0,
        medianDurationSec: computeMedian(dg.durationsList),
        avgHintsUsed: dg.abandonedCount > 0 ? Math.round((dg.hintsSum / dg.abandonedCount) * 10) / 10 : 0,
        topLastHintRule: topLastHint ? { rule: topLastHint[0], count: topLastHint[1] } : null,
      };
    }).sort((a, b) => b.abandonedCount - a.abandonedCount);

    const commonPatterns = [];
    for (const dg of dropoffPerGame) {
      if (dg.abandonedCount >= 2 && dg.zeroMoveRate >= 50) {
        commonPatterns.push({
          type: 'zero_moves',
          severity: 'warn',
          gameId: dg.gameId,
          title: dg.title,
          text: `${dg.zeroMoveRate} % der Abbrüche (${dg.abandonedCount}) erfolgen ohne einen einzigen Zug.`,
        });
      }
      if (dg.topLastHintRule && dg.topLastHintRule.count >= 2) {
        commonPatterns.push({
          type: 'stuck_after_hint',
          severity: 'danger',
          gameId: dg.gameId,
          title: dg.title,
          text: `${dg.topLastHintRule.count}× abgebrochen direkt nach Tipp „${dg.topLastHintRule.rule}“.`,
        });
      }
      if (dg.resetCount >= 2) {
        commonPatterns.push({
          type: 'frequent_resets',
          severity: 'info',
          gameId: dg.gameId,
          title: dg.title,
          text: `${dg.resetCount} Resets bei nicht gelösten Versuchen (Ø ${dg.avgMoves} Züge).`,
        });
      }
    }

    const recentAbandoned = [
      ...abandonedAttempts.map((a) => ({
        status: a.lastTrigger === 'reset' ? 'zurückgesetzt' : (a.movesCount > 0 || a.filledCount > 0 ? 'in Bearbeitung' : 'nur geöffnet'),
        lastSeenAt: a.lastSeenAt,
        puzzleDate: a.puzzleDate,
        gameId: a.gameId,
        title: a.title,
        level: a.level,
        levelName: a.levelName,
        movesCount: a.movesCount,
        filledCount: a.filledCount,
        durationSec: a.durationSec,
        hintsUsed: a.hintsUsed,
        lastHintRule: a.lastHintRule,
        resets: a.resets,
      })),
    ]
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, 20);

    const dropoffAnalysis = {
      totalStartedAttempts: visitorAttempts.size,
      totalAbandoned: abandonedAttempts.length,
      totalResets: resetEvents.length,
      moveBuckets,
      perGame: dropoffPerGame,
      commonPatterns: commonPatterns.slice(0, 10),
      recentAbandoned,
    };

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
      visitors,
      dailySeries: [...dailyMap.values()],
      perGame,
      puzzleDurations,
      topHintRules,
      allHintRules,
      lowestSolveRatePuzzles,
      dropoffAnalysis,
    };
  }

  function getPuzzleTelemetryForDate(puzzleDate) {
    const rows = db.prepare(`
      SELECT game_id, level, event_type, duration_sec, hints_used
      FROM telemetry_events
      WHERE puzzle_date = ? AND event_type != 'visit'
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
        durationStats: computeDurationStats(entry.durations),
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
