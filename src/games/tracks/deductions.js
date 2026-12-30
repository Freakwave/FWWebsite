// Deterministic Gleiswechsel (Train Tracks) board model and pure deduction solver.
// No guessing, assumption trials, or contradiction-based lookahead.
// Each bit represents one possible tile. Opposite ends of a link must agree.
export const tiles = ['', 'NS', 'EW', 'NE', 'ES', 'SW', 'NW'];
const empty = 1;
const filled = (1 << tiles.length) - 2;
const directions = 'NESW';
const ports = [...directions].map(d => tiles.reduce((mask, tile, i) =>
  tile.includes(d) ? mask | (1 << i) : mask, 0));
const single = mask => mask !== 0 && (mask & (mask - 1)) === 0;
const required = (mask, port) => !(mask & ~port);
const position = (i, w) => `Z${Math.floor(i / w) + 1}/S${i % w + 1}`;

export function trackModel({ w, h, lines = [] }, values) {
  const size = w * h;
  const adj = new Int16Array(size * 4);
  const masks = new Uint8Array(size);
  let target = 0;
  for (let i = 0; i < size; i++) {
    const x = i % w;
    adj.set([i >= w ? i - w : -1, x < w - 1 ? i + 1 : -1,
      i + w < size ? i + w : -1, x ? i - 1 : -1], i * 4);
    const value = values[i];
    masks[i] = !value ? filled | empty : value === '?' ? filled :
      value === '×' ? empty : 1 << tiles.indexOf(value);
    if (!single(masks[i])) {
      for (let d = 0; d < 4; d++) if (adj[4 * i + d] < 0) masks[i] &= ~ports[d];
    }
  }
  for (let x = 0; x < w; x++) target += lines[x]?.target ?? 0;
  return { w, h, lines, adj, target, masks };
}

function propagate(board, masks, first = false) {
  const { adj, lines, w } = board;
  let changed;
  do {
    changed = false;
    for (let i = 0; i < masks.length; i++) {
      const mask = masks[i];
      if (!mask) return `${position(i, w)}: Es bleiben keine passenden Anschlüsse.`;
      for (let d = 0; d < 4; d++) {
        const j = adj[4 * i + d];
        if (j < 0) continue;
        const opposite = ports[d ^ 2];
        const next = !(mask & ports[d]) ? masks[j] & ~opposite :
          required(mask, ports[d]) ? masks[j] & opposite : masks[j];
        if (next === masks[j]) continue;
        if (!next) return `${position(i, w)} ${mask & ports[d] ? 'braucht' : 'verbietet'} eine Verbindung zu ${position(j, w)}, dort ist aber das Gegenteil erzwungen.`;
        masks[j] = next;
        changed = true;
        if (first) return;
      }
    }
    for (const { cells, label, target } of lines) {
      let min = 0, max = 0;
      for (const i of cells) {
        if (!(masks[i] & empty)) min++;
        if (masks[i] !== empty) max++;
      }
      if (min > target || max < target) {
        return `${label} braucht ${target} Gleisfelder, hätte aber ${min > target ? `mindestens ${min}` : `höchstens ${max}`}.`;
      }
      if (min !== target && max !== target) continue;
      for (const i of cells) {
        if (masks[i] === empty || !(masks[i] & empty)) continue;
        masks[i] &= min === target ? empty : filled;
        changed = true;
        if (first) return;
      }
    }
  } while (changed);
}

export function resolved(mask) {
  return single(mask) ? tiles[Math.log2(mask)] : undefined;
}

export function trackMove(mask, current) {
  if (current && current !== '?') return;
  if (single(mask)) return resolved(mask) || '×';
  if (!current && !(mask & empty)) return '?';
}

export function possible(mask, direction) {
  return !!(mask & ports[direction]);
}

export function forcedPort(mask, d) {
  return required(mask, ports[d]);
}

const ruleNames = [
  'Lokale Knotendeduktion',
  'Linien-Kapazität',
  'Zyklusvermeidung',
  'Engpassregel',
  'Grenzkreuzungs- und Paritätsregel',
  'Schachbrett-Parität',
];

