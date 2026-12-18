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

function propagate(board, masks, check) {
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

// Prefer a short proof for the highlighted move over the solver's search order.
export function explainMove(board, cell, piece, direction) {
  const { masks } = board;
  let alternative;
  if (direction !== undefined) alternative = ~ports[direction];
  else if (piece === '?') alternative = empty;
  else if (piece === '×') alternative = filled;
  else alternative = ~(1 << tiles.indexOf(piece));
  masks[cell] &= alternative;
  const conflict = propagate(board, masks, true);
  if (!conflict) return;
  const premise = direction !== undefined ? 'Ohne die markierte Verbindung' :
    piece === '×' ? 'Mit einem Gleis im markierten Feld' :
    piece === '?' ? 'Ohne ein Gleis im markierten Feld' : 'Mit jeder anderen Gleisform';
  return `${premise} ergibt sich ein Widerspruch: ${conflict}`;
}

export function possible(mask, direction) {
  return !!(mask & ports[direction]);
}

// Try both sides of a single decision. Keep only eliminations with a proof
// of contradiction; never accept a successful trial as a solution.
export function deduce(board, { advanced = true, solution, stop } = {}) {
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

export function forcedPort(mask, d) {
  return required(mask, ports[d]);
}

export function block(board, cell, direction) {
  board.masks[cell] &= ~ports[direction];
}
