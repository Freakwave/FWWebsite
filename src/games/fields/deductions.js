const COLOR_NAME = { 1: 'grün', 2: 'blau' };
const COLOR_ADJ = { 1: 'grüne', 2: 'blaue' };
const COLOR_CODE = { 1: 'G', 2: 'B' };

export const FIELD_RULES = {
  complete: 'Abgeschlossenes Feld',
  separation: 'Farbtrennung',
  expansion: 'Erzwungene Erweiterung',
  unreachable: 'Unerreichbare Farbe',
  bottleneck: 'Engpass-Analyse',
  remainder: 'Restgröße',
};

const opposite = color => (color === 1 ? 2 : 1);
const toColorNum = value => (value === 'G' || value === 1 ? 1 : value === 'B' || value === 2 ? 2 : 0);
const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

function buildNeighbors(w, h) {
  const n = w * h;
  return Array.from({ length: n }, (_, i) => {
    const list = [];
    const x = i % w;
    const y = Math.floor(i / w);
    if (y > 0) list.push(i - w);
    if (x < w - 1) list.push(i + 1);
    if (y < h - 1) list.push(i + w);
    if (x > 0) list.push(i - 1);
    return list;
  });
}

export function fieldsModel(grid, values = null) {
  const { w, h } = grid;
  const n = w * h;
  const colors = new Uint8Array(n);
  const clueAt = new Int16Array(n).fill(-1);
  const clues = grid.clues.map((clue, id) => {
    const color = toColorNum(clue.color);
    colors[clue.cell] = color;
    clueAt[clue.cell] = id;
    return { id, cell: clue.cell, color, size: clue.size ?? null };
  });

  if (values) {
    if (Array.isArray(values)) {
      for (let i = 0; i < n; i++) {
        if (clueAt[i] === -1) {
          const c = toColorNum(values[i]);
          if (c) colors[i] = c;
        }
      }
    } else {
      for (const [k, v] of Object.entries(values)) {
        const i = Number(k);
        if (i >= 0 && i < n && clueAt[i] === -1) {
          const c = toColorNum(v);
          if (c) colors[i] = c;
        }
      }
    }
  }

  return {
    w,
    h,
    n,
    colors,
    clues,
    clueAt,
    neighbors: grid.neighbors ?? buildNeighbors(w, h),
  };
}

function analyze(board, effectiveSizes) {
  const { n, colors, clues, clueAt, neighbors } = board;
  const compOf = new Int16Array(n).fill(-1);
  const components = [];
  const clueComp = new Int16Array(clues.length).fill(-1);
  const queue = new Int32Array(n);

  for (let i = 0; i < n; i++) {
    const col = colors[i];
    if (!col || compOf[i] !== -1) continue;
    const compId = components.length;
    const cells = [];
    const compClues = [];
    let head = 0, tail = 0;
    queue[tail++] = i;
    compOf[i] = compId;

    while (head < tail) {
      const cur = queue[head++];
      cells.push(cur);
      if (clueAt[cur] !== -1) {
        compClues.push(clueAt[cur]);
        clueComp[clueAt[cur]] = compId;
      }
      for (const nb of neighbors[cur]) {
        if (colors[nb] === col && compOf[nb] === -1) {
          compOf[nb] = compId;
          queue[tail++] = nb;
        }
      }
    }

    if (compClues.length > 1) {
      return { contradiction: `Zwei ${COLOR_ADJ[col]} Felder berühren sich.` };
    }
    if (compClues.length === 1) {
      const size = effectiveSizes[compClues[0]];
      if (size !== null && cells.length > size) {
        return { contradiction: `Ein ${COLOR_ADJ[col]}s ${size}er-Feld ist zu groß.` };
      }
    }
    components.push({ id: compId, color: col, cells, clues: compClues });
  }

  // For each color and cell, track which single clue's component of that color is adjacent (-1 none, -2 multiple).
  const adjClue = [null, new Int16Array(n).fill(-1), new Int16Array(n).fill(-1)];
  for (let i = 0; i < n; i++) {
    if (colors[i] !== 0) continue;
    for (const nb of neighbors[i]) {
      const col = colors[nb];
      if (!col) continue;
      const comp = components[compOf[nb]];
      if (!comp.clues.length) continue;
      const cid = comp.clues[0];
      const cur = adjClue[col][i];
      if (cur === -1) adjClue[col][i] = cid;
      else if (cur !== cid) adjClue[col][i] = -2;
    }
  }

  return { compOf, components, clueComp, adjClue };
}

