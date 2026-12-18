export const pieces = {
  EW: 'Waagerecht', NS: 'Senkrecht', NE: 'Oben rechts', ES: 'Unten rechts',
  SW: 'Unten links', NW: 'Oben links', '?': 'Gleis vorgemerkt', '×': 'Leer', '': 'Radierer',
};
const directions = ['N', 'E', 'S', 'W'];
const names = ['oben', 'rechts', 'unten', 'links'];
const shapes = Object.keys(pieces).filter(piece => piece.length === 2);
const occupied = value => !!value && value !== '×';

export function trackSize(date) {
  return 6 + (new Date(date).getUTCDay() + 1) % 3;
}

function neighbors(i, n) {
  return [i >= n ? i - n : -1, i % n < n - 1 ? i + 1 : -1,
    i < n * (n - 1) ? i + n : -1, i % n ? i - 1 : -1];
}

export function countLine({ cells }, tiles) {
  return cells.filter(i => occupied(tiles[i])).length;
}

// The generator and player use exactly the same deductions, without looking up the answer.
export function trackHint({ n, lines }, tiles) {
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
    neighbors(cell, n).forEach((other, d) => {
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

export function trackPuzzle(date) {
  const n = trackSize(date);
  let seed = Date.parse(date) / 86400000;
  const pick = items => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return items[Math.floor(seed / 4294967296 * items.length)];
  };
  const range = Array.from({ length: n }, (_, i) => i);
  const start = pick([0, 1, 2]);
  const end = n - 1 - pick([0, 1, 2]);
  const bend = pick(range.slice(1, -1));
  const route = range.slice(0, bend + 1).map(x => start * n + x);
  for (let y = start + 1; y <= end; y++) route.push(y * n + bend);
  for (let x = bend + 1; x < n; x++) route.push(end * n + x);

  // Replace individual links with U-shaped detours into two unused cells.
  while (route.length < n * n * .56) {
    const moves = [];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      for (const d of Math.abs(a - b) === 1 ? [0, 2] : [1, 3]) {
        const c = neighbors(a, n)[d], e = neighbors(b, n)[d];
        if (c >= 0 && e >= 0 && !route.includes(c) && !route.includes(e)) moves.push([i, c, e]);
      }
    }
    if (!moves.length) break;
    const [i, c, e] = pick(moves);
    route.splice(i, 0, c, e);
  }
  const turns = pick([0, 1, 2, 3]);
  for (let t = 0; t < turns; t++) {
    route.forEach((cell, i) => { route[i] = (cell % n) * n + n - 1 - Math.floor(cell / n); });
  }
  const solution = Array(n * n).fill('');
  route.forEach((cell, i) => {
    const adjacent = neighbors(cell, n);
    const from = i ? directions[adjacent.indexOf(route[i - 1])] : directions[(turns + 3) % 4];
    const to = i + 1 < route.length ? directions[adjacent.indexOf(route[i + 1])] : directions[(turns + 1) % 4];
    solution[cell] = shapes.find(piece => piece.includes(from) && piece.includes(to));
  });
  const lines = Array.from({ length: 2 * n }, (_, i) => {
    const cells = range.map(j => i < n ? j * n + i : (i - n) * n + j);
    const label = `${i < n ? 'Spalte' : 'Zeile'} ${i % n + 1}`;
    return { cells, label, target: countLine({ cells }, solution) };
  });
  const given = Array(n * n).fill('');
  for (const i of [route[0], route.at(-1), pick(route.slice(2, -2))]) given[i] = solution[i];
  const grid = { n, lines, given, solution };
  const tiles = given.slice();
  // Add a permanent clue only where the logical rules would otherwise stall.
  while (route.some(i => tiles[i] !== solution[i])) {
    const hint = trackHint(grid, tiles);
    if (hint) tiles[hint.cell] = hint.piece;
    else {
      const i = pick(route.filter(cell => tiles[cell] !== solution[cell]));
      given[i] = tiles[i] = solution[i];
    }
  }
  return grid;
}
