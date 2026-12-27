import { describe, expect, it } from 'vitest';
import {
  deduceKuromasu,
  kuromasuHint,
  kuromasuModel,
  stepKuromasu,
} from '../../src/games/kuromasu/deductions.js';
import {
  isKuromasuSolved,
  kuromasuCandidate,
  kuromasuError,
  kuromasuFromRecipe,
} from '../../src/games/kuromasu/puzzle.js';

function makeGrid(w, h, clueEntries) {
  const n = w * h;
  const clues = new Uint8Array(n);
  for (const [x, y, val] of clueEntries) clues[y * w + x] = val;
  return { w, h, n, clues, solution: new Uint8Array(n) };
}

describe('Schäfchenblick (Kuromasu) deduction stages', () => {
  it('applies bale_no_adjacent on orthogonal neighbors of a hay bale', () => {
    const grid = makeGrid(3, 3, [[0, 0, 4]]);
    const board = kuromasuModel(grid, { 4: 'H' });
    const step = stepKuromasu(board);
    expect(step?.move?.rule).toBe('bale_no_adjacent');
    expect(step.move.value).toBe('X');
    expect([1, 3, 5, 7]).toContain(step.move.cell);
  });

  it('detects contradiction when two hay bales are orthogonally adjacent', () => {
    const grid = makeGrid(3, 3, [[0, 0, 4]]);
    const board = kuromasuModel(grid, { 4: 'H', 5: 'H' });
    const step = stepKuromasu(board);
    expect(step?.contradiction).toBe(true);
  });

  it('applies clue_exact_max when all remaining sight cells are needed', () => {
    // 3x1 board: clue 3 at (0,0) -> maxTotal === 3, so (1,0) and (2,0) must be open meadow
    const grid = makeGrid(3, 1, [[0, 0, 3]]);
    const board = kuromasuModel(grid);
    const step = stepKuromasu(board);
    expect(step?.move?.rule).toBe('clue_exact_max');
    expect(step.move.cell).toBe(1);
    expect(step.move.value).toBe('X');
  });

  it('applies clue_exact_known to cap open directions once target sight is reached', () => {
    // 4x1 board: clue 2 at (0,0), (1,0) confirmed meadow -> (2,0) must be hay bale
    const grid = makeGrid(4, 1, [[0, 0, 2]]);
    const board = kuromasuModel(grid, { 1: 'X' });
    const step = stepKuromasu(board);
    expect(step?.move?.rule).toBe('clue_exact_known');
    expect(step.move.cell).toBe(2);
    expect(step.move.value).toBe('H');
  });

  it('applies clue_forced_extension when other directions cannot supply enough cells', () => {
    // 4x2 board: clue 4 at (0,0), max down is 1 (cell (0,1)), so right must extend at least 2 cells
    const grid = makeGrid(4, 2, [[0, 0, 4]]);
    const board = kuromasuModel(grid);
    const step = stepKuromasu(board);
    expect(step?.move?.rule).toBe('clue_forced_extension');
    expect(step.move.cell).toBe(1);
    expect(step.move.value).toBe('X');
  });

  it('applies clue_overflow_block when leaving an unknown open would join confirmed meadow and exceed k', () => {
    // 4x2 board: clue 2 at (0,0), clue 2 at (2,0) -> both can look south so no forced extension,
    // and leaving (1,0) open would join (0,0) and (2,0) into 3 cells (> 2)
    const grid = makeGrid(4, 2, [[0, 0, 2], [2, 0, 2]]);
    const board = kuromasuModel(grid);
    const step = stepKuromasu(board);
    expect(step?.move?.rule).toBe('clue_overflow_block');
    expect(step.move.cell).toBe(1);
    expect(step.move.value).toBe('H');
  });

  it('applies connectivity_articulation to keep the meadow connected', () => {
    // 3x3 board with bales at (1,0) and (2,1), clues at (0,0) and (2,2);
    // (0,1) and (1,2) are already X around bales? Actually let's block (0,2) and (1,0) so (1,1) is the sole bridge!
    // Wait: (1,0) and (0,2) are not adjacent, and (2,1) is not adjacent to (1,0) or (0,2).
    // With bales at (1,0) and (0,2) and (2,1), the ONLY path from (0,0) to (2,2) goes through (1,1) and (1,2).
    const grid = makeGrid(3, 3, [[0, 0, 3], [2, 2, 3]]);
    const board = kuromasuModel(grid, { 1: 'H', 6: 'H', 5: 'H', 0: 'X', 3: 'X', 4: 'X', 7: 'X', 8: 'X' });
    // Now make (1,1) unknown again while keeping its non-adjacent neighbors set so articulation triggers cleanly:
    const g2 = makeGrid(3, 2, [[0, 0, 4], [2, 1, 4]]);
    // Row 0: [clue4, H, unk], Row 1: [unk, unk, clue4] -> wait, if (0,1) is X and (1,1) is unknown and (1,0) is H:
    // (1,1) is the sole bridge between (0,0) and (2,1)!
    const b2 = kuromasuModel(g2, { 1: 'H', 3: 'X', 2: 'X' });
    // Check that (1,1) (cell 4) is forced open by bale_no_adjacent first? Yes, because cell 1 is H!
    // To trigger connectivity_articulation directly without bale_no_adjacent, place H at (1,0) and (1,2) in 3x3?
    // Even cleaner: 4x2 grid with H at (1,0) and (2,1) — wait (1,0) and (2,1) are diagonal.
    // Let's use 4x3 grid:
    // Row 0: [clue5, X, H, X]
    // Row 1: [X, X, unk(6), X]
    // Row 2: [X, X, H, clue5] -> cell 6 is adjacent to H, so bale_no_adjacent applies.
    // Instead, 4x3 grid where bridge cell (2,1) is NOT adjacent to any H:
    // Row 0: [clue6, X, X, X] -> wait, to make (1,1) an articulation point without adjacent H:
    // Put H at (1,0) and H at (1,2)? Adjacent to (1,1).
    // Put H at (0,0) and H at (2,2)? Not separating.
    // In a grid graph, any cut vertex separating two white regions must touch at least two black/border barriers diagonally!
    // Put H at (1,0) and H at (0,2) in 3x3:
    // Row 0: [clue3(0), H(1), X(2)]
    // Row 1: [X(3), unk(4), X(5)]
    // Row 2: [H(6), X(7), clue3(8)]
    //Wait: (4) is adjacent to H(1)!
    // Put H at (0,1) and H at (2,0) in 3x2?
    // Row 0: [clue, X, H] -> (0,0) and (2,1) separated by (1,0) and (1,1).
    // What about 3x3 with H at (0,2) and H at (2,0) — neither is adjacent to (1,1)!!
    // Row 0: [clue4(0), X(1), H(2)]
    // Row 1: [X(3), unk(4), X(5)]
    // Row 2: [H(6), X(7), clue4(8)]
    // Wait: if (4) becomes H, can (0) reach (8)?
    // Neighbors of (0): (1), (3). Neighbors of (1): (0), (4)[blocked], (2)[H]. Neighbors of (3): (0), (4)[blocked], (6)[H].
    // YES!! (4) is NOT adjacent to H(2) or H(6), yet blocking (4) splits {(0),(1),(3)} from {(5),(7),(8)}!!
    const g3 = makeGrid(3, 3, [[0, 0, 5], [2, 2, 5]]);
    // Mark all neighbors of H(2) and H(6) as X so bale_no_adjacent is already satisfied:
    const b3 = kuromasuModel(g3, { 2: 'H', 6: 'H', 1: 'X', 5: 'X', 3: 'X', 7: 'X' });
    // Check clue rays for (0,0) clue 5: knownTotal = 1 + 1 (right:1) + 1 (down:3) = 3, maxTotal = 3 (blocked by H at 2 and 6) -> wait, clue 5 would be contradiction!
    // Use clue 3 for (0,0) and clue 3 for (2,2)? Then knownTotal === 3 (already satisfied, no unknowns on their rays!).
    const g4 = makeGrid(3, 3, [[0, 0, 3], [2, 2, 3]]);
    const b4 = kuromasuModel(g4, { 2: 'H', 6: 'H', 1: 'X', 5: 'X', 3: 'X', 7: 'X' });
    const step = stepKuromasu(b4);
    expect(step?.move?.rule).toBe('connectivity_articulation');
    expect(step.move.cell).toBe(4);
    expect(step.move.value).toBe('X');
  });

  it('applies clue_corner_diagonal when perpendicular neighbors cannot both be meadow', () => {
    // 3x3 board: clue 2 at (0,0); (1,0) and (0,1) are unknown -> at least one is H, so corner (1,1) must be X
    const grid = makeGrid(3, 3, [[0, 0, 2]]);
    const board = kuromasuModel(grid);
    const step = stepKuromasu(board);
    expect(step?.move?.rule).toBe('clue_corner_diagonal');
    expect(step.move.cell).toBe(4);
    expect(step.move.value).toBe('X');
  });

  it('incorporates valid player X marks safely and ignores wrong marks in kuromasuHint', () => {
    const grid = kuromasuCandidate(1009, 0);
    expect(grid).toBeTruthy();

    // First hint on empty board
    const h1 = kuromasuHint(grid, {});
    expect(h1).toBeTruthy();
    expect(['H', 'X']).toContain(h1.value);

    // Find a true hay bale cell and place a mistaken X mark on it -> hint must still succeed safely
    const wrongMarkCell = grid.solution.findIndex(v => v === 1);
    const hSafe = kuromasuHint(grid, { [wrongMarkCell]: 'X' });
    expect(hSafe).toBeTruthy();
    expect(hSafe.value === 'H' ? 1 : 0).toBe(grid.solution[hSafe.cell]);
  });
});

