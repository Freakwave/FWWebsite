const positionText = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

/**
 * Builds the mutable deduction board for an Aquarium puzzle.
 * Cell states: 0 = unknown, 1 = water ('W'), -1 = empty/air ('X').
 */
export function aquariumModel(grid, entries = {}) {
  const { w, h, tanks, tankCells, rowTargets, colTargets } = grid;
  const n = w * h;
  const cells = new Int8Array(n);

  for (const [key, val] of Object.entries(entries)) {
    const idx = Number(key);
    if (idx < 0 || idx >= n) continue;
    if (val === 'W' || val === 1) cells[idx] = 1;
    else if (val === 'X' || val === -1) cells[idx] = -1;
  }

  // Precompute per-tank row slices and column slices.
  const tankCount = tankCells.length;
  const tankRowSlices = Array.from({ length: tankCount }, () => new Map()); // tankId -> Map<y, number[]>
  const tankRows = Array.from({ length: tankCount }, () => []); // tankId -> sorted row indices (asc)
  const tankColCells = Array.from({ length: tankCount }, () => new Map()); // tankId -> Map<x, number[]> (sorted by y asc)

  for (let t = 0; t < tankCount; t++) {
    const rowMap = tankRowSlices[t];
    const colMap = tankColCells[t];
    for (const c of tankCells[t]) {
      const x = c % w;
      const y = Math.floor(c / w);
      if (!rowMap.has(y)) rowMap.set(y, []);
      rowMap.get(y).push(c);
      if (!colMap.has(x)) colMap.set(x, []);
      colMap.get(x).push(c);
    }
    tankRows[t] = [...rowMap.keys()].sort((a, b) => a - b);
    for (const list of colMap.values()) {
      list.sort((a, b) => a - b);
    }
  }

  // Precompute which tanks appear in each row and column.
  const rowTanks = Array.from({ length: h }, () => []);
  const colTanks = Array.from({ length: w }, () => []);
  for (let t = 0; t < tankCount; t++) {
    for (const y of tankRows[t]) rowTanks[y].push(t);
    for (const x of tankColCells[t].keys()) colTanks[x].push(t);
  }

  return {
    w,
    h,
    n,
    tanks,
    tankCells,
    tankCount,
    tankRowSlices,
    tankRows,
    tankColCells,
    rowTanks,
    colTanks,
    rowTargets,
    colTargets,
    cells,
  };
}

function rowStats(board, y) {
  const { w, cells } = board;
  let filled = 0;
  const unknown = [];
  const base = y * w;
  for (let x = 0; x < w; x++) {
    const c = base + x;
    if (cells[c] === 1) filled++;
    else if (cells[c] === 0) unknown.push(c);
  }
  return { filled, unknown };
}

function colStats(board, x) {
  const { w, h, cells } = board;
  let filled = 0;
  const unknown = [];
  for (let y = 0; y < h; y++) {
    const c = y * w + x;
    if (cells[c] === 1) filled++;
    else if (cells[c] === 0) unknown.push(c);
  }
  return { filled, unknown };
}

/**
 * Checks whether the current board state already violates any Aquarium rule.
 */
