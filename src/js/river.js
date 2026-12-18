import { levels } from './levels.js';
import { dailyRecipe } from './calendar.js';
import { block, deduce, explainMove, forcedPort, model, possible, resolved } from './deductions.js';

export const edge = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

export function suggestEdge(grid, { paths, marks }) {
  const { cells, links, w, walls, islands } = grid;
  const full = links.map(group => group.filter(id => paths.includes(id)).length === 2);
  for (const cell of cells) {
    if (full[cell] || islands.has(cell)) continue;
    const available = [];
    const reasons = [];
    for (const [step, direction] of [[-w, 'oben'], [1, 'rechts'], [w, 'unten'], [-1, 'links']]) {
      const next = cell + step;
      const id = edge(cell, next);
      let reason;
      if (!links[next] || Math.abs(next % w - cell % w) > 1) reason = 'Spielfeldrand';
      else if (islands.has(next)) reason = 'Insel';
      else if (walls.has(id)) reason = 'Mauer';
      else if (marks.includes(id)) reason = 'dein ×';
      else if (full[next] && !paths.includes(id)) reason = 'Nachbarfeld hat schon zwei Anschlüsse';
      if (reason) reasons.push(`${direction}: ${reason}`);
      else available.push({ id, next, direction });
    }
    if (available.length !== 2) continue;
    const move = available.find(option => !paths.includes(option.id));
    const remaining = available.some(option => paths.includes(option.id))
      ? `Ein Anschluss ist schon da. Für den zweiten bleibt nur der Weg nach ${move.direction}.`
      : `Nur die Wege nach ${available[0].direction} und ${available[1].direction} sind frei. Du brauchst beide.`;
    return {
      cell, next: move.next,
      message: `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}: Ziehe nach ${move.direction}. ` +
        `Jedes Feld braucht zwei Anschlüsse. Ausgeschlossen sind ${reasons.join(' und ')}. ${remaining}`,
    };
  }
  const board = model(grid, { paths, marks });
  const { reasons } = deduce(board, { stop: masks => grid.edges.some(({ a, b, id }) =>
    !paths.includes(id) && forcedPort(masks[a], b === a + 1 ? 1 : 2)) });
  for (const { a, b, id } of grid.edges) {
    const direction = b === a + 1 ? 1 : 2;
    if (paths.includes(id) || !forcedPort(board.masks[a], direction)) continue;
    const proof = explainMove(model(grid, { paths, marks }), a, null, direction);
    return {
      cell: a, next: b,
      steps: proof ? [] : reasons,
      message: `Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1}: Ziehe nach ${direction === 1 ? 'rechts' : 'unten'}. ` +
        (proof || 'Die anderen Wege lassen sich nacheinander ausschließen.'),
    };
  }
}

export function dayKey(offset = 0, now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offset))
    .toISOString().slice(0, 10);
}

function riverLayout(seed, level) {
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  const { w, h } = levels[level];
  const cells = Array.from({ length: w * h }, (_, i) => i);
  const solution = new Set();
  const joins = [];
  const groups = cells.slice();
  // Join disjoint 2x2 loops across a randomized spanning tree.
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const a = y * w + x;
      const square = [a, a + 1, a + w + 1, a + w];
      square.forEach((cell, i) => solution.add(edge(cell, square[(i + 1) % 4])));
      if (x) joins.push([a, a - 2, 1, w]);
      if (y) joins.push([a, a - 2 * w, w, 1]);
    }
  }
  for (const [a, b, across, along] of shuffle(joins)) {
    const from = groups[a];
    if (from === groups[b]) continue;
    for (const i of cells) if (groups[i] === from) groups[i] = groups[b];
    const c = a - across;
    solution.delete(edge(a, a + along));
    solution.delete(edge(c, c + along));
    solution.add(edge(a, c));
    solution.add(edge(a + along, c + along));
  }

  // Shortcut U-turns to leave pairs of islands outside the route.
  const islands = new Set();
  for (const a of shuffle(cells.slice())) {
    if (islands.size >= 2) break;
    if (a % w === w - 1 || a >= w * (h - 1)) continue;
    const square = [a, a + 1, a + w + 1, a + w];
    const sides = square.map((cell, i) => edge(cell, square[(i + 1) % 4]));
    if (sides.filter(id => solution.has(id)).length !== 3) continue;
    const gap = sides.findIndex(id => !solution.has(id));
    sides.forEach(id => solution.delete(id));
    solution.add(sides[gap]);
    islands.add(square[(gap + 2) % 4]);
    islands.add(square[(gap + 3) % 4]);
  }

  const active = cells.filter(i => !islands.has(i));
  const links = cells.map(() => []);
  const edges = [];
  for (const a of active) {
    for (const b of [a + 1, a + w]) {
      if (b >= cells.length || islands.has(b) || (b === a + 1 && b % w === 0)) continue;
      const id = edge(a, b);
      links[a].push(id);
      links[b].push(id);
      edges.push({ id, a, b });
    }
  }
  const walls = new Set();
  const grid = { w, h, cells, edges, islands, walls, solution, links };
  return { grid, shuffle };
}

