import { describe, expect, it } from 'vitest';
import dailyPuzzles from '../../src/js/daily-puzzles.json' with { type: 'json' };
import {
  nextSnakeEdgeState,
  snakeEdgeBlocked,
  snakeError,
  snakeHint,
  snakePuzzle,
  snakeSolved,
} from '../../src/js/snake.js';

const sampleDate = Object.keys(dailyPuzzles).sort()[0];

describe('Schlangenring (Slitherlink) puzzles', () => {
  it('loads valid single-loop puzzles with matching clues across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = snakePuzzle(sampleDate, level);
      expect(grid).toBeTruthy();
      expect(grid.solution.size).toBeGreaterThanOrEqual(2 * (grid.w + grid.h));

      // Every vertex on the solution must have degree 0 or 2.
      const deg = new Uint8Array(grid.geom.vertexCount);
      for (const e of grid.solution) {
        const [u, v] = grid.geom.edgeVertices[e];
        deg[u]++;
        deg[v]++;
      }
      for (let v = 0; v < deg.length; v++) {
        expect(deg[v] === 0 || deg[v] === 2).toBe(true);
      }

      // Every clue matches the exact number of adjacent solution edges.
      for (let c = 0; c < grid.clues.length; c++) {
        if (grid.clues[c] === null) continue;
        const count = grid.geom.cellEdges[c].filter(e => grid.solution.has(e)).length;
        expect(count).toBe(grid.clues[c]);
      }
    }
  });

  it('solves every level step-by-step using only pure snakeHint() deductions', () => {
    for (const level of [0, 1, 2]) {
      const grid = snakePuzzle(sampleDate, level);
      const state = { paths: [], marks: [] };
      let guard = 0;
      while (!snakeSolved(grid, state) && guard < grid.geom.edgeCount + 10) {
        const hint = snakeHint(grid, state);
        expect(hint).toBeTruthy();
        if (hint.value === 1) state.paths.push(hint.edge);
        else state.marks.push(hint.edge);
        guard++;
      }
      expect(snakeSolved(grid, state)).toBe(true);
      expect(snakeError(grid, state)).toBeNull();
    }
  });

  it('detects wrong snake segments and wrong exclusion marks via snakeError()', () => {
    const grid = snakePuzzle(sampleDate, 0);
    const nonSolutionEdge = Array.from({ length: grid.geom.edgeCount }, (_, e) => e)
      .find(e => !grid.solution.has(e));
    const solutionEdge = [...grid.solution][0];

    expect(snakeError(grid, { paths: [nonSolutionEdge], marks: [] })?.edge).toBe(nonSolutionEdge);
    expect(snakeError(grid, { paths: [], marks: [solutionEdge] })?.edge).toBe(solutionEdge);
    expect(snakeError(grid, { paths: [solutionEdge], marks: [nonSolutionEdge] })).toBeNull();
  });

  it('cycles edges empty -> snake -> mark -> empty and places mark directly at degree-2 vertices', () => {
    const grid = snakePuzzle(sampleDate, 0);
    // Pick an interior vertex (1, 1) which has 4 incident edges.
    const interiorVertex = grid.geom.vertex(1, 1);
    const [e0, e1, e2] = grid.geom.vertexEdges[interiorVertex];

    // Normal cycle on e0: empty -> path -> mark -> empty.
    expect(nextSnakeEdgeState(grid, { paths: [], marks: [] }, e0)).toBe('path');
    expect(nextSnakeEdgeState(grid, { paths: [e0], marks: [] }, e0)).toBe('mark');
    expect(nextSnakeEdgeState(grid, { paths: [], marks: [e0] }, e0)).toBe('empty');

    // Once two snake edges meet at interiorVertex, e2 is blocked and jumps directly to mark.
    expect(snakeEdgeBlocked(grid, [e0, e1], e2)).toBe(true);
    expect(nextSnakeEdgeState(grid, { paths: [e0, e1], marks: [] }, e2)).toBe('mark');
    // Tapping that mark clears it back to empty.
    expect(nextSnakeEdgeState(grid, { paths: [e0, e1], marks: [e2] }, e2)).toBe('empty');
    // Dragging 'path' skips blocked edges instead of creating a 3-way branch.
    expect(nextSnakeEdgeState(grid, { paths: [e0, e1], marks: [] }, e2, { forcedTarget: 'path' })).toBeNull();
  });
});