function findContradiction(board) {
  const { w, h, tankCount, tankRowSlices, tankRows, rowTargets, colTargets, cells } = board;

  // 1. Gravity & same-level consistency inside every tank.
  for (let t = 0; t < tankCount; t++) {
    let seenWaterRow = -1;
    for (const y of tankRows[t]) {
      const slice = tankRowSlices[t].get(y);
      let hasW = false;
      let hasX = false;
      for (const c of slice) {
        if (cells[c] === 1) hasW = true;
        else if (cells[c] === -1) hasX = true;
      }
      if (hasW && hasX) {
        return `Widerspruch im Becken in Zeile ${y + 1}: Wasser und Luft auf derselben Höhe.`;
      }
      if (seenWaterRow !== -1 && hasX) {
        return `Widerspruch im Becken: Luft in Zeile ${y + 1} unter Wasser aus Zeile ${seenWaterRow + 1}.`;
      }
      if (hasW && seenWaterRow === -1) seenWaterRow = y;
    }
  }

  // 2. Row counts.
  for (let y = 0; y < h; y++) {
    const { filled, unknown } = rowStats(board, y);
    if (filled > rowTargets[y]) return `Zeile ${y + 1} hat mehr Wasserfelder als erlaubt (${rowTargets[y]}).`;
    if (filled + unknown.length < rowTargets[y]) return `Zeile ${y + 1} kann ${rowTargets[y]} Wasserfelder nicht mehr erreichen.`;
  }

  // 3. Column counts.
  for (let x = 0; x < w; x++) {
    const { filled, unknown } = colStats(board, x);
    if (filled > colTargets[x]) return `Spalte ${x + 1} hat mehr Wasserfelder als erlaubt (${colTargets[x]}).`;
    if (filled + unknown.length < colTargets[x]) return `Spalte ${x + 1} kann ${colTargets[x]} Wasserfelder nicht mehr erreichen.`;
  }

  return null;
}

/**
 * Rule 1: Gravity inside each tank.
 * - Water at row y forces all unknown cells in the same tank at row >= y to be Water.
 * - Empty at row y forces all unknown cells in the same tank at row <= y to be Empty.
 */
function ruleGravity(board) {
  const { w, tankCount, tankRowSlices, tankRows, cells } = board;

  for (let t = 0; t < tankCount; t++) {
    const rows = tankRows[t];
    let highestWaterRow = Infinity;
    let highestWaterCell = -1;
    let lowestEmptyRow = -1;
    let lowestEmptyCell = -1;

    for (const y of rows) {
      for (const c of tankRowSlices[t].get(y)) {
        if (cells[c] === 1 && y < highestWaterRow) {
          highestWaterRow = y;
          highestWaterCell = c;
        }
        if (cells[c] === -1 && y > lowestEmptyRow) {
          lowestEmptyRow = y;
          lowestEmptyCell = c;
        }
      }
    }

    if (highestWaterRow < Infinity) {
      for (const y of rows) {
        if (y < highestWaterRow) continue;
        for (const c of tankRowSlices[t].get(y)) {
          if (cells[c] === 0) {
            const sameHeight = y === highestWaterRow;
            return {
              cell: c,
              cells: [highestWaterCell, c],
              value: 1,
              rule: 'gravity',
              reason: sameHeight
                ? `Schwerkraft im Becken: Da ${positionText(highestWaterCell, w)} mit Wasser gefüllt ist, muss auch ${positionText(c, w)} auf derselben Höhe gefüllt sein.`
                : `Schwerkraft im Becken: Da ${positionText(highestWaterCell, w)} mit Wasser gefüllt ist, muss auch ${positionText(c, w)} darunter gefüllt sein.`,
            };
          }
        }
      }
    }

    if (lowestEmptyRow >= 0) {
      for (let i = rows.length - 1; i >= 0; i--) {
        const y = rows[i];
        if (y > lowestEmptyRow) continue;
        for (const c of tankRowSlices[t].get(y)) {
          if (cells[c] === 0) {
            const sameHeight = y === lowestEmptyRow;
            return {
              cell: c,
              cells: [lowestEmptyCell, c],
              value: -1,
              rule: 'gravity',
              reason: sameHeight
                ? `Schwerkraft im Becken: Da ${positionText(lowestEmptyCell, w)} leer ist, bleibt auch ${positionText(c, w)} auf derselben Höhe leer.`
                : `Schwerkraft im Becken: Da ${positionText(lowestEmptyCell, w)} darunter leer ist, kann ${positionText(c, w)} kein Wasser enthalten.`,
            };
          }
        }
      }
    }
  }
  return null;
}

