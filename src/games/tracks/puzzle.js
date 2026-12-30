import { levels } from '../../shared/levels.js';
import { dailyRecipe } from '../../shared/calendar.js';
import { deduceTracks as deduce, resolved, trackModel as model, trackMove } from './deductions.js';
import { edge, riverCycle } from '../river/puzzle.js';

export const pieces = {
  EW: 'Waagerecht', NS: 'Senkrecht', NE: 'Oben rechts', ES: 'Unten rechts',
  SW: 'Unten links', NW: 'Oben links', '?': 'Gleis vorgemerkt', '×': 'Leer', '': 'Radierer',
};
const directions = ['N', 'E', 'S', 'W'];
const shapes = Object.keys(pieces).filter(piece => piece.length === 2);
const occupied = value => !!value && value !== '×';

function neighbors(i, w, h) {
  return [i >= w ? i - w : -1, i % w < w - 1 ? i + 1 : -1,
    i < w * (h - 1) ? i + w : -1, i % w ? i - 1 : -1];
}

export function countLine({ cells }, tiles) {
  return cells.filter(i => occupied(tiles[i])).length;
}

export function trackHint(grid, tiles) {
  const board = model(grid, tiles);
  const { moves, contradiction } = deduce(board);
  if (contradiction) return;
  for (const step of moves) {
    const cell = step.cell ?? step.cells?.[0];
    if (cell === undefined) continue;
    const piece = trackMove(step.mask ?? board.masks[cell], tiles[cell]);
    if (!piece) continue;
    const rule = step.name;
    const explain = ruleExplanation[rule] ?? '';
    return {
      cell, cells: step.cells, edge: step.edge, piece, rule,
      steps: [`${rule}: ${positionText(cell, grid.w)} wird weiter eingeschränkt.`],
      reason: `${rule}: Hier ist ${piece === '×' ? 'kein Gleis' : piece === '?' ? 'ein Gleisfeld' : 'die markierte Gleisform'} erzwungen.${explain ? ` ${explain}` : ''}`,
    };
  }
  for (let cell = 0; cell < tiles.length; cell++) {
    const piece = trackMove(board.masks[cell], tiles[cell]);
    if (piece) {
      const rule = moves[0]?.name ?? 'Lokale Knotendeduktion';
      const explain = ruleExplanation[rule] ?? '';
      return {
        cell, cells: [cell], piece, rule,
        steps: [`${rule}: ${positionText(cell, grid.w)} ist festgelegt.`],
        reason: `${rule}: Dieses Feld ist festgelegt.${explain ? ` ${explain}` : ''}`,
      };
    }
  }
}

const ruleExplanation = {
  'Lokale Knotendeduktion': 'Die Nachbarfelder bzw. Randzahlen lassen nur noch diese Möglichkeit zu.',
  'Linien-Kapazität': 'Die verbleibende Restzahl in dieser Zeile oder Spalte reicht für diese Verbindung bzw. diesen Abschnitt nicht aus.',
  'Zyklusvermeidung': 'Andernfalls entstünde ein geschlossener Kreis oder Start und Ziel würden zu früh verbunden.',
  'Engpassregel': 'Sonst würde die Strecke in zwei getrennte Teile zerfallen oder abgeschnitten werden.',
  'Grenzkreuzungs- und Paritätsregel': 'Die Strecke muss jede abgeschlossene Region (inkl. Teilbretter) mit passender Parität betreten und verlassen.',
  'Schachbrett-Parität': 'Bei jedem Schritt wechselt die Schachbrettfarbe – sonst passen Start, Ziel und Streckenlänge nicht zusammen.',
};

const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

function routeShape(route) {
  const runs = [];
  let prevDir = null;
  let runLen = 0;
  let horizontal = 0;
  for (let i = 1; i < route.length; i++) {
    const dir = route[i] - route[i - 1];
    if (Math.abs(dir) === 1) horizontal++;
    if (dir === prevDir) runLen++;
    else {
      if (prevDir !== null) runs.push(runLen);
      prevDir = dir;
      runLen = 1;
    }
  }
  if (runLen > 0) runs.push(runLen);
  const turns = Math.max(0, runs.length - 1);
  const longest = runs.length ? Math.max(...runs) : 0;
  let meander = 0;
  let longRuns = 0;
  for (let i = 0; i < runs.length; i++) {
    if (runs[i] >= 4) longRuns++;
    if (i + 1 < runs.length && runs[i] === 1 && runs[i + 1] === 1) meander++;
  }
  const turnRatio = turns / Math.max(1, route.length - 2);
  const hFrac = horizontal / Math.max(1, route.length - 1);
  return {
    turns,
    turnRatio,
    longest,
    meander,
    longRuns,
    horizontal: hFrac,
    balance: Math.abs(hFrac - .5),
    // Reward organic meandering around ~58% turns; penalize both long highways and cramped sawtooths.
    score: -Math.abs(turnRatio - .58) * 40 - longRuns * 4 - longest * 1.5 + Math.min(meander, Math.floor(turns * .4)),
  };
}

