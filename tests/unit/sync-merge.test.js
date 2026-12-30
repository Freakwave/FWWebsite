import { describe, expect, it } from 'vitest';
import {
  isValidSyncStateKey,
  mergePuzzleState,
  mergeStateMaps,
  normalizeSyncCode,
} from '../../src/shared/sync-merge.js';
import { generateQrMatrix, renderQrSvg } from '../../src/shared/qr.js';

describe('sync-merge helpers', () => {
  it('validates known game storage keys and rejects invalid ones', () => {
    expect(isValidSyncStateKey('flussschleife:5:2026-12-29:0')).toBe(true);
    expect(isValidSyncStateKey('schaefchenblick:5:2026-12-29:2')).toBe(true);
    expect(isValidSyncStateKey('laternenhof:5:2026-01-01:1')).toBe(true);

    expect(isValidSyncStateKey('unknown:5:2026-12-29:0')).toBe(false);
    expect(isValidSyncStateKey('flussschleife:5:2026-12-29:3')).toBe(false);
    expect(isValidSyncStateKey('flussschleife:5:not-a-date:0')).toBe(false);
    expect(isValidSyncStateKey('giemsa_telemetry_id')).toBe(false);
  });

  it('merges puzzle states monotonically (solved > unsolved, no-hint > hinted, faster > slower)', () => {
    const unsolved = { paths: ['a'], seconds: 42, solved: false, updated: 5000 };
    const solvedOlder = { paths: ['a', 'b'], seconds: 90, hintsUsed: 1, solved: true, updated: 1000 };
    expect(mergePuzzleState(unsolved, solvedOlder)).toBe(solvedOlder);
    expect(mergePuzzleState(solvedOlder, unsolved)).toBe(solvedOlder);

    const solvedNoHint = { paths: ['a', 'b'], seconds: 120, hintsUsed: 0, solved: true, updated: 2000 };
    expect(mergePuzzleState(solvedOlder, solvedNoHint)).toBe(solvedNoHint);

    const solvedNoHintFaster = { paths: ['a', 'b'], seconds: 75, hintsUsed: 0, solved: true, updated: 1500 };
    expect(mergePuzzleState(solvedNoHint, solvedNoHintFaster)).toBe(solvedNoHintFaster);

    const inProgressOlder = { paths: ['a'], seconds: 20, solved: false, updated: 1000 };
    const inProgressNewer = { paths: ['a', 'b'], seconds: 35, solved: false, updated: 2500 };
    expect(mergePuzzleState(inProgressOlder, inProgressNewer)).toBe(inProgressNewer);
  });

  it('lets an explicit restart (resetAt) supersede older solved states symmetrically', () => {
    const oldSolved = { tiles: { 0: 'EW' }, seconds: 60, hintsUsed: 0, solved: true, updated: 1000 };
    const restarted = { tiles: {}, seconds: 0, solved: false, updated: 5000, resetAt: 5000 };
    expect(mergePuzzleState(oldSolved, restarted)).toBe(restarted);
    expect(mergePuzzleState(restarted, oldSolved)).toBe(restarted);

    // Moves made after the restart stay ahead of the old solved state
    const restartedWithMove = { tiles: { 1: 'NS' }, seconds: 12, solved: false, updated: 6000, resetAt: 5000 };
    expect(mergePuzzleState(oldSolved, restartedWithMove)).toBe(restartedWithMove);
    expect(mergePuzzleState(restarted, restartedWithMove)).toBe(restartedWithMove);

    // A solve completed after the restart wins over the restarted state
    const newSolve = { tiles: { 1: 'NS' }, seconds: 45, hintsUsed: 0, solved: true, updated: 7000 };
    expect(mergePuzzleState(restarted, newSolve)).toBe(newSolve);
    expect(mergePuzzleState(newSolve, restarted)).toBe(newSolve);

    // Solving again within the same restarted attempt beats unsolved
    const newSolveSameAttempt = { tiles: { 1: 'NS' }, seconds: 45, hintsUsed: 0, solved: true, updated: 7000, resetAt: 5000 };
    expect(mergePuzzleState(restartedWithMove, newSolveSameAttempt)).toBe(newSolveSameAttempt);
  });

  it('merges state maps and reports changed keys on both sides', () => {
    const localMap = {
      'flussschleife:5:2026-12-29:0': { solved: false, seconds: 15, updated: 1000 },
      'gleiswechsel:5:2026-12-29:0': { solved: true, seconds: 60, hintsUsed: 0, updated: 2000 },
      'invalid_key': { solved: true },
    };
    const remoteMap = {
      'flussschleife:5:2026-12-29:0': { solved: true, seconds: 55, hintsUsed: 0, updated: 1500 },
      'zoodoku:5:2026-12-29:1': { solved: true, seconds: 88, hintsUsed: 0, updated: 3000 },
    };

    const result = mergeStateMaps(localMap, remoteMap);
    expect(Object.keys(result.merged).sort()).toEqual([
      'flussschleife:5:2026-12-29:0',
      'gleiswechsel:5:2026-12-29:0',
      'zoodoku:5:2026-12-29:1',
    ]);
    expect(result.merged['flussschleife:5:2026-12-29:0'].solved).toBe(true);
    expect(result.localChangedKeys.sort()).toEqual([
      'flussschleife:5:2026-12-29:0',
      'zoodoku:5:2026-12-29:1',
    ]);
    expect(result.remoteChangedKeys).toEqual(['gleiswechsel:5:2026-12-29:0']);
  });

  it('normalizes 4-word sync codes with whitespace, uppercase, or umlauts', () => {
    expect(normalizeSyncCode('  Fuchs Fluss  Laterne-Mond ')).toBe('fuchs-fluss-laterne-mond');
    expect(normalizeSyncCode('flügel_küste_möwe_oase')).toBe('fluegel-kueste-moewe-oase');
    expect(normalizeSyncCode('only-three-words')).toBeNull();
    expect(normalizeSyncCode('one-two-three-four-five')).toBeNull();
    expect(normalizeSyncCode('')).toBeNull();
  });
});

describe('QR SVG generator', () => {
  it('generates valid QR matrix dimensions and finder patterns', () => {
    const { size, grid } = generateQrMatrix('https://giemsa.de/?sync=fuchs-fluss-laterne-mond');
    expect(size).toBeGreaterThanOrEqual(29);
    expect(grid).toHaveLength(size);
    // Top-left finder pattern corner & center are dark
    expect(grid[0][0]).toBe(1);
    expect(grid[3][3]).toBe(1);
    expect(grid[1][1]).toBe(0);
    // Top-right finder pattern
    expect(grid[0][size - 1]).toBe(1);
    expect(grid[3][size - 4]).toBe(1);
    // Bottom-left finder pattern
    expect(grid[size - 1][0]).toBe(1);
    expect(grid[size - 4][3]).toBe(1);
  });

  it('renders a crisp inline SVG with class sync-qr', () => {
    const svg = renderQrSvg('https://giemsa.de/?sync=apfel-birke-fuchs-mond');
    expect(svg).toContain('<svg class="sync-qr"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<path fill="#123450"');
  });
});