function reachableForClue(board, info, clue, effectiveSize, blockedCell = -1) {
  const { n, colors, neighbors } = board;
  const { compOf, components, clueComp, adjClue } = info;
  const comp = components[clueComp[clue.id]];
  const col = clue.color;
  const opp = opposite(col);
  const rem = effectiveSize === null ? n : effectiveSize - comp.cells.length;
  const dist = new Int16Array(n).fill(-1);
  if (rem <= 0) return { dist, cells: [], rem };

  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  for (const cell of comp.cells) {
    dist[cell] = 0;
    queue[tail++] = cell;
  }

  const reached = [];
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur];
    if (d >= rem) continue;
    for (const nb of neighbors[cur]) {
      if (nb === blockedCell || dist[nb] !== -1) continue;
      const nbCol = colors[nb];
      if (nbCol === opp) continue;
      if (nbCol === col) {
        if (components[compOf[nb]].clues.length > 0) continue;
      } else {
        const adj = adjClue[col][nb];
        if (adj !== -1 && adj !== clue.id) continue;
      }
      dist[nb] = d + 1;
      reached.push(nb);
      queue[tail++] = nb;
    }
  }

  return { dist, cells: reached, rem };
}

function canPlaceColor(board, info, cell, col, effectiveSizes) {
  const { colors, neighbors } = board;
  const { compOf, components, adjClue } = info;
  if (adjClue[col][cell] === -2) return false;
  const cid = adjClue[col][cell];
  if (cid !== -1) {
    const size = effectiveSizes[cid];
    if (size !== null) {
      const seen = new Set();
      let total = 1;
      for (const nb of neighbors[cell]) {
        if (colors[nb] === col) {
          const id = compOf[nb];
          if (!seen.has(id)) {
            seen.add(id);
            total += components[id].cells.length;
          }
        }
      }
      if (total > size) return false;
    }
  }
  return true;
}

