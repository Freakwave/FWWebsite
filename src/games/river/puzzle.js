import { levels } from '../../shared/levels.js';
import { dailyRecipe } from '../../shared/calendar.js';
import { block, deduceRiver as deduce, forcedPort, possible, resolved, riverModel as model } from './deductions.js';

export const edge = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

export function suggestEdge(grid, { paths, marks }) {
  const { w } = grid;
  const board = model(grid, { paths, marks });
  const { moves, contradiction } = deduce(board);
  if (contradiction) return;
  const degrees = new Uint8Array(grid.cells.length);
  for (const id of paths) {
    const [a, b] = id.split(':').map(Number);
    degrees[a]++;
    degrees[b]++;
  }
  const hasPath = new Set(paths);
  const hasMark = new Set(marks);
  let localExclude;
  let trivialExclude;
  for (const step of moves) {
    if (step.rule > 0 && localExclude) return localExclude;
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
      if ((include && hasPath.has(id)) || (!include && hasMark.has(id))) continue;
      const hint = hintFromEdge(a, b, include, step.name, w);
      if (include || step.rule > 0) return hint;
      if (degrees[a] >= 2 || degrees[b] >= 2) trivialExclude ??= hint;
      else localExclude ??= hint;
    }
  }
  if (localExclude) return localExclude;
  for (const { a, b, id } of grid.edges) {
    if (grid.walls.has(id) || hasPath.has(id) || hasMark.has(id)) continue;
    const direction = b === a + 1 ? 1 : 2;
    const include = forcedPort(board.masks[a], direction) &&
      forcedPort(board.masks[b], direction ^ 2);
    const exclude = !possible(board.masks[a], direction) ||
      !possible(board.masks[b], direction ^ 2);
    if (!include && !exclude) continue;
    const hint = hintFromEdge(a, b, include, 'Lokale Knotendeduktion', w);
    if (include) return hint;
    if (degrees[a] >= 2 || degrees[b] >= 2) trivialExclude ??= hint;
    else localExclude ??= hint;
  }
  return localExclude || trivialExclude;
}

const ruleExplanation = {
  'Lokale Knotendeduktion': 'Die Nachbarfelder lassen nur noch diesen Weg zu.',
  'Zyklusvermeidung': 'Andernfalls entstünde zu früh eine geschlossene Schleife.',
  'Engpassregel': 'Sonst würde der Flusslauf in zwei getrennte Teile zerfallen.',
  'Grenzkreuzungs- und Paritätsregel': 'Eine geschlossene Schleife muss eine abgeschlossene Region gleich oft betreten und wieder verlassen.',
  'Schachbrett-Parität': 'Bei jedem Schritt wechselt die Schachbrettfarbe – sonst schließt sich die Schleife nicht.',
};

const hintFromEdge = (a, b, include, rule, w) => {
  const side = b === a + 1 ? 'rechts' : 'unten';
  const explain = ruleExplanation[rule] ?? '';
  return {
    cell: a, next: b, cells: [a, b], edge: { a, b, include }, include, rule,
    steps: [`${rule}: ${include ? 'Die Verbindung' : 'Der Ausschluss'} zwischen ${position(a, w)} und ${position(b, w)} ist erzwungen.`],
    message: `${rule}: ${include ? `Verbinde Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1} nach ${side}` :
      `Schließe die Verbindung von Zeile ${Math.floor(a / w) + 1}, Spalte ${a % w + 1} nach ${side} mit × aus`}.${explain ? ` ${explain}` : ''}`,
  };
};

const position = (cell, w) => `Z${Math.floor(cell / w) + 1}/S${cell % w + 1}`;

export { dayKey } from '../../shared/calendar.js';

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
  const meander = runs.filter((len, i) => len === 1 && runs[(i + 1) % runs.length] === 1).length;
  return {
    turns: runs.length, longest: Math.max(...runs),
    horizontal: horizontal / directions.length,
    balance: Math.abs(horizontal / directions.length - .5),
    twoRuns: runs.filter(length => length === 2).length,
    threeRuns: runs.filter(length => length === 3).length,
    longRuns: runs.filter(length => length >= 3).length,
    meander,
  };
}

