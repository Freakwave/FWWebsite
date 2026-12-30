import { dailyRecipe } from '../../shared/calendar.js';
import { levels } from '../../shared/levels.js';
import { makeRng } from '../../shared/prng.js';
import {
  deduceKuromasu,
  kuromasuHint,
  kuromasuModel,
  kuromasuOrtho,
} from './deductions.js';

export { kuromasuHint };

export const kuromasuStates = {
  H: 'Heuballen',
  X: 'Freie Wiese (×)',
};

const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function isWhiteConnected(w, h, n, isBale) {
  let start = -1;
  let totalWhite = 0;
  for (let i = 0; i < n; i++) {
    if (!isBale[i]) {
      totalWhite++;
      if (start === -1) start = i;
    }
  }
  if (totalWhite <= 1) return true;

  const visited = new Uint8Array(n);
  const queue = [start];
  visited[start] = 1;
  let reached = 1;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    const x = cur % w;
    const y = Math.floor(cur / w);
    if (y > 0) {
      const nb = cur - w;
      if (!visited[nb] && !isBale[nb]) { visited[nb] = 1; reached++; queue.push(nb); }
    }
    if (x + 1 < w) {
      const nb = cur + 1;
      if (!visited[nb] && !isBale[nb]) { visited[nb] = 1; reached++; queue.push(nb); }
    }
    if (y + 1 < h) {
      const nb = cur + w;
      if (!visited[nb] && !isBale[nb]) { visited[nb] = 1; reached++; queue.push(nb); }
    }
    if (x > 0) {
      const nb = cur - 1;
      if (!visited[nb] && !isBale[nb]) { visited[nb] = 1; reached++; queue.push(nb); }
    }
  }

  return reached === totalWhite;
}

export function visibleRangeFrom(w, h, isBale, idx) {
  if (isBale[idx]) return 0;
  const x0 = idx % w;
  const y0 = Math.floor(idx / w);
  let total = 1;
  for (const [dx, dy] of DIRS) {
    let x = x0 + dx;
    let y = y0 + dy;
    while (x >= 0 && y >= 0 && x < w && y < h) {
      if (isBale[y * w + x]) break;
      total++;
      x += dx;
      y += dy;
    }
  }
  return total;
}

/**
 * Deterministically generates a candidate Schäfchenblick (Kuromasu / Range) puzzle.
 * Strategy:
 * 1. Place non-adjacent hay bales (~26-30% of cells) keeping all open meadow cells connected.
 * 2. Enforce no empty rows or columns (every row & column has at least one hay bale and one meadow cell).
 * 3. Compute true sightline numbers for all open cells, then greedily prune clues while preserving
 *    pure deductive solvability by `deduceKuromasu()`.
 */
export function kuromasuCandidate(seed, level = 0) {
  const { w, h } = levels[level];
  const n = w * h;
  const rand = makeRng(seed);

  const solution = new Uint8Array(n);
  const targetRatio = level === 0 ? 0.27 : level === 1 ? 0.28 : 0.29;
  const targetBales = Math.round(n * targetRatio);

  const order = rand.shuffleInPlace(Array.from({ length: n }, (_, i) => i));
  let placed = 0;

  for (const idx of order) {
    if (placed >= targetBales) break;
    let adjBale = false;
    for (const nb of kuromasuOrtho(w, h, idx)) {
      if (solution[nb] === 1) { adjBale = true; break; }
    }
    if (adjBale) continue;

    solution[idx] = 1;
    if (!isWhiteConnected(w, h, n, solution)) {
      solution[idx] = 0;
      continue;
    }
    placed++;
  }

  // Enforce no empty rows or columns: every row and column must have at least one hay bale and one meadow cell
  const rowBales = new Uint8Array(h);
  const colBales = new Uint8Array(w);
  for (let i = 0; i < n; i++) {
    if (solution[i] === 1) {
      rowBales[Math.floor(i / w)]++;
      colBales[i % w]++;
    }
  }
  for (let y = 0; y < h; y++) {
    if (rowBales[y] === 0 || rowBales[y] === w) return null;
  }
  for (let x = 0; x < w; x++) {
    if (colBales[x] === 0 || colBales[x] === h) return null;
  }

  // Compute full clue values for every meadow cell
  const clues = new Uint8Array(n);
  const whiteCells = [];
  for (let i = 0; i < n; i++) {
    if (solution[i] === 0) {
      clues[i] = visibleRangeFrom(w, h, solution, i);
      whiteCells.push(i);
    }
  }

  const testSolvable = () => {
    const board = kuromasuModel({ w, h, n, clues, solution });
    const res = deduceKuromasu(board);
    if (res.contradiction || res.stuck) return null;
    for (let i = 0; i < n; i++) {
      if ((board.cells[i] === 1 ? 1 : 0) !== solution[i]) return null;
    }
    return res;
  };

  let lastRes = testSolvable();
  if (!lastRes) return null;

  // Prune redundant clues greedily in shuffled order
  const pruneOrder = rand.shuffleInPlace(whiteCells.slice());
  const minClues = Math.ceil(n * (level === 0 ? 0.22 : level === 1 ? 0.19 : 0.17));
  let clueCount = whiteCells.length;

  // Fast batch pre-prune on larger boards to keep generation snappy
  let cursor = 0;
  const batchSize = level === 2 ? 8 : level === 1 ? 4 : 2;
  while (cursor + batchSize <= pruneOrder.length && clueCount - batchSize >= minClues) {
    const batch = pruneOrder.slice(cursor, cursor + batchSize);
    const saved = batch.map(i => clues[i]);
    for (const i of batch) clues[i] = 0;
    const res = testSolvable();
    if (res) {
      lastRes = res;
      clueCount -= batchSize;
      cursor += batchSize;
    } else {
      for (let j = 0; j < batch.length; j++) clues[batch[j]] = saved[j];
      break;
    }
  }

  for (let k = cursor; k < pruneOrder.length; k++) {
    if (clueCount <= minClues) break;
    const ci = pruneOrder[k];
    if (clues[ci] === 0) continue;
    const saved = clues[ci];
    clues[ci] = 0;
    const res = testSolvable();
    if (res) {
      lastRes = res;
      clueCount--;
    } else {
      clues[ci] = saved;
    }
  }

  // Ensure a crisp clue density ceiling so boards stay clean and readable
  const maxClues = Math.ceil(n * (level === 0 ? 0.38 : level === 1 ? 0.34 : 0.32));
  if (clueCount > maxClues) return null;

  // On Mittel/Knifflig require non-trivial deductions (strict daily tier filters live in build/generate-puzzles.js)
  if (level >= 1) {
    const nonTrivial = (lastRes.rules.clue_overflow_block ?? 0)
      + (lastRes.rules.connectivity_articulation ?? 0)
      + (lastRes.rules.clue_corner_diagonal ?? 0);
    if (nonTrivial < (level === 2 ? 4 : 1)) return null;
  }

  return { w, h, n, clues, solution, rating: { rules: lastRes.rules } };
}

