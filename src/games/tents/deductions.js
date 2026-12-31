/**
 * Purely deterministic deductive solver and single-step hint engine for Zeltplatz (Tents & Trees).
 * Cell values in model:
 *   0 = unknown (non-tree)
 *   1 = tent
 *  -1 = grass (empty / no tent)
 *   2 = tree (fixed)
 */

const ORTHO = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIAG8 = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0],           [1, 0],
  [-1, 1],  [0, 1],  [1, 1],
];

function coordLabel(w, idx) {
  const x = idx % w;
  const y = Math.floor(idx / w);
  return `Spalte ${x + 1}, Zeile ${y + 1}`;
}

export function orthoNeighbors(w, h, idx) {
  const x = idx % w;
  const y = Math.floor(idx / w);
  const out = [];
  for (const [dx, dy] of ORTHO) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < w && ny >= 0 && ny < h) out.push(ny * w + nx);
  }
  return out;
}

export function touchNeighbors(w, h, idx) {
  const x = idx % w;
  const y = Math.floor(idx / w);
  const out = [];
  for (const [dx, dy] of DIAG8) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < w && ny >= 0 && ny < h) out.push(ny * w + nx);
  }
  return out;
}

export function tentsModel(grid, playerCells = {}, { safeSolution = null } = {}) {
  const { w, h, trees, rowClues, colClues } = grid;
  const n = w * h;
  const cells = new Int8Array(n);
  const treeSet = new Set(trees);
  for (const t of trees) cells[t] = 2;

  for (const [k, v] of Object.entries(playerCells)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= n || treeSet.has(idx)) continue;
    if (v === 'T') {
      cells[idx] = 1;
    } else if (v === 'X') {
      // Only trust player grass marks in hint mode if consistent with true solution.
      if (!safeSolution || safeSolution[idx] !== 1) cells[idx] = -1;
    }
  }

  return {
    w,
    h,
    n,
    trees,
    treeSet,
    rowClues,
    colClues,
    cells,
    pairedTrees: new Set(),
    pairedTents: new Set(),
  };
}

function recordMove(moves, rules, rule, cell, value, reason, related = []) {
  rules[rule] = (rules[rule] ?? 0) + 1;
  moves.push({ rule, cell, value, reason, related });
}

function hasAnyUnpairedTreeNeighbor(board, idx) {
  for (const nb of orthoNeighbors(board.w, board.h, idx)) {
    if (board.cells[nb] === 2 && !board.pairedTrees.has(nb)) return true;
  }
  return false;
}

function updateForcedPairs(board) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of board.trees) {
      if (board.pairedTrees.has(t)) continue;
      const cands = orthoNeighbors(board.w, board.h, t).filter(
        nb => (board.cells[nb] === 0 || (board.cells[nb] === 1 && !board.pairedTents.has(nb))),
      );
      if (cands.length === 1 && board.cells[cands[0]] === 1) {
        board.pairedTrees.add(t);
        board.pairedTents.add(cands[0]);
        changed = true;
      }
    }
    for (let i = 0; i < board.n; i++) {
      if (board.cells[i] !== 1 || board.pairedTents.has(i)) continue;
      const adjTrees = orthoNeighbors(board.w, board.h, i).filter(
        nb => board.cells[nb] === 2 && !board.pairedTrees.has(nb),
      );
      if (adjTrees.length === 1) {
        board.pairedTrees.add(adjTrees[0]);
        board.pairedTents.add(i);
        changed = true;
      }
    }
  }
}

/**
 * Maximum number of non-adjacent tents that can fit in a line of unknown positions.
 * `unknownIndices` must be sorted ascending along the line (step = 1 for row, step = w for col).
 */
function lineRuns(unknownIndices, step) {
  const runs = [];
  let cur = [];
  for (const idx of unknownIndices) {
    if (cur.length === 0 || idx === cur[cur.length - 1] + step) {
      cur.push(idx);
    } else {
      runs.push(cur);
      cur = [idx];
    }
  }
  if (cur.length) runs.push(cur);
  return runs;
}

