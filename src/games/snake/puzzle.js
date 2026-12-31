import { levels } from '../../shared/levels.js';
import { dailyRecipe } from '../../shared/calendar.js';
import { deduceSnake, snakeEdgeGeometry, snakeModel } from './deductions.js';
import { makeRng } from '../../shared/prng.js';

function hasCheckerboardPinch(inside, w, h, cx, cy) {
  // Check the 4 2x2 cell blocks touching (cx, cy), treating out-of-bounds as 0 (outside).
  const val = (x, y) => (x < 0 || x >= w || y < 0 || y >= h ? 0 : inside[y * w + x]);
  for (let dy = -1; dy <= 0; dy++) {
    for (let dx = -1; dx <= 0; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      const a = val(x, y);
      const b = val(x + 1, y);
      const c = val(x, y + 1);
      const d = val(x + 1, y + 1);
      if ((a === 1 && d === 1 && b === 0 && c === 0) || (a === 0 && d === 0 && b === 1 && c === 1)) {
        return true;
      }
    }
  }
  return false;
}

function isSimpleRegion(inside, w, h) {
  const n = w * h;
  let insideCount = 0;
  let firstIn = -1;
  for (let i = 0; i < n; i++) {
    if (inside[i]) {
      insideCount++;
      if (firstIn < 0) firstIn = i;
    }
  }
  if (insideCount === 0 || insideCount === n) return false;

  // 1. Inside must be 4-connected.
  const seenIn = new Uint8Array(n);
  const qIn = [firstIn];
  seenIn[firstIn] = 1;
  let reachedIn = 0;
  while (qIn.length) {
    const cur = qIn.pop();
    reachedIn++;
    const x = cur % w;
    const y = Math.floor(cur / w);
    if (y > 0 && inside[cur - w] && !seenIn[cur - w]) { seenIn[cur - w] = 1; qIn.push(cur - w); }
    if (x + 1 < w && inside[cur + 1] && !seenIn[cur + 1]) { seenIn[cur + 1] = 1; qIn.push(cur + 1); }
    if (y + 1 < h && inside[cur + w] && !seenIn[cur + w]) { seenIn[cur + w] = 1; qIn.push(cur + w); }
    if (x > 0 && inside[cur - 1] && !seenIn[cur - 1]) { seenIn[cur - 1] = 1; qIn.push(cur - 1); }
  }
  if (reachedIn !== insideCount) return false;

  // 2. Outside cells (those with inside[i] === 0) must all be 4-connected to the board border (no holes).
  const seenOut = new Uint8Array(n);
  const qOut = [];
  for (let x = 0; x < w; x++) {
    if (!inside[x]) { seenOut[x] = 1; qOut.push(x); }
    const bot = (h - 1) * w + x;
    if (!inside[bot] && !seenOut[bot]) { seenOut[bot] = 1; qOut.push(bot); }
  }
  for (let y = 1; y < h - 1; y++) {
    const left = y * w;
    if (!inside[left] && !seenOut[left]) { seenOut[left] = 1; qOut.push(left); }
    const right = y * w + (w - 1);
    if (!inside[right] && !seenOut[right]) { seenOut[right] = 1; qOut.push(right); }
  }
  let reachedOut = 0;
  while (qOut.length) {
    const cur = qOut.pop();
    reachedOut++;
    const x = cur % w;
    const y = Math.floor(cur / w);
    if (y > 0 && !inside[cur - w] && !seenOut[cur - w]) { seenOut[cur - w] = 1; qOut.push(cur - w); }
    if (x + 1 < w && !inside[cur + 1] && !seenOut[cur + 1]) { seenOut[cur + 1] = 1; qOut.push(cur + 1); }
    if (y + 1 < h && !inside[cur + w] && !seenOut[cur + w]) { seenOut[cur + w] = 1; qOut.push(cur + w); }
    if (x > 0 && !inside[cur - 1] && !seenOut[cur - 1]) { seenOut[cur - 1] = 1; qOut.push(cur - 1); }
  }
  return reachedOut === n - insideCount;
}

