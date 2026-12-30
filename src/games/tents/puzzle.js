import { dailyRecipe } from '../../shared/calendar.js';
import { levels } from '../../shared/levels.js';
import { makeRng } from '../../shared/prng.js';
import { deduceTents, orthoNeighbors, tentsHint, tentsModel, touchNeighbors } from './deductions.js';

export { tentsHint };

export const tentsStates = {
  T: 'Zelt',
  X: 'Gras (×)',
};

/**
 * Checks whether a perfect 1-to-1 orthogonal matching exists between `trees` and `tents`.
 */
export function hasPerfectMatching(w, h, trees, tents) {
  if (trees.length !== tents.length) return false;
  const tentIndex = new Map(tents.map((c, i) => [c, i]));
  const adj = trees.map(t =>
    orthoNeighbors(w, h, t).map(nb => tentIndex.get(nb)).filter(i => i !== undefined),
  );
  const matchTent = new Int32Array(tents.length).fill(-1);

  const dfs = (u, seen) => {
    for (const v of adj[u]) {
      if (seen[v]) continue;
      seen[v] = 1;
      if (matchTent[v] === -1 || dfs(matchTent[v], seen)) {
        matchTent[v] = u;
        return true;
      }
    }
    return false;
  };

  for (let u = 0; u < trees.length; u++) {
    const seen = new Uint8Array(tents.length);
    if (!dfs(u, seen)) return false;
  }
  return true;
}

/**
 * Deterministically generates a candidate Zeltplatz (Tents & Trees) puzzle for the given seed and level.
 * Uses standard grid dimensions from `levels.js`: 6×8, 8×10, 12×14.
 * Guarantees no empty rows or columns (every row and column contains at least one tree or tent).
 */
export function tentsCandidate(seed, level = 0) {
  const { w, h } = levels[level];
  const n = w * h;
  const rand = makeRng(seed);

  // Target tent density (~18-21% of cells)
  const targetTents = Math.max(
    Math.ceil(Math.max(w, h) * 0.9),
    Math.round(n * (level === 0 ? 0.21 : level === 1 ? 0.20 : 0.19)),
  );

  // Shuffle all cells and greedily place non-touching tents that each have room for a distinct adjacent tree.
  const order = rand.shuffleInPlace(Array.from({ length: n }, (_, i) => i));

  const tentSet = new Set();
  const treeSet = new Set();
  const blockedForTent = new Set();
  const pairs = [];

  for (const cell of order) {
    if (tentSet.size >= targetTents) break;
    if (blockedForTent.has(cell) || treeSet.has(cell)) continue;
    const candidates = orthoNeighbors(w, h, cell).filter(
      nb => !tentSet.has(nb) && !treeSet.has(nb),
    );
    if (candidates.length === 0) continue;
    const tree = rand.pick(candidates);
    tentSet.add(cell);
    treeSet.add(tree);
    pairs.push([tree, cell]);
    blockedForTent.add(cell);
    for (const nb of touchNeighbors(w, h, cell)) blockedForTent.add(nb);
  }

  if (tentSet.size < Math.max(5, Math.floor(targetTents * 0.75))) return null;

  // Enforce no empty rows or columns: every row and column must contain at least one tree or tent.
  const rowHas = new Uint8Array(h);
  const colHas = new Uint8Array(w);
  for (const c of tentSet) {
    rowHas[Math.floor(c / w)] = 1;
    colHas[c % w] = 1;
  }
  for (const t of treeSet) {
    rowHas[Math.floor(t / w)] = 1;
    colHas[t % w] = 1;
  }
  if (rowHas.some(v => v === 0) || colHas.some(v => v === 0)) return null;

  const trees = [...treeSet].sort((a, b) => a - b);
  const solution = new Uint8Array(n);
  const rowClues = new Array(h).fill(0);
  const colClues = new Array(w).fill(0);
  for (const c of tentSet) {
    solution[c] = 1;
    rowClues[Math.floor(c / w)]++;
    colClues[c % w]++;
  }

  const grid = { w, h, n, trees, treeSet, rowClues, colClues, solution, pairs };
  const board = tentsModel(grid);
  const result = deduceTents(board);
  if (result.contradiction || result.stuck) return null;

  for (let i = 0; i < n; i++) {
    if (treeSet.has(i)) continue;
    if ((board.cells[i] === 1 ? 1 : 0) !== solution[i]) return null;
  }

  // Separate difficulty tiers: Leicht purely local, Mittel with packing/common-block, Knifflig deeper
  const expert = (result.rules.tree_line_budget ?? 0) + (result.rules.double_line_packing ?? 0);
  const advanced = (result.rules.tree_common_block ?? 0) + (result.rules.line_packing ?? 0) + expert;
  if (level === 0 && advanced > 0) return null;
  if (level === 1 && advanced < 2) return null;
  if (level === 2 && (advanced < 5 || ((result.rules.tree_common_block ?? 0) < 1 && expert < 1))) return null;

  return grid;
}

