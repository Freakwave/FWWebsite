import { dailyRecipe } from '../../shared/calendar.js';
import { levels } from '../../shared/levels.js';
import { makeRng } from '../../shared/prng.js';
import {
  bridgeEdgeId,
  bridgesModel,
  buildBridgeGraph,
  deduceBridges,
  islandLabel,
  nextBridgesHintMove,
} from './deductions.js';

export const bridgesLevels = [
  { ...levels[0], minIslands: 15, maxIslands: 19, extraEdgeChance: 0.50, doubleChance: 0.38 },
  { ...levels[1], minIslands: 22, maxIslands: 28, extraEdgeChance: 0.65, doubleChance: 0.34 },
  { ...levels[2], minIslands: 42, maxIslands: 52, extraEdgeChance: 0.72, doubleChance: 0.30 },
];

const DIRS = [
  { dx: 0, dy: -1, dir: 'V' },
  { dx: 1, dy: 0, dir: 'H' },
  { dx: 0, dy: 1, dir: 'V' },
  { dx: -1, dy: 0, dir: 'H' },
];

function buildGrid(w, h, islands, solutionMap) {
  const sorted = islands
    .map(isl => ({ x: isl.x, y: isl.y, target: isl.target, oldId: isl.id }))
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const remap = new Map();
  const normalizedIslands = sorted.map((isl, idx) => {
    remap.set(isl.oldId, idx);
    return { id: idx, x: isl.x, y: isl.y, target: isl.target };
  });

  const graph = buildBridgeGraph(w, h, normalizedIslands);
  const solution = {};
  for (const [oldKey, count] of Object.entries(solutionMap)) {
    if (!count) continue;
    const [oa, ob] = oldKey.split('-').map(Number);
    const na = remap.get(oa);
    const nb = remap.get(ob);
    const id = bridgeEdgeId(na, nb);
    solution[id] = count;
  }

  return {
    ...graph,
    solution,
  };
}

export function mirrorBridges(grid, cycle) {
  if (!cycle) return grid;
  const { w, h, islands, solution } = grid;
  const flipX = Boolean(cycle & 1);
  const flipY = Boolean(cycle & 2);
  const transformed = islands.map(isl => ({
    id: isl.id,
    x: flipX ? w - 1 - isl.x : isl.x,
    y: flipY ? h - 1 - isl.y : isl.y,
    target: isl.target,
  }));
  return buildGrid(w, h, transformed, solution);
}

function hasAdjacentIsland(occ, w, h, x, y) {
  if (x > 0 && occ[y * w + (x - 1)] === 1) return true;
  if (x + 1 < w && occ[y * w + (x + 1)] === 1) return true;
  if (y > 0 && occ[(y - 1) * w + x] === 1) return true;
  if (y + 1 < h && occ[(y + 1) * w + x] === 1) return true;
  return false;
}