function buildSnakeLoopRegion(seed, level) {
  const { w, h } = levels[level];
  const n = w * h;
  const rng = makeRng(seed);
  const inside = new Uint8Array(n);

  // Start from a seeded cell near the middle of the board.
  const startX = Math.floor(w / 4) + Math.floor(rng.next() * Math.max(1, Math.floor(w / 2)));
  const startY = Math.floor(h / 4) + Math.floor(rng.next() * Math.max(1, Math.floor(h / 2)));
  inside[startY * w + startX] = 1;
  let insideCount = 1;

  const targetMin = Math.floor(n * 0.44);
  const targetMax = Math.floor(n * 0.58);
  const totalSteps = n * 9;

  for (let step = 0; step < totalSteps; step++) {
    const growBias = insideCount < targetMin ? 0.85 : insideCount > targetMax ? 0.2 : 0.52;
    const wantGrow = rng.next() < growBias;
    const candidates = [];

    if (wantGrow) {
      for (let i = 0; i < n; i++) {
        if (inside[i]) continue;
        const x = i % w;
        const y = Math.floor(i / w);
        let adjIn = 0;
        if (y > 0 && inside[i - w]) adjIn++;
        if (x + 1 < w && inside[i + 1]) adjIn++;
        if (y + 1 < h && inside[i + w]) adjIn++;
        if (x > 0 && inside[i - 1]) adjIn++;
        // Prefer cells with 1 or 2 inside neighbors to encourage winding peninsulas over blobs.
        if (adjIn === 1 || adjIn === 2) {
          candidates.push(i);
          if (adjIn === 1) candidates.push(i);
        }
      }
    } else if (insideCount > Math.max(4, Math.floor(n * 0.25))) {
      for (let i = 0; i < n; i++) {
        if (!inside[i]) continue;
        const x = i % w;
        const y = Math.floor(i / w);
        let adjOut = 0;
        if (y === 0 || !inside[i - w]) adjOut++;
        if (x + 1 === w || !inside[i + 1]) adjOut++;
        if (y + 1 === h || !inside[i + w]) adjOut++;
        if (x === 0 || !inside[i - 1]) adjOut++;
        if (adjOut >= 1 && adjOut <= 3) candidates.push(i);
      }
    }

    if (!candidates.length) continue;
    const cell = rng.pick(candidates);
    const x = cell % w;
    const y = Math.floor(cell / w);
    const prev = inside[cell];
    inside[cell] = prev ? 0 : 1;

    if (hasCheckerboardPinch(inside, w, h, x, y) || !isSimpleRegion(inside, w, h)) {
      inside[cell] = prev;
    } else {
      insideCount += prev ? -1 : 1;
    }
  }

  return inside;
}

function edgesFromInside(inside, geom) {
  const { edgeCount, hCount, edgeCells, cellEdges, cellCount } = geom;
  const solution = new Set();
  let horiz = 0;
  for (let e = 0; e < edgeCount; e++) {
    const [c1, c2] = edgeCells[e];
    const in1 = c1 >= 0 ? inside[c1] : 0;
    const in2 = c2 >= 0 ? inside[c2] : 0;
    if (in1 !== in2) {
      solution.add(e);
      if (e < hCount) horiz++;
    }
  }
  const fullClues = new Array(cellCount);
  for (let c = 0; c < cellCount; c++) {
    let count = 0;
    for (const e of cellEdges[c]) if (solution.has(e)) count++;
    fullClues[c] = count;
  }
  return {
    solution,
    fullClues,
    horizontal: solution.size ? horiz / solution.size : 0,
  };
}

function verifyExactSolution(grid) {
  const board = snakeModel(grid);
  const result = deduceSnake(board);
  if (result.contradiction || result.stuck) return null;
  for (let e = 0; e < grid.geom.edgeCount; e++) {
    const expected = grid.solution.has(e) ? 1 : -1;
    if (board.edges[e] !== expected) return null;
  }
  return result;
}

