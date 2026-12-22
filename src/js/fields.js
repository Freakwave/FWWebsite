import { levels } from './levels.js';
import { dailyRecipe } from './calendar.js';
import { deduceFields, fieldsModel } from './fields-deductions.js';

export const fieldColors = {
  G: 'Grün',
  B: 'Blau',
  '': 'Leer',
};

const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

function makeRng(seed) {
  let state = seed >>> 0;
  state = Math.imul(state ^ (state >>> 16), 2246822519) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
  state ^= state >>> 16;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pick = items => items[Math.floor(next() * items.length)];
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const shuffle = items => {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  return { next, pick, int, shuffle };
}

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

function buildPartition(seed, level) {
  const { w, h } = levels[level];
  const n = w * h;
  const neighbors = buildNeighbors(w, h);
  const sizeBands = [
    { min: 2, max: 5, cap: 7 },
    { min: 2, max: 6, cap: 9 },
    { min: 2, max: 7, cap: 11 },
  ][level];

  for (let attempt = 0; attempt < 80; attempt++) {
    const layoutSeed = (seed ^ Math.imul(attempt + 1, 2654435761)) >>> 0;
    const rng = makeRng(layoutSeed);
    const regionOf = new Int16Array(n).fill(-1);
    const colorOf = new Uint8Array(n); // 1 = G, 2 = B
    const regions = [];
    const colorCounts = [0, 0, 0];

    const unassigned = () => {
      const list = [];
      for (let i = 0; i < n; i++) if (regionOf[i] === -1) list.push(i);
      return list;
    };

    const touchesOtherRegionOfColor = (cell, col, ownRegionId) => {
      for (const nb of neighbors[cell]) {
        if (colorOf[nb] === col && regionOf[nb] !== ownRegionId) return true;
      }
      return false;
    };

    while (true) {
      const free = unassigned();
      if (!free.length) break;

      // Prefer cells adjacent to an already-placed region for organic packing.
      const frontier = free.filter(i => neighbors[i].some(nb => regionOf[nb] !== -1));
      const start = rng.pick(frontier.length ? frontier : free);

      const adjG = new Set();
      const adjB = new Set();
      for (const nb of neighbors[start]) {
        if (colorOf[nb] === 1) adjG.add(regionOf[nb]);
        else if (colorOf[nb] === 2) adjB.add(regionOf[nb]);
      }

      // If adjacent to both colors, absorb into a color with only 1 adjacent region if possible.
      if (adjG.size > 0 && adjB.size > 0) {
        const safe = [];
        if (adjG.size === 1) safe.push(...adjG);
        if (adjB.size === 1) safe.push(...adjB);
        const pool = safe.length ? safe : [...adjG, ...adjB];
        const target = pool.map(id => regions[id]).sort((a, b) => a.cells.length - b.cells.length)[0];
        regionOf[start] = target.id;
        colorOf[start] = target.color;
        target.cells.push(start);
        colorCounts[target.color]++;
        continue;
      }

      let col;
      if (adjG.size > 0) col = 2;
      else if (adjB.size > 0) col = 1;
      else col = colorCounts[1] <= colorCounts[2] ? 1 : 2;

      const id = regions.length;
      const region = { id, color: col, cells: [start] };
      regions.push(region);
      regionOf[start] = id;
      colorOf[start] = col;
      colorCounts[col]++;

      const targetSize = rng.next() < 0.12 ? 1 : rng.int(sizeBands.min, sizeBands.max);
      while (region.cells.length < targetSize) {
        const growth = [];
        for (const cell of region.cells) {
          for (const nb of neighbors[cell]) {
            if (regionOf[nb] === -1 && !touchesOtherRegionOfColor(nb, col, id) && !growth.includes(nb)) {
              growth.push(nb);
            }
          }
        }
        if (!growth.length) break;
        const nextCell = rng.pick(growth);
        regionOf[nextCell] = id;
        colorOf[nextCell] = col;
        region.cells.push(nextCell);
        colorCounts[col]++;
      }
    }

    // Recompute maximal connected components of colorOf so same-colored fields never touch.
    const finalRegionOf = new Int16Array(n).fill(-1);
    const finalRegions = [];
    const queue = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      if (finalRegionOf[i] !== -1) continue;
      const col = colorOf[i];
      const rid = finalRegions.length;
      const cells = [];
      let head = 0, tail = 0;
      queue[tail++] = i;
      finalRegionOf[i] = rid;
      while (head < tail) {
        const cur = queue[head++];
        cells.push(cur);
        for (const nb of neighbors[cur]) {
          if (colorOf[nb] === col && finalRegionOf[nb] === -1) {
            finalRegionOf[nb] = rid;
            queue[tail++] = nb;
          }
        }
      }
      finalRegions.push({ id: rid, color: col, cells });
    }

    const greenRatio = colorCounts[1] / n;
    const maxRegion = Math.max(...finalRegions.map(r => r.cells.length));
    const ones = finalRegions.filter(r => r.cells.length === 1).length;
    if (greenRatio < 0.38 || greenRatio > 0.62) continue;
    if (maxRegion > sizeBands.cap) continue;
    if (ones > Math.max(2, Math.floor(finalRegions.length * 0.2))) continue;

    const solution = Array.from(colorOf, c => (c === 1 ? 'G' : 'B'));
    return { w, h, neighbors, solution, regions: finalRegions, regionOf: finalRegionOf, rng };
  }
  throw new Error(`Could not generate a balanced fields partition for seed ${seed}`);
}

