// Deterministic Slitherlink (Schlangenring) board model and pure deduction solver.
// No guessing, assumption trials, or contradiction-based lookahead.

export function snakeEdgeGeometry(w, h) {
  const cellCount = w * h;
  const vertexCount = (w + 1) * (h + 1);
  const hCount = w * (h + 1);
  const vCount = (w + 1) * h;
  const edgeCount = hCount + vCount;

  const hEdge = (x, vy) => vy * w + x;
  const vEdge = (vx, y) => hCount + y * (w + 1) + vx;
  const vertex = (vx, vy) => vy * (w + 1) + vx;

  const cellEdges = Array.from({ length: cellCount }, (_, c) => {
    const x = c % w;
    const y = Math.floor(c / w);
    return [hEdge(x, y), vEdge(x + 1, y), hEdge(x, y + 1), vEdge(x, y)];
  });

  const cellVertices = Array.from({ length: cellCount }, (_, c) => {
    const x = c % w;
    const y = Math.floor(c / w);
    return [
      vertex(x, y),
      vertex(x + 1, y),
      vertex(x + 1, y + 1),
      vertex(x, y + 1),
    ];
  });

  const edgeVertices = new Array(edgeCount);
  const edgeCells = new Array(edgeCount);
  const vertexEdges = Array.from({ length: vertexCount }, () => []);

  for (let vy = 0; vy <= h; vy++) {
    for (let x = 0; x < w; x++) {
      const e = hEdge(x, vy);
      const u = vertex(x, vy);
      const v = vertex(x + 1, vy);
      edgeVertices[e] = [u, v];
      edgeCells[e] = [vy > 0 ? (vy - 1) * w + x : -1, vy < h ? vy * w + x : -1];
      vertexEdges[u].push(e);
      vertexEdges[v].push(e);
    }
  }

  for (let y = 0; y < h; y++) {
    for (let vx = 0; vx <= w; vx++) {
      const e = vEdge(vx, y);
      const u = vertex(vx, y);
      const v = vertex(vx, y + 1);
      edgeVertices[e] = [u, v];
      edgeCells[e] = [vx > 0 ? y * w + (vx - 1) : -1, vx < w ? y * w + vx : -1];
      vertexEdges[u].push(e);
      vertexEdges[v].push(e);
    }
  }

  return {
    w,
    h,
    cellCount,
    vertexCount,
    hCount,
    vCount,
    edgeCount,
    hEdge,
    vEdge,
    vertex,
    cellEdges,
    cellVertices,
    edgeVertices,
    edgeCells,
    vertexEdges,
  };
}

export function snakeModel(grid, state = { paths: [], marks: [] }) {
  const geom = grid.geom ?? snakeEdgeGeometry(grid.w, grid.h);
  const edges = new Int8Array(geom.edgeCount);
  for (const e of state.paths ?? []) {
    if (e >= 0 && e < geom.edgeCount) edges[e] = 1;
  }
  for (const e of state.marks ?? []) {
    if (e >= 0 && e < geom.edgeCount && edges[e] === 0) edges[e] = -1;
  }
  return {
    w: grid.w,
    h: grid.h,
    clues: grid.clues,
    geom,
    edges,
  };
}

function cellPos(cell, w) {
  return `Zeile ${Math.floor(cell / w) + 1}, Spalte ${(cell % w) + 1}`;
}

function edgePos(e, geom) {
  const [c1, c2] = geom.edgeCells[e];
  const ref = c1 >= 0 ? c1 : c2;
  return cellPos(ref, geom.w);
}

class ParityDSU {
  constructor(n) {
    this.parent = Int32Array.from({ length: n }, (_, i) => i);
    this.parity = new Uint8Array(n);
  }

  find(x) {
    let root = x;
    let p = 0;
    while (this.parent[root] !== root) {
      p ^= this.parity[root];
      root = this.parent[root];
    }
    let cur = x;
    let acc = p;
    while (this.parent[cur] !== root) {
      const next = this.parent[cur];
      const orig = this.parity[cur];
      this.parent[cur] = root;
      this.parity[cur] = acc;
      acc ^= orig;
      cur = next;
    }
    return { root, parity: p };
  }

