/**
 * Purely deterministic deductive solver and single-step hint engine for Laternenhof (Akari / Light Up).
 * `grid.walls[i]`:
 *   -2 = white courtyard cell
 *   -1 = unnumbered wall
 *   0..4 = numbered wall
 *
 * `board.cells[i]` (for white cells):
 *   0 = unknown
 *   1 = lantern
 *  -1 = empty (cannot hold lantern)
 *   2 = wall
 */

const ORTHO = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function coordLabel(w, idx) {
  return `Spalte ${(idx % w) + 1}, Zeile ${Math.floor(idx / w) + 1}`;
}

export function akariOrtho(w, h, idx) {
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

/**
 * Returns all white cells visible from `idx` (including `idx` itself) along orthogonal rays stopped by walls.
 */
export function visibleCells(w, h, walls, idx) {
  const out = [idx];
  const x = idx % w;
  const y = Math.floor(idx / w);
  for (const [dx, dy] of ORTHO) {
    let nx = x + dx;
    let ny = y + dy;
    while (nx >= 0 && nx < w && ny >= 0 && ny < h) {
      const ni = ny * w + nx;
      if (walls[ni] !== -2) break;
      out.push(ni);
      nx += dx;
      ny += dy;
    }
  }
  return out;
}

export function akariModel(grid, playerCells = {}, { safeSolution = null } = {}) {
  const { w, h, walls } = grid;
  const n = w * h;
  const cells = new Int8Array(n);
  const vis = new Array(n);
  const numberedWalls = [];

  for (let i = 0; i < n; i++) {
    if (walls[i] !== -2) {
      cells[i] = 2;
      if (walls[i] >= 0) numberedWalls.push(i);
    } else {
      vis[i] = visibleCells(w, h, walls, i);
    }
  }

  for (const [k, v] of Object.entries(playerCells)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= n || walls[idx] !== -2) continue;
    if (v === 'L') {
      cells[idx] = 1;
    } else if (v === 'X') {
      if (!safeSolution || safeSolution[idx] !== 1) cells[idx] = -1;
    }
  }

  return { w, h, n, walls, cells, vis, numberedWalls };
}

function computeLit(board) {
  const lit = new Uint8Array(board.n);
  for (let i = 0; i < board.n; i++) {
    if (board.cells[i] === 1) {
      for (const v of board.vis[i]) lit[v] = 1;
    }
  }
  return lit;
}

function recordMove(moves, rules, rule, cell, value, reason, related = []) {
  rules[rule] = (rules[rule] ?? 0) + 1;
  moves.push({ rule, cell, value, reason, related });
}

