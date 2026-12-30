import { readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { riverCandidate, riverFromRecipe } from '../src/games/river/puzzle.js';
import { trackCandidate, trackFromRecipe } from '../src/games/tracks/puzzle.js';
import { fieldsCandidate, fieldsFromRecipe } from '../src/games/fields/puzzle.js';
import { snakeCandidate, snakeFromRecipe } from '../src/games/snake/puzzle.js';
import { zoodokuCandidate, zoodokuFromRecipe } from '../src/games/zoodoku/puzzle.js';
import { aquariumCandidate, aquariumFromRecipe } from '../src/games/aquarium/puzzle.js';
import { sunpathCandidate, sunpathFromRecipe } from '../src/games/sunpath/puzzle.js';
import { bridgesCandidate, bridgesFromRecipe } from '../src/games/bridges/puzzle.js';
import { tentsCandidate, tentsFromRecipe } from '../src/games/tents/puzzle.js';
import { akariCandidate, akariFromRecipe } from '../src/games/akari/puzzle.js';
import { shikakuCandidate, shikakuFromRecipe } from '../src/games/shikaku/puzzle.js';
import { kuromasuCandidate, kuromasuFromRecipe } from '../src/games/kuromasu/puzzle.js';
import { orient } from '../src/shared/calendar.js';
import { deduceRiver, resolved as riverResolved, riverModel } from '../src/games/river/deductions.js';
import { deduceTracks, resolved as trackResolved, trackModel } from '../src/games/tracks/deductions.js';
import { deduceFields, fieldsModel } from '../src/games/fields/deductions.js';
import { deduceSnake, snakeModel } from '../src/games/snake/deductions.js';
import { deduceZoodoku, zoodokuModel } from '../src/games/zoodoku/deductions.js';
import { aquariumModel, deduceAquarium } from '../src/games/aquarium/deductions.js';
import { bitToObj, deduceSunpath, sunpathModel } from '../src/games/sunpath/deductions.js';
import { bridgesModel, deduceBridges } from '../src/games/bridges/deductions.js';
import { deduceTents, tentsModel } from '../src/games/tents/deductions.js';
import { akariModel, deduceAkari } from '../src/games/akari/deductions.js';
import { deduceShikaku, rectKey, shikakuModel } from '../src/games/shikaku/deductions.js';
import { deduceKuromasu, kuromasuModel } from '../src/games/kuromasu/deductions.js';
import { levels } from '../src/shared/levels.js';

const days = 366;
const maxAttempts = 100;
const startDate = new Date().toISOString().slice(0, 10);
const startIndex = Date.parse(`${startDate}T00:00:00Z`) / 86400000;
const dayCount = 7;

function mergeRules(target, rules) {
  for (const [rule, count] of Object.entries(rules)) {
    target[rule] = (target[rule] ?? 0) + count;
  }
}

// Mirroring changes deduction order; solve from visible clues, then validate
// the derived result against the generated answer.
function verifyCycles(cycles, checkCycle) {
  const rules = {};
  for (let cycle = 0; cycle < cycles; cycle++) {
    const cycleRules = checkCycle(cycle);
    if (!cycleRules) return null;
    mergeRules(rules, cycleRules);
  }
  return rules;
}

function inRatioRange(grid, limits, level) {
  const [min, max] = limits[level];
  const ratio = grid.rating.direct ?? grid.rating.fraction;
  return ratio >= min && ratio <= max;
}

const GENERATORS = {
  river: {
    limits: [[0.50, 0.70], [0.30, 0.50], [0.15, 0.45]],
    candidate: riverCandidate,
    toRecipe(grid, seed, level) {
      if (!inRatioRange(grid, this.limits, level)) return null;
      if (grid.rating.horizontal < 0.35 || grid.rating.horizontal > 0.65) return null;
      const maxRun = [5, 6, 7][level];
      if (grid.rating.longest > maxRun) return null;
      const r = grid.rating.rules ?? {};
      const cycles = r['Zyklusvermeidung'] ?? 0;
      const advanced = (r['Engpassregel'] ?? 0) + (r['Grenzkreuzungs- und Paritätsregel'] ?? 0);
      if (level === 0 && advanced > 0) return null;
      if (level === 1 && cycles < 3) return null;
      if (level === 2 && (cycles < 10 || advanced < 1)) return null;
      const clues = grid.edges.map(e => grid.walls.has(e.id));
      return [seed, ...clues.flatMap((clue, i) => (clue ? [i] : []))];
    },
    verify(recipe, level) {
      return verifyCycles(4, cycle => {
        const grid = riverFromRecipe(orient(recipe, level, cycle), level);
        const board = riverModel(grid, { paths: [], marks: [] });
        const result = deduceRiver(board);
        if (result.contradiction || board.masks.some(mask => riverResolved(mask) === undefined)) return null;
        if (grid.edges.some(({ a, b, id }) => {
          const direction = b === a + 1 ? 1 : 2;
          return grid.solution.has(id) !== (riverResolved(board.masks[a])?.includes('NESW'[direction]) ?? false);
        })) return null;
        return result.rules;
      });
    },
  },
  tracks: {
    limits: [[0.18, 0.26], [0.08, 0.19], [0.04, 0.22]],
    candidate: trackCandidate,
    toRecipe(grid, seed, level) {
      if (!inRatioRange(grid, this.limits, level)) return null;
      if (grid.rating.horizontal < 0.35 || grid.rating.horizontal > 0.65) return null;
      const shape = grid.rating.shape;
      const maxRun = [4, 5, 6][level];
      const minTurnRatio = [0.45, 0.47, 0.48][level];
      if (!shape || shape.longest > maxRun || shape.turnRatio < minTurnRatio) return null;
      const r = grid.rating.rules ?? {};
      const globalRules = (r['Zyklusvermeidung'] ?? 0) + (r['Engpassregel'] ?? 0) +
        (r['Grenzkreuzungs- und Paritätsregel'] ?? 0) + (r['Schachbrett-Parität'] ?? 0);
      const nonLocal = (r['Linien-Kapazität'] ?? 0) + globalRules;
      if (level === 0 && globalRules > 1) return null;
      if (level === 1 && (nonLocal < 4 || globalRules < 1)) return null;
      if (level === 2 && (nonLocal < 15 || globalRules < 3)) return null;
      return [seed, ...grid.given.flatMap((clue, i) => (clue ? [i] : []))];
    },
    verify(recipe, level) {
      return verifyCycles(4, cycle => {
        const grid = trackFromRecipe(orient(recipe, level, cycle), level);
        const board = trackModel(grid, grid.given);
        const result = deduceTracks(board);
        if (result.contradiction || board.masks.some(mask => trackResolved(mask) === undefined)) return null;
        if (board.masks.some((mask, cell) => (trackResolved(mask) || '') !== grid.solution[cell])) return null;
        return result.rules;
      });
    },
  },
  fields: {
    limits: [[0.18, 0.38], [0.16, 0.34], [0.14, 0.32]],
    candidate: fieldsCandidate,
    toRecipe(grid, seed, level) {
      if (!inRatioRange(grid, this.limits, level)) return null;
      if (grid.rating.greenRatio < 0.38 || grid.rating.greenRatio > 0.62) return null;
      const r = grid.rating.rules ?? {};
      const engpass = r['Engpass-Analyse'] ?? 0;
      const rest = r['Restgröße'] ?? 0;
      const unreach = r['Unerreichbare Farbe'] ?? 0;
      if (level === 0 && (engpass > 0 || rest > 0)) return null;
      if (level === 1 && engpass < 1) return null;
      if (level === 2 && (engpass < 4 || unreach + rest < 2)) return null;
      return [seed, ...grid.clueCodes];
    },
    verify(recipe, level) {
      return verifyCycles(4, cycle => {
        const grid = fieldsFromRecipe(orient(recipe, level, cycle), level);
        const board = fieldsModel(grid);
        const result = deduceFields(board);
        if (result.contradiction || result.stuck) return null;
        for (let i = 0; i < board.n; i++) {
          if (board.colors[i] !== (grid.solution[i] === 'G' ? 1 : 2)) return null;
        }
        return result.rules;
      });
    },
  },
  snake: {
    limits: [[0.36, 0.62], [0.30, 0.56], [0.26, 0.52]],
    candidate: snakeCandidate,
    toRecipe(grid, seed, level) {
      if (!inRatioRange(grid, this.limits, level)) return null;
      if (grid.rating.horizontal < 0.35 || grid.rating.horizontal > 0.65) return null;
      const r = grid.rating.rules ?? {};
      const parity = r.inside_outside_parity ?? 0;
      const loops = r.no_premature_loop ?? 0;
      const threes = (r.adjacent_threes ?? 0) + (r.diagonal_threes ?? 0);
      if (level === 0 && parity > 0) return null;
      if (level === 1 && (parity < 1 || loops < 2)) return null;
      if (level === 2 && (parity < 2 || loops < 6 || threes < 4)) return null;
      return [seed, ...grid.keptCells];
    },
    verify(recipe, level) {
      return verifyCycles(4, cycle => {
        const grid = snakeFromRecipe(orient(recipe, level, cycle), level);
        const board = snakeModel(grid);
        const result = deduceSnake(board);
        if (result.contradiction || result.stuck) return null;
        for (let e = 0; e < grid.geom.edgeCount; e++) {
          if (board.edges[e] !== (grid.solution.has(e) ? 1 : -1)) return null;
        }
        return result.rules;
      });
    },
  },
  zoodoku: {
    candidate: zoodokuCandidate,
    toRecipe(grid, seed, level) {
      const r = grid.rating?.rules ?? {};
      const advanced = (r.lineIsolation ?? 0) + (r.intersectingCells ?? 0) +
        (r.lineClaim ?? 0) + (r.overloadedLines ?? 0);
      if (level === 0 && ((r.intersectingCells ?? 0) + (r.overloadedLines ?? 0)) > 0) return null;
      if (level === 1 && advanced < 1) return null;
      if (level === 2 && advanced < 2) return null;
      return [seed];
    },
    verify(recipe, level) {
      return verifyCycles(1, () => {
        const grid = zoodokuFromRecipe(orient(recipe, level, 0), level);
        if (!grid) return null;
        const board = zoodokuModel(grid);
        const result = deduceZoodoku(board);
        if (result.contradiction || result.stuck) return null;
        for (let a = 0; a < grid.animals.length; a++) {
          if (board.placed[a] !== grid.solution[a]) return null;
        }
        return result.rules;
      });
    },
  },
  aquarium: {
    candidate: aquariumCandidate,
    toRecipe: (_grid, seed) => [seed],
    verify(recipe, level) {
      // Horizontal mirroring (cycles 0 and 1) preserves gravity; vertical mirroring would invert it.
      return verifyCycles(2, cycle => {
        const grid = aquariumFromRecipe(orient(recipe, level, cycle), level);
        if (!grid) return null;
        const board = aquariumModel(grid);
        const result = deduceAquarium(board);
        if (result.contradiction || result.stuck) return null;
        for (let i = 0; i < board.n; i++) {
          if ((board.cells[i] === 1 ? 1 : 0) !== grid.solution[i]) return null;
        }
        return result.rules;
      });
    },
  },
  sunpath: {
    candidate: sunpathCandidate,
    toRecipe(grid, seed, level) {
      const r = grid.rating?.rules ?? {};
      const pairRules = (r.reverseRayPair ?? 0) + (r.rayPairDifference ?? 0);
      const coupling = r.rayInventoryCoupling ?? 0;
      if (level === 0 && (coupling > 0 || pairRules > 1)) return null;
      if (level === 1 && pairRules < 1) return null;
      if (level === 2 && (coupling < 1 || pairRules < 1)) return null;
      return [seed];
    },
    verify(recipe, level) {
      const layout = orient(recipe, level, 0);
      return verifyCycles(4, cycle => {
        const grid = sunpathFromRecipe(layout, level, cycle);
        if (!grid) return null;
        const board = sunpathModel(grid);
        const result = deduceSunpath(board);
        if (result.contradiction || result.stuck) return null;
        for (const cell of board.emptyCells) {
          if (bitToObj(board.masks[cell]) !== grid.solution[cell]) return null;
        }
        return result.rules;
      });
    },
  },
  bridges: {
    candidate: bridgesCandidate,
    toRecipe: (_grid, seed) => [seed],
    verify(recipe, level) {
      const layout = orient(recipe, level, 0);
      return verifyCycles(4, cycle => {
        const grid = bridgesFromRecipe(layout, level, cycle);
        if (!grid) return null;
        const board = bridgesModel(grid);
        const result = deduceBridges(board);
        if (result.contradiction || result.stuck) return null;
        for (let e = 0; e < board.nEdges; e++) {
          const expected = grid.solution[board.edges[e].id] ?? 0;
          if (board.min[e] !== expected || board.max[e] !== expected) return null;
        }
        return result.rules;
      });
    },
  },
  tents: {
    candidate: tentsCandidate,
    toRecipe: (_grid, seed) => [seed],
    verify(recipe, level) {
      const layout = orient(recipe, level, 0);
      return verifyCycles(4, cycle => {
        const grid = tentsFromRecipe(layout, level, cycle);
        if (!grid) return null;
        const board = tentsModel(grid);
        const result = deduceTents(board);
        if (result.contradiction || result.stuck) return null;
        for (let i = 0; i < board.n; i++) {
          if (grid.treeSet.has(i)) continue;
          if ((board.cells[i] === 1 ? 1 : 0) !== grid.solution[i]) return null;
        }
        return result.rules;
      });
    },
  },
  akari: {
    candidate: akariCandidate,
    toRecipe: (_grid, seed) => [seed],
    verify(recipe, level) {
      const layout = orient(recipe, level, 0);
      return verifyCycles(4, cycle => {
        const grid = akariFromRecipe(layout, level, cycle);
        if (!grid) return null;
        const board = akariModel(grid);
        const result = deduceAkari(board);
        if (result.contradiction || result.stuck) return null;
        for (let i = 0; i < board.n; i++) {
          if (grid.walls[i] !== -2) continue;
          if ((board.cells[i] === 1 ? 1 : 0) !== grid.solution[i]) return null;
        }
        return result.rules;
      });
    },
  },
  shikaku: {
    candidate: shikakuCandidate,
    toRecipe: (_grid, seed) => [seed],
    verify(recipe, level) {
      const layout = orient(recipe, level, 0);
      return verifyCycles(4, cycle => {
        const grid = shikakuFromRecipe(layout, level, cycle);
        if (!grid) return null;
        const board = shikakuModel(grid);
        const result = deduceShikaku(board);
        if (result.contradiction || result.stuck) return null;
        for (let k = 0; k < grid.clues.length; k++) {
          if (!board.placed[k] || rectKey(board.placed[k]) !== rectKey(grid.solution[k])) return null;
        }
        return result.rules;
      });
    },
  },
  kuromasu: {
    candidate: kuromasuCandidate,
    toRecipe(grid, seed, level) {
      const r = grid.rating?.rules ?? {};
      const articulation = r.connectivity_articulation ?? 0;
      const cornerDiag = r.clue_corner_diagonal ?? 0;
      const expert = articulation + cornerDiag;
      const advanced = (r.clue_overflow_block ?? 0) + expert;
      if (level === 0 && expert > 0) return null;
      if (level === 1 && (advanced < 3 || expert < 1)) return null;
      if (level === 2 && (advanced < 8 || articulation < 2 || cornerDiag < 1)) return null;
      return [seed];
    },
    verify(recipe, level) {
      const layout = orient(recipe, level, 0);
      return verifyCycles(4, cycle => {
        const grid = kuromasuFromRecipe(layout, level, cycle);
        if (!grid) return null;
        const board = kuromasuModel(grid);
        const result = deduceKuromasu(board);
        if (result.contradiction || result.stuck) return null;
        for (let i = 0; i < board.n; i++) {
          if ((board.cells[i] === 1 ? 1 : 0) !== grid.solution[i]) return null;
        }
        return result.rules;
      });
    },
  },
};

function select(game, level, index) {
  const generator = GENERATORS[game];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = Math.imul(index + days * attempt + 1, 2654435761) >>> 0;
    const grid = generator.candidate(seed, level);
    if (!grid) continue;
    const recipe = generator.toRecipe(grid, seed, level);
    if (!recipe) continue;
    const rules = generator.verify(recipe, level);
    if (rules) return { recipe, rules };
  }
  throw new Error(`No deductively complete candidate for ${game} ${level} #${index} in ${maxAttempts} seeded attempts`);
}