/**
 * Rule 2: Row or column target already met (remaining -> empty) or exactly fillable (remaining -> water).
 */
function ruleLineComplete(board) {
  const { w, h, rowTargets, colTargets } = board;

  for (let y = 0; y < h; y++) {
    const { filled, unknown } = rowStats(board, y);
    if (!unknown.length) continue;
    const target = rowTargets[y];
    if (filled === target) {
      return {
        cell: unknown[0],
        cells: unknown,
        value: -1,
        rule: 'lineComplete',
        reason: `Zeile ${y + 1} hat bereits alle ${target} Wasserfelder – ${positionText(unknown[0], w)} muss leer bleiben.`,
      };
    }
    if (filled + unknown.length === target) {
      return {
        cell: unknown[0],
        cells: unknown,
        value: 1,
        rule: 'lineComplete',
        reason: `Zeile ${y + 1} braucht noch ${target - filled} Wasserfeld${target - filled === 1 ? '' : 'er'} bei genau ${unknown.length} freien – ${positionText(unknown[0], w)} muss gefüllt sein.`,
      };
    }
  }

  for (let x = 0; x < w; x++) {
    const { filled, unknown } = colStats(board, x);
    if (!unknown.length) continue;
    const target = colTargets[x];
    if (filled === target) {
      return {
        cell: unknown[0],
        cells: unknown,
        value: -1,
        rule: 'lineComplete',
        reason: `Spalte ${x + 1} hat bereits alle ${target} Wasserfelder – ${positionText(unknown[0], w)} muss leer bleiben.`,
      };
    }
    if (filled + unknown.length === target) {
      return {
        cell: unknown[0],
        cells: unknown,
        value: 1,
        rule: 'lineComplete',
        reason: `Spalte ${x + 1} braucht noch ${target - filled} Wasserfeld${target - filled === 1 ? '' : 'er'} bei genau ${unknown.length} freien – ${positionText(unknown[0], w)} muss gefüllt sein.`,
      };
    }
  }

  return null;
}

/**
 * Rule 3: Single tank-slice bound in a row.
 * All cells of the same tank in row y are linked (all water or all empty).
 * - If slice size > remaining water needed -> slice must be empty.
 * - If slice size > remaining empty needed -> slice must be water.
 */
function ruleRowTankSlice(board) {
  const { w, h, rowTanks, tankRowSlices, rowTargets, cells } = board;

  for (let y = 0; y < h; y++) {
    const { filled, unknown } = rowStats(board, y);
    if (!unknown.length) continue;
    const remWater = rowTargets[y] - filled;
    const remEmpty = unknown.length - remWater;

    for (const t of rowTanks[y]) {
      const slice = tankRowSlices[t].get(y).filter(c => cells[c] === 0);
      if (slice.length < 2) continue;
      if (slice.length > remWater) {
        return {
          cell: slice[0],
          cells: slice,
          value: -1,
          rule: 'rowTankSlice',
          reason: `In Zeile ${y + 1} gehören ${slice.length} offene Felder zum selben Becken, aber die Zeile braucht nur noch ${remWater} Wasserfeld${remWater === 1 ? '' : 'er'} – diese Schicht muss leer bleiben.`,
        };
      }
      if (slice.length > remEmpty) {
        return {
          cell: slice[0],
          cells: slice,
          value: 1,
          rule: 'rowTankSlice',
          reason: `In Zeile ${y + 1} gehören ${slice.length} offene Felder zum selben Becken. Blieben sie leer, könnten die fehlenden ${remWater} Wasserfelder nicht mehr erreicht werden – diese Schicht muss gefüllt sein.`,
        };
      }
    }
  }

  return null;
}

/**
 * Rule 4: Single-tank gravity bound inside a column.
 * - Filling cell (x, y) forces all unknown cells of its tank in column x at rows >= y to be water.
 *   If that count exceeds remWater for column x, (x, y) must be empty.
 * - Leaving (x, y) empty forces all unknown cells of its tank in column x at rows <= y to be empty.
 *   If that count exceeds remEmpty for column x, (x, y) must be water.
 */
