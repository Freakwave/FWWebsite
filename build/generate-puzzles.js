import { readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { riverCandidate, riverFromRecipe } from '../src/js/river.js';
import { trackCandidate, trackFromRecipe } from '../src/js/tracks.js';
import { orient } from '../src/js/calendar.js';
import { deduce, model, resolved } from '../src/js/deductions.js';
import { levels } from '../src/js/levels.js';

const days = 366;
const maxAttempts = 100;
const games = { river: riverCandidate, tracks: trackCandidate };
const startDate = new Date().toISOString().slice(0, 10);
const startIndex = Date.parse(`${startDate}T00:00:00Z`) / 86400000;
const dayCount = 7;
const limits = {
  river: [[.50, .70], [.30, .50], [.15, .45]],
  tracks: [[.20, .26], [.10, .20], [.05, .24]],
};

// Mirroring changes deduction order; solve from visible clues, then validate
// the derived result against the generated answer.
function verify(game, level, recipe) {
  const rules = {};
  for (let cycle = 0; cycle < 4; cycle++) {
    const layout = orient(recipe, level, cycle);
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
    const { direct, fraction } = grid.rating;
    const ratio = direct ?? fraction;
    if (ratio < min || ratio > max) continue;
    if (grid.rating.horizontal < .35 || grid.rating.horizontal > .65) continue;
    const clues = game === 'river' ? grid.edges.map(e => grid.walls.has(e.id)) : grid.given;
    const recipe = [seed, ...clues.flatMap((clue, i) => clue ? [i] : [])];
    const rules = verify(game, level, recipe);
    if (rules) return { recipe, rules };
  }
  throw new Error(`No deductively complete candidate for ${game} ${level} #${index} in ${maxAttempts} seeded attempts`);
}

if (isMainThread) {
  const count = Math.min(6, availableParallelism(), dayCount);
  const recipes = JSON.parse(await readFile(new URL('../src/js/daily-puzzles.json', import.meta.url), 'utf8'));
  const statistics = Object.fromEntries(Object.keys(games).map(game => [game, levels.map(() => ({}))]));
  await Promise.all(Array.from({ length: count }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { offset, count, startIndex, dayCount },
    });
    worker.on('message', ({ game, level, index, recipe, rules }) => {
      const date = new Date(index * 86400000).toISOString().slice(0, 10);
      recipes[date] ??= { river: [], tracks: [] };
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
  for (let index = workerData.startIndex + workerData.offset;
    index < workerData.startIndex + workerData.dayCount; index += workerData.count) {
    for (const game of Object.keys(games)) {
      for (const level of levels.keys()) {
        parentPort.postMessage({ game, level, index, ...select(game, level, index) });
      }
    }
  }
}