function generateLayout(rng, cfg) {
  const { w, h, minIslands, maxIslands, extraEdgeChance, doubleChance = 0.36 } = cfg;
  const targetCount = rng.int(minIslands, maxIslands);
  // occ: 0 = empty, 1 = island, 2 = bridge cell
  const occ = new Uint8Array(w * h);
  const rowCount = new Uint8Array(h);
  const colCount = new Uint8Array(w);
  let coveredRows = 0;
  let coveredCols = 0;
  const islands = [];
  const rawEdges = new Map(); // "a-b" -> count (1 or 2)
  const usedDir = []; // per island: bitmask of DIRS indices used

  const addIsland = (x, y) => {
    const id = islands.length;
    islands.push({ id, x, y, target: 0 });
    usedDir.push(0);
    occ[y * w + x] = 1;
    if (rowCount[y] === 0) coveredRows++;
    if (colCount[x] === 0) coveredCols++;
    rowCount[y]++;
    colCount[x]++;
    return id;
  };

  // Start near the middle or upper-middle for balanced growth
  const startX = rng.int(1, w - 2);
  const startY = rng.int(1, h - 2);
  addIsland(startX, startY);

  let stall = 0;
  const maxStall = Math.max(200, targetCount * 6);
  while (islands.length < targetCount && stall < maxStall) {
    stall++;
    const needLines = coveredRows < h || coveredCols < w;
    const u = rng.int(0, islands.length - 1);
    const isl = islands[u];
    const dirOrder = rng.shuffle([0, 1, 2, 3]);
    let placed = false;

    for (const dIdx of dirOrder) {
      if (usedDir[u] & (1 << dIdx)) continue;
      const { dx, dy } = DIRS[dIdx];
      const candidates = [];
      const freshCandidates = [];
      const alignedCandidates = [];

      for (let dist = 1; dist < Math.max(w, h); dist++) {
        const nx = isl.x + dx * dist;
        const ny = isl.y + dy * dist;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) break;
        const cellVal = occ[ny * w + nx];
        if (cellVal !== 0) break; // blocked by island or bridge
        if (dist >= 2 && !hasAdjacentIsland(occ, w, h, nx, ny)) {
          const cand = { x: nx, y: ny, dist };
          candidates.push(cand);
          if ((dx !== 0 && colCount[nx] === 0) || (dy !== 0 && rowCount[ny] === 0)) {
            freshCandidates.push(cand);
          } else if ((dx !== 0 && colCount[nx] > 0) || (dy !== 0 && rowCount[ny] > 0)) {
            alignedCandidates.push(cand);
          }
        }
      }

      if (!candidates.length) continue;
      // Strongly prefer landing in an uncovered row or column so every row & column gets an island;
      // once covered, prefer landing aligned with an existing row/column to build dense 3- and 4-neighbor hubs.
      let pool = candidates;
      if (needLines && freshCandidates.length && rng.next() < 0.88) {
        pool = freshCandidates;
      } else if (!needLines && alignedCandidates.length && rng.next() < 0.60) {
        pool = alignedCandidates;
      }
      // Favor shorter bridge hops (dist 2-3) so islands pack densely without long dead corridors
      const pick = pool[Math.min(pool.length - 1, Math.floor(Math.pow(rng.next(), 2.0) * pool.length))];
      const v = addIsland(pick.x, pick.y);
      const count = rng.next() < doubleChance ? 2 : 1;
      rawEdges.set(bridgeEdgeId(u, v), count);
      usedDir[u] |= (1 << dIdx);
      usedDir[v] |= (1 << ((dIdx + 2) & 3));

      for (let dist = 1; dist < pick.dist; dist++) {
        occ[(isl.y + dy * dist) * w + (isl.x + dx * dist)] = 2;
      }
      placed = true;
      stall = 0;
      break;
    }
    if (!placed) continue;
  }

  // Bridge-splitting pass: split long bridges (dist >= 4) by inserting an island at a valid interior cell,
  // prioritizing uncovered rows/columns. Keeps the graph connected and dramatically boosts island density!
  if (islands.length < targetCount || coveredRows < h || coveredCols < w) {
    const edgeEntries = rng.shuffle([...rawEdges.entries()]);
    for (const [key] of edgeEntries) {
      if (islands.length >= targetCount && coveredRows === h && coveredCols === w) break;
      if (!rawEdges.has(key)) continue;
      const [a, b] = key.split('-').map(Number);
      const ia = islands[a];
      const ib = islands[b];
      const dx = Math.sign(ib.x - ia.x);
      const dy = Math.sign(ib.y - ia.y);
      const dist = Math.abs(ib.x - ia.x) + Math.abs(ib.y - ia.y);
      if (dist < 4) continue;

      const splitPoints = [];
      const freshSplit = [];
      for (let d = 2; d <= dist - 2; d++) {
        const mx = ia.x + dx * d;
        const my = ia.y + dy * d;
        if (hasAdjacentIsland(occ, w, h, mx, my)) continue;
        const pt = { x: mx, y: my };
        splitPoints.push(pt);
        if (rowCount[my] === 0 || colCount[mx] === 0) freshSplit.push(pt);
      }
      const spPool = freshSplit.length ? freshSplit : splitPoints;
      if (!spPool.length) continue;
      const pt = spPool[rng.int(0, spPool.length - 1)];
      rawEdges.delete(key);
      const v = addIsland(pt.x, pt.y);
      rawEdges.set(bridgeEdgeId(a, v), rng.next() < doubleChance ? 2 : 1);
      rawEdges.set(bridgeEdgeId(v, b), rng.next() < doubleChance ? 2 : 1);
    }
  }

  // Pocket-fill pass: place additional islands in valid empty pockets with a clear line of sight to an existing island.
  if (islands.length < targetCount || coveredRows < h || coveredCols < w) {
    const byCoord = new Map();
    for (const isl of islands) byCoord.set(isl.y * w + isl.x, isl.id);

    const findVisibleNeighbor = (x, y) => {
      const dirs = rng.shuffle([0, 1, 2, 3]);
      for (const dIdx of dirs) {
        const { dx, dy } = DIRS[dIdx];
        for (let dist = 1; dist < Math.max(w, h); dist++) {
          const nx = x + dx * dist;
          const ny = y + dy * dist;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) break;
          const val = occ[ny * w + nx];
          if (val === 2) break;
          if (val === 1) {
            if (dist >= 2) {
              return { u: byCoord.get(ny * w + nx), dx, dy, dist, dIdx };
            }
            break;
          }
        }
      }
      return null;
    };

    const emptyCells = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (occ[y * w + x] === 0) emptyCells.push({ x, y });
      }
    }
    rng.shuffleInPlace(emptyCells);
    emptyCells.sort((a, b) => {
      const aFresh = (rowCount[a.y] === 0 || colCount[a.x] === 0) ? 0 : 1;
      const bFresh = (rowCount[b.y] === 0 || colCount[b.x] === 0) ? 0 : 1;
      return aFresh - bFresh;
    });

    for (const { x, y } of emptyCells) {
      if (islands.length >= targetCount && coveredRows === h && coveredCols === w) break;
      if (occ[y * w + x] !== 0 || hasAdjacentIsland(occ, w, h, x, y)) continue;
      const link = findVisibleNeighbor(x, y);
      if (!link) continue;
      const v = addIsland(x, y);
      byCoord.set(y * w + x, v);
      const count = rng.next() < doubleChance ? 2 : 1;
      rawEdges.set(bridgeEdgeId(link.u, v), count);
      usedDir[v] |= (1 << link.dIdx);
      usedDir[link.u] |= (1 << ((link.dIdx + 2) & 3));
      for (let d = 1; d < link.dist; d++) {
        occ[(y + link.dy * d) * w + (x + link.dx * d)] = 2;
      }
    }
  }

  if (islands.length < minIslands) return null;
  // Every row and every column must contain at least one island (no empty rows or columns)
  if (coveredRows < h || coveredCols < w) return null;

  // Optionally add extra non-crossing bridges between visible island pairs to form cycles
  const byCoord = new Map();
  for (const isl of islands) byCoord.set(isl.y * w + isl.x, isl.id);

  const extraCandidates = [];
  for (const isl of islands) {
    // East
    for (let x = isl.x + 1; x < w; x++) {
      const val = occ[isl.y * w + x];
      if (val === 2) break;
      if (val === 1) {
        const other = byCoord.get(isl.y * w + x);
        const id = bridgeEdgeId(isl.id, other);
        if (!rawEdges.has(id)) extraCandidates.push({ a: isl.id, b: other, dir: 'H', y: isl.y, x1: isl.x, x2: x });
        break;
      }
    }
    // South
    for (let y = isl.y + 1; y < h; y++) {
      const val = occ[y * w + isl.x];
      if (val === 2) break;
      if (val === 1) {
        const other = byCoord.get(y * w + isl.x);
        const id = bridgeEdgeId(isl.id, other);
        if (!rawEdges.has(id)) extraCandidates.push({ a: isl.id, b: other, dir: 'V', x: isl.x, y1: isl.y, y2: y });
        break;
      }
    }
  }

  rng.shuffleInPlace(extraCandidates);
  for (const cand of extraCandidates) {
    if (rng.next() > extraEdgeChance) continue;
    // Re-check corridor is still clear
    let clear = true;
    if (cand.dir === 'H') {
      for (let x = cand.x1 + 1; x < cand.x2; x++) {
        if (occ[cand.y * w + x] !== 0) { clear = false; break; }
      }
    } else {
      for (let y = cand.y1 + 1; y < cand.y2; y++) {
        if (occ[y * w + cand.x] !== 0) { clear = false; break; }
      }
    }
    if (!clear) continue;

    const count = rng.next() < doubleChance ? 2 : 1;
    rawEdges.set(bridgeEdgeId(cand.a, cand.b), count);
    if (cand.dir === 'H') {
      for (let x = cand.x1 + 1; x < cand.x2; x++) occ[cand.y * w + x] = 2;
    } else {
      for (let y = cand.y1 + 1; y < cand.y2; y++) occ[y * w + cand.x] = 2;
    }
  }

  // Compute island targets
  const solutionObj = {};
  let doubleCount = 0;
  let singleCount = 0;
  for (const [id, count] of rawEdges.entries()) {
    const [a, b] = id.split('-').map(Number);
    islands[a].target += count;
    islands[b].target += count;
    solutionObj[id] = count;
    if (count === 2) doubleCount++;
    else singleCount++;
  }

  if (doubleCount < 2 || singleCount < 2) return null;

  return buildGrid(w, h, islands, solutionObj);
}