export function riverCandidate(seed, level) {
  const { grid, shuffle } = riverLayout(seed, level);
  const { edges, links, solution, walls } = grid;
  const options = shuffle(edges.filter(e => !solution.has(e.id)));
  const board = model(grid, { paths: [], marks: [] });
  const degree = links.map(group => group.length);
  let proofs = 0;
  for (;;) {
    deduce(board, { advanced: false });
    if (board.masks.every(mask => resolved(mask) !== undefined)) break;
    let best, score = -Infinity;
    for (const e of options) {
      const { a, b } = e;
      if (!possible(board.masks[a], b === a + 1 ? 1 : 2)) continue;
      const value = [a, b].reduce((s, i) => {
        const count = [0, 1, 2, 3].filter(d => possible(board.masks[i], d)).length;
        return s + (count === 3 ? 3 : 0) - (degree[i] === 3 ? level + 1 : 0);
      }, 0);
      if (value > score) { best = e; score = value; }
    }
    if (!best) throw new Error('No river wall candidate');
    walls.add(best.id);
    degree[best.a]--;
    degree[best.b]--;
    block(board, best.a, best.b === best.a + 1 ? 1 : 2);
  }
  // Test the walls that expose the most immediate moves first.
  const cost = id => id.split(':').filter(i => degree[i] === 2).length;
  const removal = shuffle([...walls]).sort((a, b) => cost(b) - cost(a));
  for (const id of removal) {
    walls.delete(id);
    const attempt = model(grid, { paths: [], marks: [] });
    const result = deduce(attempt, { advanced: level > 0, solution: board.masks });
    if (attempt.masks.every(mask => resolved(mask) !== undefined)) proofs = result.proofs;
    else walls.add(id);
  }
  const direct = new Set();
  for (const group of links) {
    const open = group.filter(id => !walls.has(id));
    if (open.length === 2) open.forEach(id => direct.add(id));
  }
  grid.rating = { proofs, direct: direct.size / solution.size };
  return grid;
}

export function puzzle(day, level = 0) {
  return riverFromRecipe(dailyRecipe('river', day, level), level);
}

export function riverFromRecipe({ seed, clues, flip }, level) {
  const { grid } = riverLayout(seed, level);
  const { w, h, cells, islands, edges, solution } = grid;
  const links = cells.map(() => []);
  const route = new Set();
  const reflected = edges.map(({ a, b, id }) => {
    const start = Math.min(flip(a), flip(b));
    const end = Math.max(flip(a), flip(b));
    const link = edge(start, end);
    links[start].push(link);
    links[end].push(link);
    if (solution.has(id)) route.add(link);
    return { a: start, b: end, id: link };
  });
  return { w, h, cells, edges: reflected, links, solution: route,
    islands: new Set([...islands].map(flip)), walls: new Set(clues.map(i => reflected[i].id)) };
}
