import { levels } from '../../shared/levels.js';
import { dailyRecipe } from '../../shared/calendar.js';
import { aquariumModel, deduceAquarium } from './deductions.js';
import { makeRng } from '../../shared/prng.js';

export const aquariumStates = {
  W: 'Wasser',
  X: 'Leer (×)',
  '': 'Offen',
};

const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

function buildNeighbors(w, h) {
  const n = w * h;
  return Array.from({ length: n }, (_, i) => {
    const list = [];
    const x = i % w;
    const y = Math.floor(i / w);
    if (y > 0) list.push(i - w);
    if (x < w - 1) list.push(i + 1);
    if (y < h - 1) list.push(i + w);
    if (x > 0) list.push(i - 1);
    return list;
  });
}

function buildTanks(rng, w, h, level) {
  const n = w * h;
  const neighbors = buildNeighbors(w, h);
  const sizeBand = [
    { min: 3, max: 6 },
    { min: 3, max: 7 },
    { min: 4, max: 9 },
  ][level];

  const tanks = new Int16Array(n).fill(-1);
  const tankCells = [];

  while (true) {
    const free = [];
    for (let i = 0; i < n; i++) {
      if (tanks[i] === -1) free.push(i);
    }
    if (!free.length) break;

    const frontier = free.filter(i => neighbors[i].some(nb => tanks[nb] !== -1));
    const start = rng.pick(frontier.length ? frontier : free);
    const id = tankCells.length;
    const cells = [start];
    tanks[start] = id;
    tankCells.push(cells);

    const targetSize = rng.int(sizeBand.min, sizeBand.max);
    while (cells.length < targetSize) {
      const growth = [];
      for (const c of cells) {
        for (const nb of neighbors[c]) {
          if (tanks[nb] === -1 && !growth.includes(nb)) growth.push(nb);
        }
      }
      if (!growth.length) break;
      const nextCell = rng.pick(growth);
      tanks[nextCell] = id;
      cells.push(nextCell);
    }
  }

  // Merge any single-cell tank into its smallest neighboring tank so every tank has >= 2 cells.
  for (let t = 0; t < tankCells.length; t++) {
    if (tankCells[t].length !== 1) continue;
    const cell = tankCells[t][0];
    let bestNbTank = -1;
    let bestSize = Infinity;
    for (const nb of neighbors[cell]) {
      const nt = tanks[nb];
      if (nt !== t && tankCells[nt].length > 0 && tankCells[nt].length < bestSize) {
        bestSize = tankCells[nt].length;
        bestNbTank = nt;
      }
    }
    if (bestNbTank !== -1) {
      tanks[cell] = bestNbTank;
      tankCells[bestNbTank].push(cell);
      tankCells[t] = [];
    }
  }

  // Compact tank IDs cleanly.
  const compactCells = [];
  const compactTanks = new Int16Array(n);
  for (const cells of tankCells) {
    if (!cells.length) continue;
    cells.sort((a, b) => a - b);
    const id = compactCells.length;
    for (const c of cells) compactTanks[c] = id;
    compactCells.push(cells);
  }

  return { tanks: Array.from(compactTanks), tankCells: compactCells };
}

function buildPuzzleData(seed, level) {
  const { w, h } = levels[level];
  const n = w * h;
  const maxInnerAttempts = 120;

  for (let attempt = 0; attempt < maxInnerAttempts; attempt++) {
    const attemptSeed = (seed ^ Math.imul(attempt + 1, 2654435761)) >>> 0;
    const rng = makeRng(attemptSeed);
    const { tanks, tankCells } = buildTanks(rng, w, h, level);

    // Assign a gravity-valid water level to each tank.
    const solution = new Uint8Array(n); // 1 = water, 0 = empty
    let waterCount = 0;
    let partialTanks = 0;

    for (let t = 0; t < tankCells.length; t++) {
      const cells = tankCells[t];
      const rowSet = new Set(cells.map(c => Math.floor(c / w)));
      const rows = [...rowSet].sort((a, b) => a - b);
      // Possible water levels: each row y in rows (water for >= y), plus h (all empty).
      const choices = [...rows, h];
      const chosenLevel = rng.pick(choices);
      if (chosenLevel > rows[0] && chosenLevel < h) partialTanks++;
      for (const c of cells) {
        if (Math.floor(c / w) >= chosenLevel) {
          solution[c] = 1;
          waterCount++;
        }
      }
    }

    const fillRatio = waterCount / n;
    if (fillRatio < 0.36 || fillRatio > 0.66) continue;
    if (partialTanks < Math.max(2, Math.floor(tankCells.length * 0.2))) continue;

    const rowTargets = Array.from({ length: h }, (_, y) => {
      let sum = 0;
      for (let x = 0; x < w; x++) sum += solution[y * w + x];
      return sum;
    });
    if (rowTargets.some(sum => sum === 0 || sum === w)) continue;
    const colTargets = Array.from({ length: w }, (_, x) => {
      let sum = 0;
      for (let y = 0; y < h; y++) sum += solution[y * w + x];
      return sum;
    });
    if (colTargets.some(sum => sum === 0 || sum === h)) continue;

    const grid = {
      w,
      h,
      tanks,
      tankCells,
      rowTargets,
      colTargets,
      solution: Array.from(solution),
    };

    const board = aquariumModel(grid);
    const result = deduceAquarium(board);
    if (result.contradiction || result.stuck) continue;

    let matches = true;
    for (let i = 0; i < n; i++) {
      if ((board.cells[i] === 1 ? 1 : 0) !== solution[i]) {
        matches = false;
        break;
      }
    }
    if (!matches) continue;

    const deepRules =
      (result.rules.rowSubsetSum ?? 0) +
      (result.rules.columnTankCombination ?? 0) +
      (result.rules.tankLevelBounds ?? 0);
    const structuralRules = (result.rules.columnTankGravity ?? 0) + deepRules;
    const advancedRules = (result.rules.rowTankSlice ?? 0) + structuralRules;

    if (level === 0 && deepRules > 0) continue;
    if (level === 1 && structuralRules < 1) continue;
    if (level === 2 && (deepRules < 1 || structuralRules < 3)) continue;

    return {
      ...grid,
      rating: {
        fillRatio,
        tankCount: tankCells.length,
        partialTanks,
        advancedRules,
        rules: result.rules,
        moves: result.moves.length,
      },
    };
  }

  return null;
}

