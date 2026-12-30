import { expect, it } from 'vitest';
import dailyPuzzles from '../../src/shared/daily-puzzles.json' with { type: 'json' };
import { dayKey, edge, puzzle, suggestEdge } from '../../src/games/river/puzzle.js';
import { deduceRiver as deduce, resolved, riverModel as model } from '../../src/games/river/deductions.js';

const archiveDates = Object.keys(dailyPuzzles).sort();

it('uses local calendar days across year boundaries', () => {
  expect(dayKey(1, new Date(2027, 0, 1, 0, 5))).toBe('2026-12-31');
});

it('returns null for dates without a generated river puzzle', () => {
  expect(puzzle('2020-01-01', 0)).toBeNull();
});

it('can explain every step from the visible board without consulting the solution', () => {
  for (const level of [0, 1, 2]) {
    const { solution, ...board } = puzzle(archiveDates[0], level);
    const paths = [];
    const marks = [];
    for (let i = 0; i < board.edges.length + solution.size && paths.length < solution.size; i++) {
      const { cell, next, message, steps, rule, include } = suggestEdge(board, { paths, marks });
      expect(steps?.length).toBeGreaterThan(0);
      expect(message).not.toContain('Widerspruch');
      expect(['Lokale Knotendeduktion', 'Zyklusvermeidung', 'Engpassregel',
        'Grenzkreuzungs- und Paritätsregel', 'Schachbrett-Parität']).toContain(rule);
      const id = edge(cell, next);
      if (include === false) {
        expect(solution.has(id)).toBe(false);
        expect(marks).not.toContain(id);
        marks.push(id);
      } else {
        expect(solution.has(id)).toBe(true);
        expect(paths).not.toContain(id);
        paths.push(id);
      }
    }
    expect(new Set(paths)).toEqual(solution);
  }
});

it('prefers direct connections and non-trivial deductions over degree-2 exclusion marks', () => {
  const { solution, ...board } = puzzle(archiveDates[0], 2);
  const paths = [];
  const marks = [];
  for (let i = 0; i < board.edges.length + solution.size && paths.length < solution.size; i++) {
    const { cell, next, rule, include } = suggestEdge(board, { paths, marks });
    const id = edge(cell, next);
    if (include === false) {
      if (rule === 'Lokale Knotendeduktion') {
        const degA = board.links[cell].filter(link => paths.includes(link)).length;
        const degB = board.links[next].filter(link => paths.includes(link)).length;
        expect(Math.max(degA, degB)).toBeLessThan(2);
      }
      marks.push(id);
    } else {
      paths.push(id);
    }
  }
  expect(new Set(paths)).toEqual(solution);
});

it('limits immediately visible river edges and requires stronger inferences beyond easy', () => {
  for (const [level, min, max] of [[0, .5, .7], [1, .3, .53], [2, .15, .58]]) {
    for (const date of archiveDates) {
      const grid = puzzle(date, level);
      const open = grid.links.map(group => group.filter(id => !grid.walls.has(id)));
      const direct = new Set(open.filter(group => group.length === 2).flat());
      const ratio = direct.size / grid.solution.size;
      expect(ratio).toBeGreaterThanOrEqual(min);
      expect(ratio).toBeLessThanOrEqual(max);
      const board = model(grid, { paths: [], marks: [] });
      const { contradiction, rules } = deduce(board);
      expect(contradiction).toBeUndefined();
      expect(Object.values(rules).reduce((sum, count) => sum + count, 0)).toBeGreaterThan(0);
      expect(board.masks.every(mask => resolved(mask) !== undefined)).toBe(true);
    }
  }
});

it('generates repeatable, distinct boards with one traversable cycle through every free cell', () => {
  const boards = new Set();
  for (let offset = 0; offset < archiveDates.length; offset++) {
    const date = archiveDates[offset];
    const { w, h, cells, links, walls, islands, solution } = puzzle(date, offset % 3);
    if (offset < 3) expect(puzzle(date, offset % 3).solution).toEqual(solution);
    boards.add(JSON.stringify([[...walls].sort(), [...islands].sort()]));
    const active = cells.filter(i => !islands.has(i));
    const seen = new Set();
    const directions = [];
    let cell = active[0];
    let previous;
    while (!seen.has(cell)) {
      seen.add(cell);
      const exits = links[cell].filter(id => solution.has(id) && !walls.has(id));
      expect(exits).toHaveLength(2);
      previous = exits.find(id => id !== previous);
      const next = previous.split(':').map(Number).find(i => i !== cell);
      directions.push(next - cell === 1 ? 'R' : next - cell === -1 ? 'L' : next > cell ? 'D' : 'U');
      cell = next;
    }
    expect(cell).toBe(active[0]);
    expect(seen.size).toBe(active.length);
    const turns = directions.filter((direction, i) => direction !== directions[(i + 1) % directions.length]).length;
    expect(turns).toBeGreaterThanOrEqual(Math.ceil(active.length / 2));
    const runs = [];
    let direction = directions[0], length = 0;
    for (const next of directions) {
      if (next === direction) length++;
      else {
        runs.push(length);
        direction = next;
        length = 1;
      }
    }
    runs.push(length);
    if (directions[0] === directions.at(-1)) runs[0] += runs.pop();
    expect(Math.max(...runs)).toBeLessThanOrEqual(Math.ceil(Math.max(w, h) * .65));
  }
  expect(boards.size).toBe(archiveDates.length);
});