function graphEdges({ adj }, masks) {
  const edges = [];
  for (let a = 0; a < masks.length; a++) {
    for (const d of [1, 2]) {
      const b = adj[a * 4 + d];
      if (b < 0 || !possible(masks[a], d) || !possible(masks[b], d ^ 2)) continue;
      edges.push({ a, b, d, required: forcedPort(masks[a], d) && forcedPort(masks[b], d ^ 2) });
    }
  }
  return edges;
}

function setEdge(board, a, d, include) {
  const { adj, masks } = board;
  const b = adj[a * 4 + d];
  if (b < 0) return false;
  const beforeA = masks[a], beforeB = masks[b];
  masks[a] &= include ? ports[d] : ~ports[d];
  masks[b] &= include ? ports[d ^ 2] : ~ports[d ^ 2];
  if (!masks[a] || !masks[b]) {
    masks[a] = beforeA;
    masks[b] = beforeB;
    return false;
  }
  return masks[a] !== beforeA || masks[b] !== beforeB;
}

function findBorderExits({ adj, masks }) {
  const exits = [];
  for (let i = 0; i < masks.length; i++) {
    if (masks[i] & empty) continue;
    for (let d = 0; d < 4; d++) {
      if (adj[4 * i + d] < 0 && forcedPort(masks[i], d)) {
        exits.push(i);
        break;
      }
    }
  }
  return exits;
}

// Count optional cells forced along `dir` starting from `startCell` if entered from `dir ^ 2`.
function walkOptionalCorridor(board, startCell, dir) {
  const { adj, masks } = board;
  let count = 0;
  let cur = startCell;
  while (cur >= 0 && (masks[cur] & empty)) {
    count++;
    const m = masks[cur] & ports[dir ^ 2];
    if (!m || !forcedPort(m, dir)) break;
    cur = adj[4 * cur + dir];
  }
  return count;
}

