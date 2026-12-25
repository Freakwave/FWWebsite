/**
 * Pure deterministic deductive solver for Inselbrücken (Hashi / Hashiwokakero).
 *
 * Rules:
 * - Islands sit at grid coordinates (x, y) with target degree 1..8.
 * - Potential bridges connect two orthogonally visible islands (no island in between).
 * - Each pair of visible islands can have 0, 1, or 2 bridges.
 * - Bridges may not cross each other.
 * - Every island's incident bridge count must equal its target degree.
 * - All islands must form a single connected component.
 *
 * No guessing, assumption trials, or backtracking in deduceBridges().
 */

export function islandLabel(island) {
  return `(${island.x + 1}, ${island.y + 1})`;
}

export function bridgeEdgeId(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/**
 * Builds the static graph geometry (potential edges, incident lists, crossing pairs)
 * from a list of islands { id, x, y, target }.
 */
export function buildBridgeGraph(w, h, islands) {
  const byCoord = new Map();
  for (const isl of islands) {
    byCoord.set(isl.y * w + isl.x, isl.id);
  }

  const edges = [];
  const edgeById = new Map();
  const incident = islands.map(() => []);

  for (const isl of islands) {
    // Look East
    for (let x = isl.x + 1; x < w; x++) {
      const other = byCoord.get(isl.y * w + x);
      if (other !== undefined) {
        const index = edges.length;
        const id = bridgeEdgeId(isl.id, other);
        const edge = {
          index,
          id,
          a: isl.id,
          b: other,
          dir: 'H',
          y: isl.y,
          x1: isl.x,
          x2: x,
        };
        edges.push(edge);
        edgeById.set(id, edge);
        incident[isl.id].push(index);
        incident[other].push(index);
        break;
      }
    }
    // Look South
    for (let y = isl.y + 1; y < h; y++) {
      const other = byCoord.get(y * w + isl.x);
      if (other !== undefined) {
        const index = edges.length;
        const id = bridgeEdgeId(isl.id, other);
        const edge = {
          index,
          id,
          a: isl.id,
          b: other,
          dir: 'V',
          x: isl.x,
          y1: isl.y,
          y2: y,
        };
        edges.push(edge);
        edgeById.set(id, edge);
        incident[isl.id].push(index);
        incident[other].push(index);
        break;
      }
    }
  }

  // Precompute crossing pairs: a horizontal edge (y, x1..x2) crosses a vertical edge (x, y1..y2)
  // strictly in the interior: x1 < x < x2 and y1 < y < y2.
  const crosses = edges.map(() => []);
  for (let i = 0; i < edges.length; i++) {
    if (edges[i].dir !== 'H') continue;
    const hEdge = edges[i];
    for (let j = 0; j < edges.length; j++) {
      if (edges[j].dir !== 'V') continue;
      const vEdge = edges[j];
      if (hEdge.x1 < vEdge.x && vEdge.x < hEdge.x2 && vEdge.y1 < hEdge.y && hEdge.y < vEdge.y2) {
        crosses[i].push(j);
        crosses[j].push(i);
      }
    }
  }

  return { w, h, islands, edges, edgeById, incident, crosses };
}

/**
 * Creates a mutable deduction board from a puzzle grid and optional player state.
 * Each edge e has min[e] in {0, 1, 2} and max[e] in {0, 1, 2}.
 */
export function bridgesModel(grid, state = null) {
  const { islands, edges, edgeById, incident, crosses } = grid;
  const nIslands = islands.length;
  const nEdges = edges.length;
  const min = new Int8Array(nEdges);
  const max = new Int8Array(nEdges).fill(2);

  if (state?.bridges) {
    for (const [id, count] of Object.entries(state.bridges)) {
      const edge = edgeById.get(id);
      if (!edge) continue;
      const c = Number(count);
      if (c === 1 || c === 2) {
        min[edge.index] = Math.max(min[edge.index], c);
      }
    }
  }

  if (state?.marks) {
    for (const id of state.marks) {
      const edge = edgeById.get(id);
      if (!edge) continue;
      if (min[edge.index] === 0) {
        max[edge.index] = 0;
      }
    }
  }

  // Apply immediate crossing exclusions for already-placed bridges
  for (let e = 0; e < nEdges; e++) {
    if (min[e] >= 1) {
      for (const c of crosses[e]) {
        if (min[c] === 0) max[c] = 0;
      }
    }
  }

  return {
    grid,
    islands,
    edges,
    incident,
    crosses,
    nIslands,
    nEdges,
    min,
    max,
  };
}

function islandStats(board, islandId) {
  const inc = board.incident[islandId];
  let placed = 0;
  let maxTotal = 0;
  for (let k = 0; k < inc.length; k++) {
    const e = inc[k];
    placed += board.min[e];
    maxTotal += board.max[e];
  }
  const target = board.islands[islandId].target;
  return {
    target,
    placed,
    remaining: target - placed,
    remCapacity: maxTotal - placed,
    maxTotal,
  };
}

function hasContradiction(board) {
  for (let e = 0; e < board.nEdges; e++) {
    if (board.min[e] > board.max[e]) return true;
    if (board.min[e] >= 1) {
      for (const c of board.crosses[e]) {
        if (board.min[c] >= 1) return true;
      }
    }
  }
  for (let i = 0; i < board.nIslands; i++) {
    const st = islandStats(board, i);
    if (st.placed > st.target || st.maxTotal < st.target) return true;
  }
  // Check overall graph connectivity with edges that have max[e] >= 1
  if (board.nIslands > 1) {
    const visited = new Uint8Array(board.nIslands);
    const queue = [0];
    visited[0] = 1;
    let count = 1;
    while (queue.length) {
      const u = queue.pop();
      for (const e of board.incident[u]) {
        if (board.max[e] < 1) continue;
        const edge = board.edges[e];
        const v = edge.a === u ? edge.b : edge.a;
        if (!visited[v]) {
          visited[v] = 1;
          count++;
          queue.push(v);
        }
      }
    }
    if (count < board.nIslands) return true;
  }
  return false;
}

export function isBridgesSolvedBoard(board) {
  for (let e = 0; e < board.nEdges; e++) {
    if (board.min[e] !== board.max[e]) return false;
  }
  return !hasContradiction(board);
}

/**
 * Computes connected components using only confirmed bridges (min[e] >= 1).
 */
function confirmedComponents(board) {
  const compId = new Int32Array(board.nIslands).fill(-1);
  const compMembers = [];
  for (let i = 0; i < board.nIslands; i++) {
    if (compId[i] !== -1) continue;
    const id = compMembers.length;
    const members = [];
    const stack = [i];
    compId[i] = id;
    while (stack.length) {
      const u = stack.pop();
      members.push(u);
      for (const e of board.incident[u]) {
        if (board.min[e] < 1) continue;
        const edge = board.edges[e];
        const v = edge.a === u ? edge.b : edge.a;
        if (compId[v] === -1) {
          compId[v] = id;
          stack.push(v);
        }
      }
    }
    compMembers.push(members);
  }
  return { compId, compMembers };
}

/**
 * Checks if setting edge e to `count` bridges (where min[e] < count <= max[e])
 * would immediately form a closed, saturated sub-component smaller than all islands.
 */
function wouldIsolateComponent(board, e, count, compId, compMembers) {
  const edge = board.edges[e];
  const ca = compId[edge.a];
  const cb = compId[edge.b];

  const mergedMembers = ca === cb
    ? compMembers[ca]
    : [...compMembers[ca], ...compMembers[cb]];

  if (mergedMembers.length === board.nIslands) return false;

  const delta = count - board.min[e];
  const inMerged = new Uint8Array(board.nIslands);
  for (const u of mergedMembers) inMerged[u] = 1;

  // Check if any island in the merged component still has remaining needed bridges
  // that can leave the merged component (or even any remaining degree > 0 after adding delta).
  let openRemaining = 0;
  for (const u of mergedMembers) {
    const st = islandStats(board, u);
    const rem = st.remaining - (u === edge.a || u === edge.b ? delta : 0);
    if (rem < 0) return true; // over-capacity anyway
    if (rem > 0) {
      openRemaining += rem;
    }
  }
  if (openRemaining === 0) {
    return true;
  }

  // Even if openRemaining > 0, check if all remaining open capacity is strictly internal
  // or if no external edge can be used (considering crossings of e).
  let hasExternalOption = false;
  for (const u of mergedMembers) {
    const st = islandStats(board, u);
    const rem = st.remaining - (u === edge.a || u === edge.b ? delta : 0);
    if (rem <= 0) continue;
    for (const incE of board.incident[u]) {
      if (incE === e) continue;
      if (board.max[incE] <= board.min[incE]) continue;
      const otherEdge = board.edges[incE];
      const v = otherEdge.a === u ? otherEdge.b : otherEdge.a;
      if (!inMerged[v]) {
        // Make sure incE doesn't cross e
        if (board.crosses[e].includes(incE)) continue;
        hasExternalOption = true;
        break;
      }
    }
    if (hasExternalOption) break;
  }

  return !hasExternalOption;
}

/**
 * Finds the first deterministic single-step deduction on `board`.
 * Returns a move object or null if no rule applies.
 *
 * Move shape:
 * {
 *   rule: string,
 *   edgeIndex: number,
 *   edgeId: string,
 *   action: 'bridge' | 'mark',
 *   setMin?: number,  // when action === 'bridge'
 *   setMax?: number,  // when action === 'mark' (0) or cap (1)
 *   islands: number[],
 *   reason: string,
 * }
 */
export function findNextBridgeDeduction(board, { basicOnly = false } = {}) {
  const { islands, edges, incident, crosses, min, max, nIslands, nEdges } = board;

  // 1. Exact capacity fill & pigeonhole forced bridges (prefer direct bridge placements first!)
  // Rule 1a: Island capacity exact fill (remaining === remCapacity)
  for (let i = 0; i < nIslands; i++) {
    const st = islandStats(board, i);
    if (st.remaining <= 0) continue;
    if (st.remaining === st.remCapacity) {
      for (const e of incident[i]) {
        if (min[e] < max[e]) {
          const edge = edges[e];
          const other = edge.a === i ? edge.b : edge.a;
          const nextVal = max[e];
          return {
            rule: 'island-capacity',
            edgeIndex: e,
            edgeId: edge.id,
            action: 'bridge',
            setMin: nextVal,
            islands: [i, other],
            reason: `Insel ${islandLabel(islands[i])} (${islands[i].target}) braucht noch ${st.remaining} ${st.remaining === 1 ? 'Brücke' : 'Brücken'} und hat genau so viel Platz frei – zu Insel ${islandLabel(islands[other])} ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss eine Brücke'}.`,
          };
        }
      }
    }
  }

  // Rule 1b: Pigeonhole forced bridge (remaining > otherCapacity)
  for (let i = 0; i < nIslands; i++) {
    const st = islandStats(board, i);
    if (st.remaining <= 0) continue;
    for (const e of incident[i]) {
      const edgeRemCap = max[e] - min[e];
      if (edgeRemCap <= 0) continue;
      const otherCap = st.remCapacity - edgeRemCap;
      if (st.remaining > otherCap) {
        const mustAdd = st.remaining - otherCap;
        const nextVal = min[e] + mustAdd;
        const edge = edges[e];
        const other = edge.a === i ? edge.b : edge.a;
        return {
          rule: 'island-pigeonhole',
          edgeIndex: e,
          edgeId: edge.id,
          action: 'bridge',
          setMin: nextVal,
          islands: [i, other],
          reason: `Insel ${islandLabel(islands[i])} (${islands[i].target}) braucht noch ${st.remaining} ${st.remaining === 1 ? 'Brücke' : 'Brücken'}. Alle anderen Richtungen fassen zusammen höchstens ${otherCap} – daher ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss mindestens 1 Brücke'} zu Insel ${islandLabel(islands[other])}.`,
        };
      }
    }
  }

  // Rule 2 (basic): Crossing exclusion (if a bridge is already placed, crossing corridors get max = 0)
  for (let e = 0; e < nEdges; e++) {
    if (min[e] >= 1) {
      for (const c of crosses[e]) {
        if (max[c] > 0 && min[c] === 0) {
          const edge = edges[c];
          return {
            rule: 'bridge-crossing',
            edgeIndex: c,
            edgeId: edge.id,
            action: 'mark',
            setMax: 0,
            islands: [edge.a, edge.b],
            reason: `Zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} darf keine Brücke liegen, da sie eine bestehende Brücke kreuzen würde.`,
          };
        }
      }
    }
  }

  // Rule 3 (basic): Saturated island (placed === target => all remaining undecided incident edges capped at min[e])
  for (let i = 0; i < nIslands; i++) {
    const st = islandStats(board, i);
    if (st.remaining !== 0) continue;
    for (const e of incident[i]) {
      if (max[e] > min[e]) {
        const edge = edges[e];
        const other = edge.a === i ? edge.b : edge.a;
        const cap = min[e];
        return {
          rule: 'island-saturated',
          edgeIndex: e,
          edgeId: edge.id,
          action: cap === 0 ? 'mark' : 'cap',
          setMax: cap,
          islands: [i, other],
          reason: cap === 0
            ? `Insel ${islandLabel(islands[i])} (${islands[i].target}) hat schon alle Brücken – zur Insel ${islandLabel(islands[other])} kann keine weitere Brücke führen.`
            : `Insel ${islandLabel(islands[i])} (${islands[i].target}) hat schon alle Brücken – die Verbindung zu Insel ${islandLabel(islands[other])} bleibt bei 1 Brücke.`,
        };
      }
    }
  }

  if (basicOnly) return null;

  // Rule 4 (advanced): Neighbor remaining capacity cap
  // If an island needs only 1 more bridge, no incident undecided edge can add 2 bridges (max <= min + remaining).
  for (let i = 0; i < nIslands; i++) {
    const st = islandStats(board, i);
    if (st.remaining !== 1) continue;
    for (const e of incident[i]) {
      const cap = min[e] + 1;
      if (max[e] > cap) {
        const edge = edges[e];
        const other = edge.a === i ? edge.b : edge.a;
        return {
          rule: 'neighbor-cap',
          edgeIndex: e,
          edgeId: edge.id,
          action: 'cap',
          setMax: cap,
          islands: [i, other],
          reason: `Insel ${islandLabel(islands[i])} (${islands[i].target}) braucht nur noch 1 Brücke – zu Insel ${islandLabel(islands[other])} passt höchstens 1 Brücke.`,
        };
      }
    }
  }

  // Rule 5 (advanced): Connectivity bridge & Region parity (Handshaking Lemma on cut edges)
  // If removing an edge e (min[e] < max[e], max[e] >= 1) disconnects the remaining possible graph
  // into two halves S and V\S, then:
  // - e MUST have at least 1 bridge (connectivity-bridge).
  // - Moreover, every internal bridge inside S contributes 2 (even) to the degree sum of S,
  //   so the exact bridge count on e must match (sum_{u in S} target(u)) mod 2:
  //   even sum => must be 2 bridges; odd sum => must be exactly 1 bridge (region-parity).
  if (nIslands > 1) {
    for (let e = 0; e < nEdges; e++) {
      if (min[e] >= max[e] || max[e] < 1) continue;
      const edge = edges[e];
      const visited = new Uint8Array(nIslands);
      const stack = [edge.a];
      visited[edge.a] = 1;
      let reached = false;
      let sideSum = 0;
      let sideCount = 0;
      while (stack.length) {
        const u = stack.pop();
        if (u === edge.b) {
          reached = true;
          break;
        }
        sideSum += islands[u].target;
        sideCount++;
        for (const incE of incident[u]) {
          if (incE === e || max[incE] < 1) continue;
          const otherEdge = edges[incE];
          const v = otherEdge.a === u ? otherEdge.b : otherEdge.a;
          if (!visited[v]) {
            visited[v] = 1;
            stack.push(v);
          }
        }
      }
      if (!reached) {
        const isEven = (sideSum % 2) === 0;
        const smallerSide = Math.min(sideCount, nIslands - sideCount);
        if (isEven && min[e] < 2) {
          return {
            rule: 'region-parity',
            edgeIndex: e,
            edgeId: edge.id,
            action: 'bridge',
            setMin: 2,
            islands: [edge.a, edge.b],
            reason: `Die Verbindung zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} ist der einzige Ausgang für eine ${smallerSide}-Insel-Gruppe mit gerader Zahlensumme. Weil jede Brücke innerhalb der Gruppe 2 Enden zählt (gerade), müssen hier 2 Brücken hin.`,
          };
        }
        if (!isEven && min[e] === 0) {
          return {
            rule: 'connectivity-bridge',
            edgeIndex: e,
            edgeId: edge.id,
            action: 'bridge',
            setMin: 1,
            islands: [edge.a, edge.b],
            reason: `Ohne eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} wäre das Inselnetz getrennt – hier muss mindestens 1 Brücke hin.`,
          };
        }
        if (!isEven && min[e] === 1 && max[e] === 2) {
          return {
            rule: 'region-parity',
            edgeIndex: e,
            edgeId: edge.id,
            action: 'cap',
            setMax: 1,
            islands: [edge.a, edge.b],
            reason: `Die Verbindung zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} ist der einzige Ausgang für eine ${smallerSide}-Insel-Gruppe mit ungerader Zahlensumme. Weil jede Brücke innerhalb der Gruppe 2 Enden zählt (gerade), bleibt es hier bei genau 1 Brücke.`,
          };
        }
      }
    }
  }

  // Rule 6 (advanced): No isolated sub-component
  // Check if setting an edge to min[e] + 1 or 2 would close off a strict sub-component of islands.
  const { compId, compMembers } = confirmedComponents(board);
  if (compMembers.length > 1) {
    for (let e = 0; e < nEdges; e++) {
      if (max[e] <= min[e]) continue;
      const edge = edges[e];
      if (wouldIsolateComponent(board, e, min[e] + 1, compId, compMembers)) {
        const cap = min[e];
        return {
          rule: 'no-isolated-component',
          edgeIndex: e,
          edgeId: edge.id,
          action: cap === 0 ? 'mark' : 'cap',
          setMax: cap,
          islands: [edge.a, edge.b],
          reason: cap === 0
            ? `Eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde eine abgeschlossene Inselgruppe vom Rest abschneiden.`
            : `Eine zweite Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde diese Inselgruppe vom Rest abschneiden – hier passt höchstens 1 Brücke.`,
        };
      }
      if (max[e] === 2 && min[e] === 0 && wouldIsolateComponent(board, e, 2, compId, compMembers)) {
        return {
          rule: 'no-isolated-component',
          edgeIndex: e,
          edgeId: edge.id,
          action: 'cap',
          setMax: 1,
          islands: [edge.a, edge.b],
          reason: `Eine Doppelbrücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde eine abgeschlossene Inselgruppe vom Rest abschneiden – höchstens 1 Brücke möglich.`,
        };
      }
    }
  }

  // Rule 7 (advanced): Single-exit component escape
  if (compMembers.length > 1) {
    for (let c = 0; c < compMembers.length; c++) {
      const members = compMembers[c];
      const inComp = new Uint8Array(nIslands);
      for (const u of members) inComp[u] = 1;

      const externalEdges = [];
      for (const u of members) {
        const st = islandStats(board, u);
        if (st.remaining <= 0) continue;
        for (const e of incident[u]) {
          if (max[e] <= min[e]) continue;
          const edge = edges[e];
          const v = edge.a === u ? edge.b : edge.a;
          if (!inComp[v]) externalEdges.push(e);
        }
      }
      if (externalEdges.length === 1) {
        const e = externalEdges[0];
        if (min[e] === 0) {
          const edge = edges[e];
          return {
            rule: 'component-escape',
            edgeIndex: e,
            edgeId: edge.id,
            action: 'bridge',
            setMin: 1,
            islands: [edge.a, edge.b],
            reason: `Diese Inselgruppe hat nur noch einen einzigen möglichen Ausgang zum Rest des Netzes – zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} muss mindestens 1 Brücke hin.`,
          };
        }
      }
    }
  }

  // Rule 8 (advanced): Crossing starvation
  // If placing a bridge on undecided edge e blocks crossing edges such that some island
  // no longer has enough remaining capacity to reach its target, then e must be 0.
  for (let e = 0; e < nEdges; e++) {
    if (min[e] > 0 || max[e] < 1) continue;
    const blocked = crosses[e];
    if (!blocked.length) continue;

    // Collect affected islands and how much capacity they lose if e is placed
    const loss = new Map();
    for (const c of blocked) {
      if (max[c] <= 0) continue;
      const ce = edges[c];
      loss.set(ce.a, (loss.get(ce.a) ?? 0) + max[c]);
      loss.set(ce.b, (loss.get(ce.b) ?? 0) + max[c]);
    }
    for (const [islId, lostCap] of loss.entries()) {
      const st = islandStats(board, islId);
      if (st.maxTotal - lostCap < st.target) {
        const edge = edges[e];
        return {
          rule: 'crossing-starvation',
          edgeIndex: e,
          edgeId: edge.id,
          action: 'mark',
          setMax: 0,
          islands: [edge.a, edge.b, islId],
          reason: `Eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde kreuzende Wege blockieren, sodass Insel ${islandLabel(islands[islId])} (${islands[islId].target}) nicht mehr genug freie Anschlüsse hätte.`,
        };
      }
    }
  }

  // Rule 9 (advanced): Crossing disconnect
  // If placing a bridge on undecided edge e blocks crossing edges and disconnects the archipelago,
  // then e cannot have any bridge (max[e] = 0).
  if (nIslands > 1) {
    for (let e = 0; e < nEdges; e++) {
      if (min[e] > 0 || max[e] < 1) continue;
      const blocked = crosses[e];
      if (!blocked.length) continue;
      const blockedSet = new Set(blocked);
      const visited = new Uint8Array(nIslands);
      const stack = [0];
      visited[0] = 1;
      let reached = 1;
      while (stack.length) {
        const u = stack.pop();
        for (const incE of incident[u]) {
          if (max[incE] < 1 || blockedSet.has(incE)) continue;
          const oe = edges[incE];
          const v = oe.a === u ? oe.b : oe.a;
          if (!visited[v]) {
            visited[v] = 1;
            reached++;
            stack.push(v);
          }
        }
      }
      if (reached < nIslands) {
        const edge = edges[e];
        return {
          rule: 'crossing-disconnect',
          edgeIndex: e,
          edgeId: edge.id,
          action: 'mark',
          setMax: 0,
          islands: [edge.a, edge.b],
          reason: `Eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde die einzige Verbindung zwischen zwei Teilen des Inselnetzes kreuzen und abschneiden.`,
        };
      }
    }
  }

  return null;
}

function applyMove(board, move) {
  if (move.setMin !== undefined) {
    board.min[move.edgeIndex] = Math.max(board.min[move.edgeIndex], move.setMin);
    if (board.min[move.edgeIndex] >= 1) {
      for (const c of board.crosses[move.edgeIndex]) {
        if (board.min[c] === 0) board.max[c] = 0;
      }
    }
  }
  if (move.setMax !== undefined) {
    board.max[move.edgeIndex] = Math.min(board.max[move.edgeIndex], move.setMax);
  }
}

/**
 * Runs pure deterministic propagation until solved, stuck, or contradiction.
 */
export function deduceBridges(board, { recordMoves = false, basicOnly = false } = {}) {
  const rules = {};
  const moves = [];

  while (true) {
    if (hasContradiction(board)) {
      return { contradiction: true, stuck: false, rules, moves };
    }
    if (isBridgesSolvedBoard(board)) {
      return { contradiction: false, stuck: false, rules, moves };
    }
    const move = findNextBridgeDeduction(board, { basicOnly });
    if (!move) {
      return { contradiction: false, stuck: true, rules, moves };
    }
    applyMove(board, move);
    rules[move.rule] = (rules[move.rule] ?? 0) + 1;
    if (recordMoves) moves.push(move);
  }
}

const HINTABLE_MARK_RULES = new Set([
  'no-isolated-component',
  'crossing-starvation',
  'crossing-disconnect',
]);

/**
 * Returns a single, player-facing deductive hint move from the current board state.
 * Note: 'cap' moves (reducing max from 2 to 1 without placing a bridge or ×) are internal
 * intermediate reductions; if a direct 1-step bridge placement or × mark is available, return it.
 * Otherwise, propagate silent caps/saturated bounds until the first visible player action
 * (bridge placement or × mark) emerges, keeping the explanation concise and self-contained.
 */
export function nextBridgesHintMove(grid, state) {
  const board = bridgesModel(grid, state);
  const playerMarks = new Set(state?.marks ?? []);
  const playerBridges = state?.bridges ?? {};

  // Allow internal 'cap' / already-known 'island-saturated' / 'bridge-crossing' bounds to narrow
  // so that e.g. a saturated island or neighbor-cap immediately unlocks the next bridge placement.
  for (let iter = 0; iter < board.nEdges * 3 + 10; iter++) {
    if (hasContradiction(board)) return null;
    if (isBridgesSolvedBoard(board)) return null;

    const move = findNextBridgeDeduction(board);
    if (!move) return null;

    const currentPlayerVal = Number(playerBridges[move.edgeId] ?? 0);

    // If it's a bridge placement that increases the player's current bridge count, return immediately!
    if (move.action === 'bridge' && move.setMin > currentPlayerVal) {
      return {
        rule: move.rule,
        edgeId: move.edgeId,
        action: 'bridge',
        count: move.setMin,
        islands: move.islands,
        reason: move.reason,
      };
    }

    // Return meaningful non-trivial exclusions as crisp × hints when not yet marked by the player
    if (move.action === 'mark' && HINTABLE_MARK_RULES.has(move.rule) && !playerMarks.has(move.edgeId) && currentPlayerVal === 0) {
      return {
        rule: move.rule,
        edgeId: move.edgeId,
        action: 'mark',
        count: 0,
        islands: move.islands,
        reason: move.reason,
      };
    }

    applyMove(board, move);
  }

  return null;
}
