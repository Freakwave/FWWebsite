import { levels } from './levels.js';
import { dailyRecipe } from './calendar.js';
import { deduce, model, resolved, trackMove } from './deductions.js';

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
    return {
      cell, cells: step.cells, edge: step.edge, piece, rule,
      steps: [`${rule}: ${positionText(cell, grid.w)} wird weiter eingeschränkt.`],
      reason: `${rule}: Hier ist ${piece === '×' ? 'kein Gleis' : 'die markierte Gleisform'} erzwungen.`,
    };
  }
  for (let cell = 0; cell < tiles.length; cell++) {
    const piece = trackMove(board.masks[cell], tiles[cell]);
    if (piece) return {
      cell, cells: [cell], piece, rule: moves[0]?.name ?? 'Lokale Knotendeduktion',
      steps: [`${moves[0]?.name ?? 'Lokale Knotendeduktion'}: ${positionText(cell, grid.w)} ist festgelegt.`],
      reason: `${moves[0]?.name ?? 'Lokale Knotendeduktion'}: Dieses Feld ist festgelegt.`,
    };
  }
}

const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

function trackLayout(seed, level) {
  const { w, h } = levels[level];
  for (let attempt = 0; attempt < 100; attempt++) {
    let state = (seed ^ Math.imul(attempt + 1, 2654435761)) >>> 0;
    state = Math.imul(state ^ (state >>> 16), 2246822519) >>> 0;
    state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
    state ^= state >>> 16;
    const pick = items => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return items[Math.floor(state / 4294967296 * items.length)];
    };
    const turns = pick([0, 1, 2, 3]);
    // Start sideways for quarter turns so the final board stays in portrait format.
    let width = turns % 2 ? h : w;
    let height = turns % 2 ? w : h;
    const minStep = Math.floor(width * .4);
    const connectors = [pick(Array.from({ length: width }, (_, i) => i))];
    for (let y = 0; y < height; y++) {
      const previous = connectors[y];
      const options = Array.from({ length: width }, (_, x) => x)
        .filter(x => Math.abs(x - previous) >= minStep && Math.abs(x - previous) < width - 1);
      if (!options.length) break;
      connectors.push(pick(options));
    }
    if (connectors.length !== height + 1) continue;

    const route = [];
    for (let y = 0; y < height; y++) {
      const from = connectors[y], to = connectors[y + 1];
      const step = Math.sign(to - from);
      for (let x = y ? from + step : from; x !== to + step; x += step) route.push(y * width + x);
      if (y + 1 < height) route.push((y + 1) * width + to);
    }
    for (let t = 0; t < turns; t++) {
      route.forEach((cell, i) => { route[i] = (cell % width) * height + height - 1 - Math.floor(cell / width); });
      [width, height] = [height, width];
    }

    const occupiedCells = new Set(route);
    const lineCounts = [
      ...Array.from({ length: w }, (_, x) =>
        Array.from({ length: h }, (_, y) => occupiedCells.has(y * w + x))),
      ...Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) => occupiedCells.has(y * w + x))),
    ];
    if (route.length < w * h * .6 || lineCounts.some(line => {
      const count = line.filter(Boolean).length;
      return count === 0 || count === line.length;
    })) continue;
    return { route, turns, pick };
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
  const { route, turns, pick } = trackLayout(seed, level);
  const grid = trackGrid(level, route, turns % 4, (turns + 2) % 4);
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
  grid.rating = { rules: finalResult.rules, fraction: given.filter(Boolean).length / route.length };
  return grid;
}

export function trackPuzzle(date, level = 0) {
  const recipe = dailyRecipe('tracks', date, level);
  const candidate = trackCandidate(recipe.seed, level);
  const clues = candidate.given.flatMap((piece, cell) => piece ? [cell] : []);
  const grid = trackFromRecipe({ ...recipe, clues }, level);
  grid.rating = candidate.rating;
  return grid;
}

export function trackFromRecipe({ seed, clues, flip, direction }, level) {
  const { route, turns } = trackLayout(seed, level);
  const grid = trackGrid(level, route.map(flip), direction(turns % 4), direction((turns + 2) % 4));
  for (const cell of clues) grid.given[flip(cell)] = grid.solution[flip(cell)];
  return grid;
}
