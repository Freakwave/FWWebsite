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
 * Checks if setting edge e to `count` bridges (where min[e] < count <= max[e])
 * would inevitably form a closed, saturated sub-component smaller than all islands
 * after purely local forced-capacity fills (`rem === remCap`) on the merged component.
 */
function wouldForceIsolation(board, e, count, compId, compMembers) {
  const { edges, incident, crosses, islands, nIslands, nEdges } = board;
  const simMin = new Int8Array(board.min);
  const simMax = new Int8Array(board.max);
  const edge = edges[e];
  simMin[e] = count;
  if (count >= 1) {
    for (const c of crosses[e]) {
      if (simMin[c] >= 1) return false;
      simMax[c] = 0;
    }
  }

  const inM = new Uint8Array(nIslands);
  const members = [];
  const addComp = (cid) => {
    for (const u of compMembers[cid]) {
      if (!inM[u]) {
        inM[u] = 1;
        members.push(u);
      }
    }
  };
  addComp(compId[edge.a]);
  addComp(compId[edge.b]);
  if (members.length === nIslands) return false;

  const statsOf = (u) => {
    const inc = incident[u];
    let placed = 0;
    let maxTotal = 0;
    for (let k = 0; k < inc.length; k++) {
      const ie = inc[k];
      placed += simMin[ie];
      maxTotal += simMax[ie];
    }
    const target = islands[u].target;
    return { target, placed, remaining: target - placed, remCapacity: maxTotal - placed };
  };

  let steps = 0;
  while (steps < 6 && members.length < nIslands) {
    let progressed = false;
    // Cap saturated islands inside M first
    for (let idx = 0; idx < members.length; idx++) {
      const u = members[idx];
      const st = statsOf(u);
      if (st.remaining < 0 || st.remaining > st.remCapacity) return false;
      if (st.remaining === 0) {
        for (const ie of incident[u]) {
          if (simMax[ie] > simMin[ie]) simMax[ie] = simMin[ie];
        }
      }
    }
    // Apply exact forced fills (remaining === remCapacity) inside M
    for (let idx = 0; idx < members.length; idx++) {
      const u = members[idx];
      const st = statsOf(u);
      if (st.remaining > 0 && st.remaining === st.remCapacity) {
        for (const ie of incident[u]) {
          if (simMin[ie] < simMax[ie]) {
            simMin[ie] = simMax[ie];
            if (simMin[ie] >= 1) {
              for (const c of crosses[ie]) {
                if (simMin[c] >= 1) return false;
                simMax[c] = 0;
              }
              const oe = edges[ie];
              const v = oe.a === u ? oe.b : oe.a;
              if (!inM[v]) addComp(compId[v]);
            }
            progressed = true;
          }
        }
      }
    }
    if (!progressed) break;
    steps++;
  }

  if (members.length >= nIslands) return false;

  // Check if M is now completely closed off (no remaining external options)
  let hasExternal = false;
  for (let idx = 0; idx < members.length; idx++) {
    const u = members[idx];
    const st = statsOf(u);
    if (st.remaining < 0 || st.remaining > st.remCapacity) return false;
    if (st.remaining === 0) continue;
    for (const ie of incident[u]) {
      if (simMax[ie] <= simMin[ie]) continue;
      const oe = edges[ie];
      const v = oe.a === u ? oe.b : oe.a;
      if (!inM[v]) {
        hasExternal = true;
        break;
      }
    }
    if (hasExternal) break;
  }

  return !hasExternal && steps > 0;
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
 *   action: 'bridge' | 'mark' | 'cap',
 *   setMin?: number,  // when action === 'bridge'
 *   setMax?: number,  // when action === 'mark' (0) or cap (1)
 *   islands: number[],
 *   reason: string,
 * }
 */
