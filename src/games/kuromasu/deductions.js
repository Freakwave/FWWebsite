/**
 * Pure deterministic deduction engine for Schäfchenblick (Kuromasu / Range).
 *
 * Rules:
 * 1. Numbered cells (Schäfchen) are always open meadow (Wiese) and cannot hold a hay bale.
 * 2. Each numbered cell sees exactly that many open meadow cells in the 4 orthogonal
 *    directions combined, including itself, stopping at hay bales (Heuballen) or board edges.
 * 3. No two hay bales may be orthogonally adjacent.
 * 4. All open meadow cells form a single orthogonally connected region.
 *
 * Model cell states:
 *   0  = unknown
 *   1  = Heuballen (blocker)
 *  -1  = Wiese (open meadow)
 */

const DIRS = [
  [0, -1], // N
  [1, 0],  // E
  [0, 1],  // S
  [-1, 0], // W
];

export function kuromasuOrtho(w, h, idx) {
  const x = idx % w;
  const y = Math.floor(idx / w);
  const out = [];
  if (y > 0) out.push(idx - w);
  if (x + 1 < w) out.push(idx + 1);
  if (y + 1 < h) out.push(idx + w);
  if (x > 0) out.push(idx - 1);
  return out;
}

/**
 * Computes sightline metrics from clue cell `idx` in all 4 directions.
 * For each direction d:
 *   - known[d]: contiguous confirmed Wiese (-1) cells starting from idx (excluding idx)
 *   - maxReach[d]: contiguous non-Heuballen (!== 1) cells starting from idx (excluding idx)
 *   - firstUnknown[d]: cell index of the first unknown (0) right after known[d], or -1 if blocked/edge
 *   - afterUnknown[d]: contiguous confirmed Wiese (-1) cells immediately beyond firstUnknown[d]
 */
export function clueRays(w, h, cells, idx) {
  const x0 = idx % w;
  const y0 = Math.floor(idx / w);
  const known = [0, 0, 0, 0];
  const maxReach = [0, 0, 0, 0];
  const firstUnknown = [-1, -1, -1, -1];
  const afterUnknown = [0, 0, 0, 0];

  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d];
    let step = 1;
    let seenUnknown = false;
    let countingAfter = false;
    while (true) {
      const nx = x0 + dx * step;
      const ny = y0 + dy * step;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) break;
      const ni = ny * w + nx;
      const v = cells[ni];
      if (v === 1) break;
      maxReach[d] = step;
      if (!seenUnknown) {
        if (v === -1) {
          known[d] = step;
        } else {
          seenUnknown = true;
          firstUnknown[d] = ni;
          countingAfter = true;
        }
      } else if (countingAfter) {
        if (v === -1) afterUnknown[d]++;
        else countingAfter = false;
      }
      step++;
    }
  }

  const knownTotal = 1 + known[0] + known[1] + known[2] + known[3];
  const maxTotal = 1 + maxReach[0] + maxReach[1] + maxReach[2] + maxReach[3];
  return { known, maxReach, firstUnknown, afterUnknown, knownTotal, maxTotal };
}

/**
 * Builds the deduction board model.
 * Incorporates player marks safely when `safeSolution` is provided:
 * only marks consistent with the true solution narrow the model, so mistaken
 * player notes never cause false hints or contradictions.
 */
export function kuromasuModel(grid, playerCells = {}, { safeSolution = null } = {}) {
  const { w, h, n, clues } = grid;
  const cells = new Int8Array(n);
  const clueCells = [];

  for (let i = 0; i < n; i++) {
    if (clues[i] > 0) {
      cells[i] = -1;
      clueCells.push(i);
    }
  }

  for (const [key, val] of Object.entries(playerCells)) {
    const idx = Number(key);
    if (!Number.isInteger(idx) || idx < 0 || idx >= n || clues[idx] > 0) continue;
    if (val === 'H') {
      if (!safeSolution || safeSolution[idx] === 1) cells[idx] = 1;
    } else if (val === 'X') {
      if (!safeSolution || safeSolution[idx] === 0) cells[idx] = -1;
    }
  }

  return { w, h, n, clues, clueCells, cells };
}