// Stage 1: Line remaining-budget / corridor capacity deductions.
// If placing a track on an optional cell (or using an edge along a line) would force
// more optional cells in that row/column than the remaining budget `rem = target - min`,
// that cell/edge is eliminated.
function lineCapacityMove(board) {
  const { adj, lines, masks, w } = board;
  for (const { cells, target } of lines) {
    if (cells.length < 2) continue;
    let min = 0;
    for (let i = 0; i < cells.length; i++) {
      if (!(masks[cells[i]] & empty)) min++;
    }
    const rem = target - min;
    if (rem <= 0) continue;

    const isCol = cells[1] - cells[0] === w;
    const fwdDir = isCol ? 2 : 1;
    const bwdDir = fwdDir ^ 2;

    // 1A: Optional cell whose forced along-line corridor exceeds remaining budget.
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!(masks[c] & empty) || masks[c] === empty) continue;
      const m = masks[c] & filled;
      let needed = 1;
      if (forcedPort(m, bwdDir)) needed += walkOptionalCorridor(board, adj[4 * c + bwdDir], bwdDir);
      if (forcedPort(m, fwdDir)) needed += walkOptionalCorridor(board, adj[4 * c + fwdDir], fwdDir);
      if (needed > rem) {
        masks[c] = empty;
        return { rule: 1, cell: c, cells: [c] };
      }
    }

    // 1B: Optional edge along the line whose two endpoints + forced corridors exceed `rem`.
    // In particular, when rem === 1, no two adjacent optional cells in the line can connect.
    for (let i = 0; i < cells.length - 1; i++) {
      const a = cells[i];
      const b = cells[i + 1];
      if (adj[4 * a + fwdDir] !== b) continue;
      if (!possible(masks[a], fwdDir) || !possible(masks[b], bwdDir)) continue;
      if (forcedPort(masks[a], fwdDir) && forcedPort(masks[b], bwdDir)) continue;

      let needed = 0;
      if (masks[a] & empty) needed++;
      const mA = masks[a] & ports[fwdDir];
      if (mA && forcedPort(mA, bwdDir)) {
        needed += walkOptionalCorridor(board, adj[4 * a + bwdDir], bwdDir);
      }
      if (masks[b] & empty) needed++;
      const mB = masks[b] & ports[bwdDir];
      if (mB && forcedPort(mB, fwdDir)) {
        needed += walkOptionalCorridor(board, adj[4 * b + fwdDir], fwdDir);
      }
      if (needed > rem && setEdge(board, a, fwdDir, false)) {
        return { rule: 1, edge: { a, b, include: false }, cells: [a, b] };
      }
    }

    // 1C: Forced-bend neighborhood budgeting.
    // A mandatory cell in this line that cannot cross straight through (`crossOnlyMask`)
    // and has neither a forced along-neighbor nor an outside along-exit must claim at least
    // one optional along-neighbor in this line. If a pairwise-disjoint set of such cells
    // already equals `rem`, all other optional cells in the line must be empty (×), and
    // none of those cells can take both optional along-neighbors (straight along the line).
    const crossOnlyMask = 1 << tiles.indexOf(isCol ? 'EW' : 'NS');
    const alongStraightMask = 1 << tiles.indexOf(isCol ? 'NS' : 'EW');
    const claimed = new Set();
    const needy = [];
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (masks[c] & empty) continue;
      if (masks[c] & crossOnlyMask) continue;
      const bwdNb = adj[4 * c + bwdDir];
      const fwdNb = adj[4 * c + fwdDir];
      // Skip if it already has a forced along-port (inside or outside the board).
      if (forcedPort(masks[c], bwdDir) || forcedPort(masks[c], fwdDir)) continue;
      // Skip if an already-mandatory along-neighbor can satisfy its along-port.
      if (bwdNb >= 0 && possible(masks[c], bwdDir) && !(masks[bwdNb] & empty)) continue;
      if (fwdNb >= 0 && possible(masks[c], fwdDir) && !(masks[fwdNb] & empty)) continue;
      const opts = [];
      if (bwdNb >= 0 && possible(masks[c], bwdDir) && (masks[bwdNb] & empty)) opts.push(bwdNb);
      if (fwdNb >= 0 && possible(masks[c], fwdDir) && (masks[fwdNb] & empty)) opts.push(fwdNb);
      if (!opts.length) continue;
      if (opts.some(nb => claimed.has(nb))) continue;
      for (const nb of opts) claimed.add(nb);
      needy.push({ cell: c, opts });
    }
    if (needy.length > rem) {
      return { contradiction: 'In dieser Zeile oder Spalte reichen die freien Felder nicht für alle nötigen Abzweige.' };
    }
    if (needy.length === rem && rem > 0) {
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if ((masks[c] & empty) && masks[c] !== empty && !claimed.has(c)) {
          masks[c] = empty;
          return { rule: 1, cell: c, cells: [c] };
        }
      }
      for (const { cell: c, opts } of needy) {
        if (opts.length === 2 && (masks[c] & alongStraightMask)) {
          const next = masks[c] & ~alongStraightMask;
          if (next) {
            masks[c] = next;
            return { rule: 1, cell: c, cells: [c] };
          }
        }
      }
    }
  }
}

const regionCache = new Map();

