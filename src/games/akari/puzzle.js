import { dailyRecipe } from '../../shared/calendar.js';
import { levels } from '../../shared/levels.js';
import { makeRng } from '../../shared/prng.js';
import { akariHint, akariModel, akariOrtho, deduceAkari, visibleCells } from './deductions.js';

export { akariHint };

export const akariStates = {
  L: 'Laterne',
  X: 'Markierung (×)',
};

function isWhiteConnected(w, h, walls, excludeIdx) {
  const n = w * h;
  let start = -1;
  let whiteCount = 0;
  for (let i = 0; i < n; i++) {
    if (i !== excludeIdx && walls[i] === -2) {
      if (start === -1) start = i;
      whiteCount++;
    }
  }
  if (whiteCount <= 1) return true;
  const seen = new Uint8Array(n);
  const q = [start];
  seen[start] = 1;
  for (let head = 0; head < q.length; head++) {
    for (const nb of akariOrtho(w, h, q[head])) {
      if (nb !== excludeIdx && walls[nb] === -2 && !seen[nb]) {
        seen[nb] = 1;
        q.push(nb);
      }
    }
  }
  return q.length === whiteCount;
}

function advancedRuleCount(res) {
  return (res.rules.wall_diagonal_block ?? 0) +
    (res.rules.unlit_common_blocker ?? 0) +
    (res.rules.wall_subset_diff ?? 0);
}

/**
 * Deterministically generates a candidate Laternenhof (Akari) puzzle.
 * Strategy:
 * 1. Place wall cells (~27-29% of grid) avoiding 2x2 wall blocks and keeping all white cells
 *    in a single orthogonally connected courtyard (no small isolated enclosures).
 * 2. Place a maximal non-conflicting lantern set covering all white cells.
 * 3. Assign numbers to walls matching adjacent lantern counts, then greedily remove wall numbers
 *    while preserving pure deductive solvability by `deduceAkari()`.
 * 4. Guarantee no empty rows or columns (every row and column has at least one lantern and one white cell).
 */
export function akariCandidate(seed, level = 0) {
  const { w, h } = levels[level];
  const n = w * h;
  const rand = makeRng(seed);

  const walls = new Int8Array(n).fill(-2);
  const wallRatio = level === 0 ? 0.27 : level === 1 ? 0.28 : 0.29;
  const targetWalls = Math.round(n * wallRatio);

  // Place walls avoiding 2x2 wall blocks and keeping all white cells in one connected courtyard
  const cellOrder = rand.shuffleInPlace(Array.from({ length: n }, (_, i) => i));
  let placedWalls = 0;
  for (const idx of cellOrder) {
    if (placedWalls >= targetWalls) break;
    const x = idx % w;
    const y = Math.floor(idx / w);
    // Avoid creating 2x2 wall clumps
    let makes2x2 = false;
    for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const bx = x + ox, by = y + oy;
      if (bx < 0 || by < 0 || bx + 1 >= w || by + 1 >= h) continue;
      let cnt = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const ci = (by + dy) * w + (bx + dx);
        if (ci === idx || walls[ci] !== -2) cnt++;
      }
      if (cnt === 4) { makes2x2 = true; break; }
    }
    if (makes2x2) continue;
    // Prevent isolated enclosed pockets where 1-2 lanterns would solve a disconnected area trivially
    if (!isWhiteConnected(w, h, walls, idx)) continue;
    walls[idx] = -1;
    placedWalls++;
  }

  // Place lanterns greedily on unlit white cells until every white cell is lit
  const solution = new Uint8Array(n);
  const lit = new Uint8Array(n);
  const whiteOrder = rand.shuffleInPlace(Array.from({ length: n }, (_, i) => i).filter(i => walls[i] === -2));

  for (const idx of whiteOrder) {
    if (lit[idx]) continue;
    solution[idx] = 1;
    for (const v of visibleCells(w, h, walls, idx)) lit[v] = 1;
  }

  // Enforce no empty rows or columns: every row and column must have at least one lantern and one wall
  const rowLanterns = new Uint8Array(h);
  const colLanterns = new Uint8Array(w);
  for (let i = 0; i < n; i++) {
    if (solution[i] === 1) {
      rowLanterns[Math.floor(i / w)]++;
      colLanterns[i % w]++;
    }
  }
  if (rowLanterns.some(c => c === 0) || colLanterns.some(c => c === 0)) return null;

  // Label every wall with its true adjacent lantern count
  const wallIndices = [];
  for (let i = 0; i < n; i++) {
    if (walls[i] !== -2) {
      let cnt = 0;
      for (const nb of akariOrtho(w, h, i)) if (solution[nb] === 1) cnt++;
      walls[i] = cnt;
      wallIndices.push(i);
    }
  }

  const testSolvable = () => {
    const board = akariModel({ w, h, n, walls, solution });
    const res = deduceAkari(board);
    if (res.contradiction || res.stuck) return null;
    for (let i = 0; i < n; i++) {
      if (walls[i] === -2 && (board.cells[i] === 1 ? 1 : 0) !== solution[i]) return null;
    }
    return res;
  };

  // Must be deductively solvable even before pruning
  let lastRes = testSolvable();
  if (!lastRes) return null;

  // Prune redundant wall numbers to create interesting puzzles (keep more numbers on Leicht, fewer on Mittel/Knifflig)
  const pruneOrder = rand.shuffleInPlace(wallIndices.slice());
  const minClueFraction = level === 0 ? 0.55 : level === 1 ? 0.34 : 0.28;
  const minClues = Math.ceil(wallIndices.length * minClueFraction);
  let clueCount = wallIndices.length;

  for (const wi of pruneOrder) {
    if (clueCount <= minClues) break;
    const saved = walls[wi];
    walls[wi] = -1;
    const res = testSolvable();
    if (res && (level !== 0 || advancedRuleCount(res) === 0)) {
      lastRes = res;
      clueCount--;
    } else {
      walls[wi] = saved;
    }
  }

  // Separate difficulty tiers:
  // - Leicht: purely local rules
  // - Mittel: at least 2 advanced deductions, with the first occurring before 70% of moves
  // - Knifflig: at least 3 advanced deductions including at least 1 expert rule (common blocker / wall subset diff)
  const expert = (lastRes.rules.unlit_common_blocker ?? 0) + (lastRes.rules.wall_subset_diff ?? 0);
  const advanced = advancedRuleCount(lastRes);
  const firstAdvIdx = lastRes.moves.findIndex(m =>
    m.rule === 'wall_diagonal_block' || m.rule === 'unlit_common_blocker' || m.rule === 'wall_subset_diff',
  );
  const firstAdvPct = firstAdvIdx >= 0 ? firstAdvIdx / lastRes.moves.length : 1;

  if (level === 0 && advanced > 0) return null;
  if (level === 1 && (advanced < 2 || firstAdvPct >= 0.70)) return null;
  if (level === 2 && (advanced < 3 || expert < 1)) return null;

  return { w, h, n, walls, solution };
}