export function kuromasuFromRecipe(layout, level = 0, cycle = 0) {
  const base = kuromasuCandidate(layout.seed, level);
  if (!base) return null;
  const { w, h, n } = base;
  const horizontal = cycle & 1;
  const vertical = cycle & 2;
  const mapCell = idx => {
    const x = idx % w;
    const y = Math.floor(idx / w);
    return (vertical ? h - 1 - y : y) * w + (horizontal ? w - 1 - x : x);
  };

  const clues = new Uint8Array(n);
  const solution = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const m = mapCell(i);
    clues[m] = base.clues[i];
    solution[m] = base.solution[i];
  }
  return { w, h, n, clues, solution };
}

export function kuromasuPuzzle(day, level = 0) {
  const layout = dailyRecipe('kuromasu', day, level);
  return layout ? kuromasuFromRecipe(layout, level, 0) : null;
}

export function computeKuromasuState(grid, playerCells) {
  const { w, h, n, clues } = grid;
  const isBale = new Uint8Array(n);
  const bales = [];
  for (let i = 0; i < n; i++) {
    if (clues[i] === 0 && playerCells[i] === 'H') {
      isBale[i] = 1;
      bales.push(i);
    }
  }

  const conflicting = new Set();
  for (const b of bales) {
    for (const nb of kuromasuOrtho(w, h, b)) {
      if (isBale[nb]) {
        conflicting.add(b);
        conflicting.add(nb);
      }
    }
  }

  const connected = isWhiteConnected(w, h, n, isBale);
  const clueStatus = new Map();
  for (let i = 0; i < n; i++) {
    if (clues[i] > 0) {
      const seen = visibleRangeFrom(w, h, isBale, i);
      clueStatus.set(i, {
        target: clues[i],
        seen,
        complete: seen === clues[i],
        tooSmall: seen < clues[i],
      });
    }
  }

  return { isBale, bales, conflicting, connected, clueStatus };
}

export function kuromasuError(grid, playerCells) {
  const { w, h, n, clues, solution } = grid;
  const { bales, conflicting, connected, clueStatus } = computeKuromasuState(grid, playerCells);

  // 1. Two hay bales orthogonally adjacent
  if (conflicting.size > 0) {
    const arr = [...conflicting];
    return {
      cell: arr[0],
      related: arr,
      message: 'Zwei Heuballen dürfen nicht direkt nebeneinander liegen.',
    };
  }

  // 2. Disconnected meadow
  if (!connected) {
    return {
      cell: bales[0] ?? 0,
      related: bales,
      message: 'Die freien Wiesenfelder müssen alle miteinander verbunden bleiben.',
    };
  }

  // 3. Clue sightline already too small (blocked off too tightly)
  for (const [ci, st] of clueStatus.entries()) {
    if (st.tooSmall) {
      return {
        cell: ci,
        related: [ci],
        message: `Dieses Schäfchen (${st.target}) sieht nur noch ${st.seen} Wiesenfelder – zu viele Heuballen blockieren die Sicht.`,
      };
    }
  }

  // 4. Wrong hay bale or wrong X mark against true solution
  for (const idx of bales) {
    if (solution[idx] !== 1) {
      return {
        cell: idx,
        related: [idx],
        message: 'Dieser Heuballen führt zu einem Widerspruch – prüfe deine Eingabe.',
      };
    }
  }
  for (const [k, v] of Object.entries(playerCells)) {
    const idx = Number(k);
    if (v === 'X' && clues[idx] === 0 && solution[idx] === 1) {
      return {
        cell: idx,
        related: [idx],
        message: 'Prüfe das markierte × – auf dieses Feld gehört noch ein Heuballen.',
      };
    }
  }

  return null;
}

export function isKuromasuSolved(grid, playerCells) {
  const { conflicting, connected, clueStatus } = computeKuromasuState(grid, playerCells);
  if (conflicting.size > 0 || !connected) return false;
  for (const st of clueStatus.values()) {
    if (!st.complete) return false;
  }
  return true;
}