function regions({ w, h }) {
  const key = w * 10000 + h;
  let result = regionCache.get(key);
  if (result) return result;
  const raw = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    raw.push({ cells: [y * w + x] });
    if (x + 1 < w) raw.push({ cells: [y * w + x, y * w + x + 1] });
    if (y + 1 < h) raw.push({ cells: [y * w + x, (y + 1) * w + x] });
    if (x + 1 < w && y + 1 < h) {
      raw.push({ cells: [y * w + x, y * w + x + 1, (y + 1) * w + x, (y + 1) * w + x + 1] });
    }
  }
  for (let y = 0; y < h; y++) {
    raw.push({ cells: Array.from({ length: w }, (_, x) => y * w + x), lineIndices: [w + y] });
  }
  for (let x = 0; x < w; x++) {
    raw.push({ cells: Array.from({ length: h }, (_, y) => y * w + x), lineIndices: [x] });
  }
  // Half-board prefix rows (0..y) and prefix columns (0..x) for global horizontal/vertical cut parity.
  for (let y = 1; y < h - 1; y++) {
    raw.push({
      cells: Array.from({ length: (y + 1) * w }, (_, idx) => idx),
      lineIndices: Array.from({ length: y + 1 }, (_, ry) => w + ry),
    });
  }
  for (let x = 1; x < w - 1; x++) {
    const colPrefix = [];
    for (let y = 0; y < h; y++) for (let cx = 0; cx <= x; cx++) colPrefix.push(y * w + cx);
    raw.push({
      cells: colPrefix,
      lineIndices: Array.from({ length: x + 1 }, (_, cx) => cx),
    });
  }
  const mark = new Int32Array(w * h);
  let stamp = 0;
  result = raw.map(({ cells, lineIndices }) => {
    stamp++;
    for (let i = 0; i < cells.length; i++) mark[cells[i]] = stamp;
    const border = [];
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const x = cell % w, y = Math.floor(cell / w);
      if (y > 0 && mark[cell - w] !== stamp) border.push({ a: cell - w, b: cell, d: 2 });
      if (x > 0 && mark[cell - 1] !== stamp) border.push({ a: cell - 1, b: cell, d: 1 });
      if (x + 1 < w && mark[cell + 1] !== stamp) border.push({ a: cell, b: cell + 1, d: 1 });
      if (y + 1 < h && mark[cell + w] !== stamp) border.push({ a: cell, b: cell + w, d: 2 });
    }
    border.sort((u, v) => u.a - v.a || u.d - v.d);
    const outsidePorts = [];
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const x = cell % w, y = Math.floor(cell / w);
      if (y === 0) outsidePorts.push(cell * 4);
      if (x === w - 1) outsidePorts.push(cell * 4 + 1);
      if (y === h - 1) outsidePorts.push(cell * 4 + 2);
      if (x === 0) outsidePorts.push(cell * 4 + 3);
    }
    return { cells, border, outsidePorts, lineIndices };
  });
  regionCache.set(key, result);
  return result;
}

function countRegionCrossings(board, border, outsidePorts) {
  const { adj, masks } = board;
  let fixed = 0, openCount = 0, firstOpen;
  for (let i = 0; i < border.length; i++) {
    const e = border[i];
    if (adj[e.a * 4 + e.d] !== e.b) continue;
    const ma = masks[e.a], mb = masks[e.b];
    if (!possible(ma, e.d) || !possible(mb, e.d ^ 2)) continue;
    if (forcedPort(ma, e.d) && forcedPort(mb, e.d ^ 2)) fixed++;
    else {
      if (openCount === 0) firstOpen = e;
      openCount++;
    }
  }
  let endpoints = 0;
  for (let i = 0; i < outsidePorts.length; i++) {
    const idx = outsidePorts[i];
    if (adj[idx] < 0 && forcedPort(masks[idx >> 2], idx & 3)) endpoints++;
  }
  return { fixed, openCount, firstOpen, endpoints };
}

