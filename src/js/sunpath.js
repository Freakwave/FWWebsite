import { dailyRecipe } from './calendar.js';
import {
  OBJECT_NAMES,
  SUNPATH_OBJECTS,
  bitToObj,
  cellLabel,
  deduceSunpath,
  evaluateRay,
  sunpathModel,
  traceAllRays,
} from './sunpath-deductions.js';

export const sunpathLevels = [
  { name: 'Leicht', w: 4, h: 5, minClouds: 6, maxClouds: 8 },
  { name: 'Mittel', w: 5, h: 6, minClouds: 10, maxClouds: 12 },
  { name: 'Knifflig', w: 6, h: 8, minClouds: 16, maxClouds: 20 },
];

export const sunpathObjects = {
  S: 'Sonnenblume',
  K: 'Kristall',
  T: 'Baum',
  '': 'Leer',
};

function makeRng(seed) {
  let state = seed >>> 0;
  state = Math.imul(state ^ (state >>> 16), 2246822519) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
  state ^= state >>> 16;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const shuffle = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  return { next, int, shuffle };
}

function buildGridFromCloudsAndSolution(w, h, clouds, solution) {
  const rays = traceAllRays(w, h, clouds);
  const targets = {};
  for (const ray of rays) {
    targets[ray.id] = evaluateRay(ray, solution).count;
  }
  const inventory = { S: 0, K: 0, T: 0 };
  for (let i = 0; i < w * h; i++) {
    const val = solution[i];
    if (val === 'S' || val === 'K' || val === 'T') inventory[val]++;
  }
  return { w, h, clouds, rays, targets, inventory, solution };
}

export function mirrorSunpath(grid, cycle) {
  if (!cycle) return grid;
  const { w, h, clouds, solution } = grid;
  const flipX = Boolean(cycle & 1);
  const flipY = Boolean(cycle & 2);
  const invertSlash = flipX !== flipY;
  const n = w * h;
  const nextClouds = new Array(n).fill('');
  const nextSolution = new Array(n).fill('');

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = flipX ? w - 1 - x : x;
      const ny = flipY ? h - 1 - y : y;
      const src = y * w + x;
      const dst = ny * w + nx;
      const c = clouds[src];
      if (c === '/' || c === '\\') {
        nextClouds[dst] = invertSlash ? (c === '/' ? '\\' : '/') : c;
      } else {
        nextSolution[dst] = solution[src];
      }
    }
  }

  return buildGridFromCloudsAndSolution(w, h, nextClouds, nextSolution);
}

function buildPuzzleData(seed, level) {
  const cfg = sunpathLevels[level];
  if (!cfg) return null;
  const { w, h, minClouds, maxClouds } = cfg;
  const n = w * h;
  const minPerType = level === 0 ? 2 : 3;
  const maxInnerAttempts = level === 2 ? 260 : 180;

  for (let attempt = 0; attempt < maxInnerAttempts; attempt++) {
    const attemptSeed = (seed ^ Math.imul(attempt + 1, 2654435761)) >>> 0;
    const rng = makeRng(attemptSeed);

    const cloudCount = rng.int(minClouds, maxClouds);
    const indices = Array.from({ length: n }, (_, i) => i);
    rng.shuffle(indices);

    const clouds = new Array(n).fill('');
    for (let k = 0; k < cloudCount; k++) {
      clouds[indices[k]] = rng.next() < 0.5 ? '/' : '\\';
    }

    // Ensure every row and every column has at least one empty cell
    let blockedLine = false;
    for (let y = 0; y < h && !blockedLine; y++) {
      let empty = 0;
      for (let x = 0; x < w; x++) if (!clouds[y * w + x]) empty++;
      if (empty === 0) blockedLine = true;
    }
    for (let x = 0; x < w && !blockedLine; x++) {
      let empty = 0;
      for (let y = 0; y < h; y++) if (!clouds[y * w + x]) empty++;
      if (empty === 0) blockedLine = true;
    }
    if (blockedLine) continue;

    const emptyCells = indices.slice(cloudCount);
    const solution = new Array(n).fill('');

    // Ensure balanced object distribution (each type >= minPerType)
    const counts = { S: 0, K: 0, T: 0 };
    for (let k = 0; k < emptyCells.length; k++) {
      const obj = k < minPerType * 3
        ? SUNPATH_OBJECTS[k % 3]
        : SUNPATH_OBJECTS[Math.floor(rng.next() * 3)];
      solution[emptyCells[k]] = obj;
      counts[obj]++;
    }

    const grid = buildGridFromCloudsAndSolution(w, h, clouds, solution);

    // Ensure at least half of rays hit a cloud so rainbow mechanics are rich
    const cloudRays = grid.rays.filter(r => r.hasCloud).length;
    if (cloudRays < Math.floor(grid.rays.length * 0.5)) continue;

    // Certify pure deterministic solvability
    const board = sunpathModel(grid);
    const result = deduceSunpath(board);
    if (result.contradiction || result.stuck) continue;

    let matches = true;
    for (const cell of emptyCells) {
      if (bitToObj(board.masks[cell]) !== solution[cell]) {
        matches = false;
        break;
      }
    }
    if (!matches) continue;

    return {
      ...grid,
      level,
      rating: {
        clouds: cloudCount,
        empty: emptyCells.length,
        fraction: cloudCount / n,
        rules: result.rules,
      },
    };
  }

  return null;
}

