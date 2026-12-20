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
  const pick = items => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return items[Math.floor(seed / 4294967296 * items.length)];
  };
  const turns = pick([0, 1, 2, 3]);
  // Start sideways for quarter turns so the final board stays in portrait format.
  let width = turns % 2 ? h : w;
  let height = turns % 2 ? w : h;
  const range = Array.from({ length: width }, (_, i) => i);
  const start = pick([0, 1, 2]);
  const end = height - 1 - pick([0, 1, 2]);
  const bend = pick(range.slice(1, -1));
  const route = range.slice(0, bend + 1).map(x => start * width + x);
  for (let y = start + 1; y <= end; y++) route.push(y * width + bend);
  for (let x = bend + 1; x < width; x++) route.push(end * width + x);

  // Replace individual links with U-shaped detours into two unused cells.
  while (route.length < w * h * [.56, .5, .4][level]) {
    const moves = [];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      for (const d of Math.abs(a - b) === 1 ? [0, 2] : [1, 3]) {
        const c = neighbors(a, width, height)[d], e = neighbors(b, width, height)[d];
        if (c >= 0 && e >= 0 && !route.includes(c) && !route.includes(e)) moves.push([i, c, e]);
      }
    }
    if (!moves.length) break;
    const [i, c, e] = pick(moves);
    route.splice(i, 0, c, e);
  }
  for (let t = 0; t < turns; t++) {
    route.forEach((cell, i) => { route[i] = (cell % width) * height + height - 1 - Math.floor(cell / width); });
    [width, height] = [height, width];
  }
  return { route, turns, pick };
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

function certifyTrack(grid, seed) {
  const { given, solution, w, h } = grid;
  for (let attempt = 0; attempt < w * h; attempt++) {
    const board = model(grid, given);
    const result = deduce(board);
    if (result.contradiction) {
      throw new Error(`Track recipe ${seed} contradicts the deductive solver: ${result.contradiction}`);
    }
    const solved = board.masks.every((mask, cell) => resolved(mask) !== undefined &&
      (resolved(mask) || '') === solution[cell]);
    if (solved) {
      grid.rating = { rules: result.rules,
        fraction: given.filter(Boolean).length / solution.filter(Boolean).length };
      return grid;
    }
    const unresolved = solution.flatMap((piece, cell) => !given[cell] &&
      (resolved(board.masks[cell]) === undefined || (resolved(board.masks[cell]) || '') !== piece)
      ? [cell] : []);
    if (!unresolved.length) break;
    const index = Math.imul(seed + attempt + 1, 2654435761) >>> 0;
    const cell = unresolved[index % unresolved.length];
    given[cell] = solution[cell] || '×';
  }
  throw new Error(`Track recipe ${seed} did not solve deductively within ${w * h} clue attempts`);
}

export function trackCandidate(seed, level) {
  const { route, turns, pick } = trackLayout(seed, level);
  const grid = trackGrid(level, route, (turns + 3) % 4, (turns + 1) % 4);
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
  return certifyTrack(trackFromRecipe(recipe, level), recipe.seed);
}

export function trackFromRecipe({ seed, clues, flip, direction }, level) {
  const { route, turns } = trackLayout(seed, level);
  const grid = trackGrid(level, route.map(flip), direction((turns + 3) % 4), direction((turns + 1) % 4));
  for (const cell of clues) grid.given[flip(cell)] = grid.solution[flip(cell)];
  return grid;
}