function areConfirmedWhiteConnected(w, h, n, cells, blockedCell = -1) {
  let start = -1;
  let totalWhite = 0;
  for (let i = 0; i < n; i++) {
    if (cells[i] === -1) {
      totalWhite++;
      if (start === -1) start = i;
    }
  }
  if (totalWhite <= 1) return true;

  const visited = new Uint8Array(n);
  const queue = [start];
  visited[start] = 1;
  let reachedWhite = 1;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    const x = cur % w;
    const y = Math.floor(cur / w);
    if (y > 0) {
      const nb = cur - w;
      if (!visited[nb] && nb !== blockedCell && cells[nb] !== 1) {
        visited[nb] = 1;
        if (cells[nb] === -1) reachedWhite++;
        queue.push(nb);
      }
    }
    if (x + 1 < w) {
      const nb = cur + 1;
      if (!visited[nb] && nb !== blockedCell && cells[nb] !== 1) {
        visited[nb] = 1;
        if (cells[nb] === -1) reachedWhite++;
        queue.push(nb);
      }
    }
    if (y + 1 < h) {
      const nb = cur + w;
      if (!visited[nb] && nb !== blockedCell && cells[nb] !== 1) {
        visited[nb] = 1;
        if (cells[nb] === -1) reachedWhite++;
        queue.push(nb);
      }
    }
    if (x > 0) {
      const nb = cur - 1;
      if (!visited[nb] && nb !== blockedCell && cells[nb] !== 1) {
        visited[nb] = 1;
        if (cells[nb] === -1) reachedWhite++;
        queue.push(nb);
      }
    }
  }

  return reachedWhite === totalWhite;
}

/**
 * Finds and applies the first single pure-deductive step on `board`.
 * Returns `{ move }` or `{ contradiction: true }` or `null` (solved or stuck).
 */
export function stepKuromasu(board) {
  const { w, h, n, clues, clueCells, cells } = board;

  // Rule 1: No two hay bales orthogonally adjacent
  for (let i = 0; i < n; i++) {
    if (cells[i] !== 1) continue;
    for (const nb of kuromasuOrtho(w, h, i)) {
      if (cells[nb] === 1) return { contradiction: true };
    }
  }
  for (let i = 0; i < n; i++) {
    if (cells[i] !== 1) continue;
    for (const nb of kuromasuOrtho(w, h, i)) {
      if (cells[nb] === 0) {
        cells[nb] = -1;
        return {
          move: {
            rule: 'bale_no_adjacent',
            cell: nb,
            value: 'X',
            related: [i, nb],
            reason: 'Zwei Heuballen dürfen nicht direkt nebeneinander liegen – dieses Feld bleibt freie Wiese.',
          },
        };
      }
    }
  }

  // Rule 2: Clue max sightline equals target -> all reachable cells must be open meadow
  for (const ci of clueCells) {
    const k = clues[ci];
    const rays = clueRays(w, h, cells, ci);
    if (rays.knownTotal > k || rays.maxTotal < k) return { contradiction: true };
    if (rays.maxTotal === k && rays.knownTotal < k) {
      const x0 = ci % w;
      const y0 = Math.floor(ci / w);
      for (let d = 0; d < 4; d++) {
        const [dx, dy] = DIRS[d];
        for (let step = 1; step <= rays.maxReach[d]; step++) {
          const ni = (y0 + dy * step) * w + (x0 + dx * step);
          if (cells[ni] === 0) {
            cells[ni] = -1;
            return {
              move: {
                rule: 'clue_exact_max',
                cell: ni,
                value: 'X',
                related: [ci, ni],
                reason: `Das Schäfchen (${k}) erreicht seine Sichtweite nur, wenn alle noch offenen Sichtfelder Wiese bleiben.`,
              },
            };
          }
        }
      }
    }
  }

  // Rule 3: Clue already sees exactly k confirmed meadow cells -> cap every open direction with a hay bale
  for (const ci of clueCells) {
    const k = clues[ci];
    const rays = clueRays(w, h, cells, ci);
    if (rays.knownTotal === k) {
      for (let d = 0; d < 4; d++) {
        const u = rays.firstUnknown[d];
        if (u !== -1) {
          cells[u] = 1;
          return {
            move: {
              rule: 'clue_exact_known',
              cell: u,
              value: 'H',
              related: [ci, u],
              reason: `Das Schäfchen (${k}) sieht bereits genau ${k} Wiesenfelder – direkt dahinter muss ein Heuballen die Sicht begrenzen.`,
            },
          };
        }
      }
    }
  }

  // Rule 4: Forced extension — even with max reach in the other 3 directions, direction d must extend
  for (const ci of clueCells) {
    const k = clues[ci];
    const rays = clueRays(w, h, cells, ci);
    const x0 = ci % w;
    const y0 = Math.floor(ci / w);
    for (let d = 0; d < 4; d++) {
      const otherMax = rays.maxTotal - rays.maxReach[d];
      const need = k - otherMax;
      if (need > rays.known[d]) {
        const [dx, dy] = DIRS[d];
        for (let step = 1; step <= need; step++) {
          const ni = (y0 + dy * step) * w + (x0 + dx * step);
          if (cells[ni] === 0) {
            cells[ni] = -1;
            return {
              move: {
                rule: 'clue_forced_extension',
                cell: ni,
                value: 'X',
                related: [ci, ni],
                reason: `Selbst bei voller Sicht in die anderen Richtungen braucht das Schäfchen (${k}) in diese Richtung mindestens ${need} ${need === 1 ? 'Wiesenfeld' : 'Wiesenfelder'}.`,
              },
            };
          }
        }
      }
    }
  }

  // Rule 5: Sight overflow — keeping the next unknown open would immediately join confirmed meadow cells and exceed k
  for (const ci of clueCells) {
    const k = clues[ci];
    const rays = clueRays(w, h, cells, ci);
    for (let d = 0; d < 4; d++) {
      const u = rays.firstUnknown[d];
      if (u === -1) continue;
      const joined = rays.knownTotal + 1 + rays.afterUnknown[d];
      if (joined > k) {
        cells[u] = 1;
        return {
          move: {
            rule: 'clue_overflow_block',
            cell: u,
            value: 'H',
            related: [ci, u],
            reason: `Bliebe dieses Feld Wiese, sähe das Schäfchen (${k}) sofort ${joined} Wiesenfelder – hier muss ein Heuballen liegen.`,
          },
        };
      }
    }
  }

  // Rule 6: Connectivity articulation — placing a hay bale must never split the confirmed meadow into disconnected parts
  if (!areConfirmedWhiteConnected(w, h, n, cells)) {
    return { contradiction: true };
  }
  for (let i = 0; i < n; i++) {
    if (cells[i] !== 0) continue;
    // Quick pre-filter: only cells with >= 2 non-bale neighbors can disconnect the meadow
    let openNbs = 0;
    for (const nb of kuromasuOrtho(w, h, i)) {
      if (cells[nb] !== 1) openNbs++;
    }
    if (openNbs < 2) continue;
    if (!areConfirmedWhiteConnected(w, h, n, cells, i)) {
      cells[i] = -1;
      return {
        move: {
          rule: 'connectivity_articulation',
          cell: i,
          value: 'X',
          related: [i],
          reason: 'Ein Heuballen auf diesem Feld würde die Wiese in zwei getrennte Teile schneiden – es muss freie Wiese bleiben.',
        },
      };
    }
  }

  // Rule 7: Perpendicular corner rule — if a clue cannot take both perpendicular adjacent unknowns as meadow,
  // at least one of them must be a hay bale, so the diagonal corner sharing both as orthogonal neighbors must be meadow.
  for (const ci of clueCells) {
    const k = clues[ci];
    const rays = clueRays(w, h, cells, ci);
    const x0 = ci % w;
    const y0 = Math.floor(ci / w);
    const pairs = [[0, 1], [1, 2], [2, 3], [3, 0]];
    for (const [d1, d2] of pairs) {
      if (rays.known[d1] !== 0 || rays.known[d2] !== 0) continue;
      const u1 = rays.firstUnknown[d1];
      const u2 = rays.firstUnknown[d2];
      if (u1 === -1 || u2 === -1) continue;
      const bothTotal = rays.knownTotal + (1 + rays.afterUnknown[d1]) + (1 + rays.afterUnknown[d2]);
      if (bothTotal <= k) continue;
      const cx = x0 + DIRS[d1][0] + DIRS[d2][0];
      const cy = y0 + DIRS[d1][1] + DIRS[d2][1];
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      const corner = cy * w + cx;
      if (cells[corner] === 0) {
        cells[corner] = -1;
        return {
          move: {
            rule: 'clue_corner_diagonal',
            cell: corner,
            value: 'X',
            related: [ci, u1, u2, corner],
            reason: `Das Schäfchen (${k}) kann nicht beide Nachbarfelder als Wiese nehmen – mindestens eines wird ein Heuballen, daher bleibt das Eckfeld dazwischen freie Wiese.`,
          },
        };
      }
    }
  }

  return null;
}

