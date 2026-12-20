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

export function model({ w, h, lines = [], islands, edges, walls }, values) {
  const size = w * h;
  const adj = new Int16Array(size * 4);
  const masks = new Uint8Array(size);
  const railway = lines.length > 0;
  let target = railway ? 0 : size - islands.size;
  for (let i = 0; i < size; i++) {
    const x = i % w;
    adj.set([i >= w ? i - w : -1, x < w - 1 ? i + 1 : -1,
      i + w < size ? i + w : -1, x ? i - 1 : -1], i * 4);
    if (railway) {
      const value = values[i];
      masks[i] = !value ? filled | empty : value === '?' ? filled :
        value === '×' ? empty : 1 << tiles.indexOf(value);
    } else masks[i] = islands.has(i) ? empty : filled;
    if (!single(masks[i])) {
      for (let d = 0; d < 4; d++) if (adj[4 * i + d] < 0) masks[i] &= ~ports[d];
    }
  }
  if (railway) {
    for (let x = 0; x < w; x++) target += lines[x].target;
  } else {
    for (const { id, a, b } of edges) {
      const port = ports[b === a + 1 ? 1 : 2];
      if (walls.has(id) || values.marks.includes(id)) masks[a] &= ~port;
      else if (values.paths.includes(id)) masks[a] &= port;
    }
  }
  return { w, h, lines, adj, target, masks, railway };
}

// A closed component cannot be extended. Even the graph of *possible*
// links must still connect every mandatory cell to the same route.
function checkRoute({ adj, target, railway, w }, masks) {
  const seen = new Uint8Array(masks.length);
  const queue = new Int16Array(masks.length);
  for (const fixed of [true, false]) {
    seen.fill(0);
    for (let i = 0; i < masks.length; i++) {
      if (seen[i] || (masks[i] & empty)) continue;
      let count = 1, ends = 0, open = false;
      seen[i] = 1;
      queue[0] = i;
      for (let k = 0; k < count; k++) {
        const cell = queue[k];
        let degree = 0;
        for (let d = 0; d < 4; d++) {
          if (fixed ? !required(masks[cell], ports[d]) : !(masks[cell] & ports[d])) continue;
          degree++;
          const j = adj[4 * cell + d];
          if (j < 0) ends++;
          else if (!seen[j]) {
            seen[j] = 1;
            queue[count++] = j;
          }
        }
        if (degree < 2) open = true;
      }
      if (fixed && !open && (count !== target || (railway && ends !== 2))) {
        return `${position(i, w)}: ${ends ? 'Die Strecke endet zu früh' : 'Es entsteht eine geschlossene Teilschleife'}.`;
      }
      if (!fixed) {
        if (count < target || masks.some((mask, j) => !(mask & empty) && !seen[j])) {
          return `${position(i, w)}: Ein Teil der Strecke wäre abgeschnitten.`;
        }
        break;
      }
    }
  }
}