// Stage 2: Premature cycle elimination AND premature Start-to-Ziel connection avoidance.
function cycleMove(board, edges) {
  const n = board.masks.length;
  const parent = new Int32Array(n);
  const size = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    parent[i] = i;
    size[i] = 1;
  }
  const find = x => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (!e.required) continue;
    let ra = find(e.a), rb = find(e.b);
    if (ra === rb) continue;
    if (size[ra] < size[rb]) { const tmp = ra; ra = rb; rb = tmp; }
    parent[rb] = ra;
    size[ra] += size[rb];
  }

  const exits = findBorderExits(board);
  const exitRootA = exits.length === 2 ? find(exits[0]) : -1;
  const exitRootB = exits.length === 2 ? find(exits[1]) : -1;

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.required) continue;
    const ra = find(e.a);
    const rb = find(e.b);
    // 2A: No closed loop is ever allowed in Gleiswechsel.
    if (ra === rb && setEdge(board, e.a, e.d, false)) {
      const cells = [];
      for (let c = 0; c < n; c++) if (find(c) === ra) cells.push(c);
      return { rule: 2, edge: { a: e.a, b: e.b, include: false }, cells };
    }
    // 2B: No premature connection between the two exits shorter than board.target.
    if (exitRootA >= 0 && exitRootB >= 0 && exitRootA !== exitRootB &&
        board.target > 0 && size[exitRootA] + size[exitRootB] < board.target &&
        ((ra === exitRootA && rb === exitRootB) || (ra === exitRootB && rb === exitRootA)) &&
        setEdge(board, e.a, e.d, false)) {
      return { rule: 2, edge: { a: e.a, b: e.b, include: false }, cells: [e.a, e.b] };
    }
  }
}

// Stage 3: Isolated component pruning, bridge edges, articulation-point cells, and 2-passage cuts.
function bridgeMove(board, edges) {
  const n = board.masks.length;
  const adjacent = Array.from({ length: n }, () => []);
  for (let id = 0; id < edges.length; id++) {
    const e = edges[id];
    adjacent[e.a].push([e.b, id]);
    adjacent[e.b].push([e.a, id]);
  }
  const mandatory = new Uint8Array(n);
  let totalMandatory = 0;
  for (let i = 0; i < n; i++) {
    if (!(board.masks[i] & empty)) {
      mandatory[i] = 1;
      totalMandatory++;
    }
  }
  const component = new Int32Array(n).fill(-1);
  const componentTotals = [];
  let mainComp = -1;
  for (let start = 0; start < n; start++) {
    if (component[start] >= 0) continue;
    const id = componentTotals.length;
    let total = 0;
    const queue = [start];
    component[start] = id;
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      if (mandatory[cell]) total++;
      for (const [next] of adjacent[cell]) {
        if (component[next] >= 0) continue;
        component[next] = id;
        queue.push(next);
      }
    }
    componentTotals.push(total);
    if (total > 0 && total === totalMandatory) mainComp = id;
  }

  // 3A: Any optional cell disconnected from the mandatory track component must be empty.
  if (totalMandatory > 0 && mainComp >= 0) {
    for (let i = 0; i < n; i++) {
      if ((board.masks[i] & empty) && board.masks[i] !== empty && component[i] !== mainComp) {
        board.masks[i] = empty;
        return { rule: 3, cell: i, cells: [i] };
      }
    }
  }

  // 3B & 3C: Tarjan DFS for bridge edges and articulation-point optional cells separating mandatory cells.
  let time = 0;
  const seen = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const parentEdge = new Int32Array(n).fill(-1);
  const subtree = new Int32Array(n);
  let foundBridge;
  let foundArticulation = -1;

  function visit(cell, isRoot) {
    seen[cell] = low[cell] = time++;
    subtree[cell] = mandatory[cell];
    const total = componentTotals[component[cell]];
    let mandatoryChildren = 0;
    let separatesAsCutVertex = false;

    for (const [next, id] of adjacent[cell]) {
      if (id === parentEdge[cell]) continue;
      if (seen[next] < 0) {
        parentEdge[next] = id;
        visit(next, false);
        if (foundBridge) return;
        subtree[cell] += subtree[next];
        low[cell] = Math.min(low[cell], low[next]);
        const separatesRequired = subtree[next] > 0 && subtree[next] < total;
        if (low[next] > seen[cell] && separatesRequired) {
          foundBridge = edges[id];
          return;
        }
        if (subtree[next] > 0) mandatoryChildren++;
        if (!isRoot && low[next] >= seen[cell] && separatesRequired) {
          separatesAsCutVertex = true;
        }
      } else {
        low[cell] = Math.min(low[cell], seen[next]);
      }
    }

    if (foundArticulation < 0 && total >= 2 && (board.masks[cell] & empty)) {
      if ((isRoot && mandatoryChildren >= 2) || (!isRoot && separatesAsCutVertex)) {
        foundArticulation = cell;
      }
    }
  }

  for (let cell = 0; cell < n && !foundBridge; cell++) {
    if (seen[cell] < 0) visit(cell, true);
  }

  if (foundBridge && setEdge(board, foundBridge.a, foundBridge.d, true)) {
    return { rule: 3, edge: { a: foundBridge.a, b: foundBridge.b, include: true }, cells: [foundBridge.a, foundBridge.b] };
  }

  if (foundArticulation >= 0) {
    const before = board.masks[foundArticulation];
    board.masks[foundArticulation] &= filled;
    if (board.masks[foundArticulation] !== before) {
      return { rule: 3, cell: foundArticulation, cells: [foundArticulation] };
    }
  }

  // 3D: Two-passage cut-set analysis on regions (including line strips & half-board cuts).
  const hasFullLines = board.lines.length === board.w + board.h && board.target > 0;
  if (totalMandatory > 0 || hasFullLines) {
    for (const { cells, border, outsidePorts, lineIndices } of regions(board)) {
      let insideMandatory = 0;
      for (let i = 0; i < cells.length; i++) insideMandatory += mandatory[cells[i]];
      let hasInside = insideMandatory > 0;
      let hasOutside = insideMandatory < totalMandatory;
      if (lineIndices && hasFullLines && (!hasInside || !hasOutside)) {
        let regionTarget = 0;
        for (let i = 0; i < lineIndices.length; i++) regionTarget += board.lines[lineIndices[i]].target;
        if (regionTarget > 0) hasInside = true;
        if (regionTarget < board.target) hasOutside = true;
      }
      if (!hasInside || !hasOutside) continue;
      const { fixed, openCount, firstOpen, endpoints } = countRegionCrossings(
        board, border, outsidePorts,
      );
      const edge = openCount === 1 && (fixed + endpoints) % 2 === 1
        ? firstOpen
        : openCount === 2 && fixed === 0 && endpoints % 2 === 0 ? firstOpen : undefined;
      if (edge && setEdge(board, edge.a, edge.d, true)) {
        return { rule: 3, edge: { a: edge.a, b: edge.b, include: true }, cells };
      }
    }
  }
}