export function snakeCandidate(seed, level) {
  const { w, h } = levels[level];
  const n = w * h;
  const geom = snakeEdgeGeometry(w, h);
  const inside = buildSnakeLoopRegion(seed, level);
  const { solution, fullClues, horizontal } = edgesFromInside(inside, geom);

  // Reject degenerate loops (too short, too rectangular, or poor edge balance).
  if (solution.size < Math.floor(2.2 * (w + h))) return null;
  if (horizontal < 0.35 || horizontal > 0.65) return null;

  // Ensure the loop spans close to all 4 borders so the board feels alive.
  let minX = w, maxX = -1, minY = h, maxY = -1;
  for (let i = 0; i < n; i++) {
    if (!inside[i]) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (maxX - minX < w - 2 || maxY - minY < h - 2) return null;

  const clues = fullClues.slice();
  let lastResult = verifyExactSolution({ w, h, geom, clues, solution });
  if (!lastResult) return null;

  const rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  const order = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const minClueFraction = [0.46, 0.36, 0.28][level];
  let keptCount = n;

  for (const cell of order) {
    if (keptCount / n <= minClueFraction) break;
    const saved = clues[cell];
    clues[cell] = null;
    const check = verifyExactSolution({ w, h, geom, clues, solution });
    if (check) {
      lastResult = check;
      keptCount--;
    } else {
      clues[cell] = saved;
    }
  }

  const keptCells = [];
  for (let i = 0; i < n; i++) {
    if (clues[i] !== null) keptCells.push(i);
  }

  return {
    w,
    h,
    geom,
    clues,
    solution,
    inside,
    keptCells,
    rating: {
      rules: lastResult.rules,
      fraction: keptCells.length / n,
      horizontal,
      loopLength: solution.size,
    },
  };
}

export function snakeFromRecipe({ seed, clues: keptCells, flip }, level) {
  const { w, h } = levels[level];
  const n = w * h;
  const geom = snakeEdgeGeometry(w, h);
  const origInside = buildSnakeLoopRegion(seed, level);
  const inside = new Uint8Array(n);
  for (let i = 0; i < n; i++) inside[flip(i)] = origInside[i];

  const { solution, fullClues } = edgesFromInside(inside, geom);
  const clues = new Array(n).fill(null);
  for (const origCell of keptCells) {
    const cell = flip(origCell);
    clues[cell] = fullClues[cell];
  }

  return {
    w,
    h,
    geom,
    clues,
    solution,
    inside,
  };
}

export function snakePuzzle(date, level = 0) {
  const recipe = dailyRecipe('snake', date, level);
  if (!recipe) return null;
  return snakeFromRecipe(recipe, level);
}

export function snakeSolved(grid, state) {
  const paths = state?.paths ?? [];
  return paths.length === grid.solution.size && paths.every(e => grid.solution.has(e));
}

export function snakeError(grid, state) {
  const { w, geom, solution } = grid;
  const badPath = (state?.paths ?? []).find(e => !solution.has(e));
  if (badPath !== undefined) {
    const cells = geom.edgeCells[badPath].filter(c => c >= 0);
    const ref = cells[0];
    return {
      edge: badPath,
      cells,
      message: `Prüfe das Schlangensegment bei Zeile ${Math.floor(ref / w) + 1}, Spalte ${(ref % w) + 1}.`,
    };
  }
  const badMark = (state?.marks ?? []).find(e => solution.has(e));
  if (badMark !== undefined) {
    const cells = geom.edgeCells[badMark].filter(c => c >= 0);
    const ref = cells[0];
    return {
      edge: badMark,
      cells,
      message: `Prüfe das × bei Zeile ${Math.floor(ref / w) + 1}, Spalte ${(ref % w) + 1}.`,
    };
  }
  return null;
}

export function snakeEdgeBlocked(grid, paths, edgeIndex, marks = []) {
  const pathSet = paths instanceof Set ? paths : new Set(paths ?? []);
  const markSet = marks instanceof Set ? marks : new Set(marks ?? []);
  const { geom } = grid;
  const [u, v] = geom.edgeVertices[edgeIndex];
  for (const vert of [u, v]) {
    const incident = geom.vertexEdges[vert];
    let onCount = 0;
    let markCount = 0;
    for (const e of incident) {
      if (e === edgeIndex) continue;
      if (pathSet.has(e)) onCount++;
      else if (markSet.has(e)) markCount++;
    }
    if (onCount >= 2 || markCount === incident.length - 1) return true;
  }
  return false;
}

export function nextSnakeEdgeState(grid, state, edgeIndex, { rightClick = false, forcedTarget = null } = {}) {
  const paths = state?.paths ?? [];
  const marks = state?.marks ?? [];
  const current = paths.includes(edgeIndex) ? 'path' : marks.includes(edgeIndex) ? 'mark' : 'empty';

  if (forcedTarget) {
    if (forcedTarget === current) return null;
    if (forcedTarget === 'path' && snakeEdgeBlocked(grid, paths, edgeIndex, marks)) return null;
    return forcedTarget;
  }

  if (rightClick) {
    return current === 'mark' ? 'empty' : 'mark';
  }

  if (current === 'empty') {
    return snakeEdgeBlocked(grid, paths, edgeIndex, marks) ? 'mark' : 'path';
  }
  if (current === 'path') return 'mark';
  return 'empty';
}

const TRIVIAL_SNAKE_MARK_RULES = new Set(['zero_cell', 'cell_complete', 'vertex_degree']);

export function snakeHint(grid, state = { paths: [], marks: [] }) {
  const board = snakeModel(grid, state);
  const maxIters = board.edges.length * 2 + 10;
  let fallback = null;
  for (let i = 0; i < maxIters; i++) {
    const { moves, contradiction } = deduceSnake(board, { maxSteps: 1 });
    if (contradiction || !moves.length) break;
    const step = moves[0];
    if (step.value === -1 && TRIVIAL_SNAKE_MARK_RULES.has(step.rule)) {
      if (!fallback) fallback = step;
      continue;
    }
    return {
      edge: step.edge,
      value: step.value,
      include: step.value === 1,
      cells: step.cells,
      rule: step.rule,
      reason: step.reason,
      steps: [step.reason],
    };
  }
  return fallback
    ? {
        edge: fallback.edge,
        value: fallback.value,
        include: fallback.value === 1,
        cells: fallback.cells,
        rule: fallback.rule,
        reason: fallback.reason,
        steps: [fallback.reason],
      }
    : null;
}