  union(a, b, diff) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra.root === rb.root) {
      return (ra.parity ^ rb.parity) === diff;
    }
    this.parent[ra.root] = rb.root;
    this.parity[ra.root] = ra.parity ^ rb.parity ^ diff;
    return true;
  }
}

function analyzeOnComponents(board) {
  const { edges, geom } = board;
  const { vertexCount, vertexEdges, edgeVertices } = geom;
  const visited = new Uint8Array(vertexCount);
  const endpointPartner = new Int32Array(vertexCount).fill(-1);
  const endpointSize = new Int32Array(vertexCount);
  let totalOnEdges = 0;
  let closedLoops = 0;
  let closedLoopEdges = 0;

  for (let e = 0; e < edges.length; e++) {
    if (edges[e] === 1) totalOnEdges++;
  }

  for (let v = 0; v < vertexCount; v++) {
    if (visited[v]) continue;
    let deg = 0;
    for (const e of vertexEdges[v]) {
      if (edges[e] === 1) deg++;
    }
    if (deg === 0) continue;

    // BFS this ON-component.
    const queue = [v];
    visited[v] = 1;
    const compVerts = [];
    let compEdgeDouble = 0;
    const endpoints = [];
    while (queue.length) {
      const cur = queue.pop();
      compVerts.push(cur);
      let d = 0;
      for (const e of vertexEdges[cur]) {
        if (edges[e] !== 1) continue;
        d++;
        compEdgeDouble++;
        const [a, b] = edgeVertices[e];
        const nb = a === cur ? b : a;
        if (!visited[nb]) {
          visited[nb] = 1;
          queue.push(nb);
        }
      }
      if (d === 1) endpoints.push(cur);
    }
    const compEdges = compEdgeDouble / 2;
    if (endpoints.length === 0) {
      closedLoops++;
      closedLoopEdges = compEdges;
    } else if (endpoints.length === 2) {
      endpointPartner[endpoints[0]] = endpoints[1];
      endpointPartner[endpoints[1]] = endpoints[0];
      endpointSize[endpoints[0]] = compEdges;
      endpointSize[endpoints[1]] = compEdges;
    }
  }

  return { totalOnEdges, closedLoops, closedLoopEdges, endpointPartner, endpointSize };
}

