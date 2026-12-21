import { expect, it } from 'vitest';
import { trackCandidate, trackPuzzle, trackHint } from '../../src/js/tracks.js';
import { dayKey } from '../../src/js/river.js';
import { deduce, model, resolved } from '../../src/js/deductions.js';

it('does not mistake an incomplete depth-first bridge traversal for a real bottleneck', () => {
  const grid = trackCandidate(1013904226, 1);
  const result = deduce(model(grid, grid.given));
  expect(result.contradiction).toBeUndefined();
  expect(result.moves.some(step => step.edge?.a === 0 && step.edge?.b === 1 &&
    step.edge.include)).toBe(false);
});

it('creates a single continuous track with two fixed exits and matching clues', () => {
  const routes = new Set();
  for (let offset = 0; offset <= 30; offset++) {
    const date = dayKey(offset, new Date(2026, 11, 18));
    const level = offset % 3;
    const { w, h, solution, given, lines } = trackPuzzle(date, level);
    expect(trackPuzzle(date, level).given).toEqual(given);
    expect(lines.map(line => line.cells.length)).toEqual([...Array(w).fill(h), ...Array(h).fill(w)]);
    expect(solution.filter(Boolean).length / (w * h)).toBeGreaterThanOrEqual(.6);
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
  expect(routes.size).toBe(31);
}, 15_000);

it('solves each size using only non-mutating deductions from visible tiles and numbers', () => {
  for (const level of [0, 1, 2]) {
    const { w, h, lines, given, solution } = trackPuzzle('2026-12-18', level);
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

it('meets the deductive clue budgets and solves without the answer', () => {
  for (const [level, min, max] of [[0, .2, .26], [1, .1, .34], [2, .05, .46]]) {
    for (let offset = 0; offset <= 30; offset += 3) {
      const { solution, ...grid } = trackPuzzle(dayKey(offset, new Date(2026, 11, 18)), level);
      const ratio = grid.given.filter(Boolean).length / solution.filter(Boolean).length;
      expect(ratio).toBeGreaterThanOrEqual(min);
      expect(ratio).toBeLessThanOrEqual(max);
      const board = model(grid, grid.given);
      const { contradiction, rules } = deduce(board);
      expect(contradiction).toBeUndefined();
      expect(Object.values(rules).reduce((sum, count) => sum + count, 0)).toBeGreaterThan(0);
      expect(Array.from(board.masks, resolved)).toEqual(solution);
    }
  }
}, 15_000);