function trackLayout(seed, level) {
  const { w, h } = levels[level];
  const maxRun = [4, 5, 6][level];
  const minTurnRatio = [.45, .47, .48][level];
  let fallback;
  for (let attempt = 0; attempt < 100; attempt++) {
    const cycleSeed = (seed ^ Math.imul(attempt + 1, 2654435761)) >>> 0;
    let state = cycleSeed;
    state = Math.imul(state ^ (state >>> 16), 2246822519) >>> 0;
    state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
    state ^= state >>> 16;
    const pick = items => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return items[Math.floor(state / 4294967296 * items.length)];
    };
    const { solution, islands } = riverCycle(cycleSeed, level);
    const edges = new Set(solution), removed = new Set(islands);
    const lineCounts = () => {
      const rows = Array(h).fill(0), columns = Array(w).fill(0);
      for (let cell = 0; cell < w * h; cell++) {
        if (removed.has(cell)) continue;
        rows[Math.floor(cell / w)]++;
        columns[cell % w]++;
      }
      return { rows, columns };
    };
    const lineSpread = (counts, length) => {
      const buckets = [0, 0, 0, 0, 0];
      for (const count of counts) buckets[Math.min(4, Math.floor(count / length * 5))]++;
      const target = counts.length / 5;
      return buckets.reduce((sum, count) => sum + (count - target) ** 2, 0);
    };
    const continuesStraight = (u, v) => {
      const dx = (v % w) - (u % w);
      const dy = Math.floor(v / w) - Math.floor(u / w);
      const ux = (u % w) - dx;
      const uy = Math.floor(u / w) - dy;
      if (ux < 0 || ux >= w || uy < 0 || uy >= h) return false;
      return edges.has(edge(u, uy * w + ux));
    };

    for (let trim = 0; trim < w * h / 2; trim++) {
      const { rows, columns } = lineCounts();
      const full = rows.filter(count => count === w).length +
        columns.filter(count => count === h).length;
      if (w * h - removed.size <= w * h * .56 && full === 0) break;
      const beforeSpread = lineSpread(rows, w) + lineSpread(columns, h);
      const options = [];
      for (let y = 0; y < h - 1; y++) {
        for (let x = 0; x < w - 1; x++) {
          const a = y * w + x;
          const square = [a, a + 1, a + w + 1, a + w];
          const sides = square.map((cell, i) => edge(cell, square[(i + 1) % 4]));
          if (sides.filter(id => edges.has(id)).length !== 3) continue;
          const gap = sides.findIndex(id => !edges.has(id));
          const cells = [square[(gap + 2) % 4], square[(gap + 3) % 4]];
          if (cells.some(cell => removed.has(cell))) continue;
          const nextRows = rows.slice(), nextColumns = columns.slice();
          for (const cell of cells) {
            nextRows[Math.floor(cell / w)]--;
            nextColumns[cell % w]--;
          }
          if (nextRows.some(count => count === 0) || nextColumns.some(count => count === 0)) continue;
          const nextFull = nextRows.filter(count => count === w).length +
            nextColumns.filter(count => count === h).length;
          const afterSpread = lineSpread(nextRows, w) + lineSpread(nextColumns, h);
          const u = square[gap], v = square[(gap + 1) % 4];
          const straightPenalty = (continuesStraight(u, v) ? 1 : 0) + (continuesStraight(v, u) ? 1 : 0);
          options.push({
            sides, gap, cells,
            gain: full - nextFull,
            straightPenalty,
            spread: beforeSpread - afterSpread,
          });
        }
      }
      if (!options.length) break;
      const bestGain = Math.max(...options.map(option => option.gain));
      let top = options.filter(option => option.gain === bestGain);
      const minPenalty = Math.min(...top.map(option => option.straightPenalty));
      top = top.filter(option => option.straightPenalty === minPenalty);
      const bestSpread = Math.max(...top.map(option => option.spread));
      const { sides, gap, cells } = pick(top.filter(option => option.spread === bestSpread));
      sides.forEach(id => edges.delete(id));
      edges.add(sides[gap]);
      cells.forEach(cell => removed.add(cell));
    }

    // Break only genuinely long straight runs (interior edges of 3+ edge straights) into empty pockets.
    const maxDetours = Math.max(1, Math.floor(w * h * .04));
    for (let d = 0; d < maxDetours; d++) {
      if (w * h - removed.size + 2 > w * h * .62) break;
      const { rows, columns } = lineCounts();
      const detours = [];
      for (const id of edges) {
        const [u, v] = id.split(':').map(Number);
        if (!continuesStraight(u, v) || !continuesStraight(v, u)) continue;
        const ux = u % w, uy = Math.floor(u / w);
        const vx = v % w, vy = Math.floor(v / w);
        const horiz = uy === vy;
        const shifts = horiz ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
        for (const [sx, sy] of shifts) {
          const cx = ux + sx, cy = uy + sy;
          const dx = vx + sx, dy = vy + sy;
          if (cx < 0 || cx >= w || cy < 0 || cy >= h || dx < 0 || dx >= w || dy < 0 || dy >= h) continue;
          const c = cy * w + cx, dc = dy * w + dx;
          if (!removed.has(c) || !removed.has(dc)) continue;
          const rC = rows[cy] + (cy === dy ? 2 : 1);
          const rD = rows[dy] + (cy === dy ? 2 : 1);
          const cC = columns[cx] + (cx === dx ? 2 : 1);
          const cD = columns[dx] + (cx === dx ? 2 : 1);
          if (rC >= w || rD >= w || cC >= h || cD >= h) continue;
          detours.push({ id, u, v, c, dc });
        }
      }
      if (!detours.length) break;
      const { id, u, v, c, dc } = pick(detours);
      edges.delete(id);
      edges.add(edge(u, c));
      edges.add(edge(c, dc));
      edges.add(edge(dc, v));
      removed.delete(c);
      removed.delete(dc);
    }

    const { rows, columns } = lineCounts();
    if (w * h - removed.size < w * h * .45 ||
        rows.some(count => count === 0 || count === w) ||
        columns.some(count => count === 0 || count === h)) continue;
    const adjacency = Array.from({ length: w * h }, () => []);
    for (const id of edges) {
      const [a, b] = id.split(':').map(Number);
      adjacency[a].push(b);
      adjacency[b].push(a);
    }
    const boundary = cell => cell % w === 0 || cell % w === w - 1 ||
      cell < w || cell >= w * (h - 1);
    const outside = (cell, next) => {
      const x = cell % w, y = Math.floor(cell / w);
      const inside = next === cell - w ? 0 : next === cell + 1 ? 1 :
        next === cell + w ? 2 : 3;
      return [y === 0 ? 0 : -1, x === w - 1 ? 1 : -1,
        y === h - 1 ? 2 : -1, x === 0 ? 3 : -1].find(direction =>
        direction >= 0 && direction !== inside);
    };
    let best;
    for (const id of edges) {
      const [start, end] = id.split(':').map(Number);
      if (!boundary(start) || !boundary(end)) continue;
      const route = [start];
      let previous = start, cell = adjacency[start].find(next => next !== end);
      while (cell !== undefined && cell !== start && route.length <= w * h) {
        route.push(cell);
        const next = adjacency[cell].find(candidate => candidate !== previous);
        previous = cell;
        cell = next;
      }
      if (route.at(-1) !== end) continue;
      const entrance = outside(start, route[1]);
      const exit = outside(end, route.at(-2));
      if (entrance === undefined || exit === undefined) continue;
      const shape = routeShape(route);
      if (shape.balance > .15) continue;
      const meetsShape = shape.longest <= maxRun && shape.turnRatio >= minTurnRatio;
      const better = !best ||
        (meetsShape && !best.meetsShape) ||
        (meetsShape === best.meetsShape && shape.score > best.shape.score) ||
        (meetsShape === best.meetsShape && shape.score === best.shape.score && shape.balance < best.shape.balance);
      if (better) best = { route, entrance, exit, shape, meetsShape, pick };
    }
    if (best?.meetsShape) return best;
    if (best && (!fallback || best.shape.score > fallback.shape.score)) fallback = best;
  }
  if (fallback) return fallback;
  throw new Error(`Could not generate a balanced track layout for seed ${seed}`);
}