function findNextStep(board) {
  const { w, clues, geom, edges } = board;
  const {
    cellCount,
    vertexCount,
    edgeCount,
    cellEdges,
    cellVertices,
    vertexEdges,
    edgeVertices,
    edgeCells,
  } = geom;

  // 1. Zero cells: all 4 surrounding edges must be OFF.
  for (let c = 0; c < cellCount; c++) {
    if (clues[c] !== 0) continue;
    for (const e of cellEdges[c]) {
      if (edges[e] === 1) return { contradiction: 'zero_cell' };
      if (edges[e] === 0) {
        return {
          edge: e,
          value: -1,
          rule: 'zero_cell',
          cells: [c],
          reason: `Die 0 in ${cellPos(c, w)} erlaubt keine Schlangenkante ringsum.`,
        };
      }
    }
  }

  // 2. Cell clue completion & remaining edges.
  for (let c = 0; c < cellCount; c++) {
    const k = clues[c];
    if (k === null || k === undefined) continue;
    let on = 0;
    let unk = 0;
    let firstUnk = -1;
    for (const e of cellEdges[c]) {
      if (edges[e] === 1) on++;
      else if (edges[e] === 0) {
        unk++;
        if (firstUnk < 0) firstUnk = e;
      }
    }
    if (on > k || on + unk < k) return { contradiction: 'cell_complete' };
    if (unk > 0 && on === k) {
      return {
        edge: firstUnk,
        value: -1,
        rule: 'cell_complete',
        cells: [c],
        reason: `Die ${k} in ${cellPos(c, w)} hat bereits alle ${k} Kanten – die übrigen müssen frei bleiben.`,
      };
    }
    if (unk > 0 && on + unk === k) {
      return {
        edge: firstUnk,
        value: 1,
        rule: 'cell_complete',
        cells: [c],
        reason: `Die ${k} in ${cellPos(c, w)} braucht alle verbleibenden freien Kanten.`,
      };
    }
  }

  // 3. Vertex degree constraint (degree 0 or 2).
  for (let v = 0; v < vertexCount; v++) {
    let on = 0;
    let unk = 0;
    let firstUnk = -1;
    for (const e of vertexEdges[v]) {
      if (edges[e] === 1) on++;
      else if (edges[e] === 0) {
        unk++;
        if (firstUnk < 0) firstUnk = e;
      }
    }
    if (on > 2 || (on === 1 && unk === 0)) return { contradiction: 'vertex_degree' };
    if (on === 2 && unk > 0) {
      return {
        edge: firstUnk,
        value: -1,
        rule: 'vertex_degree',
        cells: edgeCells[firstUnk].filter(c => c >= 0),
        reason: `Am Punkt bei ${edgePos(firstUnk, geom)} treffen sich bereits zwei Schlangensegmente – keine Abzweigung erlaubt.`,
      };
    }
    if (on === 1 && unk === 1) {
      return {
        edge: firstUnk,
        value: 1,
        rule: 'vertex_degree',
        cells: edgeCells[firstUnk].filter(c => c >= 0),
        reason: `Die Schlange bei ${edgePos(firstUnk, geom)} darf nicht enden und hat nur noch einen freien Weg.`,
      };
    }
    if (on === 0 && unk === 1) {
      return {
        edge: firstUnk,
        value: -1,
        rule: 'vertex_degree',
        cells: edgeCells[firstUnk].filter(c => c >= 0),
        reason: `Die Kante bei ${edgePos(firstUnk, geom)} würde in einer Sackgasse enden.`,
      };
    }
  }

  // 4. Loop completion & premature loop avoidance.
  const comp = analyzeOnComponents(board);
  let unsatisfiedPositiveClues = 0;
  for (let c = 0; c < cellCount; c++) {
    const k = clues[c];
    if (k == null || k === 0) continue;
    let on = 0;
    for (const e of cellEdges[c]) if (edges[e] === 1) on++;
    if (on < k) unsatisfiedPositiveClues++;
  }

  if (comp.closedLoops > 1) return { contradiction: 'multiple_loops' };
  if (comp.closedLoops === 1) {
    if (comp.closedLoopEdges < comp.totalOnEdges || unsatisfiedPositiveClues > 0) {
      return { contradiction: 'premature_loop' };
    }
    for (let e = 0; e < edgeCount; e++) {
      if (edges[e] === 0) {
        return {
          edge: e,
          value: -1,
          rule: 'loop_complete',
          cells: edgeCells[e].filter(c => c >= 0),
          reason: 'Die geschlossene Schlange erfüllt bereits alle Zahlen – alle übrigen Kanten bleiben frei.',
        };
      }
    }
  }

  for (let e = 0; e < edgeCount; e++) {
    if (edges[e] !== 0) continue;
    const [u, v] = edgeVertices[e];
    if (comp.endpointPartner[u] !== v) continue;
    const hasOtherOn = comp.endpointSize[u] < comp.totalOnEdges;
    let leavesClueUnsatisfied = false;
    if (!hasOtherOn && unsatisfiedPositiveClues > 0) {
      const [c1, c2] = edgeCells[e];
      let newlySatisfied = 0;
      for (const c of [c1, c2]) {
        if (c < 0 || clues[c] == null || clues[c] === 0) continue;
        let on = 0;
        for (const ce of cellEdges[c]) if (edges[ce] === 1) on++;
        if (on + 1 === clues[c]) newlySatisfied++;
      }
      if (newlySatisfied < unsatisfiedPositiveClues) leavesClueUnsatisfied = true;
    }
    if (hasOtherOn || leavesClueUnsatisfied) {
      return {
        edge: e,
        value: -1,
        rule: 'no_premature_loop',
        cells: edgeCells[e].filter(c => c >= 0),
        reason: `Diese Kante bei ${edgePos(e, geom)} würde die Schlange zu früh schließen.`,
      };
    }
  }

  // 5. Classic Slitherlink corner & pair patterns (purely local).
  let totalPositiveClues = 0;
  for (let c = 0; c < cellCount; c++) {
    if (clues[c] != null && clues[c] > 0) totalPositiveClues++;
  }

  for (let c = 0; c < cellCount; c++) {
    const k = clues[c];
    if (k === null || k === undefined || k === 0) continue;
    const ce = cellEdges[c];
    const cv = cellVertices[c];

    for (let ci = 0; ci < 4; ci++) {
      const v = cv[ci];
      // Corner ci is touched by cell edges (ci + 3) % 4 and ci.
      // Wait: verify corner order:
      // ce = [top(0), right(1), bottom(2), left(3)]
      // cv = [tl(0), tr(1), br(2), bl(3)]
      // tl(0) touches left(3) & top(0)
      // tr(1) touches top(0) & right(1)
      // br(2) touches right(1) & bottom(2)
      // bl(3) touches bottom(2) & left(3)
      const inA = ce[(ci + 3) % 4];
      const inB = ce[ci];
      const oppA = ce[(ci + 1) % 4];
      const oppB = ce[(ci + 2) % 4];
      const outEdges = vertexEdges[v].filter(e => e !== inA && e !== inB);
      let outOn = 0;
      let outUnk = 0;
      let outFirstUnk = -1;
      for (const oe of outEdges) {
        if (edges[oe] === 1) outOn++;
        else if (edges[oe] === 0) {
          outUnk++;
          if (outFirstUnk < 0) outFirstUnk = oe;
        }
      }

      // Case A: All external edges at corner v are OFF (e.g. board corner or blocked).
      if (outOn === 0 && outUnk === 0) {
        if (k === 3) {
          for (const ie of [inA, inB]) {
            if (edges[ie] === 0) {
              return {
                edge: ie,
                value: 1,
                rule: 'cell_corner_pattern',
                cells: [c],
                reason: `An der Ecke der 3 in ${cellPos(c, w)} gibt es keinen Weg nach außen – beide Innenkanten der Ecke müssen zur Schlange gehören.`,
              };
            }
          }
        } else if (k === 1) {
          for (const ie of [inA, inB]) {
            if (edges[ie] === 0) {
              return {
                edge: ie,
                value: -1,
                rule: 'cell_corner_pattern',
                cells: [c],
                reason: `An der Ecke der 1 in ${cellPos(c, w)} gibt es keinen Weg nach außen – beide Innenkanten würden die 1 überschreiten und bleiben frei.`,
              };
            }
          }
        } else if (k === 2) {
          // Opposite corner must also have even external sum (0 or 2).
          const vOpp = cv[(ci + 2) % 4];
          const outOpp = vertexEdges[vOpp].filter(e => e !== oppA && e !== oppB);
          let ooOn = 0;
          let ooUnk = 0;
          let ooFirstUnk = -1;
          for (const oe of outOpp) {
            if (edges[oe] === 1) ooOn++;
            else if (edges[oe] === 0) {
              ooUnk++;
              if (ooFirstUnk < 0) ooFirstUnk = oe;
            }
          }
          if (ooUnk === 1 && ooOn === 1) {
            return {
              edge: ooFirstUnk,
              value: 1,
              rule: 'cell_corner_pattern',
              cells: [c],
              reason: `Über die 2 in ${cellPos(c, w)} muss die Schlange an der gegenüberliegenden Ecke wieder nach außen weiterlaufen.`,
            };
          }
          if (ooUnk === 1 && ooOn === 0) {
            return {
              edge: ooFirstUnk,
              value: -1,
              rule: 'cell_corner_pattern',
              cells: [c],
              reason: `Über die blockierte Ecke der 2 in ${cellPos(c, w)} kann an der Gegenecke keine einzelne Außenkante anschließen.`,
            };
          }
        }
      }

      // Case B: External edges at corner v have 1 ON edge.
      if (outOn === 1) {
        if (k === 3) {
          // Opposite two edges of 3 MUST be ON, and any other unknown external edge at v MUST be OFF.
          for (const oe of [oppA, oppB]) {
            if (edges[oe] === 0) {
              return {
                edge: oe,
                value: 1,
                rule: 'cell_corner_pattern',
                cells: [c],
                reason: `Eine Schlangenkante trifft auf die Ecke der 3 in ${cellPos(c, w)} – daher müssen die beiden gegenüberliegenden Kanten der 3 zur Schlange gehören.`,
              };
            }
          }
          if (outUnk === 1) {
            return {
              edge: outFirstUnk,
              value: -1,
              rule: 'cell_corner_pattern',
              cells: [c],
              reason: `Die ankommende Schlangenkante an der 3 in ${cellPos(c, w)} muss in das 3er-Feld abbiegen – die andere Außenkante bleibt frei.`,
            };
          }
        } else if (k === 1 && outUnk === 0) {
          for (const oe of [oppA, oppB]) {
            if (edges[oe] === 0) {
              return {
                edge: oe,
                value: -1,
                rule: 'cell_corner_pattern',
                cells: [c],
                reason: `Die Schlange betritt die 1 in ${cellPos(c, w)} an dieser Ecke – die beiden gegenüberliegenden Kanten der 1 bleiben frei.`,
              };
            }
          }
        } else if (k === 2 && outUnk === 0) {
          // Opposite corner must have odd external sum (1).
          const vOpp = cv[(ci + 2) % 4];
          const outOpp = vertexEdges[vOpp].filter(e => e !== oppA && e !== oppB);
          let ooOn = 0;
          let ooUnk = 0;
          let ooFirstUnk = -1;
          for (const oe of outOpp) {
            if (edges[oe] === 1) ooOn++;
            else if (edges[oe] === 0) {
              ooUnk++;
              if (ooFirstUnk < 0) ooFirstUnk = oe;
            }
          }
          if (ooUnk === 1 && ooOn === 1) {
            return {
              edge: ooFirstUnk,
              value: -1,
              rule: 'cell_corner_pattern',
              cells: [c],
              reason: `Die 2 in ${cellPos(c, w)} leitet die Schlange zur Gegenecke – dort darf keine zweite Außenkante liegen.`,
            };
          }
          if (ooUnk === 1 && ooOn === 0) {
            return {
              edge: ooFirstUnk,
              value: 1,
              rule: 'cell_corner_pattern',
              cells: [c],
              reason: `Die 2 in ${cellPos(c, w)} leitet die Schlange zur Gegenecke – sie muss dort nach außen weiterlaufen.`,
            };
          }
        }
      }
    }
  }

  // Diagonal 3-3 and Adjacent 3-3 patterns.
  for (let c = 0; c < cellCount; c++) {
    if (clues[c] !== 3) continue;
    const x = c % w;
    const y = Math.floor(c / w);

    // Adjacent 3-3 (right and down to avoid duplicate checks).
    if (totalPositiveClues > 2) {
      if (x + 1 < w && clues[c + 1] === 3) {
        const nb = c + 1;
        const shared = cellEdges[c][1];
        const outerLeft = cellEdges[c][3];
        const outerRight = cellEdges[nb][1];
        for (const e of [shared, outerLeft, outerRight]) {
          if (edges[e] === 0) {
            return {
              edge: e,
              value: 1,
              rule: 'adjacent_threes',
              cells: [c, nb],
              reason: `Zwei benachbarte 3en bei ${cellPos(c, w)} erzwingen ihre gemeinsame Kante und beide parallelen Außenkanten.`,
            };
          }
        }
        // Collinear extensions from the two endpoints of shared edge must be OFF.
        const [u, v] = edgeVertices[shared];
        for (const endV of [u, v]) {
          for (const oe of vertexEdges[endV]) {
            if (oe === shared) continue;
            const [oc1, oc2] = edgeCells[oe];
            if (oc1 !== c && oc2 !== c && oc1 !== nb && oc2 !== nb && edges[oe] === 0) {
              return {
                edge: oe,
                value: -1,
                rule: 'adjacent_threes',
                cells: [c, nb],
                reason: `An den Enden zweier benachbarter 3en bei ${cellPos(c, w)} kann die Schlange nicht geradeaus weiterlaufen.`,
              };
            }
          }
        }
      }

      if (y + 1 < board.h && clues[c + w] === 3) {
        const nb = c + w;
        const shared = cellEdges[c][2];
        const outerTop = cellEdges[c][0];
        const outerBottom = cellEdges[nb][2];
        for (const e of [shared, outerTop, outerBottom]) {
          if (edges[e] === 0) {
            return {
              edge: e,
              value: 1,
              rule: 'adjacent_threes',
              cells: [c, nb],
              reason: `Zwei benachbarte 3en bei ${cellPos(c, w)} erzwingen ihre gemeinsame Kante und beide parallelen Außenkanten.`,
            };
          }
        }
        const [u, v] = edgeVertices[shared];
        for (const endV of [u, v]) {
          for (const oe of vertexEdges[endV]) {
            if (oe === shared) continue;
            const [oc1, oc2] = edgeCells[oe];
            if (oc1 !== c && oc2 !== c && oc1 !== nb && oc2 !== nb && edges[oe] === 0) {
              return {
                edge: oe,
                value: -1,
                rule: 'adjacent_threes',
                cells: [c, nb],
                reason: `An den Enden zweier benachbarter 3en bei ${cellPos(c, w)} kann die Schlange nicht geradeaus weiterlaufen.`,
              };
            }
          }
        }
      }
    }

    // Diagonal 3-3 (bottom-right and bottom-left).
    if (x + 1 < w && y + 1 < board.h && clues[c + w + 1] === 3) {
      const nb = c + w + 1;
      const forced = [cellEdges[c][0], cellEdges[c][3], cellEdges[nb][1], cellEdges[nb][2]];
      for (const e of forced) {
        if (edges[e] === 0) {
          return {
            edge: e,
            value: 1,
            rule: 'diagonal_threes',
            cells: [c, nb],
            reason: `Zwei diagonal benachbarte 3en bei ${cellPos(c, w)} erzwingen alle vier äußeren Kanten.`,
          };
        }
      }
    }
    if (x > 0 && y + 1 < board.h && clues[c + w - 1] === 3) {
      const nb = c + w - 1;
      const forced = [cellEdges[c][0], cellEdges[c][1], cellEdges[nb][3], cellEdges[nb][2]];
      for (const e of forced) {
        if (edges[e] === 0) {
          return {
            edge: e,
            value: 1,
            rule: 'diagonal_threes',
            cells: [c, nb],
            reason: `Zwei diagonal benachbarte 3en bei ${cellPos(c, w)} erzwingen alle vier äußeren Kanten.`,
          };
        }
      }
    }
  }

  // 6. Inside/Outside parity (Jordan Curve Theorem).
  const OUTSIDE = cellCount;
  const dsu = new ParityDSU(cellCount + 1);
  for (let e = 0; e < edgeCount; e++) {
    if (edges[e] === 0) continue;
    const [raw1, raw2] = edgeCells[e];
    const c1 = raw1 < 0 ? OUTSIDE : raw1;
    const c2 = raw2 < 0 ? OUTSIDE : raw2;
    const diff = edges[e] === 1 ? 1 : 0;
    if (!dsu.union(c1, c2, diff)) {
      return { contradiction: 'inside_outside_parity' };
    }
  }

  for (let e = 0; e < edgeCount; e++) {
    if (edges[e] !== 0) continue;
    const [raw1, raw2] = edgeCells[e];
    const c1 = raw1 < 0 ? OUTSIDE : raw1;
    const c2 = raw2 < 0 ? OUTSIDE : raw2;
    const r1 = dsu.find(c1);
    const r2 = dsu.find(c2);
    if (r1.root === r2.root) {
      const sameSide = r1.parity === r2.parity;
      return {
        edge: e,
        value: sameSide ? -1 : 1,
        rule: 'inside_outside_parity',
        cells: edgeCells[e].filter(c => c >= 0),
        reason: sameSide
          ? `Die beiden Seiten der Kante bei ${edgePos(e, geom)} liegen auf derselben Seite der Schlange – hier kann kein Segment liegen.`
          : `Eine Seite der Kante bei ${edgePos(e, geom)} liegt innerhalb, die andere außerhalb der Schlange – hier muss ein Segment liegen.`,
      };
    }
  }

  // Cell-local parity deduction: combine a clue cell with known DSU parities of its 4 neighbors.
  for (let c = 0; c < cellCount; c++) {
    const k = clues[c];
    if (k === null || k === undefined) continue;
    const ce = cellEdges[c];
    let hasUnk = false;
    for (const e of ce) if (edges[e] === 0) hasUnk = true;
    if (!hasUnk) continue;

    const rc = dsu.find(c);
    const roots = [rc.root];
    const nbInfo = ce.map(e => {
      const [a, b] = edgeCells[e];
      const other = a === c ? b : a;
      const node = other < 0 ? OUTSIDE : other;
      const r = dsu.find(node);
      let idx = roots.indexOf(r.root);
      if (idx < 0) {
        idx = roots.length;
        roots.push(r.root);
      }
      return { e, rootIdx: idx, relParity: r.parity };
    });

    // Only useful if at least two of the 5 nodes share a DSU root (otherwise all 4 edges are independent).
    if (roots.length === 5) continue;

    const freeVars = roots.length - 1; // fix root 0 (cell c's root) to value 0
    const maskCount = 1 << freeVars;
    const possibleOn = [false, false, false, false];
    const possibleOff = [false, false, false, false];
    let validCount = 0;

    for (let mask = 0; mask < maskCount; mask++) {
      const rootVal = idx => (idx === 0 ? 0 : (mask >> (idx - 1)) & 1);
      const cellVal = rootVal(0) ^ rc.parity;
      let on = 0;
      let ok = true;
      const vals = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const nb = nbInfo[i];
        const nbVal = rootVal(nb.rootIdx) ^ nb.relParity;
        const edgeOn = cellVal ^ nbVal;
        const cur = edges[nb.e];
        if ((cur === 1 && !edgeOn) || (cur === -1 && edgeOn)) {
          ok = false;
          break;
        }
        vals[i] = edgeOn;
        on += edgeOn;
      }
      if (!ok || on !== k) continue;
      validCount++;
      for (let i = 0; i < 4; i++) {
        if (vals[i]) possibleOn[i] = true;
        else possibleOff[i] = true;
      }
    }

    if (validCount === 0) return { contradiction: 'inside_outside_parity' };
    for (let i = 0; i < 4; i++) {
      const e = ce[i];
      if (edges[e] !== 0) continue;
      if (possibleOn[i] && !possibleOff[i]) {
        return {
          edge: e,
          value: 1,
          rule: 'inside_outside_parity',
          cells: [c],
          reason: `Da die Schlange das Feld in innen und außen trennt, muss diese Kante bei der ${k} in ${cellPos(c, w)} zur Schlange gehören.`,
        };
      }
      if (!possibleOn[i] && possibleOff[i]) {
        return {
          edge: e,
          value: -1,
          rule: 'inside_outside_parity',
          cells: [c],
          reason: `Da die Schlange das Feld in innen und außen trennt, muss diese Kante bei der ${k} in ${cellPos(c, w)} frei bleiben.`,
        };
      }
    }
  }

  return null;
}

export function deduceSnake(board, { maxSteps = Infinity } = {}) {
  const moves = [];
  const rules = {};

  while (moves.length < maxSteps) {
    const step = findNextStep(board);
    if (!step) break;
    if (step.contradiction) {
      return { contradiction: step.contradiction, stuck: false, moves, rules };
    }
    board.edges[step.edge] = step.value;
    moves.push(step);
    rules[step.rule] = (rules[step.rule] ?? 0) + 1;
  }

  let unresolved = 0;
  for (let e = 0; e < board.edges.length; e++) {
    if (board.edges[e] === 0) unresolved++;
  }
  return {
    stuck: unresolved > 0,
    moves,
    rules,
  };
}