function matchesSolution(board, solution) {
  for (let e = 0; e < board.nEdges; e++) {
    const expected = solution[board.edges[e].id] ?? 0;
    if (board.min[e] !== expected || board.max[e] !== expected) return false;
  }
  return true;
}

function buildPuzzleData(seed, level) {
  const cfg = bridgesLevels[level];
  if (!cfg) return null;
  const maxInnerAttempts = level === 2 ? 3200 : level === 1 ? 1500 : 400;

  for (let attempt = 0; attempt < maxInnerAttempts; attempt++) {
    const attemptSeed = (seed ^ Math.imul(attempt + 1, 2654435761)) >>> 0;
    const rng = makeRng(attemptSeed);
    const grid = generateLayout(rng, cfg);
    if (!grid) continue;

    // Require dense, interconnected boards with meaningful crossing webs on every level
    const avgDeg = (2 * grid.edges.length) / grid.islands.length;
    const crossingEdges = grid.crosses.filter(list => list.length > 0).length;
    if (level === 0 && (avgDeg < 2.35 || crossingEdges < 4)) continue;
    if (level === 1 && (avgDeg < 2.55 || crossingEdges < 10)) continue;
    if (level === 2 && (avgDeg < 2.75 || crossingEdges < 24)) continue;

    // Avoid boards dominated by trivial degree-1 leaf islands or immediately forced opening islands
    const leafCount = grid.islands.filter(i => i.target === 1).length;
    if (level === 0 && leafCount / grid.islands.length > 0.28) continue;
    if (level === 1 && leafCount / grid.islands.length > 0.24) continue;
    if (level === 2 && leafCount / grid.islands.length > 0.18) continue;

    const openingForced = grid.islands.filter(i => {
      const cap = grid.incident[i.id].length * 2;
      return i.target >= cap - 1;
    }).length;
    if (level === 0 && openingForced / grid.islands.length > 0.34) continue;
    if (level === 1 && openingForced / grid.islands.length > 0.28) continue;
    if (level === 2 && openingForced / grid.islands.length > 0.20) continue;

    // Verify full pure deductive solvability first
    const board = bridgesModel(grid);
    const result = deduceBridges(board);
    if (result.contradiction || result.stuck) continue;
    if (!matchesSolution(board, grid.solution)) continue;

    // Measure honest human-trivial stuckness: localOnly includes capacity, pigeonhole, crossing,
    // saturated, neighbor-cap, AND trivial 2-island pairs (1-1 / 2=2).
    if (level >= 1) {
      const localBoard = bridgesModel(grid);
      const localRes = deduceBridges(localBoard, { localOnly: true });
      if (!localRes.stuck) continue;
      let unresolved = 0;
      for (let e = 0; e < localBoard.nEdges; e++) {
        if (localBoard.min[e] !== localBoard.max[e]) unresolved++;
      }
      const unresolvedRatio = unresolved / Math.max(1, localBoard.nEdges);
      if (level === 1 && unresolvedRatio < 0.25) continue;
      if (level === 2 && unresolvedRatio < 0.55) continue;
    }

    const expertRules = (result.rules['region-parity'] ?? 0)
      + (result.rules['connectivity-bridge'] ?? 0)
      + (result.rules['component-escape'] ?? 0)
      + (result.rules['crossing-starvation'] ?? 0)
      + (result.rules['crossing-disconnect'] ?? 0)
      + (result.rules['articulation-island'] ?? 0)
      + (result.rules['forced-isolation'] ?? 0);
    const strategicTotal = expertRules + (result.rules['no-isolated-component'] ?? 0);

    if (level === 0 && expertRules > 1) continue;
    if (level === 1 && (expertRules < 1 || strategicTotal < 2)) continue;
    if (level === 2 && (expertRules < 2 || strategicTotal < 5)) continue;

    return {
      ...grid,
      rating: {
        islands: grid.islands.length,
        edges: grid.edges.length,
        rules: result.rules,
      },
    };
  }
  return null;
}