function ruleColumnTankGravity(board) {
  const { w, colTanks, tankColCells, colTargets, cells } = board;

  for (let x = 0; x < w; x++) {
    const { filled, unknown } = colStats(board, x);
    if (!unknown.length) continue;
    const remWater = colTargets[x] - filled;
    const remEmpty = unknown.length - remWater;

    for (const t of colTanks[x]) {
      const unkInTankCol = tankColCells[t].get(x).filter(c => cells[c] === 0);
      if (unkInTankCol.length < 2) continue;
      // Sorted by y ascending (top to bottom).
      for (let i = 0; i < unkInTankCol.length; i++) {
        const c = unkInTankCol[i];
        const downCount = unkInTankCol.length - i;
        if (downCount > remWater) {
          return {
            cell: c,
            cells: unkInTankCol.slice(i),
            value: -1,
            rule: 'columnTankGravity',
            reason: `Spalte ${x + 1} braucht nur noch ${remWater} Wasserfeld${remWater === 1 ? '' : 'er'}. Wäre ${positionText(c, w)} gefüllt, müssten per Schwerkraft ${downCount} Felder dieses Beckens in Spalte ${x + 1} gefüllt sein – daher bleibt ${positionText(c, w)} leer.`,
          };
        }
        const upCount = i + 1;
        if (upCount > remEmpty) {
          return {
            cell: c,
            cells: unkInTankCol.slice(0, i + 1),
            value: 1,
            rule: 'columnTankGravity',
            reason: `Spalte ${x + 1} darf nur noch ${remEmpty} leere${remEmpty === 1 ? 's Feld' : ' Felder'} haben. Bliebe ${positionText(c, w)} leer, müssten per Schwerkraft ${upCount} Felder dieses Beckens in Spalte ${x + 1} leer bleiben – daher ist ${positionText(c, w)} gefüllt.`,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Rule 5: Subset-sum combination of tank slices in a row.
 * Finds any tank slice that is included in ALL (or NONE) of the valid slice subsets summing to remWater.
 */
function ruleRowSubsetSum(board) {
  const { w, h, rowTanks, tankRowSlices, rowTargets, cells } = board;

  for (let y = 0; y < h; y++) {
    const { filled, unknown } = rowStats(board, y);
    if (!unknown.length) continue;
    const rem = rowTargets[y] - filled;

    const slices = [];
    for (const t of rowTanks[y]) {
      const slice = tankRowSlices[t].get(y).filter(c => cells[c] === 0);
      if (slice.length) slices.push(slice);
    }
    if (slices.length < 2) continue;

    // Prefix & suffix reachability bitmasks (sum <= w <= 16, fits in 32-bit int).
    const m = slices.length;
    const prefix = new Int32Array(m + 1);
    const suffix = new Int32Array(m + 1);
    prefix[0] = 1;
    for (let i = 0; i < m; i++) {
      prefix[i + 1] = prefix[i] | (prefix[i] << slices[i].length);
    }
    if ((prefix[m] & (1 << rem)) === 0) {
      return { contradiction: `Zeile ${y + 1} hat keine gültige Becken-Kombination für ${rowTargets[y]} Wasserfelder.` };
    }
    suffix[m] = 1;
    for (let i = m - 1; i >= 0; i--) {
      suffix[i] = suffix[i + 1] | (suffix[i + 1] << slices[i].length);
    }

    for (let i = 0; i < m; i++) {
      const sz = slices[i].length;
      let canSkip = false;
      let canTake = false;
      const pre = prefix[i];
      const suf = suffix[i + 1];
      for (let s = 0; s <= rem; s++) {
        if ((pre & (1 << s)) === 0) continue;
        if ((suf & (1 << (rem - s))) !== 0) canSkip = true;
        if (s + sz <= rem && (suf & (1 << (rem - s - sz))) !== 0) canTake = true;
        if (canSkip && canTake) break;
      }
      if (!canSkip && canTake) {
        const slice = slices[i];
        return {
          cell: slice[0],
          cells: slice,
          value: 1,
          rule: 'rowSubsetSum',
          reason: `In Zeile ${y + 1} fehlen noch ${rem} Wasserfeld${rem === 1 ? '' : 'er'}. Um sie genau aus den offenen Becken-Abschnitten zusammenzusetzen, muss der Abschnitt bei ${positionText(slice[0], w)} gefüllt sein.`,
        };
      }
      if (canSkip && !canTake) {
        const slice = slices[i];
        return {
          cell: slice[0],
          cells: slice,
          value: -1,
          rule: 'rowSubsetSum',
          reason: `In Zeile ${y + 1} fehlen noch ${rem} Wasserfeld${rem === 1 ? '' : 'er'}. Mit dem Abschnitt bei ${positionText(slice[0], w)} lässt sich diese Zahl nicht genau erreichen – er bleibt leer.`,
        };
      }
    }
  }

  return null;
}

/**
 * Helper: returns the sorted list of feasible water levels L for tank t
 * compatible with the current known cells in tank t.
 * A level L means rows y >= L are water and rows y < L are empty.
 * L = h means completely empty.
 */
function feasibleTankLevels(board, t) {
  const { h, tankRows, tankRowSlices, cells } = board;
  const rows = tankRows[t];
  let highestWater = Infinity;
  let lowestEmpty = -1;
  for (const y of rows) {
    for (const c of tankRowSlices[t].get(y)) {
      if (cells[c] === 1 && y < highestWater) highestWater = y;
      if (cells[c] === -1 && y > lowestEmpty) lowestEmpty = y;
    }
  }
  // Valid level L must satisfy: lowestEmpty < L <= highestWater
  // Distinct levels correspond to each row y in rows (plus h for all-empty).
  const levels = [];
  for (const y of rows) {
    if (y > lowestEmpty && y <= highestWater) levels.push(y);
  }
  if (highestWater === Infinity) levels.push(h);
  return levels;
}

/**
 * Rule 6: Column combination across tanks intersecting a column.
 * Each tank intersecting column x can contribute a discrete set of unknown-water counts
 * corresponding to its gravity-valid levels. DP over these tanks deduces forced cells.
 */
function ruleColumnTankCombination(board) {
  const { w, colTanks, tankColCells, colTargets, cells } = board;

  for (let x = 0; x < w; x++) {
    const { filled, unknown } = colStats(board, x);
    if (!unknown.length) continue;
    const rem = colTargets[x] - filled;

    // Collect tanks with at least one unknown cell in column x.
    const items = [];
    for (const t of colTanks[x]) {
      const unkCells = tankColCells[t].get(x).filter(c => cells[c] === 0);
      if (!unkCells.length) continue;
      // Possible counts of water among unkCells (sorted top-to-bottom): 0..unkCells.length
      // Wait: check if two unkCells are in the same row? No, in one column each cell has a distinct row!
      // Every count k in 0..unkCells.length is valid by gravity alone; however, if a tank's
      // feasible levels restrict which rows can be water, filter accordingly.
      const levels = feasibleTankLevels(board, t);
      const countSet = new Set();
      for (const L of levels) {
        let cnt = 0;
        for (const c of unkCells) {
          if (Math.floor(c / w) >= L) cnt++;
        }
        countSet.add(cnt);
      }
      const counts = [...countSet].sort((a, b) => a - b);
      items.push({ t, unkCells, counts });
    }
    if (items.length < 2) continue;

    const m = items.length;
    const prefix = new Int32Array(m + 1);
    const suffix = new Int32Array(m + 1);
    prefix[0] = 1;
    for (let i = 0; i < m; i++) {
      let mask = 0;
      for (const k of items[i].counts) mask |= prefix[i] << k;
      prefix[i + 1] = mask;
    }
    if ((prefix[m] & (1 << rem)) === 0) {
      return { contradiction: `Spalte ${x + 1} hat keine gültige Becken-Kombination für ${colTargets[x]} Wasserfelder.` };
    }
    suffix[m] = 1;
    for (let i = m - 1; i >= 0; i--) {
      let mask = 0;
      for (const k of items[i].counts) mask |= suffix[i + 1] << k;
      suffix[i] = mask;
    }

    for (let i = 0; i < m; i++) {
      const { unkCells, counts } = items[i];
      const pre = prefix[i];
      const suf = suffix[i + 1];
      let minValid = Infinity;
      let maxValid = -1;
      for (const k of counts) {
        if (k > rem) continue;
        // Check if there exists s with pre[s] and suf[rem - s - k].
        let ok = false;
        for (let s = 0; s <= rem - k; s++) {
          if ((pre & (1 << s)) && (suf & (1 << (rem - s - k)))) {
            ok = true;
            break;
          }
        }
        if (ok) {
          if (k < minValid) minValid = k;
          if (k > maxValid) maxValid = k;
        }
      }
      // If minValid > 0, the bottom `minValid` unknown cells of this tank in column x MUST be water.
      if (minValid > 0) {
        const c = unkCells[unkCells.length - 1];
        return {
          cell: c,
          cells: unkCells.slice(unkCells.length - minValid),
          value: 1,
          rule: 'columnTankCombination',
          reason: `In Spalte ${x + 1} fehlen noch ${rem} Wasserfeld${rem === 1 ? '' : 'er'}. Damit die Zahl mit allen Becken aufgeht, muss dieses Becken in Spalte ${x + 1} mindestens ${minValid} Feld${minValid === 1 ? '' : 'er'} füllen – daher ist ${positionText(c, w)} gefüllt.`,
        };
      }
      // If maxValid < unkCells.length, the top `unkCells.length - maxValid` unknown cells MUST be empty.
      if (maxValid < unkCells.length) {
        const c = unkCells[0];
        return {
          cell: c,
          cells: unkCells.slice(0, unkCells.length - maxValid),
          value: -1,
          rule: 'columnTankCombination',
          reason: `In Spalte ${x + 1} fehlen noch ${rem} Wasserfeld${rem === 1 ? '' : 'er'}. Damit die Zahl mit allen Becken aufgeht, darf dieses Becken hier höchstens ${maxValid} weitere${maxValid === 1 ? 's Feld' : ' Felder'} füllen – daher bleibt ${positionText(c, w)} leer.`,
        };
      }
    }
  }

  return null;
}

/**
 * Rule 7: Single-tank level bounds against all row and column remaining capacities.
 * For each tank t, checks which water levels L do not immediately exceed any row's or column's
 * remaining water or empty capacity. If all locally valid levels agree on an unknown cell, fix it.
 */
function ruleTankLevelBounds(board) {
  const { w, h, tankCount, tankCells, rowTargets, colTargets, cells } = board;

  const rowRemW = new Int16Array(h);
  const rowRemX = new Int16Array(h);
  for (let y = 0; y < h; y++) {
    const { filled, unknown } = rowStats(board, y);
    rowRemW[y] = rowTargets[y] - filled;
    rowRemX[y] = unknown.length - rowRemW[y];
  }

  const colRemW = new Int16Array(w);
  const colRemX = new Int16Array(w);
  for (let x = 0; x < w; x++) {
    const { filled, unknown } = colStats(board, x);
    colRemW[x] = colTargets[x] - filled;
    colRemX[x] = unknown.length - colRemW[x];
  }

  for (let t = 0; t < tankCount; t++) {
    const unk = tankCells[t].filter(c => cells[c] === 0);
    if (!unk.length) continue;

    const levels = feasibleTankLevels(board, t);
    const validLevels = [];
    for (const L of levels) {
      const addRowW = new Map();
      const addRowX = new Map();
      const addColW = new Map();
      const addColX = new Map();
      let ok = true;

      for (const c of unk) {
        const x = c % w;
        const y = Math.floor(c / w);
        if (y >= L) {
          const rw = (addRowW.get(y) ?? 0) + 1;
          if (rw > rowRemW[y]) { ok = false; break; }
          addRowW.set(y, rw);
          const cw = (addColW.get(x) ?? 0) + 1;
          if (cw > colRemW[x]) { ok = false; break; }
          addColW.set(x, cw);
        } else {
          const rx = (addRowX.get(y) ?? 0) + 1;
          if (rx > rowRemX[y]) { ok = false; break; }
          addRowX.set(y, rx);
          const cx = (addColX.get(x) ?? 0) + 1;
          if (cx > colRemX[x]) { ok = false; break; }
          addColX.set(x, cx);
        }
      }
      if (ok) validLevels.push(L);
    }

    if (!validLevels.length) {
      return { contradiction: `Für Becken ${t + 1} passt kein Wasserstand mehr zu den Randzahlen.` };
    }

    for (const c of unk) {
      const y = Math.floor(c / w);
      const allWater = validLevels.every(L => y >= L);
      const allEmpty = validLevels.every(L => y < L);
      if (allWater) {
        return {
          cell: c,
          cells: unk,
          value: 1,
          rule: 'tankLevelBounds',
          reason: `Egal wie hoch das Wasser in diesem Becken steht (passend zu den Zeilen- und Spaltenzahlen): ${positionText(c, w)} ist immer gefüllt.`,
        };
      }
      if (allEmpty) {
        return {
          cell: c,
          cells: unk,
          value: -1,
          rule: 'tankLevelBounds',
          reason: `Kein zu den Zeilen- und Spaltenzahlen passender Wasserstand in diesem Becken erreicht ${positionText(c, w)} – das Feld bleibt leer.`,
        };
      }
    }
  }

  return null;
}

const RULES = [
  ruleGravity,
  ruleLineComplete,
  ruleRowTankSlice,
  ruleColumnTankGravity,
  ruleRowSubsetSum,
  ruleColumnTankCombination,
  ruleTankLevelBounds,
];

/**
 * Pure deterministic Aquarium solver.
 * Applies the lowest-complexity available rule, restarts from rule 1 after every single move,
 * and never guesses or uses backtracking/contradiction trials.
 */
export function deduceAquarium(board, { stopAfterFirst = false } = {}) {
  const moves = [];
  const rules = {};

  const initialContradiction = findContradiction(board);
  if (initialContradiction) {
    return { moves, rules, stuck: false, contradiction: initialContradiction };
  }

  while (true) {
    let resolvedCount = 0;
    for (let i = 0; i < board.n; i++) {
      if (board.cells[i] !== 0) resolvedCount++;
    }
    if (resolvedCount === board.n) {
      return { moves, rules, stuck: false, contradiction: undefined };
    }

    let move = null;
    for (const ruleFn of RULES) {
      move = ruleFn(board);
      if (move) break;
    }

    if (!move) {
      return { moves, rules, stuck: true, contradiction: undefined };
    }
    if (move.contradiction) {
      return { moves, rules, stuck: false, contradiction: move.contradiction };
    }

    board.cells[move.cell] = move.value;
    moves.push(move);
    rules[move.rule] = (rules[move.rule] ?? 0) + 1;

    const contradiction = findContradiction(board);
    if (contradiction) {
      return { moves, rules, stuck: false, contradiction };
    }
    if (stopAfterFirst) {
      return { moves, rules, stuck: false, contradiction: undefined };
    }
  }
}
