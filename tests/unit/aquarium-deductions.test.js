import { describe, expect, it } from 'vitest';
import { aquariumModel, deduceAquarium } from '../../src/games/aquarium/deductions.js';

function makeGrid(w, h, tanks, rowTargets, colTargets) {
  const tankCells = [];
  for (let i = 0; i < tanks.length; i++) {
    const t = tanks[i];
    while (tankCells.length <= t) tankCells.push([]);
    tankCells[t].push(i);
  }
  return { w, h, tanks, tankCells, rowTargets, colTargets };
}

describe('aquarium-deductions', () => {
  it('applies gravity downward and across the same row for water, and upward for empty', () => {
    // 2x2 single tank (tank 0). Water at (0,0) forces (1,0), (0,1), (1,1) to water.
    const grid = makeGrid(2, 2, [0, 0, 0, 0], [2, 2], [2, 2]);
    const boardWater = aquariumModel(grid, { 0: 'W' });
    const resWater = deduceAquarium(boardWater);
    expect(resWater.contradiction).toBeUndefined();
    expect(resWater.stuck).toBe(false);
    expect(Array.from(boardWater.cells)).toEqual([1, 1, 1, 1]);
    expect(resWater.rules.gravity).toBe(3);

    // Negative / upward empty propagation: Empty at bottom-left (0,1) forces all of tank 0 to empty.
    const gridEmpty = makeGrid(2, 2, [0, 0, 0, 0], [0, 0], [0, 0]);
    const boardEmpty = aquariumModel(gridEmpty, { 2: 'X' });
    const resEmpty = deduceAquarium(boardEmpty);
    expect(resEmpty.contradiction).toBeUndefined();
    expect(resEmpty.stuck).toBe(false);
    expect(Array.from(boardEmpty.cells)).toEqual([-1, -1, -1, -1]);
    expect(resEmpty.rules.gravity).toBe(3);
  });

  it('applies lineComplete when a row or column is already satisfied or exactly fillable', () => {
    // 2x2 with 4 separate tanks: row 0 needs 2 (all water), row 1 needs 0 (all empty).
    const grid = makeGrid(2, 2, [0, 1, 2, 3], [2, 0], [1, 1]);
    const board = aquariumModel(grid);
    const res = deduceAquarium(board);
    expect(res.contradiction).toBeUndefined();
    expect(res.stuck).toBe(false);
    expect(Array.from(board.cells)).toEqual([1, 1, -1, -1]);
    expect(res.rules.lineComplete).toBe(4);
  });

  it('applies rowTankSlice when a multi-cell tank slice cannot fit or cannot be skipped in a row', () => {
    // 3x2 grid:
    // Row 0: [tank 0, tank 0, tank 1], target = 1 -> tank 0 slice has size 2 > 1, so tank 0 in row 0 must be empty!
    // Row 1: [tank 0, tank 0, tank 2], target = 2 -> tank 0 slice has size 2, remaining empty = 1 < 2, so tank 0 in row 1 must be water!
    const grid = makeGrid(3, 2, [0, 0, 1, 0, 0, 2], [1, 2], [1, 1, 1]);
    const board = aquariumModel(grid);
    const res = deduceAquarium(board, { stopAfterFirst: true });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].rule).toBe('rowTankSlice');
    expect(res.moves[0].value).toBe(-1);

    const fullBoard = aquariumModel(grid);
    const fullRes = deduceAquarium(fullBoard);
    expect(fullRes.contradiction).toBeUndefined();
    expect(fullRes.stuck).toBe(false);
    expect(Array.from(fullBoard.cells)).toEqual([-1, -1, 1, 1, 1, -1]);
  });

  it('applies columnTankGravity when filling a cell would overflow its column via gravity', () => {
    // 2x3 grid:
    // Col 0: [tank 0, tank 0, tank 1], colTarget = 1 -> cell (0,0) would force 2 water cells in col 0 > 1 -> empty!
    // Col 1: [tank 2, tank 3, tank 4], colTarget = 2
    // Row targets: [1, 1, 1] -> no lineComplete or rowTankSlice fires first.
    const grid = makeGrid(2, 3, [0, 2, 0, 3, 1, 4], [1, 1, 1], [1, 2]);
    const board = aquariumModel(grid);
    const res = deduceAquarium(board, { stopAfterFirst: true });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].rule).toBe('columnTankGravity');
    expect(res.moves[0].cell).toBe(0);
    expect(res.moves[0].value).toBe(-1);
  });

  it('applies rowSubsetSum when only one combination of tank slices sums to the row target', () => {
    // 5x1 grid: tank slices of widths [2, 2, 1], row target = 3.
    // Neither size-2 slice nor size-1 slice exceeds remWater(3) or remEmpty(2), so rowTankSlice cannot fire.
    // Every subset summing to 3 MUST include the size-1 slice (cell 4)!
    const grid = makeGrid(5, 1, [0, 0, 1, 1, 2], [3], [1, 1, 1, 1, 1]);
    // Adjust colTargets so lineComplete doesn't fire on columns: use 2 rows where row 1 is neutral.
    const grid2 = makeGrid(
      5,
      2,
      [0, 0, 1, 1, 2, 3, 4, 5, 6, 7],
      [3, 2],
      [1, 1, 1, 1, 1]
    );
    const board = aquariumModel(grid2);
    const res = deduceAquarium(board, { stopAfterFirst: true });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].rule).toBe('rowSubsetSum');
    expect(res.moves[0].cell).toBe(4);
    expect(res.moves[0].value).toBe(1);
    expect(grid.w).toBe(5);
  });

  it('detects gravity and line-count contradictions cleanly without guessing', () => {
    // Water above empty in the same tank -> contradiction.
    const grid = makeGrid(2, 2, [0, 0, 0, 0], [2, 2], [2, 2]);
    const board = aquariumModel(grid, { 0: 'W', 2: 'X' });
    const res = deduceAquarium(board);
    expect(res.contradiction).toBeTruthy();

    // Ambiguous 2x2 checkerboard with 4 tanks -> stuck without guessing.
    const ambig = makeGrid(2, 2, [0, 1, 2, 3], [1, 1], [1, 1]);
    const ambigBoard = aquariumModel(ambig);
    const ambigRes = deduceAquarium(ambigBoard);
    expect(ambigRes.contradiction).toBeUndefined();
    expect(ambigRes.stuck).toBe(true);
    expect(ambigRes.moves).toHaveLength(0);
  });
});