function verifyPure(grid) {
  const board = fieldsModel(grid);
  const result = deduceFields(board);
  if (result.contradiction || result.stuck) return { ok: false, board, result };
  for (let i = 0; i < board.n; i++) {
    const expected = grid.solution[i] === 'G' ? 1 : 2;
    if (board.colors[i] !== expected) return { ok: false, board, result };
  }
  return { ok: true, board, result };
}

export function fieldsCandidate(seed, level) {
  const { w, h, neighbors, solution, regions, regionOf, rng } = buildPartition(seed, level);
  const n = w * h;

  // Initial clue placement: one cell per region.
  const clueCells = regions.map(r => rng.pick(r.cells));

  const makeGrid = (cells, mysterySet = new Set()) => {
    const clues = cells
      .map((cell, idx) => ({
        cell,
        color: regions[idx].color === 1 ? 'G' : 'B',
        size: mysterySet.has(idx) ? null : regions[idx].cells.length,
      }))
      .sort((a, b) => a.cell - b.cell);
    return { w, h, neighbors, clues, solution };
  };

  let grid = makeGrid(clueCells);
  let check = verifyPure(grid);

  // If stuck, iteratively relocate clues inside unresolved regions to break ambiguity.
  for (let iter = 0; !check.ok && iter < 40; iter++) {
    const unresolvedRegions = new Set();
    for (let i = 0; i < n; i++) {
      if (check.board.colors[i] === 0) {
        unresolvedRegions.add(regionOf[i]);
        for (const nb of neighbors[i]) unresolvedRegions.add(regionOf[nb]);
      }
    }
    const movable = [...unresolvedRegions].filter(rid => regions[rid].cells.length > 1);
    if (!movable.length) break;

    let bestCells = null;
    let bestResolved = check.board.colors.filter(Boolean).length;
    for (const rid of rng.shuffle(movable).slice(0, 6)) {
      const alt = rng.pick(regions[rid].cells.filter(c => c !== clueCells[rid]));
      const nextCells = clueCells.slice();
      nextCells[rid] = alt;
      const nextGrid = makeGrid(nextCells);
      const nextCheck = verifyPure(nextGrid);
      if (nextCheck.ok) {
        clueCells[rid] = alt;
        grid = nextGrid;
        check = nextCheck;
        bestCells = null;
        break;
      }
      const count = nextCheck.board.colors.filter(Boolean).length;
      if (count > bestResolved) {
        bestResolved = count;
        bestCells = { rid, alt, grid: nextGrid, check: nextCheck };
      }
    }
    if (bestCells) {
      clueCells[bestCells.rid] = bestCells.alt;
      grid = bestCells.grid;
      check = bestCells.check;
    } else if (!check.ok) {
      // Random perturbation among movable unresolved regions to escape plateau.
      const rid = rng.pick(movable);
      clueCells[rid] = rng.pick(regions[rid].cells.filter(c => c !== clueCells[rid]));
      grid = makeGrid(clueCells);
      check = verifyPure(grid);
    }
  }

  if (!check.ok) {
    return null;
  }

  // Optionally introduce Mystery Fields ('?') on Mittel and Knifflig while preserving pure solvability.
  const mysteryLimit = [0, 2, 4][level];
  const mysterySet = new Set();
  if (mysteryLimit > 0) {
    const candidates = rng.shuffle(regions.map(r => r.id).filter(rid => regions[rid].cells.length >= 2)).slice(0, 12);
    for (const rid of candidates) {
      if (mysterySet.size >= mysteryLimit) break;
      mysterySet.add(rid);
      const nextGrid = makeGrid(clueCells, mysterySet);
      const nextCheck = verifyPure(nextGrid);
      if (nextCheck.ok) {
        grid = nextGrid;
        check = nextCheck;
      } else {
        mysterySet.delete(rid);
      }
    }
  }

  const greenRatio = solution.filter(c => c === 'G').length / n;
  grid.clueCodes = grid.clues.map(c => (c.size === null ? c.cell + n : c.cell));
  grid.rating = {
    rules: check.result.rules,
    fraction: grid.clues.length / n,
    greenRatio,
    mysteryCount: mysterySet.size,
  };
  return grid;
}