function neighborsOf(cell, w, h) {
  const x = cell % w;
  const y = Math.floor(cell / w);
  const list = [];
  if (x > 0) list.push(cell - 1);
  if (x < w - 1) list.push(cell + 1);
  if (y > 0) list.push(cell - w);
  if (y < h - 1) list.push(cell + w);
  return list;
}

function areAdjacent(a, b, w) {
  const dx = Math.abs((a % w) - (b % w));
  const dy = Math.abs(Math.floor(a / w) - Math.floor(b / w));
  return dx + dy === 1;
}

function rewireCycle(solution, w, h, cells, shuffle, nextRand) {
  const count = w * h;
  const n0 = new Int16Array(count).fill(-1);
  const n1 = new Int16Array(count).fill(-1);
  for (const id of solution) {
    const [a, b] = id.split(':').map(Number);
    if (n0[a] === -1) n0[a] = b; else n1[a] = b;
    if (n0[b] === -1) n0[b] = a; else n1[b] = a;
  }

  // Extract ordered cycle into a path array (breaking one random edge).
  const start = Math.floor(nextRand() * count);
  const path = new Int16Array(count);
  const pos = new Int16Array(count);
  let prev = -1;
  let cur = start;
  for (let i = 0; i < count; i++) {
    path[i] = cur;
    pos[cur] = i;
    const next = n0[cur] === prev ? n1[cur] : n0[cur];
    prev = cur;
    cur = next;
  }

  const adj = cells.map(c => neighborsOf(c, w, h));
  const reverse = (lo, hi) => {
    while (lo < hi) {
      const a = path[lo];
      const b = path[hi];
      path[lo] = b;
      path[hi] = a;
      pos[b] = lo;
      pos[a] = hi;
      lo++;
      hi--;
    }
  };

  // Backbite moves break the rigid 2x2 spanning-tree parity across the whole grid.
  const warmup = count * 5;
  const maxSteps = count * 28;
  let closed = false;
  let bestPath = null;
  let bestMeander = -1;
  for (let step = 0; step < maxSteps; step++) {
    if (nextRand() < .5) {
      const end = path[count - 1];
      const options = adj[end].filter(nb => pos[nb] < count - 2);
      if (options.length) {
        const wCell = options[Math.floor(nextRand() * options.length)];
        reverse(pos[wCell] + 1, count - 1);
      }
    } else {
      const startCell = path[0];
      const options = adj[startCell].filter(nb => pos[nb] > 1);
      if (options.length) {
        const wCell = options[Math.floor(nextRand() * options.length)];
        reverse(0, pos[wCell] - 1);
      }
    }
    if (step >= warmup && areAdjacent(path[0], path[count - 1], w)) {
      closed = true;
      // Prefer a closed cycle with genuine alternating 1-edge turns (meandering).
      let prevDir = -1, runLen = 0;
      const runs = [];
      for (let i = 0; i < count; i++) {
        const a = path[i];
        const b = path[(i + 1) % count];
        const d = b - a;
        if (d === prevDir) runLen++;
        else { if (prevDir !== -1) runs.push(runLen); prevDir = d; runLen = 1; }
      }
      runs.push(runLen);
      if (runs.length > 1 && (path[1] - path[0]) === (path[0] - path[count - 1])) {
        runs[0] += runs.pop();
      }
      const meander = runs.filter((len, i) => len === 1 && runs[(i + 1) % runs.length] === 1).length;
      if (!bestPath || meander > bestMeander) {
        bestMeander = meander;
        bestPath = path.slice();
      }
      if (step >= warmup + count * 8 && bestPath) break;
    }
  }

  if (closed && bestPath) {
    solution.clear();
    for (let i = 0; i < count; i++) {
      solution.add(edge(bestPath[i], bestPath[(i + 1) % count]));
    }
  }

  // Also run a pass of single-cycle 2x2 flips across all coordinates (even and odd).
  n0.fill(-1);
  n1.fill(-1);
  for (const id of solution) {
    const [a, b] = id.split(':').map(Number);
    if (n0[a] === -1) n0[a] = b; else n1[a] = b;
    if (n0[b] === -1) n0[b] = a; else n1[b] = a;
  }
  const has = (u, v) => n0[u] === v || n1[u] === v;
  const swap = (u, oldV, newV) => { if (n0[u] === oldV) n0[u] = newV; else n1[u] = newV; };
  const singleCycle = (startCell, avoid, targetA, targetB) => {
    let p = startCell;
    let c = n0[startCell] === avoid ? n1[startCell] : n0[startCell];
    while (c !== targetA && c !== targetB) {
      const next = n0[c] === p ? n1[c] : n0[c];
      p = c;
      c = next;
    }
    return c === targetB;
  };
  const squares = [];
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) squares.push(y * w + x);
  }
  for (const a of shuffle(squares)) {
    const b = a + 1, c = a + w, d = c + 1;
    const ab = has(a, b), cd = has(c, d), ac = has(a, c), bd = has(b, d);
    if (ab && cd && !ac && !bd && singleCycle(a, b, c, d)) {
      swap(a, b, c); swap(b, a, d); swap(c, d, a); swap(d, c, b);
    } else if (ac && bd && !ab && !cd && singleCycle(a, c, b, d)) {
      swap(a, c, b); swap(c, a, d); swap(b, d, a); swap(d, b, c);
    }
  }
  solution.clear();
  for (let u = 0; u < count; u++) {
    solution.add(edge(u, n0[u]));
    solution.add(edge(u, n1[u]));
  }
}