describe('Schäfchenblick (Kuromasu) generation & validation', () => {
  it('generates purely deductively solvable puzzles with no empty rows/cols across all levels and 4 orientations', () => {
    for (const level of [0, 1, 2]) {
      let found = null;
      let foundSeed = 0;
      for (let s = 1; s <= 50; s++) {
        const seed = s * 1009 + level * 17;
        const g = kuromasuCandidate(seed, level);
        if (g) { found = g; foundSeed = seed; break; }
      }
      expect(found, `level ${level} candidate`).toBeTruthy();

      // Check no empty rows or columns (every row & col has >= 1 hay bale and >= 1 meadow)
      for (let y = 0; y < found.h; y++) {
        let bales = 0;
        for (let x = 0; x < found.w; x++) if (found.solution[y * found.w + x] === 1) bales++;
        expect(bales).toBeGreaterThan(0);
        expect(bales).toBeLessThan(found.w);
      }
      for (let x = 0; x < found.w; x++) {
        let bales = 0;
        for (let y = 0; y < found.h; y++) if (found.solution[y * found.w + x] === 1) bales++;
        expect(bales).toBeGreaterThan(0);
        expect(bales).toBeLessThan(found.h);
      }

      // Verify all 4 mirrored orientations solve purely deductively and match solution
      for (let cycle = 0; cycle < 4; cycle++) {
        const oriented = kuromasuFromRecipe({ seed: foundSeed }, level, cycle);
        expect(oriented).toBeTruthy();
        const board = kuromasuModel(oriented);
        const res = deduceKuromasu(board);
        expect(res.contradiction).toBe(false);
        expect(res.stuck).toBe(false);
        for (let i = 0; i < oriented.n; i++) {
          expect(board.cells[i] === 1 ? 1 : 0).toBe(oriented.solution[i]);
        }
      }
    }
  });

  it('validates solved boards without requiring X marks and reports conflicts cleanly', () => {
    let grid = null;
    for (let s = 1; s <= 30; s++) {
      grid = kuromasuCandidate(s * 1009, 0);
      if (grid) break;
    }
    expect(grid).toBeTruthy();

    // Solved using only 'H' placements (no 'X' marks needed)
    const solvedCells = {};
    for (let i = 0; i < grid.n; i++) {
      if (grid.solution[i] === 1) solvedCells[i] = 'H';
    }
    expect(isKuromasuSolved(grid, solvedCells)).toBe(true);
    expect(kuromasuError(grid, solvedCells)).toBeNull();

    // Adjacent hay bales conflict
    const firstBale = grid.solution.findIndex(v => v === 1);
    const x = firstBale % grid.w;
    const adj = x + 1 < grid.w ? firstBale + 1 : firstBale - 1;
    const conflictErr = kuromasuError(grid, { [firstBale]: 'H', [adj]: 'H' });
    expect(conflictErr).toBeTruthy();
    expect(conflictErr.message).toContain('Heuballen');
  });
});
