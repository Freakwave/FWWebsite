import { expect, it } from 'vitest';
import dailyPuzzles from '../../src/shared/daily-puzzles.json' with { type: 'json' };
import { trackCandidate, trackPuzzle, trackHint } from '../../src/games/tracks/puzzle.js';
import { deduceTracks as deduce, resolved, trackModel as model } from '../../src/games/tracks/deductions.js';

const archiveDates = Object.keys(dailyPuzzles).sort();

it('returns null for dates without a generated track puzzle', () => {
  expect(trackPuzzle('2020-01-01', 0)).toBeNull();
});

it('does not mistake an incomplete depth-first bridge traversal for a real bottleneck', () => {
  const grid = trackCandidate(2654435761, 1);
  const result = deduce(model(grid, grid.given));
  expect(result.contradiction).toBeUndefined();
  expect(result.moves.some(step => step.name === 'Engpassregel' && step.edge?.a === 0 &&
    step.edge?.b === 1 && step.edge.include)).toBe(false);
});

it('creates a single continuous track with two fixed exits and matching clues', () => {
  const routes = new Set();
  for (let offset = 0; offset < archiveDates.length; offset++) {
    const date = archiveDates[offset];
    const level = offset % 3;
    const { w, h, solution, given, lines } = trackPuzzle(date, level);
    if (offset < 3) expect(trackPuzzle(date, level).given).toEqual(given);
    expect(lines.map(line => line.cells.length)).toEqual([...Array(w).fill(h), ...Array(h).fill(w)]);
    expect(solution.filter(Boolean).length / (w * h)).toBeGreaterThanOrEqual(.45);
    expect(lines.every(line => line.target > 0 && line.target < line.cells.length)).toBe(true);
    routes.add(solution.join(','));
    const exits = [];
    const neighbors = solution.map((piece, i) => {
      const adjacent = { N: i - w, E: i % w === w - 1 ? -1 : i + 1, S: i + w, W: i % w ? i - 1 : -1 };
      return [...piece].map(d => adjacent[d]).filter(j => {
        if (j >= 0 && j < w * h) return true;
        exits.push(i);
        expect(given[i]).toBe(piece);
        return false;
      });
    });
    expect(exits).toHaveLength(2);
    const visited = new Set();
    let cell = exits[0];
    while (cell !== undefined) {
      visited.add(cell);
      for (const next of neighbors[cell]) expect(neighbors[next]).toContain(cell);
      cell = neighbors[cell].find(i => !visited.has(i));
    }
    expect(visited.has(exits[1])).toBe(true);
    expect(visited.size).toBe(solution.filter(Boolean).length);
    for (const line of lines) expect(line.cells.filter(i => visited.has(i))).toHaveLength(line.target);
  }
  expect(routes.size).toBe(archiveDates.length);
});

it('solves each size using only non-mutating deductions from visible tiles and numbers', () => {
  for (const level of [0, 1, 2]) {
    const { w, h, lines, given, solution } = trackPuzzle(archiveDates[0], level);
    const tiles = given.slice();
    for (let step = 0; step < 2 * w * h; step++) {
      const hint = trackHint({ w, h, lines }, Object.freeze(tiles.slice()));
      if (!hint) break;
      expect(hint.rule).toBeTruthy();
      expect(hint.reason).not.toContain('Widerspruch');
      tiles[hint.cell] = hint.piece;
    }
    expect(tiles.map(piece => piece === '×' ? '' : piece)).toEqual(solution);
  }
});

it('meets the deductive clue budgets, meandering bounds, and solves without the answer', () => {
  for (const [level, min, max, maxRun] of [[0, .18, .26, 4], [1, .08, .22, 5], [2, .04, .25, 6]]) {
    for (const date of archiveDates.slice(0, 3)) {
      const { solution, ...grid } = trackPuzzle(date, level);
      const ratio = grid.given.filter(Boolean).length / solution.filter(Boolean).length;
      expect(ratio).toBeGreaterThanOrEqual(min);
      expect(ratio).toBeLessThanOrEqual(max);
      expect(grid.rating.shape.longest).toBeLessThanOrEqual(maxRun);
      expect(grid.rating.shape.turnRatio).toBeGreaterThanOrEqual(.45);
      const board = model(grid, grid.given);
      const { contradiction, rules } = deduce(board);
      expect(contradiction).toBeUndefined();
      expect(Object.values(rules).reduce((sum, count) => sum + count, 0)).toBeGreaterThan(0);
      expect(Array.from(board.masks, resolved)).toEqual(solution);
    }
  }
});
