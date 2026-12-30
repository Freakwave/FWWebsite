import { expect, it } from 'vitest';
import { riverCandidate } from '../../src/games/river/puzzle.js';
import { trackCandidate } from '../../src/games/tracks/puzzle.js';
import { fieldsCandidate } from '../../src/games/fields/puzzle.js';
import { snakeCandidate } from '../../src/games/snake/puzzle.js';
import { zoodokuCandidate } from '../../src/games/zoodoku/puzzle.js';
import { aquariumCandidate } from '../../src/games/aquarium/puzzle.js';
import { sunpathCandidate, sunpathLevels } from '../../src/games/sunpath/puzzle.js';
import { bridgesCandidate, bridgesLevels } from '../../src/games/bridges/puzzle.js';
import { tentsCandidate } from '../../src/games/tents/puzzle.js';
import { akariCandidate } from '../../src/games/akari/puzzle.js';
import { shikakuCandidate } from '../../src/games/shikaku/puzzle.js';
import { kuromasuCandidate } from '../../src/games/kuromasu/puzzle.js';
import { levels } from '../../src/shared/levels.js';
import { deduceRiver, resolved as riverResolved, riverModel } from '../../src/games/river/deductions.js';
import { deduceTracks, resolved as trackResolved, trackModel } from '../../src/games/tracks/deductions.js';
import { deduceFields, fieldsModel } from '../../src/games/fields/deductions.js';
import { deduceSnake, snakeModel } from '../../src/games/snake/deductions.js';
import { deduceZoodoku, zoodokuModel } from '../../src/games/zoodoku/deductions.js';
import { aquariumModel, deduceAquarium } from '../../src/games/aquarium/deductions.js';
import { bitToObj, deduceSunpath, sunpathModel } from '../../src/games/sunpath/deductions.js';
import { bridgesModel, deduceBridges } from '../../src/games/bridges/deductions.js';
import { deduceTents, tentsModel } from '../../src/games/tents/deductions.js';
import { akariModel, deduceAkari } from '../../src/games/akari/deductions.js';
import { deduceShikaku, rectKey, shikakuModel } from '../../src/games/shikaku/deductions.js';
import { deduceKuromasu, kuromasuModel } from '../../src/games/kuromasu/deductions.js';

it('fully certifies 24 generated puzzles with deterministic varied seeds', () => {
  for (let index = 0; index < 24; index++) {
    const level = index % 3;
    const seed = Math.imul(index + 1, 2654435761) >>> 0;
    const isTracks = index % 2 === 1;
    const candidate = isTracks ? trackCandidate(seed, level) : riverCandidate(seed, level);
    expect(candidate.rating.horizontal).toBeGreaterThanOrEqual(.35);
    expect(candidate.rating.horizontal).toBeLessThanOrEqual(.65);
    if (isTracks) {
      expect(candidate.solution.filter(Boolean).length / (candidate.w * candidate.h))
        .toBeGreaterThanOrEqual(.45);
      expect(candidate.lines.every(line => line.target > 0 && line.target < line.cells.length))
        .toBe(true);
    }
    const board = isTracks
      ? trackModel(candidate, candidate.given)
      : riverModel(candidate, { paths: [], marks: [] });
    const result = isTracks ? deduceTracks(board) : deduceRiver(board);
    const resolve = isTracks ? trackResolved : riverResolved;
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    expect(board.masks.every(mask => resolve(mask) !== undefined)).toBe(true);
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
  }
});

it('fully certifies 9 generated Farbfelder puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; certified < 9 && index < 30; index++) {
    const level = certified % 3;
    const seed = Math.imul(index + 101, 2654435761) >>> 0;
    const candidate = fieldsCandidate(seed, level);
    if (!candidate) continue;
    expect(candidate.rating.greenRatio).toBeGreaterThanOrEqual(.38);
    expect(candidate.rating.greenRatio).toBeLessThanOrEqual(.62);
    const board = fieldsModel(candidate);
    const result = deduceFields(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    for (let i = 0; i < board.n; i++) {
      expect(board.colors[i]).toBe(candidate.solution[i] === 'G' ? 1 : 2);
    }
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Schlangenring puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; certified < 9 && index < 40; index++) {
    const level = certified % 3;
    const seed = Math.imul(index + 201, 2654435761) >>> 0;
    const candidate = snakeCandidate(seed, level);
    if (!candidate) continue;
    expect(candidate.rating.horizontal).toBeGreaterThanOrEqual(.35);
    expect(candidate.rating.horizontal).toBeLessThanOrEqual(.65);
    const board = snakeModel(candidate);
    const result = deduceSnake(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    for (let e = 0; e < candidate.geom.edgeCount; e++) {
      expect(board.edges[e]).toBe(candidate.solution.has(e) ? 1 : -1);
    }
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
    certified++;
  }
  expect(certified).toBe(9);
}, 20000);