export function deduceAkari(board, { singleStep = false, preferPlacement = false } = {}) {
  const rules = {};
  const moves = [];
  const { w, h, n, walls, cells, vis, numberedWalls } = board;

  const setCell = (cell, value, rule, reason, related = []) => {
    if (cells[cell] !== 0) return false;
    cells[cell] = value;
    recordMove(moves, rules, rule, cell, value, reason, related);
    return true;
  };

  while (true) {
    const lit = computeLit(board);

    // Check contradictions
    for (let i = 0; i < n; i++) {
      if (cells[i] === 1) {
        for (const v of vis[i]) {
          if (v !== i && cells[v] === 1) {
            return { contradiction: true, stuck: false, rules, moves };
          }
        }
      }
    }
    for (const wallIdx of numberedWalls) {
      let lanterns = 0, unk = 0;
      for (const nb of akariOrtho(w, h, wallIdx)) {
        if (cells[nb] === 1) lanterns++;
        else if (cells[nb] === 0) unk++;
      }
      if (lanterns > walls[wallIdx] || lanterns + unk < walls[wallIdx]) {
        return { contradiction: true, stuck: false, rules, moves };
      }
    }
    for (let i = 0; i < n; i++) {
      if (walls[i] !== -2 || lit[i]) continue;
      const cands = vis[i].filter(v => cells[v] === 0);
      if (cands.length === 0) return { contradiction: true, stuck: false, rules, moves };
    }

    // Check solved: all white cells lit and all numbered walls satisfied
    let allLit = true;
    for (let i = 0; i < n; i++) {
      if (walls[i] === -2 && !lit[i]) { allLit = false; break; }
    }
    let allWallsMet = true;
    for (const wallIdx of numberedWalls) {
      let lanterns = 0;
      for (const nb of akariOrtho(w, h, wallIdx)) if (cells[nb] === 1) lanterns++;
      if (lanterns !== walls[wallIdx]) { allWallsMet = false; break; }
    }
    let anyUnknown = false;
    for (let i = 0; i < n; i++) if (cells[i] === 0) { anyUnknown = true; break; }
    if (!anyUnknown && allLit && allWallsMet) {
      return { contradiction: false, stuck: false, rules, moves };
    }

    let progressed = false;

    const trySimplePlacements = () => {
      // Rule: wall_fill
      for (const wallIdx of numberedWalls) {
        const unk = [];
        let lanterns = 0;
        for (const nb of akariOrtho(w, h, wallIdx)) {
          if (cells[nb] === 1) lanterns++;
          else if (cells[nb] === 0) unk.push(nb);
        }
        if (unk.length > 0 && lanterns + unk.length === walls[wallIdx]) {
          setCell(
            unk[0], 1, 'wall_fill',
            `Die Wand mit der Zahl ${walls[wallIdx]} in ${coordLabel(w, wallIdx)} braucht genau noch ${unk.length} Laterne${unk.length === 1 ? '' : 'n'} auf den verbliebenen Nachbarfeldern.`,
            [wallIdx, ...unk],
          );
          return true;
        }
      }

      // Rule: unique_light_source (unlit cell has only 1 possible cell that can illuminate it)
      for (let i = 0; i < n; i++) {
        if (walls[i] !== -2 || lit[i]) continue;
        const cands = vis[i].filter(v => cells[v] === 0);
        if (cands.length === 1) {
          const target = cands[0];
          const reason = target === i
            ? `Das unbeleuchtete Feld in ${coordLabel(w, i)} kann von keinem anderen Feld erreicht werden – hier muss selbst eine Laterne stehen.`
            : `Das unbeleuchtete Feld in ${coordLabel(w, i)} kann nur noch von ${coordLabel(w, target)} beleuchtet werden.`;
          setCell(target, 1, 'unique_light_source', reason, [i, target]);
          return true;
        }
      }
      return false;
    };

    if (preferPlacement && trySimplePlacements()) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 1. lantern_ray_block: any unknown cell already illuminated cannot hold another lantern
    for (let i = 0; i < n; i++) {
      if (cells[i] === 0 && lit[i]) {
        const source = vis[i].find(v => cells[v] === 1);
        setCell(
          i, -1, 'lantern_ray_block',
          `Das Feld in ${coordLabel(w, i)} wird bereits von der Laterne in ${coordLabel(w, source)} beleuchtet – hier darf keine zweite Laterne stehen.`,
          [source, i],
        );
        progressed = true;
        break;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 2. wall_full: numbered wall already has its exact lantern count -> rest of orthogonal neighbors are empty
    for (const wallIdx of numberedWalls) {
      const unk = [];
      let lanterns = 0;
      for (const nb of akariOrtho(w, h, wallIdx)) {
        if (cells[nb] === 1) lanterns++;
        else if (cells[nb] === 0) unk.push(nb);
      }
      if (unk.length > 0 && lanterns === walls[wallIdx]) {
        setCell(
          unk[0], -1, 'wall_full',
          `Die Wand mit der Zahl ${walls[wallIdx]} in ${coordLabel(w, wallIdx)} hat bereits alle Laternen – die übrigen Nachbarfelder bleiben ohne Laterne.`,
          [wallIdx, ...unk],
        );
        progressed = true;
        break;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 3. Simple placements (wall_fill, unique_light_source)
    if (!preferPlacement && trySimplePlacements()) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 4. wall_diagonal_block: if a numbered wall needs `need` lanterns from `need + 1` unknown orthogonal
    //    neighbors, then any two perpendicular neighbors must contain at least 1 lantern, so their shared
    //    diagonal corner cell cannot hold a lantern!
    for (const wallIdx of numberedWalls) {
      const wx = wallIdx % w;
      const wy = Math.floor(wallIdx / w);
      const unk = [];
      let lanterns = 0;
      for (const nb of akariOrtho(w, h, wallIdx)) {
        if (cells[nb] === 1) lanterns++;
        else if (cells[nb] === 0) unk.push(nb);
      }
      const need = walls[wallIdx] - lanterns;
      if (need > 0 && unk.length - need === 1) {
        for (let a = 0; a < unk.length && !progressed; a++) {
          for (let b = a + 1; b < unk.length && !progressed; b++) {
            const ax = unk[a] % w, ay = Math.floor(unk[a] / w);
            const bx = unk[b] % w, by = Math.floor(unk[b] / w);
            // Perpendicular iff one differs in x from wall and the other differs in y
            if ((ax !== wx) === (bx !== wx)) continue;
            const dx = ax !== wx ? ax : bx;
            const dy = ay !== wy ? ay : by;
            const diag = dy * w + dx;
            if (walls[diag] === -2 && cells[diag] === 0) {
              setCell(
                diag, -1, 'wall_diagonal_block',
                `Mindestens eines der beiden angrenzenden Felder der Wand ${walls[wallIdx]} in ${coordLabel(w, wallIdx)} bekommt eine Laterne – das diagonal liegende Feld ${coordLabel(w, diag)} wird also sicher beleuchtet und bleibt frei.`,
                [wallIdx, unk[a], unk[b], diag],
              );
              progressed = true;
            }
          }
        }
      }
      if (progressed) break;
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 5. unlit_common_blocker: if an unlit cell `c` has candidate light sources S(c),
    //    any unknown cell `u` NOT in S(c) that sees ALL cells in S(c) cannot hold a lantern
    //    (because placing a lantern at `u` would block every candidate for `c` without lighting `c`).
    for (let c = 0; c < n && !progressed; c++) {
      if (walls[c] !== -2 || lit[c]) continue;
      const cands = vis[c].filter(v => cells[v] === 0);
      if (cands.length < 2 || cands.length > 4) continue;
      const candSet = new Set(cands);
      // Intersect visible sets of all candidates in cands
      let common = vis[cands[0]].filter(u => cells[u] === 0 && !candSet.has(u));
      for (let k = 1; k < cands.length && common.length > 0; k++) {
        const s = new Set(vis[cands[k]]);
        common = common.filter(u => s.has(u));
      }
      if (common.length > 0) {
        const u = common[0];
        setCell(
          u, -1, 'unlit_common_blocker',
          `Eine Laterne in ${coordLabel(w, u)} würde alle möglichen Lichtquellen für das dunkle Feld in ${coordLabel(w, c)} blockieren.`,
          [c, ...cands, u],
        );
        progressed = true;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 6. wall_subset_diff: if two numbered walls share a subset relationship on their unknown neighbors
    for (let i = 0; i < numberedWalls.length && !progressed; i++) {
      const wA = numberedWalls[i];
      let lA = 0;
      const uA = [];
      for (const nb of akariOrtho(w, h, wA)) {
        if (cells[nb] === 1) lA++;
        else if (cells[nb] === 0) uA.push(nb);
      }
      const needA = walls[wA] - lA;
      if (uA.length === 0) continue;

      for (let j = 0; j < numberedWalls.length && !progressed; j++) {
        if (i === j) continue;
        const wB = numberedWalls[j];
        let lB = 0;
        const uB = [];
        for (const nb of akariOrtho(w, h, wB)) {
          if (cells[nb] === 1) lB++;
          else if (cells[nb] === 0) uB.push(nb);
        }
        const needB = walls[wB] - lB;
        if (uB.length <= uA.length) continue;
        const setB = new Set(uB);
        if (!uA.every(c => setB.has(c))) continue;
        const diff = uB.filter(c => !uA.includes(c));
        const needDiff = needB - needA;
        if (needDiff < 0 || needDiff > diff.length) {
          return { contradiction: true, stuck: false, rules, moves };
        }
        if (needDiff === 0) {
          setCell(
            diff[0], -1, 'wall_subset_diff',
            `Die Wand in ${coordLabel(w, wA)} beansprucht bereits alle offenen Laternen der Wand in ${coordLabel(w, wB)} – ${coordLabel(w, diff[0])} bleibt frei.`,
            [wA, wB, diff[0]],
          );
          progressed = true;
        } else if (needDiff === diff.length) {
          setCell(
            diff[0], 1, 'wall_subset_diff',
            `Zusammen mit der Wand in ${coordLabel(w, wA)} müssen alle übrigen Nachbarfelder der Wand in ${coordLabel(w, wB)} eine Laterne erhalten.`,
            [wA, wB, diff[0]],
          );
          progressed = true;
        }
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    return { contradiction: false, stuck: true, rules, moves };
  }
}

const TRIVIAL_AKARI_MARK_RULES = new Set(['lantern_ray_block', 'wall_full']);

export function akariHint(grid, playerCells) {
  const board = akariModel(grid, playerCells, { safeSolution: grid.solution });
  const maxIters = board.n * 2 + 10;
  let fallback = null;
  for (let i = 0; i < maxIters; i++) {
    const res = deduceAkari(board, { singleStep: true, preferPlacement: true });
    if (res.contradiction || res.moves.length === 0) break;
    const move = res.moves[0];
    if (move.value === -1 && TRIVIAL_AKARI_MARK_RULES.has(move.rule)) {
      if (!fallback) fallback = move;
      continue;
    }
    return {
      cell: move.cell,
      value: move.value === 1 ? 'L' : 'X',
      rule: move.rule,
      reason: move.reason,
      related: move.related,
    };
  }
  return fallback
    ? {
        cell: fallback.cell,
        value: fallback.value === 1 ? 'L' : 'X',
        rule: fallback.rule,
        reason: fallback.reason,
        related: fallback.related,
      }
    : null;
}
