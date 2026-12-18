import { expect, it } from 'vitest';
import { trackPuzzle, trackHint } from '../../src/js/tracks.js';
import { dayKey } from '../../src/js/river.js';

it('creates a single continuous track with two fixed exits and matching clues', () => {
  const routes = new Set();
  for (let offset = 0; offset <= 30; offset++) {
    const date = dayKey(offset, new Date(2026, 11, 18));
    const { n, solution, given, lines } = trackPuzzle(date);
    expect(trackPuzzle(date).given).toEqual(given);
    routes.add(solution.join(','));
    const exits = [];
    const neighbors = solution.map((piece, i) => {
      const adjacent = { N: i - n, E: i % n === n - 1 ? -1 : i + 1, S: i + n, W: i % n ? i - 1 : -1 };
      return [...piece].map(d => adjacent[d]).filter(j => {
        if (j >= 0 && j < n * n) return true;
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
});

it('solves each size using only non-mutating deductions from visible tiles and numbers', () => {
  for (const date of ['2026-12-16', '2026-12-17', '2026-12-18']) {
    const { n, lines, given, solution } = trackPuzzle(date);
    const tiles = given.slice();
    for (let step = 0; step < 2 * n * n; step++) {
      const hint = trackHint({ n, lines }, Object.freeze(tiles.slice()));
      if (!hint) break;
      tiles[hint.cell] = hint.piece;
    }
    expect(tiles.map(piece => piece === '×' ? '' : piece)).toEqual(solution);
  }
});
