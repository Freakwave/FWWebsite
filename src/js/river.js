export const edge = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

export function suggestEdge({ cells, links, w, walls, islands }, { paths, marks }) {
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
}

export function dayKey(offset = 0, now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offset))
    .toISOString().slice(0, 10);
}

export function dimensions(day) {
  const level = new Date(day).getUTCDay() % 3;
  return { width: level === 2 ? 8 : 6, height: level ? 8 : 6, level };
}

// At each cell exactly two links must remain. Only remove a wall if
// this deduction alone still determines the entire loop.
function forced(links, walls) {
  const taken = new Set();
  const blocked = new Set(walls);
  let changed;
  do {
    changed = false;
    for (const group of links) {
      const open = group.filter(id => !blocked.has(id));
      const fixed = open.filter(id => taken.has(id));
      if (fixed.length === open.length) continue;
      if (open.length === 2 || fixed.length === 2) {
        for (const id of open) {
          if (!taken.has(id)) (open.length === 2 ? taken : blocked).add(id);
        }
        changed = true;
      }
    }
  } while (changed);
  return taken.size === links.length;
}

export function puzzle(day) {
  let seed = Date.parse(day) / 86400000;
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  const { width: w, height: h, level } = dimensions(day);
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
    if (islands.size >= 2 * (level + 1)) break;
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
  const walls = new Set(edges.map(e => e.id).filter(id => !solution.has(id)));
  const groupsAtCells = active.map(i => links[i]);
  for (const id of shuffle([...walls])) {
    walls.delete(id);
    if (!forced(groupsAtCells, walls)) walls.add(id);
  }
  return { w, h, cells, edges, islands, walls, solution, links };
}