/**
 * Runs pure deterministic propagation until solved, stuck, or contradiction.
 */
export function deduceKuromasu(board) {
  const rules = {};
  const moves = [];

  while (true) {
    const step = stepKuromasu(board);
    if (!step) break;
    if (step.contradiction) return { contradiction: true, stuck: false, rules, moves };
    const { move } = step;
    rules[move.rule] = (rules[move.rule] ?? 0) + 1;
    moves.push(move);
  }

  let stuck = false;
  for (let i = 0; i < board.n; i++) {
    if (board.cells[i] === 0) {
      stuck = true;
      break;
    }
  }
  return { contradiction: false, stuck, rules, moves };
}

/**
 * Returns a single crisp deductive hint building safely on the player's current board.
 */
export function kuromasuHint(grid, playerCells) {
  const board = kuromasuModel(grid, playerCells, { safeSolution: grid.solution });
  const maxIters = board.n * 2 + 10;
  let fallback = null;
  for (let i = 0; i < maxIters; i++) {
    const step = stepKuromasu(board);
    if (!step || step.contradiction) return fallback;
    if (step.move.rule === 'bale_no_adjacent' && step.move.value === 'X') {
      if (!fallback) fallback = step.move;
      continue;
    }
    return step.move;
  }
  return fallback;
}
