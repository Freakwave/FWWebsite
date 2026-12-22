import { levels } from './levels.js';
import { dailyRecipe } from './calendar.js';
import { block, deduce, forcedPort, model, possible, resolved } from './deductions.js';

export const edge = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

export function suggestEdge(grid, { paths, marks }) {
  const { w } = grid;
  const board = model(grid, { paths, marks });
  const { moves, contradiction } = deduce(board);
  if (contradiction) return;
  for (const step of moves) {
    const candidates = step.edge
      ? [grid.edges.find(({ a, b }) => a === step.edge.a && b === step.edge.b)]
      : grid.edges.filter(({ a, b }) => a === (step.cell ?? step.cells?.[0]) ||
        b === (step.cell ?? step.cells?.[0]));
    for (const candidate of candidates) {
      if (!candidate) continue;
      const { a, b, id } = candidate;
      if (grid.walls.has(id)) continue;
      let include = step.edge?.include;
      if (!step.edge) {
        const direction = a === (step.cell ?? step.cells?.[0])
          ? b === a + 1 ? 1 : 2
          : b === a + 1 ? 3 : 0;
        if (!forcedPort(step.mask, direction)) continue;
        include = true;
      }
      if ((include && paths.includes(id)) || (!include && marks.includes(id))) continue;
      const direction = b === a + 1 ? 1 : 2;
      const side = direction === 1 ? 'rechts' : 'unten';
      const rule = step.name;
      return {
        cell: a, next: b, cells: [a, b], edge: { a, b, include }, include, rule,
        steps: [`${rule}: ${include ? 'Die Verbindung' : 'Der Ausschluss'} zwischen ${position(a, w)} und ${position(b, w)} ist erzwungen.`],
        message: `${rule}: ${include ? `Verbinde Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1} nach ${side}` :
          `Schließe die Verbindung von Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1} nach ${side} mit × aus`}.`,
      };
    }
  }
  for (const { a, b, id } of grid.edges) {
    if (grid.walls.has(id) || paths.includes(id) || marks.includes(id)) continue;
    const direction = b === a + 1 ? 1 : 2;
    const include = forcedPort(board.masks[a], direction) &&
      forcedPort(board.masks[b], direction ^ 2);
    const exclude = !possible(board.masks[a], direction) ||
      !possible(board.masks[b], direction ^ 2);
    if (!include && !exclude) continue;
    const side = direction === 1 ? 'rechts' : 'unten';
    const rule = 'Lokale Knotendeduktion';
    return {
      cell: a, next: b, cells: [a, b], edge: { a, b, include }, include, rule,
      steps: [`${rule}: ${include ? 'Die Verbindung' : 'Der Ausschluss'} zwischen ${position(a, w)} und ${position(b, w)} ist erzwungen.`],
      message: `${rule}: ${include ? `Verbinde Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1} nach ${side}` :
        `Schließe die Verbindung von Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1} nach ${side} mit × aus`}.`,
    };
  }
}

const position = (cell, w) => `Z${Math.floor(cell / w) + 1}/S${cell % w + 1}`;

export function dayKey(offset = 0, now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offset))
    .toISOString().slice(0, 10);
}

function turnAt(solution, cell, w) {
  const mask =
    (solution.has(edge(cell, cell - 1)) ? 1 : 0) |
    (solution.has(edge(cell, cell + 1)) ? 2 : 0) |
    (solution.has(edge(cell, cell - w)) ? 4 : 0) |
    (solution.has(edge(cell, cell + w)) ? 8 : 0);
  return (mask & 3) && (mask & 12) ? 1 : 0;
}

function cycleShape(solution, cells, w) {
  const neighbors = Array.from({ length: Math.max(...cells) + 1 }, () => []);
  for (const id of solution) {
    const [a, b] = id.split(':').map(Number);
    neighbors[a].push(b);
    neighbors[b].push(a);
  }
  const directions = [];
  let previous = -1, cell = cells[0];
  for (let i = 0; i < cells.length; i++) {
    const next = neighbors[cell].find(candidate => candidate !== previous);
    directions.push(next - cell === 1 ? 1 : next - cell === -1 ? 2 : next > cell ? 3 : 4);
    previous = cell;
    cell = next;
  }
  const runs = [];
  let direction = directions[0], length = 0;
  for (const next of directions) {
    if (next === direction) length++;
    else {
      runs.push(length);
      direction = next;
      length = 1;
    }
  }
  runs.push(length);
  if (directions[0] === directions.at(-1) && runs.length > 1) runs[0] += runs.pop();
  const horizontal = directions.filter(direction => direction < 3).length;
  return {
    turns: runs.length, longest: Math.max(...runs),
    horizontal: horizontal / directions.length,
    balance: Math.abs(horizontal / directions.length - .5),
    threeRuns: runs.filter(length => length === 3).length,
  };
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
  // Join disjoint 2x2 loops while preserving as many turns as possible.
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const a = y * w + x;
      const square = [a, a + 1, a + w + 1, a + w];
      square.forEach((cell, i) => solution.add(edge(cell, square[(i + 1) % 4])));
      if (x) joins.push([a, a - 2, 1, w]);
      if (y) joins.push([a, a - 2 * w, w, 1]);
    }
  }
  const loops = new Set(solution);
  let bestShape, bestSolution;
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidate = new Set(loops);
    const groups = cells.slice();
    for (let joined = 1; joined < w * h / 4; joined++) {
      let best, score = -Infinity;
      for (const join of shuffle(joins.slice())) {
        const [a, b, across, along] = join;
        if (groups[a] === groups[b]) continue;
        const c = a - across;
        const removed = [edge(a, a + along), edge(c, c + along)];
        const added = [edge(a, c), edge(a + along, c + along)];
        if (!removed.every(id => candidate.has(id)) || added.some(id => candidate.has(id))) continue;
        const changed = [a, a + along, c, c + along];
        const before = changed.reduce((sum, cell) => sum + turnAt(candidate, cell, w), 0);
        removed.forEach(id => candidate.delete(id));
        added.forEach(id => candidate.add(id));
        const value = changed.reduce((sum, cell) => sum + turnAt(candidate, cell, w), 0) - before;
        added.forEach(id => candidate.delete(id));
        removed.forEach(id => candidate.add(id));
        if (value > score) { best = join; score = value; }
      }
      if (!best) throw new Error('No river loop join');
      const [a, b, across, along] = best;
      const from = groups[a];
      for (const i of cells) if (groups[i] === from) groups[i] = groups[b];
      const c = a - across;
      candidate.delete(edge(a, a + along));
      candidate.delete(edge(c, c + along));
      candidate.add(edge(a, c));
      candidate.add(edge(a + along, c + along));
    }
    const shape = cycleShape(candidate, cells, w);
    if (!bestShape || shape.balance < bestShape.balance ||
        (shape.balance === bestShape.balance && shape.turns > bestShape.turns) ||
        (shape.balance === bestShape.balance && shape.turns === bestShape.turns &&
          shape.longest < bestShape.longest) ||
        (shape.balance === bestShape.balance && shape.turns === bestShape.turns &&
          shape.longest === bestShape.longest && shape.threeRuns < bestShape.threeRuns)) {
      bestShape = shape;
      bestSolution = candidate;
    }
  }
  solution.clear();
  bestSolution.forEach(id => solution.add(id));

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

