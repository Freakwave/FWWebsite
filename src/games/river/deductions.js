// Deterministic Flussschleife (river loop) board model and pure deduction solver.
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

export function riverModel({ w, h, islands, edges, walls }, values = { paths: [], marks: [] }) {
  const size = w * h;
  const adj = new Int16Array(size * 4);
  const masks = new Uint8Array(size);
  const target = size - islands.size;
  for (let i = 0; i < size; i++) {
    const x = i % w;
    adj.set([i >= w ? i - w : -1, x < w - 1 ? i + 1 : -1,
      i + w < size ? i + w : -1, x ? i - 1 : -1], i * 4);
    masks[i] = islands.has(i) ? empty : filled;
    if (!single(masks[i])) {
      for (let d = 0; d < 4; d++) if (adj[4 * i + d] < 0) masks[i] &= ~ports[d];
    }
  }
  for (const { id, a, b } of edges) {
    const port = ports[b === a + 1 ? 1 : 2];
    if (walls.has(id) || values.marks.includes(id)) masks[a] &= ~port;
    else if (values.paths.includes(id)) masks[a] &= port;
  }
  return { w, h, adj, target, masks };
}

function propagate(board, masks, first = false) {
  const { adj, w } = board;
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
  } while (changed);
}

export function resolved(mask) {
  return single(mask) ? tiles[Math.log2(mask)] : undefined;
}

export function possible(mask, direction) {
  return !!(mask & ports[direction]);
}

export function forcedPort(mask, d) {
  return required(mask, ports[d]);
}

export function block(board, cell, direction) {
  board.masks[cell] &= ~ports[direction];
}

const ruleNames = [
  'Lokale Knotendeduktion',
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

const regionCache = new Map();

function regions({ w, h }) {
  const key = w * 10000 + h;
  let result = regionCache.get(key);
  if (result) return result;
  const raw = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    raw.push([y * w + x]);
    if (x + 1 < w) raw.push([y * w + x, y * w + x + 1]);
    if (y + 1 < h) raw.push([y * w + x, (y + 1) * w + x]);
    if (x + 1 < w && y + 1 < h) {
      raw.push([y * w + x, y * w + x + 1, (y + 1) * w + x, (y + 1) * w + x + 1]);
    }
    if (x + 2 < w && y + 1 < h) {
      raw.push([
        y * w + x, y * w + x + 1, y * w + x + 2,
        (y + 1) * w + x, (y + 1) * w + x + 1, (y + 1) * w + x + 2,
      ]);
    }
    if (x + 1 < w && y + 2 < h) {
      raw.push([
        y * w + x, y * w + x + 1,
        (y + 1) * w + x, (y + 1) * w + x + 1,
        (y + 2) * w + x, (y + 2) * w + x + 1,
      ]);
    }
  }
  for (let y = 0; y < h; y++) raw.push(Array.from({ length: w }, (_, x) => y * w + x));
  for (let x = 0; x < w; x++) raw.push(Array.from({ length: h }, (_, y) => y * w + x));
  // Half-board prefix rows (0..y) and prefix columns (0..x) for global bottleneck & parity cuts.
  for (let y = 1; y < h - 1; y++) {
    raw.push(Array.from({ length: (y + 1) * w }, (_, idx) => idx));
  }
  for (let x = 1; x < w - 1; x++) {
    const colPrefix = [];
    for (let y = 0; y < h; y++) for (let cx = 0; cx <= x; cx++) colPrefix.push(y * w + cx);
    raw.push(colPrefix);
  }
  const mark = new Int32Array(w * h);
  let stamp = 0;
  result = raw.map(cells => {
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
    return { cells, border };
  });
  regionCache.set(key, result);
  return result;
}

function countRegionCrossings(board, border) {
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
  return { fixed, openCount, firstOpen };
}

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
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.required) continue;
    const ra = find(e.a);
    if (ra === find(e.b) && size[ra] < board.target && setEdge(board, e.a, e.d, false)) {
      const cells = [];
      for (let c = 0; c < n; c++) if (find(c) === ra) cells.push(c);
      return { rule: 1, edge: { a: e.a, b: e.b, include: false }, cells };
    }
  }
}

function bridgeMove(board, edges) {
  const n = board.masks.length;
  const adjacent = Array.from({ length: n }, () => []);
  for (let id = 0; id < edges.length; id++) {
    const e = edges[id];
    adjacent[e.a].push([e.b, id]);
    adjacent[e.b].push([e.a, id]);
  }
  let time = 0;
  const seen = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const parentEdge = new Int32Array(n).fill(-1);
  const mandatory = new Uint8Array(n);
  let totalMandatory = 0;
  for (let i = 0; i < n; i++) {
    if (!(board.masks[i] & empty)) {
      mandatory[i] = 1;
      totalMandatory++;
    }
  }
  let found;
  function visit(cell) {
    seen[cell] = low[cell] = time++;
    for (const [next, id] of adjacent[cell]) {
      if (id === parentEdge[cell]) continue;
      if (seen[next] < 0) {
        parentEdge[next] = id;
        visit(next);
        if (found) return;
        low[cell] = Math.min(low[cell], low[next]);
        if (low[next] > seen[cell] && setEdge(board, edges[id].a, edges[id].d, false)) {
          found = { ...edges[id], required: false };
        }
      } else low[cell] = Math.min(low[cell], seen[next]);
      if (found) return;
    }
  }
  for (let cell = 0; cell < n && !found; cell++) {
    if (seen[cell] < 0) visit(cell);
  }
  if (!found && totalMandatory > 0) {
    for (const { cells, border } of regions(board)) {
      let insideMandatory = 0;
      for (let i = 0; i < cells.length; i++) insideMandatory += mandatory[cells[i]];
      if (insideMandatory === 0 || insideMandatory === totalMandatory) continue;
      const { fixed, openCount, firstOpen } = countRegionCrossings(board, border);
      const edge = openCount === 1 && fixed % 2 === 1
        ? firstOpen
        : openCount === 2 && fixed === 0 ? firstOpen : undefined;
      if (edge && setEdge(board, edge.a, edge.d, true)) {
        return { rule: 2, edge: { a: edge.a, b: edge.b, include: true }, cells };
      }
    }
  }
  if (!found) return;
  return { rule: 2, edge: { a: found.a, b: found.b, include: false }, cells: [found.a, found.b] };
}

function boundaryMove(board) {
  for (const { cells, border } of regions(board)) {
    const { fixed, openCount, firstOpen } = countRegionCrossings(board, border);
    const mismatch = fixed % 2 === 1;
    if (openCount === 1 && setEdge(board, firstOpen.a, firstOpen.d, mismatch)) {
      return { rule: 3, edge: { a: firstOpen.a, b: firstOpen.b, include: mismatch }, cells };
    }
  }
}

function checkerboardMove(board) {
  const counts = [0, 0];
  for (let i = 0; i < board.masks.length; i++) {
    if (!(board.masks[i] & empty)) counts[(Math.floor(i / board.w) + i % board.w) % 2]++;
  }
  if (counts[0] !== counts[1]) {
    return { contradiction: 'Die Schachbrett-Parität der geschlossenen Strecke ist verletzt.' };
  }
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
export function deduceRiver(board, { stop } = {}) {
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
