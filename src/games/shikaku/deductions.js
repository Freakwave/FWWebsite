/**
 * Purely deterministic deductive solver and single-step hint engine for Gartenbeete (Shikaku).
 *
 * `grid`: { w, h, n, clues: [{ id, cell, x, y, area }], solution: [{ id, x1, y1, x2, y2 }] }
 */

function coordLabel(x, y) {
  return `Spalte ${x + 1}, Zeile ${y + 1}`;
}

export function rectContains(r, x, y) {
  return x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;
}

export function rectsOverlap(a, b) {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

export function rectKey(r) {
  return `${r.x1},${r.y1},${r.x2},${r.y2}`;
}

/**
 * Generates all valid axis-aligned rectangles of area `clue.area` inside `w x h`
 * containing `(clue.x, clue.y)` and no other clue cell.
 */
export function clueCandidates(w, h, clues, clueIndex) {
  const clue = clues[clueIndex];
  const area = clue.area;
  const clueGrid = new Int16Array(w * h).fill(-1);
  for (let i = 0; i < clues.length; i++) clueGrid[clues[i].cell] = i;

  const rects = [];
  for (let rw = 1; rw <= area; rw++) {
    if (area % rw !== 0) continue;
    const rh = area / rw;
    if (rw > w || rh > h) continue;
    const minX1 = Math.max(0, clue.x - rw + 1);
    const maxX1 = Math.min(clue.x, w - rw);
    const minY1 = Math.max(0, clue.y - rh + 1);
    const maxY1 = Math.min(clue.y, h - rh);

    for (let y1 = minY1; y1 <= maxY1; y1++) {
      const y2 = y1 + rh - 1;
      for (let x1 = minX1; x1 <= maxX1; x1++) {
        const x2 = x1 + rw - 1;
        let hasOther = false;
        for (let y = y1; y <= y2 && !hasOther; y++) {
          for (let x = x1; x <= x2; x++) {
            const owner = clueGrid[y * w + x];
            if (owner !== -1 && owner !== clueIndex) {
              hasOther = true;
              break;
            }
          }
        }
        if (!hasOther) rects.push({ x1, y1, x2, y2 });
      }
    }
  }
  return rects;
}

export function shikakuModel(grid, playerRects = []) {
  const { w, h, clues } = grid;
  const n = w * h;
  const covered = new Int16Array(n).fill(-1);
  const placed = new Array(clues.length).fill(null);
  const cands = clues.map((_, k) => clueCandidates(w, h, clues, k));

  // Incorporate valid player-placed rectangles that contain exactly one clue with matching area
  const clueAt = new Int16Array(n).fill(-1);
  clues.forEach((c, i) => { clueAt[c.cell] = i; });

  for (const r of playerRects) {
    const area = (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1);
    let foundClue = -1;
    let valid = true;
    for (let y = r.y1; y <= r.y2 && valid; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        const idx = y * w + x;
        if (covered[idx] !== -1) { valid = false; break; }
        if (clueAt[idx] !== -1) {
          if (foundClue !== -1) { valid = false; break; }
          foundClue = clueAt[idx];
        }
      }
    }
    if (!valid || foundClue === -1 || clues[foundClue].area !== area || placed[foundClue]) continue;
    placed[foundClue] = { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 };
    cands[foundClue] = [placed[foundClue]];
    for (let y = r.y1; y <= r.y2; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        covered[y * w + x] = foundClue;
      }
    }
  }

  // Filter remaining candidates against already covered cells
  for (let k = 0; k < clues.length; k++) {
    if (placed[k]) continue;
    cands[k] = cands[k].filter(r => {
      for (let y = r.y1; y <= r.y2; y++) {
        for (let x = r.x1; x <= r.x2; x++) {
          if (covered[y * w + x] !== -1) return false;
        }
      }
      return true;
    });
  }

  return { w, h, n, clues, covered, placed, cands };
}

function placeRect(board, clueIdx, rect) {
  board.placed[clueIdx] = rect;
  board.cands[clueIdx] = [rect];
  for (let y = rect.y1; y <= rect.y2; y++) {
    for (let x = rect.x1; x <= rect.x2; x++) {
      board.covered[y * board.w + x] = clueIdx;
    }
  }
  for (let j = 0; j < board.clues.length; j++) {
    if (j === clueIdx || board.placed[j]) continue;
    board.cands[j] = board.cands[j].filter(r => !rectsOverlap(r, rect));
  }
}

function recordMove(moves, rules, rule, clueIdx, rect, reason, related = []) {
  rules[rule] = (rules[rule] ?? 0) + 1;
  moves.push({ rule, clueIdx, rect, reason, related });
}