function trackGrid(level, route, entrance, exit) {
  const { w, h } = levels[level];
  const solution = Array(w * h).fill('');
  route.forEach((cell, i) => {
    const adjacent = neighbors(cell, w, h);
    const from = i ? directions[adjacent.indexOf(route[i - 1])] : directions[entrance];
    const to = i + 1 < route.length ? directions[adjacent.indexOf(route[i + 1])] : directions[exit];
    solution[cell] = shapes.find(piece => piece.includes(from) && piece.includes(to));
  });
  const lines = Array.from({ length: w + h }, (_, i) => {
    const column = i < w;
    const cells = Array.from({ length: column ? h : w }, (_, j) => column ? j * w + i : (i - w) * w + j);
    const label = column ? `Spalte ${i + 1}` : `Zeile ${i - w + 1}`;
    return { cells, label, target: countLine({ cells }, solution) };
  });
  const given = Array(w * h).fill('');
  return { w, h, lines, given, solution };
}

export function trackCandidate(seed, level) {
  const { route, entrance, exit, shape, pick } = trackLayout(seed, level);
  const grid = trackGrid(level, route, entrance, exit);
  const { given, solution } = grid;
  for (const i of [route[0], route.at(-1), pick(route.slice(2, -2))]) given[i] = solution[i];
  const tiles = given.slice();
  let result;
  for (let attempt = 0; attempt < route.length; attempt++) {
    const board = model(grid, tiles);
    result = deduce(board);
    const solved = board.masks.every((mask, cell) => resolved(mask) !== undefined &&
      (resolved(mask) || '') === solution[cell]);
    if (solved) break;
    const unresolved = route.filter(i => !given[i] &&
      (resolved(board.masks[i]) === undefined || resolved(board.masks[i]) !== solution[i]));
    if (!unresolved.length) throw new Error(`Track candidate stalled at seed ${seed}`);
    const i = pick(unresolved);
    given[i] = tiles[i] = solution[i];
  }
  const min = Math.ceil(route.length * [.18, .08, .04][level]);
  while (given.filter(Boolean).length < min) {
    const available = route.slice(1, -1).filter(i => !given[i]);
    const i = pick(available);
    given[i] = tiles[i] = solution[i];
  }
  const extra = route.slice(1, -1).filter(i => given[i]);
  while (extra.length && given.filter(Boolean).length > min) {
    const i = pick(extra);
    extra.splice(extra.indexOf(i), 1);
    given[i] = '';
    const board = model(grid, given);
    const attempt = deduce(board);
    if (attempt.contradiction || !board.masks.every((mask, cell) => resolved(mask) !== undefined &&
        (resolved(mask) || '') === solution[cell])) given[i] = solution[i];
  }
  const verified = model(grid, given);
  const finalResult = deduce(verified);
  if (finalResult.contradiction || !verified.masks.every((mask, cell) => resolved(mask) !== undefined &&
      (resolved(mask) || '') === solution[cell])) {
    throw new Error(`Track candidate did not solve deductively at seed ${seed}`);
  }
  grid.rating = {
    rules: finalResult.rules,
    fraction: given.filter(Boolean).length / route.length,
    horizontal: shape.horizontal,
    shape: {
      longest: shape.longest,
      turnRatio: shape.turnRatio,
      meander: shape.meander,
      turns: shape.turns,
    },
  };
  return grid;
}

export function trackPuzzle(date, level = 0) {
  const recipe = dailyRecipe('tracks', date, level);
  if (!recipe) return null;
  const candidate = trackCandidate(recipe.seed, level);
  const clues = candidate.given.flatMap((piece, cell) => piece ? [cell] : []);
  const grid = trackFromRecipe({ ...recipe, clues }, level);
  grid.rating = candidate.rating;
  return grid;
}

export function trackFromRecipe({ seed, clues, flip, direction }, level) {
  const { route, entrance, exit } = trackLayout(seed, level);
  const grid = trackGrid(level, route.map(flip), direction(entrance), direction(exit));
  for (const cell of clues) grid.given[flip(cell)] = grid.solution[flip(cell)];
  return grid;
}
