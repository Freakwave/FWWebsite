import { expect, it } from 'vitest';
import { dayKey, edge, puzzle, suggestEdge } from '../../src/js/river.js';

it('uses local calendar days across year boundaries', () => {
  expect(dayKey(1, new Date(2027, 0, 1, 0, 5))).toBe('2026-12-31');
});

it('can explain every step from the visible board without consulting the solution', () => {
  for (const level of [0, 1, 2]) {
    const { solution, ...board } = puzzle('2026-12-18', level);
    const paths = [];
    for (let i = 0; i < solution.size; i++) {
      const { cell, next } = suggestEdge(board, { paths, marks: [] });
      const id = edge(cell, next);
      expect(solution.has(id)).toBe(true);
      expect(paths).not.toContain(id);
      paths.push(id);
    }
  }
});

it('generates repeatable, distinct boards with one traversable cycle through every free cell', () => {
  const boards = new Set();
  for (let offset = 0; offset < 62; offset++) {
    const date = dayKey(offset, new Date(2027, 0, 15));
    const { cells, links, walls, islands, solution } = puzzle(date, offset % 3);
    expect(puzzle(date, offset % 3).solution).toEqual(solution);
    boards.add(JSON.stringify([[...walls].sort(), [...islands].sort()]));
    const active = cells.filter(i => !islands.has(i));
    const seen = new Set();
    let cell = active[0];
    let previous;
    while (!seen.has(cell)) {
      seen.add(cell);
      const exits = links[cell].filter(id => solution.has(id) && !walls.has(id));
      expect(exits).toHaveLength(2);
      previous = exits.find(id => id !== previous);
      cell = previous.split(':').map(Number).find(i => i !== cell);
    }
    expect(cell).toBe(active[0]);
    expect(seen.size).toBe(active.length);
  }
  expect(boards.size).toBe(62);
});
