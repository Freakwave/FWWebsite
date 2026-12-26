import { describe, expect, it } from 'vitest';
import { computeStats, formatDuration } from '../../src/shell/stats.js';
import { buildShareText } from '../../src/shell/share.js';
import { buildMonthGrid, monthKey, renderArchiveCalendarHtml, shiftMonth } from '../../src/shell/archive-calendar.js';

describe('stats computation', () => {
  const games = [
    { id: 'river', title: 'Flussschleife' },
    { id: 'tents', title: 'Zeltplatz' },
  ];
  const levels = [{ name: 'Leicht' }, { name: 'Mittel' }, { name: 'Knifflig' }];

  it('computes totals, streaks, best/average times, no-hint counts, and heatmap', () => {
    const store = {
      'river:2026-12-24:0': { solved: true, seconds: 90, hintsUsed: 0 },
      'river:2026-12-25:0': { solved: true, seconds: 60, hintsUsed: 1 },
      'river:2026-12-25:1': { solved: true, seconds: 120, hintsUsed: 0 },
      'river:2026-12-25:2': { solved: true, seconds: 180, hintsUsed: 0 },
      'tents:2026-12-26:0': { solved: true, seconds: 75, hintsUsed: 0 },
    };
    const loadFor = (g, d, i) => store[`${g}:${d}:${i}`] ?? { solved: false, seconds: 0, hintsUsed: 0 };

    const stats = computeStats(games, levels, loadFor, '2026-12-26', '2026-12-20', 14);
    expect(stats.totalSolved).toBe(5);
    expect(stats.totalNoHint).toBe(4);
    expect(stats.activeDays).toBe(3);
    expect(stats.perfectGameDays).toBe(1);
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);

    const river = stats.perGame.find(g => g.id === 'river');
    expect(river.solved).toBe(4);
    expect(river.noHintSolved).toBe(3);
    expect(river.bestByLevel).toEqual([60, 120, 180]);
    expect(river.avgSeconds).toBe(113);

    expect(stats.heatmap).toHaveLength(14);
    expect(stats.heatmap.at(-1)).toMatchObject({ date: '2026-12-26', count: 1, intensity: 1 });
    expect(stats.heatmap.at(-2)).toMatchObject({ date: '2026-12-25', count: 3, intensity: 2 });
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(125)).toBe('02:05');
    expect(formatDuration(null)).toBe('–');
  });
});

describe('spoiler-free share text', () => {
  it('formats a compact German share card without leaking board details', () => {
    const text = buildShareText({
      gameId: 'tents',
      gameTitle: 'Zeltplatz',
      date: '2026-12-26',
      levelName: 'Leicht',
      seconds: 102,
      hintsUsed: 0,
      streakDays: 4,
      levelSolvedFlags: [true, false, false],
    });
    expect(text).toContain('Giemsa');
    expect(text).toContain('⛺ Zeltplatz · Leicht');
    expect(text).toContain('⏱️ 01:42');
    expect(text).toContain('✨ ohne Tipps');
    expect(text).toContain('🔥 4 Tage');
    expect(text).toContain('🟢⚪⚪ (1/3 Stufen)');
  });

  it('shows hint count when hints were used', () => {
    const text = buildShareText({
      gameId: 'akari',
      gameTitle: 'Laternenhof',
      date: '2026-12-26',
      levelName: 'Mittel',
      seconds: 210,
      hintsUsed: 2,
      streakDays: 1,
      levelSolvedFlags: [true, true, false],
    });
    expect(text).toContain('💡 2 Tipps');
    expect(text).toContain('🔥 1 Tag');
    expect(text).toContain('🟢🟢⚪ (2/3 Stufen)');
  });
});

describe('archive calendar', () => {
  it('builds Monday-aligned month grids and shifts months cleanly', () => {
    expect(monthKey('2026-12-26')).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');

    const grid = buildMonthGrid('2026-12');
    expect(grid.cells.length % 7).toBe(0);
    // 2026-12-01 is Tuesday -> 1 leading padding cell (Monday)
    expect(grid.cells[0]).toBeNull();
    expect(grid.cells[1]).toEqual({ dayNum: 1, date: '2026-12-01' });
  });

  it('renders status classes and navigation bounds in calendar HTML', () => {
    const html = renderArchiveCalendarHtml({
      ym: '2026-12',
      today: '2026-12-26',
      minMonth: '2026-12',
      maxMonth: '2026-12',
      availableSet: new Set(['2026-12-25', '2026-12-26']),
      progressFn: date => (date === '2026-12-26'
        ? { link: '#zelt/2026-12-26', complete: true, completed: 3, started: false, status: '3 von 3 gelöst' }
        : { link: '#zelt/2026-12-25', complete: false, completed: 1, started: false, status: '1 von 3 gelöst' }),
      levelCount: 3,
    });
    expect(html).toContain('data-date="2026-12-26"');
    expect(html).toContain('is-complete is-today');
    expect(html).toContain('1/3');
  });
});