function stepRule(board, info, effectiveSizes, remainderClueId) {
  const { w, n, colors, clues, neighbors } = board;
  const { compOf, components, clueComp, adjClue } = info;

  const isRemainderMove = clueId => clueId !== undefined && clueId === remainderClueId;
  const ruleLabel = (baseKey, clueId) => (isRemainderMove(clueId) ? FIELD_RULES.remainder : FIELD_RULES[baseKey]);

  // 1. Completed field boundary
  for (const clue of clues) {
    const size = effectiveSizes[clue.id];
    if (size === null) continue;
    const comp = components[clueComp[clue.id]];
    if (comp.cells.length !== size) continue;
    const opp = opposite(clue.color);
    for (const cell of comp.cells) {
      for (const nb of neighbors[cell]) {
        if (colors[nb] === 0) {
          const name = ruleLabel('complete', clue.id);
          const extra = isRemainderMove(clue.id)
            ? `Das ?-Feld hat nach Restgröße genau ${size} Felder und ist vollständig.`
            : `Das ${COLOR_ADJ[clue.color]} ${size}er-Feld ist vollständig.`;
          return {
            name,
            cell: nb,
            color: opp,
            cells: [clue.cell, nb],
            reason: `${name}: ${extra} Daher muss ${positionText(nb, w)} ${COLOR_NAME[opp]} sein.`,
          };
        }
      }
    }
  }

  // 2. Same-color separation & size-overflow avoidance
  for (let cell = 0; cell < n; cell++) {
    if (colors[cell] !== 0) continue;
    for (const col of [1, 2]) {
      const opp = opposite(col);
      if (adjClue[col][cell] === -2) {
        const name = FIELD_RULES.separation;
        return {
          name,
          cell,
          color: opp,
          cells: [cell],
          reason: `${name}: ${positionText(cell, w)} darf zwei ${COLOR_ADJ[col]} Felder nicht verbinden und muss daher ${COLOR_NAME[opp]} sein.`,
        };
      }
      const cid = adjClue[col][cell];
      if (cid !== -1 && effectiveSizes[cid] !== null) {
        const size = effectiveSizes[cid];
        const seen = new Set();
        let total = 1;
        for (const nb of neighbors[cell]) {
          if (colors[nb] === col) {
            const id = compOf[nb];
            if (!seen.has(id)) {
              seen.add(id);
              total += components[id].cells.length;
            }
          }
        }
        if (total > size) {
          const name = ruleLabel('separation', cid);
          return {
            name,
            cell,
            color: opp,
            cells: [clues[cid].cell, cell],
            reason: `${name}: Als ${COLOR_NAME[col]} würde das ${size}er-Feld zu groß werden – ${positionText(cell, w)} muss ${COLOR_NAME[opp]} sein.`,
          };
        }
      }
    }
  }

  // 3. Forced single liberty / expansion (for incomplete numbered clues and clue-less components)
  for (const clue of clues) {
    const size = effectiveSizes[clue.id];
    if (size === null) continue;
    const comp = components[clueComp[clue.id]];
    if (comp.cells.length >= size) continue;
    const liberties = new Set();
    for (const cell of comp.cells) {
      for (const nb of neighbors[cell]) {
        if (colors[nb] === 0 && canPlaceColor(board, info, nb, clue.color, effectiveSizes)) {
          liberties.add(nb);
        }
      }
    }
    if (liberties.size === 0) {
      return { contradiction: `Das ${COLOR_ADJ[clue.color]} ${size}er-Feld hat keinen Ausweg mehr.` };
    }
    if (liberties.size === 1) {
      const [target] = liberties;
      const name = ruleLabel('expansion', clue.id);
      return {
        name,
        cell: target,
        color: clue.color,
        cells: [clue.cell, target],
        reason: `${name}: Das ${COLOR_ADJ[clue.color]} ${size}er-Feld braucht noch weitere Felder und hat nur noch ${positionText(target, w)} als Ausweg.`,
      };
    }
  }

  for (const comp of components) {
    if (comp.clues.length > 0) continue;
    const liberties = new Set();
    for (const cell of comp.cells) {
      for (const nb of neighbors[cell]) {
        if (colors[nb] === 0 && canPlaceColor(board, info, nb, comp.color, effectiveSizes)) {
          liberties.add(nb);
        }
      }
    }
    if (liberties.size === 0) {
      return { contradiction: `Eine ${COLOR_ADJ[comp.color]} Fläche kann kein Zahlenfeld mehr erreichen.` };
    }
    if (liberties.size === 1) {
      const [target] = liberties;
      const name = FIELD_RULES.expansion;
      return {
        name,
        cell: target,
        color: comp.color,
        cells: [comp.cells[0], target],
        reason: `${name}: Die ${COLOR_ADJ[comp.color]} Fläche muss ein Zahlenfeld erreichen und hat nur noch ${positionText(target, w)} als Ausweg.`,
      };
    }
  }

  // 4. Unreachable color (global reachability per color)
  const reachByClue = clues.map(clue => reachableForClue(board, info, clue, effectiveSizes[clue.id]));
  const canBe = [null, new Uint8Array(n), new Uint8Array(n)];
  for (let cid = 0; cid < clues.length; cid++) {
    const col = clues[cid].color;
    for (const cell of reachByClue[cid].cells) {
      canBe[col][cell] = 1;
    }
  }
  for (let cell = 0; cell < n; cell++) {
    if (colors[cell] !== 0) continue;
    const g = canBe[1][cell];
    const b = canBe[2][cell];
    if (!g && !b) {
      return { contradiction: `${positionText(cell, w)} ist von keinem Feld mehr erreichbar.` };
    }
    if (!g || !b) {
      const col = g ? 1 : 2;
      const missing = opposite(col);
      const name = FIELD_RULES.unreachable;
      return {
        name,
        cell,
        color: col,
        cells: [cell],
        reason: `${name}: Kein ${COLOR_ADJ[missing]}s Feld kann ${positionText(cell, w)} erreichen – das Feld muss ${COLOR_NAME[col]} sein.`,
      };
    }
  }

  // 5. Bottleneck / exact-fill analysis
  for (const clue of clues) {
    const size = effectiveSizes[clue.id];
    if (size === null) continue;
    const { cells: reached, rem } = reachByClue[clue.id];
    if (rem <= 0) continue;
    if (reached.length < rem) {
      return { contradiction: `Das ${COLOR_ADJ[clue.color]} ${size}er-Feld hat nicht genug erreichbare Felder.` };
    }
    if (reached.length === rem) {
      const target = reached.find(cell => colors[cell] === 0);
      if (target !== undefined) {
        const name = ruleLabel('bottleneck', clue.id);
        return {
          name,
          cell: target,
          color: clue.color,
          cells: [clue.cell, target],
          reason: `${name}: Das ${COLOR_ADJ[clue.color]} ${size}er-Feld hat genau ${rem} erreichbare Felder – ${positionText(target, w)} muss ${COLOR_NAME[clue.color]} sein.`,
        };
      }
    }
    for (const candidate of reached) {
      if (colors[candidate] !== 0) continue;
      const without = reachableForClue(board, info, clue, size, candidate);
      if (without.cells.length < rem) {
        const name = ruleLabel('bottleneck', clue.id);
        return {
          name,
          cell: candidate,
          color: clue.color,
          cells: [clue.cell, candidate],
          reason: `${name}: Ohne ${positionText(candidate, w)} könnte das ${COLOR_ADJ[clue.color]} ${size}er-Feld seine Größe nicht mehr erreichen.`,
        };
      }
    }
  }

  // 5b. Bottleneck for clue-less components needing to reach at least one compatible clue
  for (const comp of components) {
    if (comp.clues.length > 0) continue;
    const col = comp.color;
    const compatibleClues = [];
    const candidateCells = new Set();
    for (const clue of clues) {
      if (clue.color !== col) continue;
      const { dist, rem } = reachByClue[clue.id];
      const maxDist = effectiveSizes[clue.id] === null ? n : rem - comp.cells.length + 1;
      if (maxDist <= 0) continue;
      const reachesComp = comp.cells.some(cell => dist[cell] > 0 && dist[cell] <= maxDist);
      if (reachesComp) {
        compatibleClues.push({ clue, maxDist });
        for (const cell of reachByClue[clue.id].cells) {
          if (colors[cell] === 0 && dist[cell] < maxDist) candidateCells.add(cell);
        }
      }
    }
    if (!compatibleClues.length) {
      return { contradiction: `Eine ${COLOR_ADJ[col]} Fläche kann kein passendes Zahlenfeld erreichen.` };
    }
    for (const candidate of candidateCells) {
      let stillReachable = false;
      for (const { clue, maxDist } of compatibleClues) {
        const without = reachableForClue(board, info, clue, effectiveSizes[clue.id], candidate);
        if (comp.cells.some(cell => without.dist[cell] > 0 && without.dist[cell] <= maxDist)) {
          stillReachable = true;
          break;
        }
      }
      if (!stillReachable) {
        const name = FIELD_RULES.bottleneck;
        return {
          name,
          cell: candidate,
          color: col,
          cells: [comp.cells[0], candidate],
          reason: `${name}: Nur über ${positionText(candidate, w)} kann die ${COLOR_ADJ[col]} Fläche noch ein Zahlenfeld erreichen.`,
        };
      }
    }
  }

  return null;
}