export function akariFromRecipe(layout, level = 0, cycle = 0) {
  const base = akariCandidate(layout.seed, level);
  if (!base) return null;
  const { w, h, n } = base;
  const horizontal = cycle & 1;
  const vertical = cycle & 2;
  const mapCell = idx => {
    const x = idx % w;
    const y = Math.floor(idx / w);
    return (vertical ? h - 1 - y : y) * w + (horizontal ? w - 1 - x : x);
  };

  const walls = new Int8Array(n);
  const solution = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const m = mapCell(i);
    walls[m] = base.walls[i];
    solution[m] = base.solution[i];
  }
  return { w, h, n, walls, solution };
}

export function akariPuzzle(day, level = 0) {
  const layout = dailyRecipe('akari', day, level);
  return layout ? akariFromRecipe(layout, level, 0) : null;
}

export function computeAkariLighting(grid, playerCells) {
  const { w, h, n, walls } = grid;
  const lit = new Uint8Array(n);
  const conflicting = new Set();
  const lanterns = [];

  for (let i = 0; i < n; i++) {
    if (walls[i] === -2 && playerCells[i] === 'L') lanterns.push(i);
  }
  const lanternSet = new Set(lanterns);

  for (const idx of lanterns) {
    for (const v of visibleCells(w, h, walls, idx)) {
      lit[v] = 1;
      if (v !== idx && lanternSet.has(v)) {
        conflicting.add(idx);
        conflicting.add(v);
      }
    }
  }
  return { lit, conflicting, lanterns };
}

export function akariError(grid, playerCells) {
  const { w, h, n, walls, solution } = grid;
  const { conflicting, lanterns } = computeAkariLighting(grid, playerCells);

  // 1. Two lanterns illuminating each other
  if (conflicting.size > 0) {
    const arr = [...conflicting];
    return {
      cell: arr[0],
      related: arr,
      message: 'Zwei Laternen dürfen sich nicht gegenseitig beleuchten.',
    };
  }

  // 2. Numbered wall exceeded
  for (let i = 0; i < n; i++) {
    if (walls[i] < 0) continue;
    let cnt = 0;
    const nbs = akariOrtho(w, h, i);
    for (const nb of nbs) if (playerCells[nb] === 'L') cnt++;
    if (cnt > walls[i]) {
      return {
        cell: i,
        related: [i, ...nbs.filter(nb => playerCells[nb] === 'L')],
        message: `An dieser Wand (${walls[i]}) stehen zu viele Laternen.`,
      };
    }
  }

  // 3. Wrong placement or wrong X mark
  for (const idx of lanterns) {
    if (solution[idx] !== 1) {
      return {
        cell: idx,
        related: [idx],
        message: 'Diese Laterne führt zu einem Widerspruch – prüfe deine Eingabe.',
      };
    }
  }
  for (const [k, v] of Object.entries(playerCells)) {
    const idx = Number(k);
    if (v === 'X' && solution[idx] === 1) {
      return {
        cell: idx,
        related: [idx],
        message: 'Prüfe das markierte × – hier wird noch eine Laterne gebraucht.',
      };
    }
  }

  return null;
}

export function isAkariSolved(grid, playerCells) {
  const { w, h, n, walls } = grid;
  const { lit, conflicting } = computeAkariLighting(grid, playerCells);
  if (conflicting.size > 0) return false;
  for (let i = 0; i < n; i++) {
    if (walls[i] === -2 && !lit[i]) return false;
    if (walls[i] >= 0) {
      let cnt = 0;
      for (const nb of akariOrtho(w, h, i)) if (playerCells[nb] === 'L') cnt++;
      if (cnt !== walls[i]) return false;
    }
  }
  return true;
}
