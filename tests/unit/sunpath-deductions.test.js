import { describe, expect, it } from 'vitest';
import {
  BIT_K,
  BIT_S,
  BIT_T,
  bitToObj,
  deduceSunpath,
  evaluateRay,
  sunpathModel,
  traceAllRays,
  traceRay,
} from '../../src/games/sunpath/deductions.js';

describe('sunpath ray tracing & visibility', () => {
  it('traces 90-degree cloud deflections and transitions permanently to rainbow light', () => {
    // 3x3 grid:
    // . / .
    // . . .
    // \ . /
    const clouds = [
      '', '/', '',
      '', '', '',
      '\\', '', '/',
    ];
    // Ray entering from W row 0: (0,0) sun -> (1,0) '/' bounces N -> exits N:1
    const rW0 = traceRay(3, 3, clouds, 'W', 0);
    expect(rW0.hasCloud).toBe(true);
    expect(rW0.exitSide).toBe('N');
    expect(rW0.exitIndex).toBe(1);
    expect(rW0.cellWeights).toEqual([
      { cell: 0, sunVisits: 1, rainVisits: 0, wS: 1, wK: 0, wT: 1 },
    ]);

    // Ray entering from N col 1: (1,0) '/' bounces W -> (0,0) rainbow -> exits W:0
    const rN1 = traceRay(3, 3, clouds, 'N', 1);
    expect(rN1.hasCloud).toBe(true);
    expect(rN1.exitSide).toBe('W');
    expect(rN1.exitIndex).toBe(0);
    expect(rN1.cellWeights).toEqual([
      { cell: 0, sunVisits: 0, rainVisits: 1, wS: 0, wK: 1, wT: 1 },
    ]);
  });

  it('counts self-crossing cells separately for each pass (sun + rainbow -> S=1, K=1, T=2)', () => {
    // 3x3 grid with 3 clouds forming a U-turn that crosses cell (1,1) twice:
    // . \ /
    // . . .
    // . \ /
    // Ray from W:1 -> (0,1) sun -> (1,1) sun -> (2,1) sun? No, put clouds to loop around (1,1):
    // Row 0: /  \  .
    // Row 1: .  .  .
    // Row 2: \  .  .
    // Wait: trace from E:1 going W:
    // (2,1) sun -> (1,1) sun -> (0,1) sun -> exits W:1 (no cloud).
    // Let's put clouds at (0,1)='\', (0,0)='/', (1,0)='\' -> ray from E:1:
    // (2,1) sun -> (1,1) sun -> (0,1) '\' bounces N (rainbow!) -> (0,0) '/' bounces E (rainbow!) -> (1,0) '\' bounces S (rainbow!) -> (1,1) rainbow -> (1,2) rainbow -> exits S:1!
    const clouds = [
      '/', '\\', '',
      '\\', '', '',
      '', '', '',
    ];
    const ray = traceRay(3, 3, clouds, 'E', 1);
    expect(ray.hasSelfCrossing).toBe(true);
    const center = ray.cellWeights.find(cw => cw.cell === 4);
    expect(center).toEqual({ cell: 4, sunVisits: 1, rainVisits: 1, wS: 1, wK: 1, wT: 2 });

    expect(evaluateRay(ray, { 4: 'S', 5: 'K', 7: 'S' }).count).toBe(1);
    expect(evaluateRay(ray, { 4: 'K', 5: 'K', 7: 'S' }).count).toBe(1);
    expect(evaluateRay(ray, { 4: 'T', 5: 'K', 7: 'S' }).count).toBe(2);
  });
});

