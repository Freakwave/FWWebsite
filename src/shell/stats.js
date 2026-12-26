import { dayKey } from '../shared/calendar.js';

export function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '–';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Computes local puzzle statistics across all games and dates from `archiveStart` through `today`.
 */
export function computeStats(games, levels, loadFor, today, archiveStart, heatmapDays = 84) {
  const startMs = Date.parse(`${archiveStart ?? today}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const spanDays = Math.max(0, Math.floor((todayMs - startMs) / 86400000));

  const perGame = Object.fromEntries(games.map(g => [
    g.id,
    {
      id: g.id,
      title: g.title,
      solved: 0,
      noHintSolved: 0,
      totalSeconds: 0,
      bestByLevel: levels.map(() => null),
      solvedByLevel: levels.map(() => 0),
    },
  ]));

  const solvedPerDay = new Map();
  let totalSolved = 0;
  let totalNoHint = 0;
  let perfectGameDays = 0;

  for (let offset = 0; offset <= spanDays; offset++) {
    const date = dayKey(offset, new Date(todayMs));
    let daySolvedCount = 0;

    for (const game of games) {
      let gameDaySolved = 0;
      for (let i = 0; i < levels.length; i++) {
        const saved = loadFor(game.id, date, i);
        if (!saved?.solved) continue;
        daySolvedCount++;
        gameDaySolved++;
        totalSolved++;

        const stats = perGame[game.id];
        stats.solved++;
        stats.solvedByLevel[i]++;

        const sec = Math.max(0, Math.floor(saved.seconds ?? 0));
        stats.totalSeconds += sec;
        if (stats.bestByLevel[i] === null || sec < stats.bestByLevel[i]) {
          stats.bestByLevel[i] = sec;
        }
        if ((saved.hintsUsed ?? 0) === 0) {
          stats.noHintSolved++;
          totalNoHint++;
        }
      }
      if (gameDaySolved === levels.length) perfectGameDays++;
    }

    if (daySolvedCount > 0) solvedPerDay.set(date, daySolvedCount);
  }

  // Compute current streak (counting back from today or yesterday)
  let currentStreak = 0;
  const startOffset = solvedPerDay.has(today) ? 0 : 1;
  while (solvedPerDay.has(dayKey(startOffset + currentStreak, new Date(todayMs)))) {
    currentStreak++;
  }

  // Compute longest streak across all recorded dates
  const sortedDates = [...solvedPerDay.keys()].sort();
  let longestStreak = 0;
  let run = 0;
  let prevMs = null;
  for (const date of sortedDates) {
    const ms = Date.parse(`${date}T00:00:00Z`);
    if (prevMs !== null && ms - prevMs === 86400000) {
      run++;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevMs = ms;
  }

  // Build heatmap array for the last `heatmapDays` days ending on `today`
  const heatmap = [];
  for (let offset = heatmapDays - 1; offset >= 0; offset--) {
    const date = dayKey(offset, new Date(todayMs));
    const count = solvedPerDay.get(date) ?? 0;
    const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Mo .. 6 = So
    const intensity = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
    heatmap.push({ date, count, weekday, intensity });
  }

  return {
    totalSolved,
    totalNoHint,
    activeDays: solvedPerDay.size,
    perfectGameDays,
    currentStreak,
    longestStreak,
    perGame: games.map(g => {
      const s = perGame[g.id];
      return {
        ...s,
        avgSeconds: s.solved > 0 ? Math.round(s.totalSeconds / s.solved) : null,
      };
    }),
    heatmap,
  };
}