export function sunpathCandidate(seed, level = 0) {
  return buildPuzzleData(seed, level);
}

export function sunpathFromRecipe(layout, level = 0, cycle = 0) {
  const base = buildPuzzleData(layout.seed, level);
  if (!base) return null;
  if (!cycle) return base;
  const mirrored = mirrorSunpath(base, cycle);
  return { ...mirrored, level, rating: base.rating };
}

export function sunpathPuzzle(day, level = 0) {
  const recipe = dailyRecipe('sunpath', day, level);
  return recipe ? sunpathFromRecipe(recipe, level) : null;
}

export function sunpathSolved(grid, entries) {
  const { w, h, clouds, rays, targets, inventory } = grid;
  const counts = { S: 0, K: 0, T: 0 };

  for (let i = 0; i < w * h; i++) {
    if (clouds[i]) continue;
    const val = entries?.[i] ?? '';
    if (val !== 'S' && val !== 'K' && val !== 'T') return false;
    counts[val]++;
  }

  for (const obj of SUNPATH_OBJECTS) {
    if (counts[obj] !== inventory[obj]) return false;
  }

  for (const ray of rays) {
    if (evaluateRay(ray, entries).count !== targets[ray.id]) return false;
  }

  return true;
}

export function sunpathError(grid, entries) {
  const { w, h, clouds, solution } = grid;
  for (let i = 0; i < w * h; i++) {
    if (clouds[i]) continue;
    const val = entries?.[i] ?? '';
    if (!val) continue;
    if (val !== solution[i]) {
      return {
        cell: i,
        cells: [i],
        message: `Prüfe ${OBJECT_NAMES[val]} auf ${cellLabel(i, w)}.`,
      };
    }
  }
  return null;
}

export function sunpathHint(grid, entries) {
  const board = sunpathModel(grid, entries);
  const result = deduceSunpath(board, { stopOnFirstPlacement: true });
  if (result.contradiction || !result.moves.length) return null;

  const last = result.moves[result.moves.length - 1];
  if (last.value) {
    const steps = result.moves.length > 1
      ? result.moves.map(m => m.reason)
      : [];
    return {
      cell: last.cell,
      cells: last.cells ?? [last.cell],
      rayIds: last.rayIds ?? [],
      value: last.value,
      rule: last.rule,
      reason: last.reason,
      steps,
    };
  }

  // Fallback: return first elimination if no cell resolved in one chain
  const first = result.moves[0];
  return {
    cell: first.cell,
    cells: first.cells ?? [first.cell],
    rayIds: first.rayIds ?? [],
    value: '',
    removed: bitToObj(first.removedBit),
    rule: first.rule,
    reason: first.reason,
    steps: [],
  };
}
