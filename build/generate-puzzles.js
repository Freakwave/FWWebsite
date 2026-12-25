import { readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { riverCandidate, riverFromRecipe } from '../src/js/river.js';
import { trackCandidate, trackFromRecipe } from '../src/js/tracks.js';
import { fieldsCandidate, fieldsFromRecipe } from '../src/js/fields.js';
import { snakeCandidate, snakeFromRecipe } from '../src/js/snake.js';
import { zoodokuCandidate, zoodokuFromRecipe } from '../src/js/zoodoku.js';
import { aquariumCandidate, aquariumFromRecipe } from '../src/js/aquarium.js';
import { sunpathCandidate, sunpathFromRecipe } from '../src/js/sunpath.js';
import { bridgesCandidate, bridgesFromRecipe } from '../src/js/bridges.js';
import { orient } from '../src/js/calendar.js';
import { deduce, model, resolved } from '../src/js/deductions.js';
import { deduceFields, fieldsModel } from '../src/js/fields-deductions.js';
import { deduceSnake, snakeModel } from '../src/js/snake-deductions.js';
import { deduceZoodoku, zoodokuModel } from '../src/js/zoodoku-deductions.js';
import { aquariumModel, deduceAquarium } from '../src/js/aquarium-deductions.js';
import { bitToObj, deduceSunpath, sunpathModel } from '../src/js/sunpath-deductions.js';
import { bridgesModel, deduceBridges } from '../src/js/bridges-deductions.js';
import { levels } from '../src/js/levels.js';

const days = 366;
const maxAttempts = 100;
const games = {
  river: riverCandidate,
  tracks: trackCandidate,
  fields: fieldsCandidate,
  snake: snakeCandidate,
  zoodoku: zoodokuCandidate,
  aquarium: aquariumCandidate,
  sunpath: sunpathCandidate,
  bridges: bridgesCandidate,
};
const startDate = new Date().toISOString().slice(0, 10);
const startIndex = Date.parse(`${startDate}T00:00:00Z`) / 86400000;
const dayCount = 7;
const limits = {
  river: [[.50, .70], [.30, .50], [.15, .45]],
  tracks: [[.20, .26], [.10, .20], [.05, .24]],
  fields: [[.18, .38], [.16, .34], [.14, .32]],
  snake: [[.36, .62], [.30, .56], [.26, .52]],
  zoodoku: [[.20, 1.0], [.20, 1.0], [.20, 1.0]],
  aquarium: [[.36, .66], [.36, .66], [.36, .66]],
  sunpath: [[.20, .50], [.20, .50], [.20, .50]],
  bridges: [[.20, 1.0], [.20, 1.0], [.20, 1.0]],
};

// Mirroring changes deduction order; solve from visible clues, then validate
// the derived result against the generated answer.
function verify(game, level, recipe) {
  const rules = {};
  if (game === 'zoodoku') {
    const layout = orient(recipe, level, 0);
    const grid = zoodokuFromRecipe(layout, level);
    if (!grid) return null;
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    if (result.contradiction || result.stuck) return null;
    for (let a = 0; a < grid.animals.length; a++) {
      if (board.placed[a] !== grid.solution[a]) return null;
    }
    for (const [rule, count] of Object.entries(result.rules)) {
      rules[rule] = (rules[rule] ?? 0) + count;
    }
    return rules;
  }
  if (game === 'aquarium') {
    // Horizontal mirroring (cycles 0 and 1) preserves gravity; vertical mirroring would invert it.
    for (let cycle = 0; cycle < 2; cycle++) {
      const layout = orient(recipe, level, cycle);
      const grid = aquariumFromRecipe(layout, level);
      if (!grid) return null;
      const board = aquariumModel(grid);
      const result = deduceAquarium(board);
      if (result.contradiction || result.stuck) return null;
      for (let i = 0; i < board.n; i++) {
        if ((board.cells[i] === 1 ? 1 : 0) !== grid.solution[i]) return null;
      }
      for (const [rule, count] of Object.entries(result.rules)) {
        rules[rule] = (rules[rule] ?? 0) + count;
      }
    }
    return rules;
  }
  if (game === 'sunpath') {
    const layout = orient(recipe, level, 0);
    for (let cycle = 0; cycle < 4; cycle++) {
      const grid = sunpathFromRecipe(layout, level, cycle);
      if (!grid) return null;
      const board = sunpathModel(grid);
      const result = deduceSunpath(board);
      if (result.contradiction || result.stuck) return null;
      for (const cell of board.emptyCells) {
        if (bitToObj(board.masks[cell]) !== grid.solution[cell]) return null;
      }
      for (const [rule, count] of Object.entries(result.rules)) {
        rules[rule] = (rules[rule] ?? 0) + count;
      }
    }
    return rules;
  }
  if (game === 'bridges') {
    const layout = orient(recipe, level, 0);
    for (let cycle = 0; cycle < 4; cycle++) {
      const grid = bridgesFromRecipe(layout, level, cycle);
      if (!grid) return null;
      const board = bridgesModel(grid);
      const result = deduceBridges(board);
      if (result.contradiction || result.stuck) return null;
      for (let e = 0; e < board.nEdges; e++) {
        const expected = grid.solution[board.edges[e].id] ?? 0;
        if (board.min[e] !== expected || board.max[e] !== expected) return null;
      }
      for (const [rule, count] of Object.entries(result.rules)) {
        rules[rule] = (rules[rule] ?? 0) + count;
      }
    }
    return rules;
  }
  for (let cycle = 0; cycle < 4; cycle++) {
    const layout = orient(recipe, level, cycle);
    if (game === 'fields') {
      const grid = fieldsFromRecipe(layout, level);
      const board = fieldsModel(grid);
      const result = deduceFields(board);
      if (result.contradiction || result.stuck) return null;
      for (let i = 0; i < board.n; i++) {
        if (board.colors[i] !== (grid.solution[i] === 'G' ? 1 : 2)) return null;
      }
      for (const [rule, count] of Object.entries(result.rules)) {
        rules[rule] = (rules[rule] ?? 0) + count;
      }
      continue;
    }
    if (game === 'snake') {
      const grid = snakeFromRecipe(layout, level);
      const board = snakeModel(grid);
      const result = deduceSnake(board);
      if (result.contradiction || result.stuck) return null;
      for (let e = 0; e < grid.geom.edgeCount; e++) {
        if (board.edges[e] !== (grid.solution.has(e) ? 1 : -1)) return null;
      }
      for (const [rule, count] of Object.entries(result.rules)) {
        rules[rule] = (rules[rule] ?? 0) + count;
      }
      continue;
    }
    const grid = game === 'river' ? riverFromRecipe(layout, level) : trackFromRecipe(layout, level);
    const board = model(grid, grid.given ?? { paths: [], marks: [] });
    const result = deduce(board);
    if (result.contradiction || board.masks.some(mask => resolved(mask) === undefined)) return null;
    if (game === 'tracks' && board.masks.some((mask, cell) =>
      (resolved(mask) || '') !== grid.solution[cell])) return null;
    if (game === 'river' && grid.edges.some(({ a, b, id }) => {
      const direction = b === a + 1 ? 1 : 2;
      return grid.solution.has(id) !== (resolved(board.masks[a])?.includes('NESW'[direction]) ?? false);
    })) return null;
    for (const [rule, count] of Object.entries(result.rules)) {
      rules[rule] = (rules[rule] ?? 0) + count;
    }
  }
  return rules;
}

function select(game, level, index) {
  const [min, max] = limits[game][level];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = Math.imul(index + days * attempt + 1, 2654435761) >>> 0;
    const grid = games[game](seed, level);
    if (!grid) continue;
    if (game === 'zoodoku' || game === 'aquarium' || game === 'sunpath' || game === 'bridges') {
      const recipe = [seed];
      const rules = verify(game, level, recipe);
      if (rules) return { recipe, rules };
      continue;
    }
    const { direct, fraction } = grid.rating;
    const ratio = direct ?? fraction;
    if (ratio < min || ratio > max) continue;
    if (game === 'fields') {
      if (grid.rating.greenRatio < .38 || grid.rating.greenRatio > .62) continue;
      const recipe = [seed, ...grid.clueCodes];
      const rules = verify(game, level, recipe);
      if (rules) return { recipe, rules };
      continue;
    }
    if (game === 'snake') {
      if (grid.rating.horizontal < .35 || grid.rating.horizontal > .65) continue;
      const recipe = [seed, ...grid.keptCells];
      const rules = verify(game, level, recipe);
      if (rules) return { recipe, rules };
      continue;
    }
    if (grid.rating.horizontal < .35 || grid.rating.horizontal > .65) continue;
    const clues = game === 'river' ? grid.edges.map(e => grid.walls.has(e.id)) : grid.given;
    const recipe = [seed, ...clues.flatMap((clue, i) => clue ? [i] : [])];
    const rules = verify(game, level, recipe);
    if (rules) return { recipe, rules };
  }
  throw new Error(`No deductively complete candidate for ${game} ${level} #${index} in ${maxAttempts} seeded attempts`);
}

