import { levels } from './levels.js';
import { dailyRecipe } from './calendar.js';
import { deduce, explainMove, model, resolved, tiles as shapesByBit, trackMove } from './deductions.js';

export const pieces = {
  EW: 'Waagerecht', NS: 'Senkrecht', NE: 'Oben rechts', ES: 'Unten rechts',
  SW: 'Unten links', NW: 'Oben links', '?': 'Gleis vorgemerkt', '×': 'Leer', '': 'Radierer',
};
const directions = ['N', 'E', 'S', 'W'];
const names = ['oben', 'rechts', 'unten', 'links'];
const shapes = Object.keys(pieces).filter(piece => piece.length === 2);
const occupied = value => !!value && value !== '×';

function neighbors(i, w, h) {
  return [i >= w ? i - w : -1, i % w < w - 1 ? i + 1 : -1,
    i < w * (h - 1) ? i + w : -1, i % w ? i - 1 : -1];
}

export function countLine({ cells }, tiles) {
  return cells.filter(i => occupied(tiles[i])).length;
}

// The generator and player use exactly the same deductions, without looking up the answer.
function simpleHint({ w, h, lines }, tiles) {
  for (const line of lines) {
    const count = countLine(line, tiles);
    const free = line.cells.filter(i => !tiles[i]);
    if (!free.length) continue;
    if (count === line.target) {
      return { cell: free[0], piece: '×', reason: `${line.label} hat bereits ${count} von ${line.target} Gleisfeldern. Alle weiteren Felder bleiben leer.` };
    }
    if (count + free.length === line.target) {
      return { cell: free[0], piece: '?', reason: `In ${line.label} fehlen noch ${line.target - count} Gleisfelder. Genau so viele sind frei, also brauchen alle ein Gleis.` };
    }
  }

  for (let cell = 0; cell < tiles.length; cell++) {
    if (tiles[cell] && tiles[cell] !== '?') continue;
    const required = [];
    const blocked = [];
    neighbors(cell, w, h).forEach((other, d) => {
      const value = tiles[other];
      if (value === '' || value === '?') return;
      if (value?.includes(directions[(d + 2) % 4])) required.push(d);
      else blocked.push(d);
    });
    const options = shapes.filter(shape => required.every(d => shape.includes(directions[d])) &&
      blocked.every(d => !shape.includes(directions[d])));
    if (!options.length) {
      return { cell, piece: '×', reason: 'Zwischen Rand, leeren Feldern und Nachbargleisen bleiben weniger als zwei Anschlüsse. Hier passt kein Gleis.' };
    }
    const incoming = required.map(d => names[d]).join(' und ');
    if (required.length && !tiles[cell]) {
      return { cell, piece: '?', reason: `Von ${incoming} führt ein Gleis in dieses Feld. Es darf hier nicht enden.` };
    }
    if (tiles[cell] === '?' && options.length === 1) {
      const reason = required.length === 2
        ? `Von ${incoming} führen Gleise hierher. Verbinde die beiden Anschlüsse.`
        : `Nach ${blocked.map(d => names[d]).join(' und ')} ist kein Anschluss möglich. Für dieses Gleis bleiben genau zwei Richtungen.`;
      return { cell, piece: options[0], reason };
    }
  }
}

export function trackHint(grid, tiles) {
  const simple = simpleHint(grid, tiles);
  if (simple) return simple;
  const board = model(grid, tiles);
  const { reasons } = deduce(board, { stop: masks => masks.some((mask, i) => trackMove(mask, tiles[i])) });
  for (let cell = 0; cell < tiles.length; cell++) {
    const piece = trackMove(board.masks[cell], tiles[cell]);
    if (!piece) continue;
    const proof = explainMove(model(grid, tiles), cell, piece);
    return {
      cell, piece, steps: proof ? [] : reasons,
      reason: proof || 'Die anderen Möglichkeiten lassen sich nacheinander ausschließen.',
    };
  }
}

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

export function trackCandidate(seed, level) {
  const { route, turns, pick } = trackLayout(seed, level);
  const grid = trackGrid(level, route, (turns + 3) % 4, (turns + 1) % 4);
  const { given, solution } = grid;
  for (const i of [route[0], route.at(-1), pick(route.slice(2, -2))]) given[i] = solution[i];
  const tiles = given.slice();
  // Add a permanent clue only where the logical rules would otherwise stall.
  while (route.some(i => tiles[i] !== solution[i])) {
    const hint = simpleHint(grid, tiles);
    if (hint) tiles[hint.cell] = hint.piece;
    else {
      const i = pick(route.filter(cell => tiles[cell] !== solution[cell]));
      given[i] = tiles[i] = solution[i];
    }
  }
  const min = Math.ceil(route.length * [.2, .1, .05][level]);
  const answer = solution.map(piece => 1 << shapesByBit.indexOf(piece));
  const extra = route.slice(1, -1).filter(i => given[i]);
  let proofs = 0;
  while (extra.length && given.filter(Boolean).length > min) {
    const i = pick(extra);
    extra.splice(extra.indexOf(i), 1);
    given[i] = '';
    const board = model(grid, given);
    const result = deduce(board, { advanced: level > 0, solution: answer });
    if (board.masks.every(mask => resolved(mask) !== undefined)) proofs = result.proofs;
    else given[i] = solution[i];
  }
  grid.rating = { proofs, fraction: given.filter(Boolean).length / route.length };
  return grid;
}

export function trackPuzzle(date, level = 0) {
  return trackFromRecipe(dailyRecipe('tracks', date, level), level);
}

export function trackFromRecipe({ seed, clues, flip, direction }, level) {
  const { route, turns } = trackLayout(seed, level);
  const grid = trackGrid(level, route.map(flip), direction((turns + 3) % 4), direction((turns + 1) % 4));
  for (const cell of clues) grid.given[flip(cell)] = grid.solution[flip(cell)];
  return grid;
}