export function deduceShikaku(board, { singleStep = false } = {}) {
  const rules = {};
  const moves = [];
  const { w, h, n, clues, covered, placed, cands } = board;

  while (true) {
    // Check contradictions & completion
    let allPlaced = true;
    for (let k = 0; k < clues.length; k++) {
      if (!placed[k]) {
        allPlaced = false;
        if (cands[k].length === 0) return { contradiction: true, stuck: false, rules, moves };
      }
    }
    if (allPlaced) {
      for (let i = 0; i < n; i++) {
        if (covered[i] === -1) return { contradiction: true, stuck: false, rules, moves };
      }
      return { contradiction: false, stuck: false, rules, moves };
    }

    let progressed = false;

    // 1. clue_single_rect: a clue has only 1 valid rectangle left
    for (let k = 0; k < clues.length; k++) {
      if (placed[k]) continue;
      if (cands[k].length === 1) {
        const r = cands[k][0];
        const clue = clues[k];
        placeRect(board, k, r);
        recordMove(
          moves, rules, 'clue_single_rect', k, r,
          `Für das Beet mit der Zahl ${clue.area} (${coordLabel(clue.x, clue.y)}) passt nur noch genau ein Rechteck (${r.x2 - r.x1 + 1} × ${r.y2 - r.y1 + 1}).`,
          [clue.cell],
        );
        progressed = true;
        break;
      }
    }
    if (progressed) {
      if (singleStep) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 2. cell_single_clue: an uncovered cell can only be covered by 1 clue
    for (let i = 0; i < n && !progressed; i++) {
      if (covered[i] !== -1) continue;
      const x = i % w;
      const y = Math.floor(i / w);
      let owner = -1;
      let count = 0;
      for (let k = 0; k < clues.length; k++) {
        if (placed[k]) continue;
        if (cands[k].some(r => rectContains(r, x, y))) {
          owner = k;
          count++;
          if (count > 1) break;
        }
      }
      if (count === 0) return { contradiction: true, stuck: false, rules, moves };
      if (count === 1) {
        const filtered = cands[owner].filter(r => rectContains(r, x, y));
        if (filtered.length === 1) {
          const r = filtered[0];
          const clue = clues[owner];
          placeRect(board, owner, r);
          recordMove(
            moves, rules, 'cell_single_clue', owner, r,
            `Das Feld in ${coordLabel(x, y)} kann nur vom Beet ${clue.area} (${coordLabel(clue.x, clue.y)}) erreicht werden – damit liegt dieses Rechteck fest.`,
            [i, clue.cell],
          );
          progressed = true;
        } else if (filtered.length < cands[owner].length) {
          cands[owner] = filtered;
          rules.cell_single_clue_narrow = (rules.cell_single_clue_narrow ?? 0) + 1;
          progressed = true;
        }
      }
    }
    if (progressed) {
      if (singleStep && moves.length > 0) return { contradiction: false, stuck: false, rules, moves };
      continue;
    }

    // 3. clue_forced_cells: intersection of all remaining candidates of clue k must belong to k,
    //    so eliminate any candidate of another clue j that overlaps this forced sub-rectangle.
    for (let k = 0; k < clues.length && !progressed; k++) {
      if (placed[k] || cands[k].length < 2) continue;
      let fx1 = 0, fy1 = 0, fx2 = w - 1, fy2 = h - 1;
      for (const r of cands[k]) {
        if (r.x1 > fx1) fx1 = r.x1;
        if (r.y1 > fy1) fy1 = r.y1;
        if (r.x2 < fx2) fx2 = r.x2;
        if (r.y2 < fy2) fy2 = r.y2;
      }
      if (fx1 > fx2 || fy1 > fy2) continue;
      const forced = { x1: fx1, y1: fy1, x2: fx2, y2: fy2 };
      for (let j = 0; j < clues.length; j++) {
        if (j === k || placed[j]) continue;
        const before = cands[j].length;
        const after = cands[j].filter(r => !rectsOverlap(r, forced));
        if (after.length < before) {
          cands[j] = after;
          rules.clue_forced_cells = (rules.clue_forced_cells ?? 0) + 1;
          progressed = true;
          if (after.length === 0) return { contradiction: true, stuck: false, rules, moves };
        }
      }
    }
    if (progressed) continue;

    // 4. candidate_orphan_prune: eliminate any candidate rectangle `r` of clue `k` that would
    //    leave some uncovered cell `u` outside `r` with zero valid covering rectangles from any other clue.
    for (let k = 0; k < clues.length && !progressed; k++) {
      if (placed[k] || cands[k].length < 2) continue;
      for (let ci = 0; ci < cands[k].length; ci++) {
        const r = cands[k][ci];
        let orphans = false;
        for (let u = 0; u < n; u++) {
          if (covered[u] !== -1) continue;
          const ux = u % w;
          const uy = Math.floor(u / w);
          if (rectContains(r, ux, uy)) continue;
          let canCover = false;
          for (let j = 0; j < clues.length; j++) {
            if (j === k || placed[j]) continue;
            if (cands[j].some(rj => rectContains(rj, ux, uy) && !rectsOverlap(rj, r))) {
              canCover = true;
              break;
            }
          }
          if (!canCover) {
            orphans = true;
            break;
          }
        }
        if (orphans) {
          cands[k] = cands[k].filter((_, idx) => idx !== ci);
          rules.candidate_orphan_prune = (rules.candidate_orphan_prune ?? 0) + 1;
          progressed = true;
          if (cands[k].length === 0) return { contradiction: true, stuck: false, rules, moves };
          break;
        }
      }
    }
    if (progressed) continue;

    return { contradiction: false, stuck: true, rules, moves };
  }
}

export function shikakuHint(grid, playerRects) {
  const board = shikakuModel(grid, playerRects);
  const res = deduceShikaku(board, { singleStep: true });
  if (res.contradiction || res.moves.length === 0) return null;
  const move = res.moves[0];
  return {
    clueIdx: move.clueIdx,
    rect: move.rect,
    rule: move.rule,
    reason: move.reason,
    related: move.related,
  };
}