export function riverCycle(seed, level) {
  return riverLayout(seed, level).grid;
}

export function riverCandidate(seed, level) {
  const { grid, shuffle } = riverLayout(seed, level);
  const { edges, links, solution, walls } = grid;
  const options = shuffle(edges.filter(e => !solution.has(e.id)));
  const board = model(grid, { paths: [], marks: [] });
  const degree = links.map(group => group.length);
  let solved = false;
  for (let attempt = 0; attempt <= options.length; attempt++) {
    const result = deduce(board);
    if (result.contradiction) break;
    if (board.masks.every(mask => resolved(mask) !== undefined)) {
      solved = true;
      break;
    }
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
    if (!best) break;
    walls.add(best.id);
    degree[best.a]--;
    degree[best.b]--;
    block(board, best.a, best.b === best.a + 1 ? 1 : 2);
  }
  if (!solved) throw new Error(`No deductive river candidate for seed ${seed} within ${options.length} wall attempts`);
  // Test the walls that expose the most immediate moves first.
  const cost = id => id.split(':').filter(i => degree[i] === 2).length;
  const removal = shuffle([...walls]).sort((a, b) => cost(b) - cost(a));
  for (const id of removal) {
    walls.delete(id);
    const attempt = model(grid, { paths: [], marks: [] });
    const result = deduce(attempt);
    if (result.contradiction || !attempt.masks.every(mask => resolved(mask) !== undefined)) walls.add(id);
  }
  const direct = new Set();
  for (const group of links) {
    const open = group.filter(id => !walls.has(id));
    if (open.length === 2) open.forEach(id => direct.add(id));
  }
  const finalBoard = model(grid, { paths: [], marks: [] });
  const result = deduce(finalBoard);
  if (result.contradiction || !finalBoard.masks.every(mask => resolved(mask) !== undefined)) {
    throw new Error(`River candidate did not solve deductively at seed ${seed}`);
  }
  const shape = cycleShape(solution, grid.cells.filter(cell => !grid.islands.has(cell)), grid.w);
  grid.rating = {
    rules: result.rules, direct: direct.size / solution.size, horizontal: shape.horizontal,
  };
  return grid;
}

export function puzzle(day, level = 0) {
  const recipe = dailyRecipe('river', day, level);
  if (!recipe) return null;
  return certifyRiver(riverFromRecipe(recipe, level), recipe.seed);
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

function certifyRiver(grid, seed) {
  const { edges, solution, walls } = grid;
  const options = edges.filter(({ id }) => !solution.has(id) && !walls.has(id));
  for (let attempt = 0; attempt <= options.length; attempt++) {
    const board = model(grid, { paths: [], marks: [] });
    const result = deduce(board);
    if (result.contradiction) {
      throw new Error(`River recipe ${seed} contradicts the deductive solver: ${result.contradiction}`);
    }
    const solved = board.masks.every(mask => resolved(mask) !== undefined) &&
      edges.every(({ a, b, id }) => {
        const direction = b === a + 1 ? 1 : 2;
        return solution.has(id) === (resolved(board.masks[a])?.includes('NESW'[direction]) ?? false);
      });
    if (solved) {
      grid.rating = { rules: result.rules };
      return grid;
    }
    const candidates = options.filter(({ id }) => !walls.has(id));
    const selected = candidates.find(({ a, b }) => possible(board.masks[a], b === a + 1 ? 1 : 2) &&
      possible(board.masks[b], b === a + 1 ? 3 : 0));
    if (!selected) break;
    walls.add(selected.id);
  }
  throw new Error(`River recipe ${seed} did not solve deductively within ${options.length} wall attempts`);
}