/**
 * Generates a deterministic Aquarium puzzle candidate for the given seed and level.
 * Returns null if no deductively complete puzzle is found for this seed.
 */
export function aquariumCandidate(seed, level = 0) {
  return buildPuzzleData(seed, level);
}

/**
 * Reconstructs an Aquarium puzzle from a daily recipe layout ({ seed, flip }).
 * Horizontal mirroring preserves gravity; vertical mirroring is not used for Aquarium.
 */
export function aquariumFromRecipe(layout, level = 0) {
  const base = buildPuzzleData(layout.seed, level);
  if (!base) return null;
  if (!layout.flip) return base;

  const { w, h } = base;
  const n = w * h;
  const tanks = new Array(n);
  const solution = new Array(n);
  const tankCells = Array.from({ length: base.tankCells.length }, () => []);

  for (let i = 0; i < n; i++) {
    const mapped = layout.flip(i);
    const t = base.tanks[i];
    tanks[mapped] = t;
    solution[mapped] = base.solution[i];
    tankCells[t].push(mapped);
  }
  for (const cells of tankCells) cells.sort((a, b) => a - b);

  const rowTargets = Array.from({ length: h }, (_, y) => {
    let sum = 0;
    for (let x = 0; x < w; x++) sum += solution[y * w + x];
    return sum;
  });
  const colTargets = Array.from({ length: w }, (_, x) => {
    let sum = 0;
    for (let y = 0; y < h; y++) sum += solution[y * w + x];
    return sum;
  });

  return {
    w,
    h,
    tanks,
    tankCells,
    rowTargets,
    colTargets,
    solution,
    rating: base.rating,
  };
}

/**
 * Loads the daily Aquarium puzzle for a date string and level index.
 */
export function aquariumPuzzle(day, level = 0) {
  const recipe = dailyRecipe('aquarium', day, level);
  return recipe ? aquariumFromRecipe(recipe, level) : null;
}

/**
 * Returns true when the player's water entries match the solved Aquarium board.
 * Marking empty cells with 'X' is optional for winning.
 */
export function aquariumSolved(grid, entries = {}) {
  const n = grid.w * grid.h;
  for (let i = 0; i < n; i++) {
    const isWater = entries[i] === 'W';
    if (isWater !== (grid.solution[i] === 1)) return false;
  }
  return true;
}

/**
 * Checks the player's current entries against the unique solution.
 * Returns { cell, message } for the first wrong entry, or null if everything so far is consistent.
 */
export function aquariumError(grid, entries = {}) {
  const { w, solution } = grid;
  for (const [key, val] of Object.entries(entries)) {
    if (val !== 'W' && val !== 'X') continue;
    const cell = Number(key);
    const shouldBeWater = solution[cell] === 1;
    if (val === 'W' && !shouldBeWater) {
      return {
        cell,
        message: `Prüfe das Wasser in ${positionText(cell, w)} – dieses Feld bleibt leer.`,
      };
    }
    if (val === 'X' && shouldBeWater) {
      return {
        cell,
        message: `Prüfe das × in ${positionText(cell, w)} – hier muss Wasser stehen.`,
      };
    }
  }
  return null;
}

/**
 * Computes the next purely deductive hint from the player's visible board state
 * without consulting grid.solution.
 */
const TRIVIAL_AQUARIUM_EMPTY_RULES = new Set(['gravity', 'lineComplete']);

export function aquariumHint(grid, entries = {}) {
  const board = aquariumModel(grid, entries);
  const maxIters = board.n * 2 + 10;
  let fallback = null;
  for (let i = 0; i < maxIters; i++) {
    const result = deduceAquarium(board, { stopAfterFirst: true });
    if (result.contradiction || !result.moves.length) break;
    const move = result.moves[0];
    if (move.value === -1 && TRIVIAL_AQUARIUM_EMPTY_RULES.has(move.rule)) {
      if (!fallback) fallback = move;
      continue;
    }
    return {
      cell: move.cell,
      cells: move.cells,
      value: move.value === 1 ? 'W' : 'X',
      rule: move.rule,
      reason: move.reason,
    };
  }
  return fallback
    ? {
        cell: fallback.cell,
        cells: fallback.cells,
        value: fallback.value === 1 ? 'W' : 'X',
        rule: fallback.rule,
        reason: fallback.reason,
      }
    : null;
}