export function findNextBridgeDeduction(board, { basicOnly = false, localOnly = false } = {}) {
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
            reason: `Insel ${islandLabel(islands[i])} (${islands[i].target}) braucht noch ${st.remaining} ${st.remaining === 1 ? 'Brücke' : 'Brücken'} und hat genau so viel Platz frei. Zu Insel ${islandLabel(islands[other])} ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss eine Brücke'}.`,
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
          reason: `Insel ${islandLabel(islands[i])} (${islands[i].target}) braucht noch ${st.remaining} ${st.remaining === 1 ? 'Brücke' : 'Brücken'}. Alle anderen Richtungen fassen zusammen höchstens ${otherCap}, daher ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss mindestens 1 Brücke'} zu Insel ${islandLabel(islands[other])}.`,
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
            ? `Insel ${islandLabel(islands[i])} (${islands[i].target}) hat schon alle Brücken. Zur Insel ${islandLabel(islands[other])} kann keine weitere Brücke führen.`
            : `Insel ${islandLabel(islands[i])} (${islands[i].target}) hat schon alle Brücken. Die Verbindung zu Insel ${islandLabel(islands[other])} bleibt bei 1 Brücke.`,
        };
      }
    }
  }

  if (basicOnly) return null;

  // Rule 4 (local): Neighbor remaining capacity cap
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
          reason: `Insel ${islandLabel(islands[i])} (${islands[i].target}) braucht nur noch 1 Brücke. Zu Insel ${islandLabel(islands[other])} passt höchstens 1 Brücke.`,
        };
      }
    }
  }

  // In localOnly mode, also allow trivial 2-island isolation (1-1 and 2=2 pairs) so difficulty calibration
  // measures genuine non-trivial reasoning rather than instant 2-island reflexes.
  if (localOnly) {
    const { compId, compMembers } = confirmedComponents(board);
    if (compMembers.length > 1) {
      for (let e = 0; e < nEdges; e++) {
        if (max[e] <= min[e]) continue;
        const edge = edges[e];
        const ca = compId[edge.a];
        const cb = compId[edge.b];
        const mergedSize = ca === cb ? compMembers[ca].length : compMembers[ca].length + compMembers[cb].length;
        if (mergedSize > 2) continue;
        if (wouldIsolateComponent(board, e, min[e] + 1, compId, compMembers)) {
          const cap = min[e];
          return {
            rule: 'no-isolated-component',
            edgeIndex: e,
            edgeId: edge.id,
            action: cap === 0 ? 'mark' : 'cap',
            setMax: cap,
            islands: [edge.a, edge.b],
            reason: `Triviale Paar-Isolation zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])}.`,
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
            reason: `Triviale Paar-Isolation zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])}.`,
          };
        }
      }
    }
    return null;
  }

  // Rule 5 (advanced): Connectivity bridge & Region parity (Handshaking Lemma on cut edges)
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
            reason: `Ohne eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} wäre das Inselnetz getrennt. Hier muss mindestens 1 Brücke hin.`,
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
            : `Eine zweite Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde diese Inselgruppe vom Rest abschneiden. Hier passt höchstens 1 Brücke.`,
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
          reason: `Eine Doppelbrücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde eine abgeschlossene Inselgruppe vom Rest abschneiden. Höchstens 1 Brücke möglich.`,
        };
      }
    }
  }

  // Rule 7 (advanced): Generalized Component Escape & Component Parity (Handshaking Lemma on confirmed components)
  // For any confirmed component C (|C| < nIslands):
  //   2 * addInt + addExt = remSum(C), with addExt >= 1 and addExt ≡ remSum(C) (mod 2).
  if (compMembers.length > 1) {
    for (let c = 0; c < compMembers.length; c++) {
      const members = compMembers[c];
      const inComp = new Uint8Array(nIslands);
      let remSum = 0;
      for (const u of members) {
        inComp[u] = 1;
        remSum += islandStats(board, u).remaining;
      }

      const extEdges = [];
      const intEdges = [];
      let extCap = 0;
      let intCap = 0;
      for (const u of members) {
        const st = islandStats(board, u);
        if (st.remaining <= 0) continue;
        for (const e of incident[u]) {
          const cap = max[e] - min[e];
          if (cap <= 0) continue;
          const edge = edges[e];
          const v = edge.a === u ? edge.b : edge.a;
          if (!inComp[v]) {
            extEdges.push(e);
            extCap += cap;
          } else if (u < v) {
            intEdges.push(e);
            intCap += cap;
          }
        }
      }

      if (!extEdges.length) continue;

      let minExt = Math.max(1, remSum - 2 * intCap);
      const parityBumped = (minExt & 1) !== (remSum & 1);
      if (parityBumped) minExt += 1;

      // Single external edge or multi-exit pigeonhole on external edges
      for (const e of extEdges) {
        const edgeRemCap = max[e] - min[e];
        const otherExtCap = extCap - edgeRemCap;
        if (minExt > otherExtCap) {
          const mustAdd = minExt - otherExtCap;
          const nextVal = min[e] + mustAdd;
          const edge = edges[e];
          const isParity = parityBumped || (extEdges.length === 1 && nextVal === 2);
          return {
            rule: isParity ? 'region-parity' : 'component-escape',
            edgeIndex: e,
            edgeId: edge.id,
            action: 'bridge',
            setMin: nextVal,
            islands: [edge.a, edge.b],
            reason: isParity
              ? `Diese ${members.length}-Insel-Gruppe hat eine ${remSum % 2 === 0 ? 'gerade' : 'ungerade'} Restsumme (${remSum}) und braucht nach außen mindestens ${minExt} Brücken. Zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss mindestens 1 Brücke'} hin.`
              : `Diese Inselgruppe braucht mindestens ${minExt} ${minExt === 1 ? 'Ausgangsbrücke' : 'Ausgangsbrücken'} zum Rest des Netzes. Zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss mindestens 1 Brücke'} hin.`,
          };
        }
      }

      // Internal edge pigeonhole: if external exits cannot cover remSum, internal edges must absorb the rest
      if (remSum > extCap && intEdges.length > 0) {
        const minInt = Math.ceil((remSum - extCap) / 2);
        for (const e of intEdges) {
          const edgeRemCap = max[e] - min[e];
          const otherIntCap = intCap - edgeRemCap;
          if (minInt > otherIntCap) {
            const mustAdd = minInt - otherIntCap;
            const nextVal = min[e] + mustAdd;
            const edge = edges[e];
            return {
              rule: 'component-escape',
              edgeIndex: e,
              edgeId: edge.id,
              action: 'bridge',
              setMin: nextVal,
              islands: [edge.a, edge.b],
              reason: `Die offenen Ausgänge dieser ${members.length}-Insel-Gruppe fassen zusammen höchstens ${extCap} Brücken bei Restbedarf ${remSum}. Intern zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} ${nextVal === 2 ? 'müssen 2 Brücken' : 'muss mindestens 1 Brücke'} hin.`,
            };
          }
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

  // Rule 9 (advanced): Crossing disconnect & component crossing starvation
  // If placing a bridge on undecided edge e blocks crossing edges and either disconnects the archipelago
  // or starves a confirmed component below its required external escape count, then e cannot have any bridge.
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

      // Check if blocking crosses[e] starves any confirmed component (not incident to e)
      if (compMembers.length > 1) {
        const edge = edges[e];
        for (let c = 0; c < compMembers.length; c++) {
          const members = compMembers[c];
          if (members.length < 2) continue;
          const inComp = new Uint8Array(nIslands);
          let remSum = 0;
          for (const u of members) {
            inComp[u] = 1;
            remSum += islandStats(board, u).remaining;
          }
          if (inComp[edge.a] || inComp[edge.b]) continue;
          let extCapAfter = 0;
          let intCapAfter = 0;
          let touched = false;
          for (const u of members) {
            for (const ie of incident[u]) {
              const cap = max[ie] - min[ie];
              if (cap <= 0) continue;
              const oe = edges[ie];
              const v = oe.a === u ? oe.b : oe.a;
              if (blockedSet.has(ie)) {
                touched = true;
                continue;
              }
              if (!inComp[v]) extCapAfter += cap;
              else if (u < v) intCapAfter += cap;
            }
          }
          if (!touched) continue;
          let minExtAfter = Math.max(1, remSum - 2 * intCapAfter);
          if ((minExtAfter & 1) !== (remSum & 1)) minExtAfter += 1;
          if (extCapAfter < minExtAfter) {
            return {
              rule: 'crossing-disconnect',
              edgeIndex: e,
              edgeId: edge.id,
              action: 'mark',
              setMax: 0,
              islands: [edge.a, edge.b],
              reason: `Eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde eine kreuzende Fluchtbrücke blockieren, ohne die eine Inselgruppe nicht mehr genug Ausgänge hätte.`,
            };
          }
        }
      }
    }
  }

  // Rule 10 (expert): Articulation island budget reservation (Engpass-Insel)
  // If removing island u splits the remaining possible graph into k >= 2 components,
  // u must reserve at least 1 bridge for each component not yet connected to u by a confirmed bridge.
  if (nIslands > 2) {
    for (let u = 0; u < nIslands; u++) {
      const st = islandStats(board, u);
      if (st.remaining <= 0) continue;
      const inc = incident[u];
      let openCount = 0;
      for (const e of inc) if (max[e] > min[e]) openCount++;
      if (openCount < 2) continue;

      const subComp = new Int32Array(nIslands).fill(-1);
      subComp[u] = -2;
      let numSub = 0;
      for (let i = 0; i < nIslands; i++) {
        if (subComp[i] !== -1) continue;
        const cid = numSub++;
        const stack = [i];
        subComp[i] = cid;
        while (stack.length) {
          const cur = stack.pop();
          for (const ie of incident[cur]) {
            if (max[ie] < 1) continue;
            const oe = edges[ie];
            const nxt = oe.a === cur ? oe.b : oe.a;
            if (subComp[nxt] === -1) {
              subComp[nxt] = cid;
              stack.push(nxt);
            }
          }
        }
      }
      if (numSub < 2) continue;

      const compAttached = new Uint8Array(numSub);
      for (const e of inc) {
        if (min[e] >= 1) {
          const oe = edges[e];
          const v = oe.a === u ? oe.b : oe.a;
          compAttached[subComp[v]] = 1;
        }
      }
      let unattachedCount = 0;
      for (let cid = 0; cid < numSub; cid++) {
        if (!compAttached[cid]) unattachedCount++;
      }
      if (unattachedCount === 0) continue;

      for (const e of inc) {
        if (max[e] <= min[e]) continue;
        const oe = edges[e];
        const v = oe.a === u ? oe.b : oe.a;
        const cid = subComp[v];
        const otherUnattached = unattachedCount - (compAttached[cid] ? 0 : 1);
        if (otherUnattached <= 0) continue;
        const cap = min[e] + st.remaining - otherUnattached;
        if (cap < max[e] && cap >= min[e]) {
          return {
            rule: 'articulation-island',
            edgeIndex: e,
            edgeId: oe.id,
            action: cap === 0 ? 'mark' : 'cap',
            setMax: cap,
            islands: [u, v],
            reason: `Insel ${islandLabel(islands[u])} (${islands[u].target}) ist ein Engpass zwischen getrennten Netzteilen und muss mindestens ${otherUnattached} ${otherUnattached === 1 ? 'Brücke' : 'Brücken'} für andere Richtungen freihalten. Zu Insel ${islandLabel(islands[v])} ${cap === 0 ? 'passt keine Brücke' : 'passt höchstens 1 Brücke'}.`,
          };
        }
      }
    }
  }

  // Rule 11 (expert): Forced-saturation chain isolation (Ketten-Isolation)
  // If placing bridges on edge e triggers forced exact-capacity fills that close off a strict sub-component,
  // then e cannot take that bridge count.
  if (compMembers.length > 1) {
    for (let e = 0; e < nEdges; e++) {
      if (max[e] <= min[e]) continue;
      const edge = edges[e];
      if (wouldForceIsolation(board, e, min[e] + 1, compId, compMembers)) {
        const cap = min[e];
        return {
          rule: 'forced-isolation',
          edgeIndex: e,
          edgeId: edge.id,
          action: cap === 0 ? 'mark' : 'cap',
          setMax: cap,
          islands: [edge.a, edge.b],
          reason: cap === 0
            ? `Eine Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde über erzwungene Folgebrücken eine Inselgruppe vom Rest abschneiden.`
            : `Eine zweite Brücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde über erzwungene Folgebrücken eine Inselgruppe vom Rest abschneiden. Höchstens 1 Brücke möglich.`,
        };
      }
      if (max[e] === 2 && min[e] === 0 && wouldForceIsolation(board, e, 2, compId, compMembers)) {
        return {
          rule: 'forced-isolation',
          edgeIndex: e,
          edgeId: edge.id,
          action: 'cap',
          setMax: 1,
          islands: [edge.a, edge.b],
          reason: `Eine Doppelbrücke zwischen Insel ${islandLabel(islands[edge.a])} und Insel ${islandLabel(islands[edge.b])} würde über erzwungene Folgebrücken eine Inselgruppe vom Rest abschneiden. Höchstens 1 Brücke möglich.`,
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
export function deduceBridges(board, { recordMoves = false, basicOnly = false, localOnly = false } = {}) {
  const rules = {};
  const moves = [];

  while (true) {
    if (hasContradiction(board)) {
      return { contradiction: true, stuck: false, rules, moves };
    }
    if (isBridgesSolvedBoard(board)) {
      return { contradiction: false, stuck: false, rules, moves };
    }
    const move = findNextBridgeDeduction(board, { basicOnly, localOnly });
    if (!move) {
      return { contradiction: false, stuck: true, rules, moves };
    }
    applyMove(board, move);
    rules[move.rule] = (rules[move.rule] ?? 0) + 1;
    if (recordMoves) moves.push(move);
  }
}

/**
 * Returns a single, player-facing deductive hint move from the current board state.
 * Internal reductions ('cap', 'island-saturated', 'bridge-crossing', and 'mark' exclusions)
 * are propagated silently until an actionable bridge placement emerges, because touch devices
 * cannot place manual × marks and players would otherwise get stuck on the same mark hint.
 * If a silent exclusion is directly incident to the hinted bridge's source island, its edge
 * is mentioned briefly so the explanation stays mathematically honest.
 */
export function nextBridgesHintMove(grid, state) {
  const board = bridgesModel(grid, state);
  const playerBridges = state?.bridges ?? {};
  const silentMarks = [];

  for (let iter = 0; iter < board.nEdges * 3 + 10; iter++) {
    if (hasContradiction(board)) return null;
    if (isBridgesSolvedBoard(board)) return null;

    const move = findNextBridgeDeduction(board);
    if (!move) return null;

    const currentPlayerVal = Number(playerBridges[move.edgeId] ?? 0);

    // Return the first bridge placement that increases the player's current bridge count
    if (move.action === 'bridge' && move.setMin > currentPlayerVal) {
      let reason = move.reason;
      const primary = move.islands[0];
      const relevant = silentMarks.filter(m => m.islands[0] === primary || m.islands[1] === primary);
      if (relevant.length === 1) {
        const m = relevant[0];
        const a = grid.islands[m.edge.a];
        const b = grid.islands[m.edge.b];
        const why = m.rule === 'no-isolated-component'
          ? ' (sonst wäre die Inselgruppe abgeschnitten)'
          : '';
        reason = `Zwischen Insel ${islandLabel(a)} und Insel ${islandLabel(b)} darf keine Brücke liegen${why}. ${reason}`;
      }
      return {
        rule: move.rule,
        edgeId: move.edgeId,
        action: 'bridge',
        count: move.setMin,
        islands: move.islands,
        reason,
      };
    }

    if (move.action === 'mark' && move.rule !== 'island-saturated' && move.rule !== 'bridge-crossing') {
      silentMarks.push({ rule: move.rule, edge: board.edges[move.edgeIndex], islands: move.islands });
    }

    applyMove(board, move);
  }

  return null;
}