export function tentsFromRecipe(layout, level = 0, cycle = 0) {
  const base = tentsCandidate(layout.seed, level);
  if (!base) return null;
  const { w, h } = base;
  const n = w * h;
  const horizontal = cycle & 1;
  const vertical = cycle & 2;
  const mapCell = idx => {
    const x = idx % w;
    const y = Math.floor(idx / w);
    return (vertical ? h - 1 - y : y) * w + (horizontal ? w - 1 - x : x);
  };

  const trees = base.trees.map(mapCell).sort((a, b) => a - b);
  const treeSet = new Set(trees);
  const solution = new Uint8Array(n);
  const rowClues = new Array(h).fill(0);
  const colClues = new Array(w).fill(0);
  for (let i = 0; i < n; i++) {
    if (base.solution[i] === 1) {
      const m = mapCell(i);
      solution[m] = 1;
      rowClues[Math.floor(m / w)]++;
      colClues[m % w]++;
    }
  }
  const pairs = base.pairs.map(([t, c]) => [mapCell(t), mapCell(c)]);
  return { w, h, n, trees, treeSet, rowClues, colClues, solution, pairs };
}

export function tentsPuzzle(day, level = 0) {
  const layout = dailyRecipe('tents', day, level);
  return layout ? tentsFromRecipe(layout, level, 0) : null;
}

export function tentsError(grid, playerCells) {
  const { w, h, n, treeSet, rowClues, colClues, solution } = grid;
  const placedTents = [];
  for (const [k, v] of Object.entries(playerCells)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= n || treeSet.has(idx)) continue;
    if (v === 'T') placedTents.push(idx);
  }

  // 1. Touching tents
  const tentSet = new Set(placedTents);
  for (const idx of placedTents) {
    for (const nb of touchNeighbors(w, h, idx)) {
      if (tentSet.has(nb)) {
        return {
          cell: idx,
          related: [idx, nb],
          message: 'Zwei Zelte dürfen sich nicht berühren – auch nicht diagonal.',
        };
      }
    }
  }

  // 2. Tent without any adjacent tree
  for (const idx of placedTents) {
    if (!orthoNeighbors(w, h, idx).some(nb => treeSet.has(nb))) {
      return {
        cell: idx,
        related: [idx],
        message: 'Jedes Zelt muss waagerecht oder senkrecht direkt neben einem Baum stehen.',
      };
    }
  }

  // 3. Exceeded row or column count
  for (let y = 0; y < h; y++) {
    let count = 0;
    const rowTents = [];
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (tentSet.has(idx)) { count++; rowTents.push(idx); }
    }
    if (count > rowClues[y]) {
      return {
        cell: rowTents[0],
        related: rowTents,
        message: `In Zeile ${y + 1} stehen mehr als ${rowClues[y]} Zelte.`,
      };
    }
  }
  for (let x = 0; x < w; x++) {
    let count = 0;
    const colTents = [];
    for (let y = 0; y < h; y++) {
      const idx = y * w + x;
      if (tentSet.has(idx)) { count++; colTents.push(idx); }
    }
    if (count > colClues[x]) {
      return {
        cell: colTents[0],
        related: colTents,
        message: `In Spalte ${x + 1} stehen mehr als ${colClues[x]} Zelte.`,
      };
    }
  }

  // 4. Wrong placement or wrong X mark compared to unique solution
  for (const idx of placedTents) {
    if (solution[idx] !== 1) {
      return {
        cell: idx,
        related: [idx],
        message: 'Dieses Zelt führt zu einem Widerspruch – prüfe deine Eingabe.',
      };
    }
  }
  for (const [k, v] of Object.entries(playerCells)) {
    const idx = Number(k);
    if (v === 'X' && solution[idx] === 1) {
      return {
        cell: idx,
        related: [idx],
        message: 'Prüfe das markierte × – hier wird noch ein Zelt gebraucht.',
      };
    }
  }

  return null;
}

export function isTentsSolved(grid, playerCells) {
  const { w, h, n, trees, treeSet, rowClues, colClues } = grid;
  const placedTents = [];
  for (let i = 0; i < n; i++) {
    if (playerCells[i] === 'T') {
      if (treeSet.has(i)) return false;
      placedTents.push(i);
    }
  }
  if (placedTents.length !== trees.length) return false;
  const tentSet = new Set(placedTents);
  for (const idx of placedTents) {
    for (const nb of touchNeighbors(w, h, idx)) {
      if (tentSet.has(nb)) return false;
    }
  }
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) if (tentSet.has(y * w + x)) c++;
    if (c !== rowClues[y]) return false;
  }
  for (let x = 0; x < w; x++) {
    let c = 0;
    for (let y = 0; y < h; y++) if (tentSet.has(y * w + x)) c++;
    if (c !== colClues[x]) return false;
  }
  return hasPerfectMatching(w, h, trees, placedTents);
}