function propagate(board, masks, check, first = false) {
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
  if (check) return checkRoute(board, masks);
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

// Try both sides of a single decision. Keep only eliminations with a proof
// of contradiction; never accept a successful trial as a solution.
// Kept separate for callers that explicitly need contradiction-based checks.
export function deduceExact(board, { solution, stop } = {}) {
  const { masks, w } = board;
  const reasons = [];
  let proofs = 0;
  const conflict = propagate(board, masks, true);
  if (conflict) throw new Error(conflict);
  if (!advanced || stop?.(masks)) return { proofs, reasons };
  const trial = masks.slice();
  let changed;
  do {
    changed = false;
    for (let i = 0; i < masks.length; i++) {
      if (single(masks[i])) continue;
      for (const d of [0, 1, 2]) {
        const port = d ? ports[d] : filled;
        if (!(masks[i] & port) || required(masks[i], port)) continue;
        for (const use of [true, false]) {
          // In the generator the known valid side cannot contradict anything.
          if (solution && Boolean(solution[i] & port) === use) continue;
          trial.set(masks);
          trial[i] &= use ? port : ~port;
          const why = propagate(board, trial, true);
          if (!why) continue;
          if (stop) {
            const what = d ? `Anschluss nach ${d === 1 ? 'rechts' : 'unten'}` : 'Gleis';
            reasons.push(`${position(i, w)} ${use ? 'mit' : 'ohne'} ${what} scheidet aus: ${why}`);
          }
          proofs++;
          masks[i] &= use ? ~port : port;
          const error = propagate(board, masks, true);
          if (error) throw new Error(error);
          if (stop?.(masks)) return { proofs, reasons };
          changed = true;
          break;
        }
      }
    }
  } while (changed);
  return { proofs, reasons };
}

const ruleNames = ['Lokale Knotendeduktion', 'Zyklusvermeidung', 'Engpassregel',
  'Grenzkreuzungs- und Paritätsregel', 'Schachbrett-Parität'];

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

function requiredComponent(board, edges, start, ignored = -1) {
  const adjacent = Array.from({ length: board.masks.length }, () => []);
  for (const [index, e] of edges.entries()) {
    if (index !== ignored && e.required) {
      adjacent[e.a].push(e.b);
      adjacent[e.b].push(e.a);
    }
  }
  const seen = new Set([start]), queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const next of adjacent[queue[i]]) if (!seen.has(next)) {
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

function cycleMove(board, edges) {
  for (const [index, e] of edges.entries()) {
    if (e.required) continue;
    const component = requiredComponent(board, edges, e.a);
    if (component.has(e.b) && (board.railway || component.size < board.target) &&
        setEdge(board, e.a, e.d, false)) {
      return { rule: 1, edge: { a: e.a, b: e.b, include: false }, cells: [...component] };
    }
  }
}

function bridgeMove(board, edges) {
  const adjacent = Array.from({ length: board.masks.length }, () => []);
  edges.forEach((e, id) => {
    adjacent[e.a].push([e.b, id]);
    adjacent[e.b].push([e.a, id]);
  });
  let time = 0;
  const seen = new Int32Array(board.masks.length).fill(-1);
  const low = new Int32Array(board.masks.length);
  const parentEdge = new Int32Array(board.masks.length).fill(-1);
  const subtree = new Int32Array(board.masks.length);
  const mandatory = board.masks.map(mask => !(mask & empty));
  const component = new Int32Array(board.masks.length).fill(-1);
  const componentTotals = [];
  for (let start = 0; start < board.masks.length; start++) {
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
  }
  let found;
  function visit(cell) {
    seen[cell] = low[cell] = time++;
    subtree[cell] = mandatory[cell] ? 1 : 0;
    for (const [next, id] of adjacent[cell]) {
      if (id === parentEdge[cell]) continue;
      if (seen[next] < 0) {
        parentEdge[next] = id;
        visit(next);
        if (found) return;
        subtree[cell] += subtree[next];
        low[cell] = Math.min(low[cell], low[next]);
        const total = componentTotals[component[cell]];
        if (low[next] > seen[cell]) {
          const separatesRequired = subtree[next] > 0 && subtree[next] < total;
          if (board.railway && separatesRequired) {
            found = edges[id];
          }
          if (!board.railway && setEdge(board, edges[id].a, edges[id].d, false)) {
            found = { ...edges[id], required: false };
          }
        }
      } else low[cell] = Math.min(low[cell], seen[next]);
      if (found) return;
    }
  }
  for (let cell = 0; cell < board.masks.length && !found; cell++) {
    if (seen[cell] < 0) visit(cell);
  }
  if (!found) {
    for (const cells of regions(board)) {
      const inside = new Set(cells);
      if (!cells.some(cell => mandatory[cell]) ||
          !mandatory.some((isMandatory, cell) => isMandatory && !inside.has(cell))) continue;
      const crossings = edges.filter(e => inside.has(e.a) !== inside.has(e.b));
      const fixed = crossings.filter(e => e.required).length;
      const open = crossings.filter(e => !e.required);
      let endpoints = 0;
      if (board.railway) {
        for (const cell of cells) {
          for (let d = 0; d < 4; d++) {
            if (board.adj[cell * 4 + d] < 0 && forcedPort(board.masks[cell], d)) endpoints++;
          }
        }
      }
      const edge = open.length === 1 && (fixed + endpoints) % 2 === 1
        ? open[0]
        : open.length === 2 && fixed === 0 && endpoints % 2 === 0 ? open[0] : undefined;
      if (edge && setEdge(board, edge.a, edge.d, true)) {
        return { rule: 2, edge: { a: edge.a, b: edge.b, include: true }, cells };
      }
    }
  }
  if (!found) return;
  if (board.railway) {
    if (setEdge(board, found.a, found.d, true)) {
      return { rule: 2, edge: { a: found.a, b: found.b, include: true }, cells: [found.a, found.b] };
    }
  } else return { rule: 2, edge: { a: found.a, b: found.b, include: false }, cells: [found.a, found.b] };
}

function regions({ w, h }) {
  const result = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    result.push([y * w + x]);
    if (x + 1 < w) result.push([y * w + x, y * w + x + 1]);
    if (y + 1 < h) result.push([y * w + x, (y + 1) * w + x]);
    if (x + 1 < w && y + 1 < h) {
      result.push([y * w + x, y * w + x + 1, (y + 1) * w + x, (y + 1) * w + x + 1]);
    }
  }
  for (let y = 0; y < h; y++) result.push(Array.from({ length: w }, (_, x) => y * w + x));
  for (let x = 0; x < w; x++) result.push(Array.from({ length: h }, (_, y) => y * w + x));
  return result;
}

function boundaryMove(board, edges) {
  for (const cells of regions(board)) {
    const inside = new Set(cells);
    const crossings = edges.filter(e => inside.has(e.a) !== inside.has(e.b));
    const fixed = crossings.filter(e => e.required).length;
    const open = crossings.filter(e => !e.required);
    let endpoints = 0;
    if (board.railway) {
      for (const cell of cells) {
        for (let d = 0; d < 4; d++) {
          if (board.adj[cell * 4 + d] < 0 && forcedPort(board.masks[cell], d)) endpoints++;
        }
      }
    }
    const mismatch = (fixed + endpoints) % 2 === 1;
    if (open.length === 1 && setEdge(board, open[0].a, open[0].d, mismatch)) {
      return { rule: 3, edge: { a: open[0].a, b: open[0].b, include: mismatch }, cells };
    }
  }
}

function checkerboardMove(board) {
  const counts = [0, 0], optional = [[], []];
  for (let i = 0; i < board.masks.length; i++) {
    if (board.masks[i] & empty) {
      if (board.masks[i] !== empty) optional[(Math.floor(i / board.w) + i % board.w) % 2].push(i);
    } else counts[(Math.floor(i / board.w) + i % board.w) % 2]++;
  }
  if (!board.railway) {
    if (counts[0] !== counts[1]) return { contradiction: 'Die Schachbrett-Parität der geschlossenen Strecke ist verletzt.' };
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
  if (board.masks[cell] !== before) return { rule: 4, cell, cells: [cell] };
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
export function deduce(board, { stop } = {}) {
  const { masks } = board;
  const counts = Array(ruleNames.length).fill(0);
  const moves = [];
  let contradiction;
  for (;;) {
    let move;
    const before = masks.slice();
    contradiction = propagate(board, masks, false, true);
    if (contradiction) break;
    if (masks.some(mask => !mask)) {
      contradiction = `Zelle ${position(masks.findIndex(mask => !mask), board.w)} hat keine mögliche Form.`;
      break;
    }
    if (masks.some((mask, i) => mask !== before[i])) {
      move = moveFromChange(board, before);
    }
    if (!move) {
      const edges = graphEdges(board, masks);
      move = cycleMove(board, edges) || bridgeMove(board, edges) ||
        boundaryMove(board, edges) || checkerboardMove(board);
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

export function forcedPort(mask, d) {
  return required(mask, ports[d]);
}

export function block(board, cell, direction) {
  board.masks[cell] &= ~ports[direction];
}