function riverLayout(seed, level) {
  function nextRand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  const { w, h } = levels[level];
  const cells = Array.from({ length: w * h }, (_, i) => i);
  const maxRun = [5, 6, 7][level];
  const minTurns = Math.ceil((w * h - 2) / 2) + 2;
  const solution = new Set();
  const joins = [];
  // Join disjoint 2x2 loops to build an initial spanning cycle.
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
  const shapeScore = s => s.meander * 2 + s.turns - s.twoRuns * 1.5 - s.longRuns * 3 - s.longest * 2;
  const isValidShape = s => s.balance <= .15 && s.longest <= maxRun && s.turns >= minTurns;
  let bestShape, bestSolution;
  for (let attempt = 0; attempt < 8; attempt++) {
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
    // Break the aligned 2x2 macro-grid with backbite rewiring and 2x2 flips across all coordinates.
    rewireCycle(candidate, w, h, cells, shuffle, nextRand);
    const shape = cycleShape(candidate, cells, w);
    const valid = isValidShape(shape);
    const bestValid = bestShape && isValidShape(bestShape);
    if (!bestShape || (valid && !bestValid) ||
        (valid === bestValid && shapeScore(shape) > shapeScore(bestShape)) ||
        (valid === bestValid && shapeScore(shape) === shapeScore(bestShape) &&
          shape.balance < bestShape.balance)) {
      bestShape = shape;
      bestSolution = candidate;
    }
  }
  solution.clear();
  bestSolution.forEach(id => solution.add(id));

  // Shortcut a U-turn to leave a pair of islands outside the route without creating a long straight run.
  const islands = new Set();
  const continuesStraight = (u, v) => {
    const dx = (v % w) - (u % w);
    const dy = Math.floor(v / w) - Math.floor(u / w);
    const ux = (u % w) - dx;
    const uy = Math.floor(u / w) - dy;
    if (ux < 0 || ux >= w || uy < 0 || uy >= h) return false;
    return solution.has(edge(u, uy * w + ux));
  };
  let bestShortcut;
  for (const a of shuffle(cells.slice())) {
    if (a % w === w - 1 || a >= w * (h - 1)) continue;
    const square = [a, a + 1, a + w + 1, a + w];
    const sides = square.map((cell, i) => edge(cell, square[(i + 1) % 4]));
    if (sides.filter(id => solution.has(id)).length !== 3) continue;
    const gap = sides.findIndex(id => !solution.has(id));
    const u = square[gap], v = square[(gap + 1) % 4];
    const penalty = (continuesStraight(u, v) ? 1 : 0) + (continuesStraight(v, u) ? 1 : 0);
    if (!bestShortcut || penalty < bestShortcut.penalty) {
      bestShortcut = { square, sides, gap, penalty };
      if (penalty === 0) break;
    }
  }
  if (bestShortcut) {
    const { square, sides, gap } = bestShortcut;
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
    longest: shape.longest,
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