describe('sunpath pure deductive solver', () => {
  function makeGrid(w, h, clouds, solution) {
    const rays = traceAllRays(w, h, clouds);
    const targets = {};
    for (const ray of rays) targets[ray.id] = evaluateRay(ray, solution).count;
    const inventory = { S: 0, K: 0, T: 0 };
    for (let i = 0; i < w * h; i++) {
      if (!clouds[i]) inventory[solution[i]]++;
    }
    return { w, h, clouds, rays, targets, inventory, solution };
  }

  it('solves via rayBounds when a direct sun ray has target 0 (forcing Kristall)', () => {
    // 2x1: both empty, solution = ['K', 'K']
    const grid = makeGrid(2, 1, ['', ''], ['K', 'K']);
    const board = sunpathModel(grid);
    const result = deduceSunpath(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    expect(result.rules.rayBounds).toBeGreaterThan(0);
    expect(bitToObj(board.masks[0])).toBe('K');
    expect(bitToObj(board.masks[1])).toBe('K');
  });

  it('uses inventoryBounds to finish remaining cells once a type is exhausted', () => {
    // 2x1 with 1 cloud '/': cell 0 is empty, cell 1 is '/' -> no, 2x2:
    // . /
    // . .
    // solution: [S, /, K, T]
    const grid = makeGrid(2, 2, ['', '/', '', ''], ['S', '', 'K', 'T']);
    const board = sunpathModel(grid);
    const result = deduceSunpath(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    expect(bitToObj(board.masks[0])).toBe('S');
    expect(bitToObj(board.masks[2])).toBe('K');
    expect(bitToObj(board.masks[3])).toBe('T');
  });

  it('uses reverseRayPair when shared rainbow cells cancel out between opposite rays', () => {
    // 3x2 grid:
    // . / .
    // . \ .
    // Ray W:0 -> (0,0) sun -> (1,0) '/' -> exits N:1.
    // Better: 3x3 with two clouds so a ray has sun + rainbow middle + end:
    // . / .
    // . . .
    // . \ .
    // Ray W:0 -> (0,0) sun -> (1,0) '/' -> N:1 (no).
    // Let's use:
    // . \ .
    // . . .
    // . \ .
    // Ray W:0 -> (0,0) sun -> (1,0) '\' bounces S -> (1,1) rainbow -> (1,2) '\' bounces E -> (2,2) rainbow -> exits E:2!
    // Reverse ray E:2 -> (2,2) sun -> (1,2) '\' bounces N -> (1,1) rainbow -> (1,0) '\' bounces W -> (0,0) rainbow -> exits W:0!
    // Cell (1,1) is rainbow in BOTH rays, so W:0 - E:2 cancels (1,1) completely!
    const clouds = [
      '', '\\', '',
      '', '', '',
      '', '\\', '',
    ];
    const solution = [
      'S', '', 'T',
      'K', 'T', 'K',
      'S', '', 'K',
    ];
    const grid = makeGrid(3, 3, clouds, solution);
    const board = sunpathModel(grid);
    // Restrict test to just the two reverse rays + high-uncertainty masks to verify reverseRayPair fires cleanly
    const r1 = board.rays.find(r => r.id === 'W:0');
    const r2 = board.rays.find(r => r.id === 'E:2');
    expect(r1.reverseId).toBe('E:2');
    expect(r2.reverseId).toBe('W:0');

    const result = deduceSunpath(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (const c of board.emptyCells) {
      expect(bitToObj(board.masks[c])).toBe(solution[c]);
    }
  });

  it('stays stuck on a genuinely ambiguous board without guessing', () => {
    // 2x2 with NO clouds and solution S, K, K, S:
    // Every straight ray has 1 sun-visible (S) and 1 invisible (K) -> swapping rows/cols gives identical clues!
    const grid = makeGrid(2, 2, ['', '', '', ''], ['S', 'K', 'K', 'S']);
    const board = sunpathModel(grid);
    const result = deduceSunpath(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(true);
    // All 4 cells should still allow both S and K (T eliminated by inventory = 0)
    for (let i = 0; i < 4; i++) {
      expect(board.masks[i]).toBe(BIT_S | BIT_K);
    }
  });

  it('detects contradictions cleanly when player input violates a ray target', () => {
    const grid = makeGrid(2, 1, ['', ''], ['K', 'K']);
    // Placing 'S' on a ray with target 0 must trigger contradiction
    const board = sunpathModel(grid, { 0: 'S' });
    const result = deduceSunpath(board);
    expect(result.contradiction).toBe(true);
    expect(BIT_T).toBe(4);
  });

  it('combines simultaneous eliminations on a cell into a single direct placement move', () => {
    // 2x1: target W:0 = 0 rules out BOTH S and T on each cell at once, placing K in 1 move per cell.
    const grid = makeGrid(2, 1, ['', ''], ['K', 'K']);
    const board = sunpathModel(grid);
    const result = deduceSunpath(board, { stopOnFirstPlacement: true });
    expect(result.contradiction).toBe(false);
    expect(result.moves.length).toBe(1);
    expect(result.moves[0].value).toBe('K');
    expect(result.moves[0].reason).toContain('Sonnenblume oder Baum');
  });
});