// Stage 4: Boundary-crossing parity (including half-board cuts).
function boundaryMove(board) {
  for (const { cells, border, outsidePorts } of regions(board)) {
    const { fixed, openCount, firstOpen, endpoints } = countRegionCrossings(
      board, border, outsidePorts,
    );
    const mismatch = (fixed + endpoints) % 2 === 1;
    if (openCount === 1 && setEdge(board, firstOpen.a, firstOpen.d, mismatch)) {
      return { rule: 4, edge: { a: firstOpen.a, b: firstOpen.b, include: mismatch }, cells };
    }
  }
}

// Stage 5: Checkerboard parity (exact exit-color counts when exits & target are known).
function checkerboardMove(board) {
  const counts = [0, 0], optional = [[], []];
  for (let i = 0; i < board.masks.length; i++) {
    const color = (Math.floor(i / board.w) + i % board.w) % 2;
    if (board.masks[i] & empty) {
      if (board.masks[i] !== empty) optional[color].push(i);
    } else counts[color]++;
  }

  const exits = findBorderExits(board);
  if (exits.length === 2 && board.target > 0) {
    const cA = (Math.floor(exits[0] / board.w) + exits[0] % board.w) % 2;
    const cB = (Math.floor(exits[1] / board.w) + exits[1] % board.w) % 2;
    if ((cA === cB) !== (board.target % 2 === 1)) {
      return { contradiction: 'Die Schachbrett-Parität von Start, Ziel und Streckenlänge passt nicht zusammen.' };
    }
    const targetColor = cA !== cB
      ? [board.target / 2, board.target / 2]
      : cA === 0
        ? [(board.target + 1) / 2, (board.target - 1) / 2]
        : [(board.target - 1) / 2, (board.target + 1) / 2];

    for (let color = 0; color < 2; color++) {
      if (counts[color] > targetColor[color] || counts[color] + optional[color].length < targetColor[color]) {
        return { contradiction: 'Für die Schachbrett-Parität fehlen mögliche Felder der Gegenfarbe.' };
      }
      if (optional[color].length > 0 && counts[color] === targetColor[color]) {
        const cell = optional[color][0];
        board.masks[cell] = empty;
        return { rule: 5, cell, cells: [cell] };
      }
      if (optional[color].length > 0 && counts[color] + optional[color].length === targetColor[color]) {
        const cell = optional[color][0];
        board.masks[cell] &= filled;
        return { rule: 5, cell, cells: [cell] };
      }
    }
    return;
  }

  const difference = counts[0] - counts[1];
  const minority = difference > 1 ? 1 : difference < -1 ? 0 : -1;
  if (minority < 0) return;
  const needed = Math.abs(difference) - 1;
  if (optional[minority].length < needed) {
    return { contradiction: 'Für die Schachbrett-Parität fehlen mögliche Felder der Gegenfarbe.' };
  }
  if (optional[minority].length !== needed || !needed) return;
  const cell = optional[minority][0];
  const before = board.masks[cell];
  board.masks[cell] &= filled;
  if (board.masks[cell] !== before) return { rule: 5, cell, cells: [cell] };
}

