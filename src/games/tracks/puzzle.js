import { levels } from '../../shared/levels.js';
import { dailyRecipe } from '../../shared/calendar.js';
import { deduce, model, resolved, trackMove } from '../../shared/deductions.js';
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
      reason: `${rule}: Hier ist ${piece === '×' ? 'kein Gleis' : 'die markierte Gleisform'} erzwungen.${explain ? ` ${explain}` : ''}`,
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
  'Zyklusvermeidung': 'Andernfalls entstünde zu früh ein geschlossener Kreis.',
  'Engpassregel': 'Sonst würde die Strecke in zwei getrennte Teile zerfallen.',
  'Grenzkreuzungs- und Paritätsregel': 'Eine geschlossene Strecke muss eine abgeschlossene Region gleich oft betreten und wieder verlassen.',
  'Schachbrett-Parität': 'Bei jedem Schritt wechselt die Schachbrettfarbe – sonst schließt sich die Strecke nicht.',
};

const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

function trackLayout(seed, level) {
  const { w, h } = levels[level];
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
    for (let trim = 0; trim < w * h / 2; trim++) {
      const { rows, columns } = lineCounts();
      const full = rows.filter(count => count === w).length +
        columns.filter(count => count === h).length;
      if (w * h - removed.size <= w * h * .55 && full === 0) break;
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
          options.push({ sides, gap, cells, gain: full - nextFull, spread: beforeSpread - afterSpread });
        }
      }
      if (!options.length) break;
      const bestGain = Math.max(...options.map(option => option.gain));
      const top = options.filter(option => option.gain === bestGain);
      const bestSpread = Math.max(...top.map(option => option.spread));
      const { sides, gap, cells } = pick(top.filter(option => option.spread === bestSpread));
      sides.forEach(id => edges.delete(id));
      edges.add(sides[gap]);
      cells.forEach(cell => removed.add(cell));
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
      let horizontal = 0;
      for (let i = 1; i < route.length; i++) {
        if (Math.abs(route[i] - route[i - 1]) === 1) horizontal++;
      }
      const balance = Math.abs(horizontal / (route.length - 1) - .5);
      if (!best || balance < best.balance) best = { route, entrance, exit, balance, pick };
    }
    if (best && best.balance <= .15) return best;
  }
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
  const { route, entrance, exit, pick } = trackLayout(seed, level);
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
  const min = Math.ceil(route.length * [.2, .1, .05][level]);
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
  const horizontal = route.slice(1).filter((cell, i) =>
    Math.abs(cell - route[i]) === 1).length / (route.length - 1);
  grid.rating = {
    rules: finalResult.rules, fraction: given.filter(Boolean).length / route.length, horizontal,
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