export function fieldsFromRecipe({ seed, clues: clueCodes, flip }, level) {
  const { w, h, neighbors, solution: origSolution, regions, regionOf } = buildPartition(seed, level);
  const n = w * h;
  const solution = Array(n);
  for (let i = 0; i < n; i++) solution[flip(i)] = origSolution[i];

  const clues = clueCodes
    .map(code => {
      const mystery = code >= n;
      const origCell = mystery ? code - n : code;
      const cell = flip(origCell);
      return {
        cell,
        color: solution[cell],
        size: mystery ? null : regions[regionOf[origCell]].cells.length,
      };
    })
    .sort((a, b) => a.cell - b.cell);

  return { w, h, neighbors, clues, solution };
}

export function fieldsPuzzle(date, level = 0) {
  const recipe = dailyRecipe('fields', date, level);
  if (!recipe) return null;
  return fieldsFromRecipe(recipe, level);
}

export function fieldsError({ w, solution }, entries) {
  for (const [index, color] of Object.entries(entries)) {
    if (!color) continue;
    const cell = Number(index);
    if (solution[cell] !== color) {
      return { cell, message: `Prüfe deine Eingabe in ${positionText(cell, w)}.` };
    }
  }
  return null;
}

export function fieldsSolved({ clues, solution }, entries) {
  const clueMap = new Map(clues.map(c => [c.cell, c.color]));
  return solution.every((expected, cell) => (clueMap.get(cell) ?? entries[cell]) === expected);
}

export function fieldHint(grid, entries = {}) {
  const board = fieldsModel(grid, entries);
  const { moves, contradiction } = deduceFields(board, { maxSteps: 1 });
  if (contradiction || !moves.length) return null;
  const step = moves[0];
  return {
    cell: step.cell,
    cells: step.cells,
    color: step.colorCode,
    rule: step.name,
    reason: step.reason,
    steps: [step.reason],
  };
}