function moveFromChange(board, before, rule = 0) {
  const { masks } = board;
  for (let i = 0; i < masks.length; i++) {
    if (masks[i] === before[i]) continue;
    const move = { rule, cell: i, cells: [i] };
    for (let d = 0; d < 4; d++) {
      const next = board.adj[i * 4 + d];
      if (next < 0) continue;
      const wasPossible = possible(before[i], d);
      const isPossible = possible(masks[i], d);
      const wasForced = forcedPort(before[i], d);
      const isForced = forcedPort(masks[i], d);
      if (wasPossible && !isPossible) {
        move.edge = { a: Math.min(i, next), b: Math.max(i, next), include: false };
        break;
      }
      if (!wasForced && isForced) {
        move.edge = { a: Math.min(i, next), b: Math.max(i, next), include: true };
        break;
      }
    }
    return move;
  }
}

// Purely deductive: no trials, branching, answer key, or contradiction fallback.
export function deduceTracks(board, { stop } = {}) {
  const { masks } = board;
  const n = masks.length;
  const before = new Uint8Array(n);
  const counts = Array(ruleNames.length).fill(0);
  const moves = [];
  let contradiction;
  for (;;) {
    let move;
    before.set(masks);
    contradiction = propagate(board, masks, true);
    if (contradiction) break;
    let emptyCell = -1;
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (!masks[i]) { emptyCell = i; break; }
      if (masks[i] !== before[i]) changed = true;
    }
    if (emptyCell >= 0) {
      contradiction = `Zelle ${position(emptyCell, board.w)} hat keine mögliche Form.`;
      break;
    }
    if (changed) {
      move = moveFromChange(board, before);
    }
    if (!move) {
      move = lineCapacityMove(board);
    }
    if (!move) {
      const edges = graphEdges(board, masks);
      move = cycleMove(board, edges) || bridgeMove(board, edges) ||
        boundaryMove(board) || checkerboardMove(board);
    }
    if (move?.contradiction) {
      contradiction = move.contradiction;
      break;
    }
    if (!move) break;
    counts[move.rule]++;
    const cell = move.cell ?? move.cells?.[0];
    const step = { ...move, mask: cell === undefined ? undefined : masks[cell], name: ruleNames[move.rule] };
    moves.push(step);
    if (stop?.(masks, step)) break;
  }
  return {
    rules: Object.fromEntries(ruleNames.map((name, i) => [name, counts[i]])),
    moves,
    stuck: masks.some(mask => !single(mask)),
    contradiction,
  };
}