if (isMainThread) {
  const gameNames = Object.keys(GENERATORS);
  const recipes = JSON.parse(await readFile(new URL('../src/shared/daily-puzzles.json', import.meta.url), 'utf8'));
  const jobs = [];
  const weeklyIndices = new Set(Array.from({ length: dayCount }, (_, i) => startIndex + i));
  for (const index of weeklyIndices) {
    for (const game of gameNames) {
      for (const level of levels.keys()) jobs.push({ game, level, index });
    }
  }
  // Backfill any earlier archive dates that are missing a newly added game.
  for (const [date, entry] of Object.entries(recipes)) {
    const index = Date.parse(`${date}T00:00:00Z`) / 86400000;
    if (weeklyIndices.has(index)) continue;
    for (const game of gameNames) {
      if (!entry[game] || entry[game].length < levels.length) {
        for (const level of levels.keys()) jobs.push({ game, level, index });
      }
    }
  }

  const count = Math.min(6, availableParallelism(), Math.max(1, jobs.length));
  const statistics = Object.fromEntries(gameNames.map(game => [game, levels.map(() => ({}))]));
  await Promise.all(Array.from({ length: count }, (_, offset) => new Promise((resolve, reject) => {
    const slice = jobs.filter((_, i) => i % count === offset);
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { jobs: slice },
    });
    worker.on('message', ({ game, level, index, recipe, rules }) => {
      const date = new Date(index * 86400000).toISOString().slice(0, 10);
      recipes[date] ??= {};
      recipes[date][game] ??= [];
      recipes[date][game][level] = recipe;
      mergeRules(statistics[game][level], rules);
    });
    worker.on('error', reject);
    worker.on('exit', code => (code ? reject(new Error(`Worker exited with ${code}`)) : resolve()));
  })));
  const ordered = Object.fromEntries(Object.keys(recipes).sort().map(date => [date, recipes[date]]));
  await writeFile(new URL('../src/shared/daily-puzzles.json', import.meta.url), `${JSON.stringify(ordered)}\n`);
  console.log(`Generated and retained puzzles for ${startDate} through ${
    new Date((startIndex + dayCount - 1) * 86400000).toISOString().slice(0, 10)
  }.`);
  console.log('Deductive rule usage by generated game and level:', JSON.stringify(statistics));
} else {
  for (const { game, level, index } of workerData.jobs) {
    parentPort.postMessage({ game, level, index, ...select(game, level, index) });
  }
}