function maxCapacity(runs) {
  let cap = 0;
  for (const run of runs) cap += Math.ceil(run.length / 2);
  return cap;
}

/**
 * Runs deterministic deduction to fixpoint (or stops after 1 step if `singleStep` is true).
 * When `preferPlacement` is true (used for hints), tries to find a direct tent placement first
 * from simple rules before returning an exclusion.
 */
export function deduceTents(board, { singleStep = false, preferPlacement = false } = {}) {
  const rules = {};
  const moves = [];
  const { w, h, n, rowClues, colClues, cells } = board;

  const setCell = (cell, value, rule, reason, related = []) => {
    if (cells[cell] !== 0) return false;
    cells[cell] = value;
    recordMove(moves, rules, rule, cell, value, reason, related);
    return true;
  };

  while (true) {
    updateForcedPairs(board);

    // Check contradictions first
    for (let i = 0; i < n; i++) {
      if (cells[i] === 1) {
        for (const nb of touchNeighbors(w, h, i)) {
          if (cells[nb] === 1) return { contradiction: true, stuck: false, rules, moves };
        }
        const adjTrees = orthoNeighbors(w, h, i).filter(nb => cells[nb] === 2);
        if (adjTrees.length === 0) return { contradiction: true, stuck: false, rules, moves };
      }
    }
    for (const t of board.trees) {
      if (board.pairedTrees.has(t)) continue;
      const cands = orthoNeighbors(w, h, t).filter(
        nb => cells[nb] === 0 || (cells[nb] === 1 && !board.pairedTents.has(nb)),
      );
      if (cands.length === 0) return { contradiction: true, stuck: false, rules, moves };
    }
    for (let y = 0; y < h; y++) {
      let tents = 0, unk = 0;
      for (let x = 0; x < w; x++) {
        const v = cells[y * w + x];
        if (v === 1) tents++;
        else if (v === 0) unk++;
      }
      if (tents > rowClues[y] || tents + unk < rowClues[y]) {
        return { contradiction: true, stuck: false, rules, moves };
      }
    }
    for (let x = 0; x < w; x++) {
      let tents = 0, unk = 0;
      for (let y = 0; y < h; y++) {
        const v = cells[y * w + x];
        if (v === 1) tents++;
        else if (v === 0) unk++;
      }
      if (tents > colClues[x] || tents + unk < colClues[x]) {
        return { contradiction: true, stuck: false, rules, moves };
      }
    }

    // Check if fully resolved
    let anyUnknown = false;
    for (let i = 0; i < n; i++) {
      if (cells[i] === 0) { anyUnknown = true; break; }
    }
    if (!anyUnknown) return { contradiction: false, stuck: false, rules, moves };

    let progressed = false;

    // Helper to try simple direct placements (used first when preferPlacement is true)
    const trySimplePlacements = () => {
      // Rule: line_fill (row/col remaining unknowns == needed tents)
      for (let y = 0; y < h; y++) {
        const unk = [];
        let tents = 0;
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (cells[idx] === 1) tents++;
          else if (cells[idx] === 0) unk.push(idx);
        }
        if (unk.length > 0 && tents + unk.length === rowClues[y]) {
          setCell(
            unk[0], 1, 'line_fill',
            `In Zeile ${y + 1} fehlen noch ${rowClues[y] - tents} Zelte und es gibt genau ${unk.length} freie Felder – also steht hier ein Zelt.`,
            unk,
          );
          return true;
        }
      }
      for (let x = 0; x < w; x++) {
        const unk = [];
        let tents = 0;
        for (let y = 0; y < h; y++) {
          const idx = y * w + x;
          if (cells[idx] === 1) tents++;
          else if (cells[idx] === 0) unk.push(idx);
        }
        if (unk.length > 0 && tents + unk.length === colClues[x]) {
          setCell(
            unk[0], 1, 'line_fill',
            `In Spalte ${x + 1} fehlen noch ${colClues[x] - tents} Zelte und es gibt genau ${unk.length} freie Felder – also steht hier ein Zelt.`,
            unk,
          );
          return true;
        }
      }

      // Rule: tree_single_spot (unpaired tree has only 1 adjacent candidate cell)
      for (const t of board.trees) {
        if (board.pairedTrees.has(t)) continue;
        const cands = orthoNeighbors(w, h, t).filter(
          nb => cells[nb] === 0 || (cells[nb] === 1 && !board.pairedTents.has(nb)),
        );
        if (cands.length === 1 && cells[cands[0]] === 0) {
          setCell(
            cands[0], 1, 'tree_single_spot',
            `Der Baum in ${coordLabel(w, t)} hat nur noch einen einzigen möglichen Zeltplatz.`,
            [t, cands[0]],
          );
          return true;
        }
      }
      return false;
    };

    if (preferPlacement && trySimplePlacements()) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 1. tent_separation: any unknown cell touching a placed tent must be grass
    for (let i = 0; i < n; i++) {
      if (cells[i] !== 1) continue;
      for (const nb of touchNeighbors(w, h, i)) {
        if (cells[nb] === 0) {
          setCell(
            nb, -1, 'tent_separation',
            `Das Zelt in ${coordLabel(w, i)} verbietet weitere Zelte auf allen 8 Nachbarfeldern.`,
            [i, nb],
          );
          progressed = true;
          break;
        }
      }
      if (progressed) break;
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 2. no_adjacent_tree: unknown cell without any adjacent unpaired tree must be grass
    for (let i = 0; i < n; i++) {
      if (cells[i] !== 0) continue;
      if (!hasAnyUnpairedTreeNeighbor(board, i)) {
        setCell(
          i, -1, 'no_adjacent_tree',
          `An ${coordLabel(w, i)} grenzt kein freier Baum direkt an – hier kann kein Zelt stehen.`,
          [i],
        );
        progressed = true;
        break;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 3. line_complete: row/col already has all required tents -> rest is grass
    for (let y = 0; y < h; y++) {
      const unk = [];
      let tents = 0;
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (cells[idx] === 1) tents++;
        else if (cells[idx] === 0) unk.push(idx);
      }
      if (unk.length > 0 && tents === rowClues[y]) {
        setCell(
          unk[0], -1, 'line_complete',
          `Zeile ${y + 1} hat bereits alle ${rowClues[y]} Zelte – die übrigen Felder bleiben frei.`,
          unk,
        );
        progressed = true;
        break;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }
    for (let x = 0; x < w; x++) {
      const unk = [];
      let tents = 0;
      for (let y = 0; y < h; y++) {
        const idx = y * w + x;
        if (cells[idx] === 1) tents++;
        else if (cells[idx] === 0) unk.push(idx);
      }
      if (unk.length > 0 && tents === colClues[x]) {
        setCell(
          unk[0], -1, 'line_complete',
          `Spalte ${x + 1} hat bereits alle ${colClues[x]} Zelte – die übrigen Felder bleiben frei.`,
          unk,
        );
        progressed = true;
        break;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 4. Simple placements (line_fill, tree_single_spot)
    if (!preferPlacement && trySimplePlacements()) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 5. tree_common_block: an unpaired tree's remaining candidates all touch some unknown cell u
    for (const t of board.trees) {
      if (board.pairedTrees.has(t)) continue;
      const cands = orthoNeighbors(w, h, t).filter(
        nb => cells[nb] === 0 || (cells[nb] === 1 && !board.pairedTents.has(nb)),
      );
      if (cands.length < 2 || cands.some(c => cells[c] === 1)) continue;
      // Intersection of 8-neighborhoods of all cands
      const firstSet = new Set(touchNeighbors(w, h, cands[0]));
      for (let k = 1; k < cands.length; k++) {
        const nextSet = new Set(touchNeighbors(w, h, cands[k]));
        for (const u of firstSet) {
          if (!nextSet.has(u)) firstSet.delete(u);
        }
      }
      for (const u of firstSet) {
        if (cells[u] === 0 && !cands.includes(u)) {
          setCell(
            u, -1, 'tree_common_block',
            `Egal wo das Zelt für den Baum in ${coordLabel(w, t)} steht – es berührt immer ${coordLabel(w, u)}.`,
            [t, ...cands, u],
          );
          progressed = true;
          break;
        }
      }
      if (progressed) break;
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 6. line_packing: non-adjacency capacity along each row and column
    const checkLinePacking = (isRow, lineIdx, target, indices, step) => {
      let tents = 0;
      const unk = [];
      for (const idx of indices) {
        if (cells[idx] === 1) tents++;
        else if (cells[idx] === 0) unk.push(idx);
      }
      const need = target - tents;
      if (need <= 0 || unk.length === 0) return false;
      const runs = lineRuns(unk, step);
      const cap = maxCapacity(runs);
      if (cap < need) return 'contradiction';

      const lineName = isRow ? `Zeile ${lineIdx + 1}` : `Spalte ${lineIdx + 1}`;
      if (cap === need) {
        // Odd runs force alternating tents and grass
        for (const run of runs) {
          if (run.length % 2 === 1) {
            setCell(
              run[0], 1, 'line_packing',
              `In ${lineName} passen maximal ${need} Zelte ohne sich zu berühren – in dieser Dreier-/Ungeraden-Gruppe muss außen ein Zelt stehen.`,
              run,
            );
            return true;
          }
        }
        // Even runs: every pair (run[2j], run[2j+1]) must contain 1 tent -> blocks cells touching both!
        for (const run of runs) {
          for (let j = 0; j < run.length; j += 2) {
            const a = run[j];
            const b = run[j + 1];
            const nbA = new Set(touchNeighbors(w, h, a));
            for (const u of touchNeighbors(w, h, b)) {
              if (cells[u] === 0 && nbA.has(u) && u !== a && u !== b) {
                setCell(
                  u, -1, 'line_packing',
                  `In ${lineName} braucht das freie Paar genau ein Zelt – deshalb bleibt das angrenzende Feld ${coordLabel(w, u)} frei.`,
                  [a, b, u],
                );
                return true;
              }
            }
          }
        }
      }

      // Single-cell capacity check: if omitting cell c drops capacity below need, c must be a tent
      for (const c of unk) {
        const withoutC = unk.filter(idx => idx !== c);
        if (maxCapacity(lineRuns(withoutC, step)) < need) {
          setCell(
            c, 1, 'line_packing',
            `Ohne ein Zelt in ${coordLabel(w, c)} hätten in ${lineName} nicht mehr genug Zelte mit Abstand Platz.`,
            unk,
          );
          return true;
        }
      }

      // Single-cell exclusion: if placing a tent at c (removing c and adjacent in line) drops remaining capacity below need - 1, c must be grass
      for (const c of unk) {
        const remaining = unk.filter(idx => idx !== c && idx !== c - step && idx !== c + step);
        if (maxCapacity(lineRuns(remaining, step)) < need - 1) {
          setCell(
            c, -1, 'line_packing',
            `Ein Zelt in ${coordLabel(w, c)} würde in ${lineName} zu viele Plätze blockieren, sodass nicht mehr genug Zelte passen.`,
            unk,
          );
          return true;
        }
      }
      return false;
    };

    for (let y = 0; y < h; y++) {
      const indices = Array.from({ length: w }, (_, x) => y * w + x);
      const res = checkLinePacking(true, y, rowClues[y], indices, 1);
      if (res === 'contradiction') return { contradiction: true, stuck: false, rules, moves };
      if (res) { progressed = true; break; }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }
    for (let x = 0; x < w; x++) {
      const indices = Array.from({ length: h }, (_, y) => y * w + x);
      const res = checkLinePacking(false, x, colClues[x], indices, w);
      if (res === 'contradiction') return { contradiction: true, stuck: false, rules, moves };
      if (res) { progressed = true; break; }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 7. tree_line_budget: unpaired trees whose ALL remaining candidates lie in one row/col
    //    consume that line's tent quota; if those trees have pairwise disjoint candidates and
    //    equal the remaining need of the line, all other unknown cells in the line are grass.
    const checkTreeLineBudget = (isRow, lineIdx, target, indices) => {
      const lineSet = new Set(indices);
      let tents = 0;
      const unk = [];
      for (const idx of indices) {
        if (cells[idx] === 1) tents++;
        else if (cells[idx] === 0) unk.push(idx);
      }
      const need = target - tents;
      if (need <= 0 || unk.length === 0) return false;

      // Collect unpaired trees with no unpaired tent yet whose all unknown candidates are in this line
      const forcedTrees = [];
      for (const t of board.trees) {
        if (board.pairedTrees.has(t)) continue;
        const nbs = orthoNeighbors(w, h, t);
        if (nbs.some(nb => cells[nb] === 1 && !board.pairedTents.has(nb))) continue;
        const cands = nbs.filter(nb => cells[nb] === 0);
        if (cands.length > 0 && cands.every(c => lineSet.has(c))) {
          forcedTrees.push({ tree: t, cands });
        }
      }
      if (forcedTrees.length === 0) return false;

      // Greedy/exact disjoint selection: even if two forced trees share a candidate, each tree needs
      // its own distinct tent in this line -> total forced tents in this line is at least forcedTrees.length!
      // (Because trees are matched 1-to-1 to distinct tents!)
      if (forcedTrees.length > need) return 'contradiction';
      if (forcedTrees.length === need) {
        const covered = new Set();
        for (const ft of forcedTrees) for (const c of ft.cands) covered.add(c);
        const outside = unk.filter(c => !covered.has(c));
        if (outside.length > 0) {
          const lineName = isRow ? `Zeile ${lineIdx + 1}` : `Spalte ${lineIdx + 1}`;
          setCell(
            outside[0], -1, 'tree_line_budget',
            `Die ${need} noch offenen Zelte in ${lineName} werden bereits vollständig von Bäumen beansprucht, die nur in dieser ${isRow ? 'Zeile' : 'Spalte'} Platz haben.`,
            [...forcedTrees.map(f => f.tree), outside[0]],
          );
          return true;
        }
      }
      return false;
    };

    for (let y = 0; y < h; y++) {
      const indices = Array.from({ length: w }, (_, x) => y * w + x);
      const res = checkTreeLineBudget(true, y, rowClues[y], indices);
      if (res === 'contradiction') return { contradiction: true, stuck: false, rules, moves };
      if (res) { progressed = true; break; }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }
    for (let x = 0; x < w; x++) {
      const indices = Array.from({ length: h }, (_, y) => y * w + x);
      const res = checkTreeLineBudget(false, x, colClues[x], indices);
      if (res === 'contradiction') return { contradiction: true, stuck: false, rules, moves };
      if (res) { progressed = true; break; }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 8. double_line_packing: two adjacent rows (or columns) cannot place tents in the same or
    //    adjacent columns (or rows) due to 8-neighbor non-touching. When the combined remaining
    //    need of the 2-line band equals the band's max non-adjacent capacity, even-offset positions
    //    in odd runs must be grass and single-cell odd-offset positions must be tents.
    const checkDoubleBand = (isRows, idx0, need0, need1) => {
      const totalNeed = need0 + need1;
      if (totalNeed <= 0 || need0 < 0 || need1 < 0) return false;
      const len = isRows ? w : h;
      const activeCoords = [];
      const cellsAt = new Map();
      for (let k = 0; k < len; k++) {
        const c0 = isRows ? idx0 * w + k : k * w + idx0;
        const c1 = isRows ? (idx0 + 1) * w + k : k * w + (idx0 + 1);
        const open = [];
        if (cells[c0] === 0) open.push(c0);
        if (cells[c1] === 0) open.push(c1);
        if (open.length > 0) {
          activeCoords.push(k);
          cellsAt.set(k, open);
        }
      }
      if (activeCoords.length === 0) return false;
      const runs = lineRuns(activeCoords, 1);
      const cap = maxCapacity(runs);
      if (cap < totalNeed) return 'contradiction';
      if (cap === totalNeed) {
        const bandName = isRows
          ? `Zeilen ${idx0 + 1} und ${idx0 + 2}`
          : `Spalten ${idx0 + 1} und ${idx0 + 2}`;
        for (const run of runs) {
          if (run.length % 2 !== 1) continue;
          // Odd-length run: even indices (0, 2, ...) must each hold a tent; odd indices (1, 3, ...) must be grass
          for (let j = 1; j < run.length; j += 2) {
            const open = cellsAt.get(run[j]);
            if (open.length > 0) {
              setCell(
                open[0], -1, 'double_line_packing',
                `In den benachbarten ${bandName} passen zusammen maximal ${totalNeed} Zelte – dazwischen bleibt ${coordLabel(w, open[0])} zwingend frei.`,
                run.flatMap(k => cellsAt.get(k)),
              );
              return true;
            }
          }
          for (let j = 0; j < run.length; j += 2) {
            const open = cellsAt.get(run[j]);
            if (open.length === 1) {
              setCell(
                open[0], 1, 'double_line_packing',
                `In den benachbarten ${bandName} passen zusammen maximal ${totalNeed} Zelte – auf ${coordLabel(w, open[0])} muss zwingend ein Zelt stehen.`,
                run.flatMap(k => cellsAt.get(k)),
              );
              return true;
            }
          }
        }
      }
      return false;
    };

    for (let y = 0; y < h - 1; y++) {
      let t0 = 0, t1 = 0;
      for (let x = 0; x < w; x++) {
        if (cells[y * w + x] === 1) t0++;
        if (cells[(y + 1) * w + x] === 1) t1++;
      }
      const res = checkDoubleBand(true, y, rowClues[y] - t0, rowClues[y + 1] - t1);
      if (res === 'contradiction') return { contradiction: true, stuck: false, rules, moves };
      if (res) { progressed = true; break; }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }
    for (let x = 0; x < w - 1; x++) {
      let t0 = 0, t1 = 0;
      for (let y = 0; y < h; y++) {
        if (cells[y * w + x] === 1) t0++;
        if (cells[y * w + x + 1] === 1) t1++;
      }
      const res = checkDoubleBand(false, x, colClues[x] - t0, colClues[x + 1] - t1);
      if (res === 'contradiction') return { contradiction: true, stuck: false, rules, moves };
      if (res) { progressed = true; break; }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    return { contradiction: false, stuck: true, rules, moves };
  }
}

const TRIVIAL_TENTS_MARK_RULES = new Set([
  'tent_separation',
  'no_adjacent_tree',
  'line_complete',
]);

export function tentsHint(grid, playerCells) {
  const board = tentsModel(grid, playerCells, { safeSolution: grid.solution });
  const maxIters = board.n * 2 + 10;
  let fallback = null;
  for (let i = 0; i < maxIters; i++) {
    const res = deduceTents(board, { singleStep: true, preferPlacement: true });
    if (res.contradiction || res.moves.length === 0) break;
    const move = res.moves[0];
    if (move.value === -1 && TRIVIAL_TENTS_MARK_RULES.has(move.rule)) {
      if (!fallback) fallback = move;
      continue;
    }
    return {
      cell: move.cell,
      value: move.value === 1 ? 'T' : 'X',
      rule: move.rule,
      reason: move.reason,
      related: move.related,
    };
  }
  return fallback
    ? {
        cell: fallback.cell,
        value: fallback.value === 1 ? 'T' : 'X',
        rule: fallback.rule,
        reason: fallback.reason,
        related: fallback.related,
      }
    : null;
}