/**
 * Pure deterministic solver for Farbfelder (Fields).
 * Performs deterministic propagation only — no guessing, no assumption trials.
 */
export function deduceFields(board, { maxSteps = board.n * 2 } = {}) {
  const rules = {};
  const moves = [];
  const baseSizes = board.clues.map(c => c.size);

  // Determine if there is a single mystery '?' clue whose exact size can be inferred by total cell count.
  const mysteryClues = board.clues.filter(c => c.size === null);
  let remainderSizes = null;
  let remainderClueId = -1;
  if (mysteryClues.length === 1) {
    const knownSum = board.clues.reduce((sum, c) => sum + (c.size ?? 0), 0);
    const inferred = board.n - knownSum;
    if (inferred >= 1) {
      remainderClueId = mysteryClues[0].id;
      remainderSizes = baseSizes.slice();
      remainderSizes[remainderClueId] = inferred;
    }
  }

  for (let step = 0; step < maxSteps; step++) {
    const info = analyze(board, baseSizes);
    if (info.contradiction) {
      return { contradiction: info.contradiction, stuck: false, rules, moves };
    }

    let complete = true;
    for (let i = 0; i < board.n; i++) {
      if (board.colors[i] === 0) {
        complete = false;
        break;
      }
    }
    if (complete) {
      // Final verification: every numbered clue matches its size and no clue-less components exist.
      for (const comp of info.components) {
        if (comp.clues.length !== 1) {
          return { contradiction: 'Ein Feld hat kein zugehöriges Zahlenfeld.', stuck: false, rules, moves };
        }
        const size = baseSizes[comp.clues[0]];
        if (size !== null && comp.cells.length !== size) {
          return { contradiction: `Ein Feld hat nicht die vorgegebene Größe ${size}.`, stuck: false, rules, moves };
        }
      }
      return { stuck: false, rules, moves };
    }

    let move = stepRule(board, info, baseSizes, -1);
    if (!move && remainderSizes) {
      const remInfo = analyze(board, remainderSizes);
      if (remInfo.contradiction) {
        return { contradiction: remInfo.contradiction, stuck: false, rules, moves };
      }
      move = stepRule(board, remInfo, remainderSizes, remainderClueId);
    }

    if (!move) {
      return { stuck: true, rules, moves };
    }
    if (move.contradiction) {
      return { contradiction: move.contradiction, stuck: false, rules, moves };
    }

    board.colors[move.cell] = move.color;
    rules[move.name] = (rules[move.name] ?? 0) + 1;
    moves.push({
      ...move,
      colorCode: COLOR_CODE[move.color],
    });
  }

  return { stuck: true, rules, moves };
}