export function bridgesCandidate(seed, level = 0) {
  return buildPuzzleData(seed, level);
}

export function bridgesFromRecipe(layout, level = 0, cycle = 0) {
  const seed = Array.isArray(layout) ? layout[0] : layout?.seed;
  if (seed == null) return null;
  const base = buildPuzzleData(seed, level);
  if (!base) return null;
  return mirrorBridges(base, cycle);
}

export function bridgesPuzzle(day, level = 0) {
  const layout = dailyRecipe('bridges', day, level);
  if (!layout) return null;
  return bridgesFromRecipe(layout, level, layout.cycle ?? 0);
}

/**
 * Checks if the player's bridge state solves the puzzle (matches every rule:
 * valid edges, no crossings, exact island degrees, single connected component).
 */
export function bridgesSolved(grid, state) {
  const bridges = state?.bridges ?? {};
  const counts = new Int8Array(grid.edges.length);

  for (const [id, rawVal] of Object.entries(bridges)) {
    const count = Number(rawVal);
    if (count !== 1 && count !== 2) continue;
    const edge = grid.edgeById.get(id);
    if (!edge) return false;
    counts[edge.index] = count;
  }

  // No crossings
  for (let e = 0; e < grid.edges.length; e++) {
    if (counts[e] === 0) continue;
    for (const c of grid.crosses[e]) {
      if (counts[c] > 0) return false;
    }
  }

  // Exact degree at every island
  for (let i = 0; i < grid.islands.length; i++) {
    let sum = 0;
    for (const e of grid.incident[i]) sum += counts[e];
    if (sum !== grid.islands[i].target) return false;
  }

  // Single connected component
  const visited = new Uint8Array(grid.islands.length);
  const stack = [0];
  visited[0] = 1;
  let reached = 1;
  while (stack.length) {
    const u = stack.pop();
    for (const e of grid.incident[u]) {
      if (counts[e] === 0) continue;
      const edge = grid.edges[e];
      const v = edge.a === u ? edge.b : edge.a;
      if (!visited[v]) {
        visited[v] = 1;
        reached++;
        stack.push(v);
      }
    }
  }

  return reached === grid.islands.length;
}