if (isMainThread) {
  const recipes = JSON.parse(await readFile(new URL('../src/js/daily-puzzles.json', import.meta.url), 'utf8'));
  const jobs = [];
  const weeklyIndices = new Set(Array.from({ length: dayCount }, (_, i) => startIndex + i));
  for (const index of weeklyIndices) {
    for (const game of Object.keys(games)) {
      for (const level of levels.keys()) jobs.push({ game, level, index });
    }
  }
  // Backfill any earlier archive dates that are missing a newly added game.
  for (const [date, entry] of Object.entries(recipes)) {
    const index = Date.parse(`${date}T00:00:00Z`) / 86400000;
    if (weeklyIndices.has(index)) continue;
    for (const game of Object.keys(games)) {
      if (!entry[game] || entry[game].length < levels.length) {
        for (const level of levels.keys()) jobs.push({ game, level, index });
      }
    }
  }

  const count = Math.min(6, availableParallelism(), Math.max(1, jobs.length));
  const statistics = Object.fromEntries(Object.keys(games).map(game => [game, levels.map(() => ({}))]));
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
      for (const [rule, amount] of Object.entries(rules)) {
        statistics[game][level][rule] = (statistics[game][level][rule] ?? 0) + amount;
      }
    });
    worker.on('error', reject);
    worker.on('exit', code => code ? reject(new Error(`Worker exited with ${code}`)) : resolve());
  })));
  const ordered = Object.fromEntries(Object.keys(recipes).sort().map(date => [date, recipes[date]]));
  await writeFile(new URL('../src/js/daily-puzzles.json', import.meta.url),
    `${JSON.stringify(ordered)}\n`);
  console.log(`Generated and retained puzzles for ${startDate} through ${
    new Date((startIndex + dayCount - 1) * 86400000).toISOString().slice(0, 10)
  }.`);
  console.log('Deductive rule usage by generated game and level:', JSON.stringify(statistics));
} else {
  for (const { game, level, index } of workerData.jobs) {
    parentPort.postMessage({ game, level, index, ...select(game, level, index) });
  }
}