it('fully certifies 9 generated Zoodoku puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; certified < 9 && index < 30; index++) {
    const level = certified % 3;
    const seed = Math.imul(index + 301, 2654435761) >>> 0;
    const candidate = zoodokuCandidate(seed, level);
    if (!candidate) continue;
    const board = zoodokuModel(candidate);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    for (let a = 0; a < candidate.animals.length; a++) {
      expect(board.placed[a]).toBe(candidate.solution[a]);
    }
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Aquarium puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; certified < 9 && index < 30; index++) {
    const level = certified % 3;
    const seed = Math.imul(index + 401, 2654435761) >>> 0;
    const candidate = aquariumCandidate(seed, level);
    if (!candidate) continue;
    expect(candidate.rowTargets.every(target => target > 0 && target < candidate.w)).toBe(true);
    expect(candidate.colTargets.every(target => target > 0 && target < candidate.h)).toBe(true);
    const board = aquariumModel(candidate);
    const result = deduceAquarium(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    for (let i = 0; i < board.n; i++) {
      expect(board.cells[i] === 1 ? 1 : 0).toBe(candidate.solution[i]);
    }
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Sonnenpfad puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; certified < 9 && index < 30; index++) {
    const level = certified % 3;
    const seed = Math.imul(index + 501, 2654435761) >>> 0;
    const candidate = sunpathCandidate(seed, level);
    if (!candidate) continue;
    const cfg = sunpathLevels[level];
    expect(candidate.w).toBe(cfg.w);
    expect(candidate.h).toBe(cfg.h);
    const board = sunpathModel(candidate);
    const result = deduceSunpath(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (const cell of board.emptyCells) {
      expect(bitToObj(board.masks[cell])).toBe(candidate.solution[cell]);
    }
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Inselbrücken puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; index < 9; index++) {
    const level = index % 3;
    let candidate = null;
    for (let attempt = 0; attempt < 15 && !candidate; attempt++) {
      const seed = Math.imul(index + attempt * 37 + 53, 2654435761) >>> 0;
      candidate = bridgesCandidate(seed, level);
    }
    expect(candidate).toBeTruthy();
    expect(candidate.w).toBe(bridgesLevels[level].w);
    expect(candidate.h).toBe(bridgesLevels[level].h);
    expect(new Set(candidate.islands.map(i => i.y)).size).toBe(candidate.h);
    expect(new Set(candidate.islands.map(i => i.x)).size).toBe(candidate.w);
    const board = bridgesModel(candidate);
    const result = deduceBridges(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (let e = 0; e < board.nEdges; e++) {
      const expected = candidate.solution[board.edges[e].id] ?? 0;
      expect(board.min[e]).toBe(expected);
      expect(board.max[e]).toBe(expected);
    }
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Zeltplatz puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; index < 9; index++) {
    const level = index % 3;
    let candidate = null;
    for (let attempt = 0; attempt < 30 && !candidate; attempt++) {
      const seed = Math.imul(index + attempt * 41 + 601, 2654435761) >>> 0;
      candidate = tentsCandidate(seed, level);
    }
    expect(candidate).toBeTruthy();
    expect(candidate.w).toBe(levels[level].w);
    expect(candidate.h).toBe(levels[level].h);
    const board = tentsModel(candidate);
    const result = deduceTents(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (let i = 0; i < candidate.n; i++) {
      if (candidate.treeSet.has(i)) continue;
      expect(board.cells[i] === 1 ? 1 : 0).toBe(candidate.solution[i]);
    }
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Laternenhof puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; index < 9; index++) {
    const level = index % 3;
    let candidate = null;
    for (let attempt = 0; attempt < 30 && !candidate; attempt++) {
      const seed = Math.imul(index + attempt * 43 + 701, 2654435761) >>> 0;
      candidate = akariCandidate(seed, level);
    }
    expect(candidate).toBeTruthy();
    expect(candidate.w).toBe(levels[level].w);
    expect(candidate.h).toBe(levels[level].h);
    const board = akariModel(candidate);
    const result = deduceAkari(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (let i = 0; i < candidate.n; i++) {
      if (candidate.walls[i] !== -2) continue;
      expect(board.cells[i] === 1 ? 1 : 0).toBe(candidate.solution[i]);
    }
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Gartenbeete puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; index < 9; index++) {
    const level = index % 3;
    let candidate = null;
    for (let attempt = 0; attempt < 30 && !candidate; attempt++) {
      const seed = Math.imul(index + attempt * 47 + 801, 2654435761) >>> 0;
      candidate = shikakuCandidate(seed, level);
    }
    expect(candidate).toBeTruthy();
    expect(candidate.w).toBe(levels[level].w);
    expect(candidate.h).toBe(levels[level].h);
    const board = shikakuModel(candidate);
    const result = deduceShikaku(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (let k = 0; k < candidate.clues.length; k++) {
      expect(rectKey(board.placed[k])).toBe(rectKey(candidate.solution[k]));
    }
    certified++;
  }
  expect(certified).toBe(9);
}, 15000);

it('fully certifies 9 generated Schäfchenblick puzzles across all levels', () => {
  let certified = 0;
  for (let index = 0; index < 9; index++) {
    const level = index % 3;
    let candidate = null;
    for (let attempt = 0; attempt < 40 && !candidate; attempt++) {
      const seed = Math.imul(index + attempt * 53 + 901, 2654435761) >>> 0;
      candidate = kuromasuCandidate(seed, level);
    }
    expect(candidate).toBeTruthy();
    expect(candidate.w).toBe(levels[level].w);
    expect(candidate.h).toBe(levels[level].h);
    const board = kuromasuModel(candidate);
    const result = deduceKuromasu(board);
    expect(result.contradiction).toBe(false);
    expect(result.stuck).toBe(false);
    for (let i = 0; i < candidate.n; i++) {
      expect(board.cells[i] === 1 ? 1 : 0).toBe(candidate.solution[i]);
    }
    certified++;
  }
  expect(certified).toBe(9);
}, 20000);