/**
 * Inspects the player's current bridge state for immediate rule violations or mistakes.
 */
export function bridgesError(grid, state) {
  const bridges = state?.bridges ?? {};
  const marks = state?.marks ?? [];

  // 1. Check for crossing bridges
  for (const [id, rawVal] of Object.entries(bridges)) {
    const count = Number(rawVal);
    if (count < 1) continue;
    const edge = grid.edgeById.get(id);
    if (!edge) continue;
    for (const c of grid.crosses[edge.index]) {
      const otherEdge = grid.edges[c];
      if ((bridges[otherEdge.id] ?? 0) >= 1) {
        return {
          message: `Kreuzende Brücken zwischen ${islandLabel(grid.islands[edge.a])}–${islandLabel(grid.islands[edge.b])} und ${islandLabel(grid.islands[otherEdge.a])}–${islandLabel(grid.islands[otherEdge.b])}.`,
          islands: [edge.a, edge.b, otherEdge.a, otherEdge.b],
          edgeId: edge.id,
        };
      }
    }
  }

  // 2. Check for exceeded island targets
  for (const isl of grid.islands) {
    let sum = 0;
    for (const e of grid.incident[isl.id]) {
      sum += Number(bridges[grid.edges[e].id] ?? 0);
    }
    if (sum > isl.target) {
      return {
        message: `Insel ${islandLabel(isl)} hat ${sum} Brücken, erlaubt sind aber nur ${isl.target}.`,
        islands: [isl.id],
      };
    }
  }

  // 3. Check for wrong bridge counts (more than solution)
  for (const [id, rawVal] of Object.entries(bridges)) {
    const count = Number(rawVal);
    if (count < 1) continue;
    const expected = grid.solution[id] ?? 0;
    if (count > expected) {
      const edge = grid.edgeById.get(id);
      return {
        message: expected === 0
          ? `Prüfe die Brücke zwischen Insel ${islandLabel(grid.islands[edge.a])} und Insel ${islandLabel(grid.islands[edge.b])} – hier gehört keine Brücke hin.`
          : `Prüfe die Doppelbrücke zwischen Insel ${islandLabel(grid.islands[edge.a])} und Insel ${islandLabel(grid.islands[edge.b])} – hier gehört nur eine einfache Brücke hin.`,
        islands: [edge.a, edge.b],
        edgeId: id,
      };
    }
  }

  // 4. Check for wrong × exclusion marks
  for (const id of marks) {
    if ((grid.solution[id] ?? 0) > 0) {
      const edge = grid.edgeById.get(id);
      if (edge) {
        return {
          message: `Prüfe das × zwischen Insel ${islandLabel(grid.islands[edge.a])} und Insel ${islandLabel(grid.islands[edge.b])} – hier wird mindestens eine Brücke gebraucht.`,
          islands: [edge.a, edge.b],
          edgeId: id,
        };
      }
    }
  }

  // 5. Check for isolated closed sub-component (all islands in component satisfied, but < total islands)
  const visited = new Uint8Array(grid.islands.length);
  for (let i = 0; i < grid.islands.length; i++) {
    if (visited[i]) continue;
    const members = [];
    const stack = [i];
    visited[i] = 1;
    while (stack.length) {
      const u = stack.pop();
      members.push(u);
      for (const e of grid.incident[u]) {
        const edge = grid.edges[e];
        if ((bridges[edge.id] ?? 0) < 1) continue;
        const v = edge.a === u ? edge.b : edge.a;
        if (!visited[v]) {
          visited[v] = 1;
          stack.push(v);
        }
      }
    }
    if (members.length >= 2 && members.length < grid.islands.length) {
      const allSatisfied = members.every(u => {
        let sum = 0;
        for (const e of grid.incident[u]) sum += Number(bridges[grid.edges[e].id] ?? 0);
        return sum === grid.islands[u].target;
      });
      if (allSatisfied) {
        return {
          message: 'Eine abgeschlossene Inselgruppe ist vom Rest des Inselnetzes getrennt – alle Inseln müssen verbunden sein.',
          islands: members,
        };
      }
    }
  }

  return null;
}

/**
 * Computes a single-step, note-aware deductive hint for Inselbrücken.
 */
export function bridgesHint(grid, state) {
  if (bridgesSolved(grid, state)) return null;
  const err = bridgesError(grid, state);
  if (err) {
    return {
      isError: true,
      islands: err.islands,
      edgeId: err.edgeId,
      message: err.message,
    };
  }

  // Incorporate player's consistent × marks safely (we already verified no wrong marks exist above)
  const safeMarks = (state?.marks ?? []).filter(id => (grid.solution[id] ?? 0) === 0);
  const move = nextBridgesHintMove(grid, {
    bridges: state?.bridges ?? {},
    marks: safeMarks,
  });

  if (!move) return null;

  return {
    rule: move.rule,
    edgeId: move.edgeId,
    action: move.action,
    count: move.count,
    islands: move.islands,
    message: move.reason,
  };
}
