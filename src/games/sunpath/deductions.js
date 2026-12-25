export const SUNPATH_OBJECTS = ['S', 'K', 'T'];
export const BIT_S = 1;
export const BIT_K = 2;
export const BIT_T = 4;
export const ALL_MASK = BIT_S | BIT_K | BIT_T;

export const OBJECT_NAMES = {
  S: 'Sonnenblume',
  K: 'Kristall',
  T: 'Baum',
};

export const OBJECT_ARTICLES = {
  S: 'eine',
  K: 'ein',
  T: 'ein',
};

export function objToBit(obj) {
  if (obj === 'S') return BIT_S;
  if (obj === 'K') return BIT_K;
  if (obj === 'T') return BIT_T;
  return 0;
}

export function bitToObj(bit) {
  if (bit === BIT_S) return 'S';
  if (bit === BIT_K) return 'K';
  if (bit === BIT_T) return 'T';
  return '';
}

export function isSingleBit(mask) {
  return mask === BIT_S || mask === BIT_K || mask === BIT_T;
}

const DIR_DELTA = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

const REFLECT_SLASH = {
  N: 'E',
  E: 'N',
  S: 'W',
  W: 'S',
};

const REFLECT_BACKSLASH = {
  N: 'W',
  W: 'N',
  S: 'E',
  E: 'S',
};

export function rayLabel(side, index) {
  if (side === 'N') return `Oben Spalte ${index + 1}`;
  if (side === 'S') return `Unten Spalte ${index + 1}`;
  if (side === 'W') return `Links Zeile ${index + 1}`;
  return `Rechts Zeile ${index + 1}`;
}

export function cellLabel(cell, w) {
  return `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;
}

export function traceRay(w, h, clouds, side, index) {
  let x, y, dir;
  if (side === 'N') {
    x = index;
    y = 0;
    dir = 'S';
  } else if (side === 'S') {
    x = index;
    y = h - 1;
    dir = 'N';
  } else if (side === 'W') {
    x = 0;
    y = index;
    dir = 'E';
  } else {
    x = w - 1;
    y = index;
    dir = 'W';
  }

  let rainbow = false;
  let hasCloud = false;
  const steps = [];
  const visitMap = new Map();

  const maxSteps = w * h * 4 + 4;
  for (let step = 0; step < maxSteps; step++) {
    if (x < 0 || x >= w || y < 0 || y >= h) break;
    const cell = y * w + x;
    const cloud = clouds[cell];
    const inDir = dir;
    const rainbowBefore = rainbow;
    let outDir = dir;
    let isFirstCloud = false;

    if (cloud === '/' || cloud === '\\') {
      outDir = cloud === '/' ? REFLECT_SLASH[dir] : REFLECT_BACKSLASH[dir];
      if (!rainbow) {
        isFirstCloud = true;
        rainbow = true;
      }
      hasCloud = true;
      steps.push({
        cell,
        x,
        y,
        inDir,
        outDir,
        kind: cloud,
        rainbowBefore,
        rainbowAfter: rainbow,
        isFirstCloud,
      });
    } else {
      steps.push({
        cell,
        x,
        y,
        inDir,
        outDir,
        kind: 'cell',
        rainbowBefore,
        rainbowAfter: rainbow,
        isFirstCloud: false,
      });
      let entry = visitMap.get(cell);
      if (!entry) {
        entry = { cell, sunVisits: 0, rainVisits: 0 };
        visitMap.set(cell, entry);
      }
      if (rainbow) entry.rainVisits++;
      else entry.sunVisits++;
    }

    dir = outDir;
    x += DIR_DELTA[dir].dx;
    y += DIR_DELTA[dir].dy;
  }

  let exitSide, exitIndex;
  if (y < 0) {
    exitSide = 'N';
    exitIndex = x;
  } else if (y >= h) {
    exitSide = 'S';
    exitIndex = x;
  } else if (x < 0) {
    exitSide = 'W';
    exitIndex = y;
  } else {
    exitSide = 'E';
    exitIndex = y;
  }

  const cellWeights = [...visitMap.values()]
    .sort((a, b) => a.cell - b.cell)
    .map(v => ({
      cell: v.cell,
      sunVisits: v.sunVisits,
      rainVisits: v.rainVisits,
      wS: v.sunVisits,
      wK: v.rainVisits,
      wT: v.sunVisits + v.rainVisits,
    }));

  const hasSelfCrossing = cellWeights.some(cw => cw.sunVisits + cw.rainVisits > 1);

  return {
    id: `${side}:${index}`,
    side,
    index,
    exitSide,
    exitIndex,
    reverseId: `${exitSide}:${exitIndex}`,
    steps,
    cellWeights,
    hasCloud,
    hasSelfCrossing,
  };
}

export function traceAllRays(w, h, clouds) {
  const rays = [];
  for (let x = 0; x < w; x++) rays.push(traceRay(w, h, clouds, 'N', x));
  for (let y = 0; y < h; y++) rays.push(traceRay(w, h, clouds, 'E', y));
  for (let x = 0; x < w; x++) rays.push(traceRay(w, h, clouds, 'S', x));
  for (let y = 0; y < h; y++) rays.push(traceRay(w, h, clouds, 'W', y));
  return rays;
}

export function objectWeightForCell(cw, obj) {
  if (obj === 'S') return cw.wS;
  if (obj === 'K') return cw.wK;
  if (obj === 'T') return cw.wT;
  return 0;
}

export function bitWeightForCell(cw, bit) {
  if (bit === BIT_S) return cw.wS;
  if (bit === BIT_K) return cw.wK;
  if (bit === BIT_T) return cw.wT;
  return 0;
}

export function evaluateRay(ray, entries) {
  let count = 0;
  let filled = 0;
  const total = ray.cellWeights.length;
  for (const cw of ray.cellWeights) {
    const val = entries?.[cw.cell] ?? '';
    if (val === 'S' || val === 'K' || val === 'T') {
      filled++;
      count += objectWeightForCell(cw, val);
    }
  }
  return { count, filled, total, complete: filled === total };
}

export function sunpathModel(grid, entries = null, notes = null) {
  const { w, h, clouds, targets, inventory, solution } = grid;
  const n = w * h;
  const rays = grid.rays ?? traceAllRays(w, h, clouds);
  const masks = new Uint8Array(n);
  const emptyCells = [];

  for (let i = 0; i < n; i++) {
    if (clouds[i] === '/' || clouds[i] === '\\') {
      masks[i] = 0;
      continue;
    }
    emptyCells.push(i);
    const val = entries?.[i] ?? '';
    const bit = objToBit(val);
    if (bit) {
      masks[i] = bit;
      continue;
    }
    let mask = ALL_MASK;
    const cellNotes = notes?.[i];
    if (Array.isArray(cellNotes) && cellNotes.length > 0) {
      let noteMask = 0;
      for (const obj of cellNotes) noteMask |= objToBit(obj);
      const solBit = solution?.[i] ? objToBit(solution[i]) : 0;
      const consistent = !solBit || (noteMask & solBit) !== 0;
      // Only narrow mask when the player narrowed to 2 candidates (not a single reminder note)
      if (noteMask && !isSingleBit(noteMask) && noteMask !== ALL_MASK && consistent) {
        mask = noteMask;
      }
    }
    masks[i] = mask;
  }

  // Build ray index map and reverse ray index for fast lookup
  const rayById = new Map();
  rays.forEach((ray, idx) => rayById.set(ray.id, idx));
  const reverseIdx = rays.map(ray => rayById.get(ray.reverseId) ?? -1);

  return {
    w,
    h,
    n,
    clouds,
    rays,
    reverseIdx,
    targets,
    inventory,
    masks,
    emptyCells,
  };
}

function firstBit(mask) {
  if (mask & BIT_S) return BIT_S;
  if (mask & BIT_K) return BIT_K;
  if (mask & BIT_T) return BIT_T;
  return 0;
}

function formatRemovedNames(mask) {
  const names = [];
  if (mask & BIT_S) names.push(OBJECT_NAMES.S);
  if (mask & BIT_K) names.push(OBJECT_NAMES.K);
  if (mask & BIT_T) names.push(OBJECT_NAMES.T);
  return names.join(' oder ');
}

function minMaxForMask(mask, wS, wK, wT) {
  let min = Infinity;
  let max = -Infinity;
  if (mask & BIT_S) {
    if (wS < min) min = wS;
    if (wS > max) max = wS;
  }
  if (mask & BIT_K) {
    if (wK < min) min = wK;
    if (wK > max) max = wK;
  }
  if (mask & BIT_T) {
    if (wT < min) min = wT;
    if (wT > max) max = wT;
  }
  return { min, max };
}

function describeElimination(cell, w, removedMask, remainingMask, context) {
  const pos = cellLabel(cell, w);
  if (isSingleBit(remainingMask)) {
    const obj = bitToObj(remainingMask);
    return `${context} Dadurch muss auf ${pos} ${OBJECT_ARTICLES[obj]} ${OBJECT_NAMES[obj]} stehen.`;
  }
  const removed = bitToObj(firstBit(removedMask));
  return `${context} Dadurch ist ${OBJECT_NAMES[removed]} auf ${pos} ausgeschlossen.`;
}

function applyRayBounds(board) {
  const { rays, targets, masks, w } = board;
  let bestElim = null;

  for (let r = 0; r < rays.length; r++) {
    const ray = rays[r];
    const target = targets[ray.id];
    let sumMin = 0;
    let sumMax = 0;
    const mins = new Int8Array(ray.cellWeights.length);
    const maxs = new Int8Array(ray.cellWeights.length);

    for (let k = 0; k < ray.cellWeights.length; k++) {
      const cw = ray.cellWeights[k];
      const m = masks[cw.cell];
      if (!m) return { contradiction: true };
      const mm = minMaxForMask(m, cw.wS, cw.wK, cw.wT);
      mins[k] = mm.min;
      maxs[k] = mm.max;
      sumMin += mm.min;
      sumMax += mm.max;
    }

    if (target < sumMin || target > sumMax) {
      return { contradiction: true };
    }

    for (let k = 0; k < ray.cellWeights.length; k++) {
      const cw = ray.cellWeights[k];
      const m = masks[cw.cell];
      if (isSingleBit(m)) continue;

      const restMin = sumMin - mins[k];
      const restMax = sumMax - maxs[k];

      let tooHighMask = 0;
      let tooLowMask = 0;
      for (const bit of [BIT_S, BIT_K, BIT_T]) {
        if (!(m & bit)) continue;
        const valW = bitWeightForCell(cw, bit);
        if (restMin + valW > target) tooHighMask |= bit;
        else if (restMax + valW < target) tooLowMask |= bit;
      }

      const removedMask = tooHighMask | tooLowMask;
      if (!removedMask) continue;

      const nextMask = m & ~removedMask;
      if (!nextMask) return { contradiction: true };

      const label = rayLabel(ray.side, ray.index);
      const context = tooHighMask && !tooLowMask
        ? `Strahl ${label} (Ziel ${target}) würde mit ${formatRemovedNames(tooHighMask)} über ${target} steigen.`
        : tooLowMask && !tooHighMask
          ? `Strahl ${label} (Ziel ${target}) käme mit ${formatRemovedNames(tooLowMask)} nicht mehr auf ${target}.`
          : `Strahl ${label} (Ziel ${target}) schließt ${formatRemovedNames(removedMask)} aus.`;

      const move = {
        cell: cw.cell,
        rule: 'rayBounds',
        removedBit: firstBit(removedMask),
        removedMask,
        nextMask,
        value: isSingleBit(nextMask) ? bitToObj(nextMask) : '',
        rayIds: [ray.id],
        cells: ray.cellWeights.map(x => x.cell),
        reason: describeElimination(cw.cell, w, removedMask, nextMask, context),
      };

      if (isSingleBit(nextMask)) {
        masks[cw.cell] = nextMask;
        return { move };
      }
      if (!bestElim) bestElim = move;
    }
  }

  if (bestElim) {
    masks[bestElim.cell] = bestElim.nextMask;
    return { move: bestElim };
  }
  return null;
}

function applyInventoryBounds(board) {
  const { emptyCells, masks, inventory, w } = board;
  let bestElim = null;

  for (const obj of SUNPATH_OBJECTS) {
    const bit = objToBit(obj);
    const target = inventory[obj];
    let definite = 0;
    let possible = 0;
    const undecidedWithBit = [];

    for (const cell of emptyCells) {
      const m = masks[cell];
      if (!m) return { contradiction: true };
      if (m === bit) {
        definite++;
        possible++;
      } else if (m & bit) {
        possible++;
        undecidedWithBit.push(cell);
      }
    }

    if (definite > target || possible < target) {
      return { contradiction: true };
    }

    if (definite === target && undecidedWithBit.length > 0) {
      const context = `Alle ${target} ${OBJECT_NAMES[obj]} im Gesamtinventar sind bereits vergeben.`;
      for (const cell of undecidedWithBit) {
        const nextMask = masks[cell] & ~bit;
        if (!nextMask) return { contradiction: true };
        const move = {
          cell,
          rule: 'inventoryBounds',
          removedBit: bit,
          removedMask: bit,
          nextMask,
          value: isSingleBit(nextMask) ? bitToObj(nextMask) : '',
          rayIds: [],
          cells: [cell],
          reason: describeElimination(cell, w, bit, nextMask, context),
        };
        if (isSingleBit(nextMask)) {
          masks[cell] = nextMask;
          return { move };
        }
        if (!bestElim) bestElim = move;
      }
    }

    if (possible === target && undecidedWithBit.length > 0) {
      const cell = undecidedWithBit[0];
      const removedMask = masks[cell] & ~bit;
      masks[cell] = bit;
      const context = `Im Gesamtinventar werden genau noch ${target - definite} ${OBJECT_NAMES[obj]} benötigt und nur noch ${undecidedWithBit.length} Felder kommen infrage.`;
      return {
        move: {
          cell,
          rule: 'inventoryBounds',
          removedBit: firstBit(removedMask),
          removedMask,
          nextMask: bit,
          value: obj,
          rayIds: [],
          cells: undecidedWithBit,
          reason: `${context} Daher muss auf ${cellLabel(cell, w)} ${OBJECT_ARTICLES[obj]} ${OBJECT_NAMES[obj]} stehen.`,
        },
      };
    }
  }

  if (bestElim) {
    masks[bestElim.cell] = bestElim.nextMask;
    return { move: bestElim };
  }
  return null;
}

function applyRayExactDomain(board) {
  const { rays, targets, masks, w } = board;
  for (let r = 0; r < rays.length; r++) {
    const ray = rays[r];
    if (!ray.hasSelfCrossing) continue;
    const target = targets[ray.id];

    let fixedSum = 0;
    const undecided = [];
    for (const cw of ray.cellWeights) {
      const m = masks[cw.cell];
      if (!m) return { contradiction: true };
      if (isSingleBit(m)) {
        fixedSum += bitWeightForCell(cw, m);
      } else {
        undecided.push(cw);
      }
    }

    const remTarget = target - fixedSum;
    if (remTarget < 0) return { contradiction: true };
    if (undecided.length === 0) {
      if (remTarget !== 0) return { contradiction: true };
      continue;
    }

    const k = undecided.length;
    const maxS = remTarget;
    // prefix[i] = Set/Uint8Array of reachable sums using undecided[0..i-1]
    const prefix = Array.from({ length: k + 1 }, () => new Uint8Array(maxS + 1));
    prefix[0][0] = 1;
    for (let i = 0; i < k; i++) {
      const cw = undecided[i];
      const m = masks[cw.cell];
      const prev = prefix[i];
      const curr = prefix[i + 1];
      for (const bit of [BIT_S, BIT_K, BIT_T]) {
        if (!(m & bit)) continue;
        const wt = bitWeightForCell(cw, bit);
        for (let s = 0; s + wt <= maxS; s++) {
          if (prev[s]) curr[s + wt] = 1;
        }
      }
    }

    if (!prefix[k][remTarget]) return { contradiction: true };

    // suffix[i] = reachable sums using undecided[i..k-1]
    const suffix = Array.from({ length: k + 1 }, () => new Uint8Array(maxS + 1));
    suffix[k][0] = 1;
    for (let i = k - 1; i >= 0; i--) {
      const cw = undecided[i];
      const m = masks[cw.cell];
      const next = suffix[i + 1];
      const curr = suffix[i];
      for (const bit of [BIT_S, BIT_K, BIT_T]) {
        if (!(m & bit)) continue;
        const wt = bitWeightForCell(cw, bit);
        for (let s = 0; s + wt <= maxS; s++) {
          if (next[s]) curr[s + wt] = 1;
        }
      }
    }

    let bestElim = null;
    for (let i = 0; i < k; i++) {
      const cw = undecided[i];
      const m = masks[cw.cell];
      const pre = prefix[i];
      const suf = suffix[i + 1];
      let removedMask = 0;
      for (const bit of [BIT_S, BIT_K, BIT_T]) {
        if (!(m & bit)) continue;
        const wt = bitWeightForCell(cw, bit);
        let reachable = false;
        const need = remTarget - wt;
        if (need >= 0) {
          for (let s = 0; s <= need; s++) {
            if (pre[s] && suf[need - s]) {
              reachable = true;
              break;
            }
          }
        }
        if (!reachable) removedMask |= bit;
      }
      if (!removedMask) continue;
      const nextMask = m & ~removedMask;
      if (!nextMask) return { contradiction: true };
      const label = rayLabel(ray.side, ray.index);
      const context = `Strahl ${label} (Ziel ${target}) läuft mehrfach über dasselbe Feld. Mit ${formatRemovedNames(removedMask)} auf ${cellLabel(cw.cell, w)} lässt sich die Zielzahl ${target} nicht genau treffen.`;
      const move = {
        cell: cw.cell,
        rule: 'rayExactDomain',
        removedBit: firstBit(removedMask),
        removedMask,
        nextMask,
        value: isSingleBit(nextMask) ? bitToObj(nextMask) : '',
        rayIds: [ray.id],
        cells: ray.cellWeights.map(x => x.cell),
        reason: describeElimination(cw.cell, w, removedMask, nextMask, context),
      };
      if (isSingleBit(nextMask)) {
        masks[cw.cell] = nextMask;
        return { move };
      }
      if (!bestElim) bestElim = move;
    }
    if (bestElim) {
      masks[bestElim.cell] = bestElim.nextMask;
      return { move: bestElim };
    }
  }
  return null;
}

function checkLinearDifference(board, entries, diffTarget, rule, rayIds, contextBuilder) {
  const { masks, w } = board;
  let sumMin = 0;
  let sumMax = 0;
  const mins = new Int8Array(entries.length);
  const maxs = new Int8Array(entries.length);

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const m = masks[e.cell];
    if (!m) return { contradiction: true };
    const mm = minMaxForMask(m, e.dS, e.dK, e.dT);
    mins[i] = mm.min;
    maxs[i] = mm.max;
    sumMin += mm.min;
    sumMax += mm.max;
  }

  if (diffTarget < sumMin || diffTarget > sumMax) {
    return { contradiction: true };
  }

  let bestElim = null;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const m = masks[e.cell];
    if (isSingleBit(m)) continue;
    const restMin = sumMin - mins[i];
    const restMax = sumMax - maxs[i];

    const weights = [
      [BIT_S, e.dS],
      [BIT_K, e.dK],
      [BIT_T, e.dT],
    ];
    let removedMask = 0;
    for (const [bit, wt] of weights) {
      if (!(m & bit)) continue;
      if (restMin + wt > diffTarget || restMax + wt < diffTarget) {
        removedMask |= bit;
      }
    }
    if (!removedMask) continue;
    const nextMask = m & ~removedMask;
    if (!nextMask) return { contradiction: true };
    const context = contextBuilder(e.cell, firstBit(removedMask));
    const move = {
      cell: e.cell,
      rule,
      removedBit: firstBit(removedMask),
      removedMask,
      nextMask,
      value: isSingleBit(nextMask) ? bitToObj(nextMask) : '',
      rayIds,
      cells: entries.map(x => x.cell),
      reason: describeElimination(e.cell, w, removedMask, nextMask, context),
    };
    if (isSingleBit(nextMask)) {
      masks[e.cell] = nextMask;
      return { move };
    }
    if (!bestElim) bestElim = move;
  }
  if (bestElim) {
    masks[bestElim.cell] = bestElim.nextMask;
    return { move: bestElim };
  }
  return null;
}

function applyRayPairDifference(board) {
  const { rays, reverseIdx, targets, masks } = board;

  // Build lookup of cell -> weights for each ray
  const rayMaps = rays.map(ray => {
    const map = new Map();
    for (const cw of ray.cellWeights) map.set(cw.cell, cw);
    return map;
  });

  // Pass 1: Reverse ray pairs (highest intuition — shared rainbow core cancels out!)
  for (let r1 = 0; r1 < rays.length; r1++) {
    const r2 = reverseIdx[r1];
    if (r2 <= r1) continue;
    const ray1 = rays[r1];
    const ray2 = rays[r2];
    const map1 = rayMaps[r1];
    const map2 = rayMaps[r2];
    const allCells = new Set([...map1.keys(), ...map2.keys()]);
    const entries = [];
    for (const cell of allCells) {
      const a = map1.get(cell);
      const b = map2.get(cell);
      const dS = (a?.wS ?? 0) - (b?.wS ?? 0);
      const dK = (a?.wK ?? 0) - (b?.wK ?? 0);
      const dT = (a?.wT ?? 0) - (b?.wT ?? 0);
      if (dS === 0 && dK === 0 && dT === 0) continue;
      entries.push({ cell, dS, dK, dT });
    }
    if (!entries.length) continue;
    const diffTarget = targets[ray1.id] - targets[ray2.id];
    const l1 = rayLabel(ray1.side, ray1.index);
    const l2 = rayLabel(ray2.side, ray2.index);
    const t1 = targets[ray1.id];
    const t2 = targets[ray2.id];
    const res = checkLinearDifference(
      board,
      entries,
      diffTarget,
      'reverseRayPair',
      [ray1.id, ray2.id],
      targetCell => {
        if (entries.length === 1 && entries[0].cell === targetCell) {
          const e = entries[0];
          const pos = cellLabel(targetCell, board.w);
          const sunVsRain = (e.dS === 1 && e.dK === -1 && e.dT === 0) || (e.dS === -1 && e.dK === 1 && e.dT === 0);
          if (sunVsRain && diffTarget === 0) {
            return `Strahl ${l1} (${t1}) und ${l2} (${t2}) laufen denselben Weg rückwärts – ihre gemeinsamen Regenbogen-Felder zählen für beide gleich viel. Der einzige Unterschied ist ${pos} (einmal Sonnenlicht, einmal Regenbogenlicht). Da beide Strahlen ${t1} ergeben, muss es dort für beide Lichtarten gleich zählen (nur ein Baum zählt bei beiden +1).`;
          }
          if (sunVsRain) {
            const higher = diffTarget > 0 ? l1 : l2;
            const lower = diffTarget > 0 ? l2 : l1;
            const lightHigher = (diffTarget > 0 ? e.dS > 0 : e.dS < 0) ? 'Sonnenlicht' : 'Regenbogenlicht';
            const lightLower = lightHigher === 'Sonnenlicht' ? 'Regenbogenlicht' : 'Sonnenlicht';
            return `Strahl ${l1} (${t1}) und ${l2} (${t2}) laufen denselben Weg rückwärts – ihre gemeinsamen Regenbogen-Felder zählen für beide gleich viel. Der einzige Unterschied ist ${pos}. Da Strahl ${higher} um ${Math.abs(diffTarget)} größer ist als ${lower}, muss ${pos} im ${lightHigher} zählen und im ${lightLower} nicht.`;
          }
        }
        const diffLabel = diffTarget === 0 ? '0' : diffTarget > 0 ? `+${diffTarget}` : `${diffTarget}`;
        return `Strahl ${l1} (${t1}) und ${l2} (${t2}) laufen denselben Weg rückwärts – alle gemeinsamen Regenbogen-Felder zählen für beide gleich viel und fallen beim Vergleich weg. Übrig bleibt ein Unterschied von ${diffLabel} auf den abweichenden Feldern (Sonne zählt Sonnenblume/Baum, Regenbogen zählt Kristall/Baum).`;
      },
    );
    if (res) return res;
  }

  // Pass 2: Any two intersecting rays sharing at least one undecided cell
  for (let r1 = 0; r1 < rays.length; r1++) {
    const ray1 = rays[r1];
    const map1 = rayMaps[r1];
    for (let r2 = r1 + 1; r2 < rays.length; r2++) {
      if (reverseIdx[r1] === r2) continue;
      const ray2 = rays[r2];
      const map2 = rayMaps[r2];

      let sharedUndecided = false;
      for (const cell of map1.keys()) {
        if (map2.has(cell) && !isSingleBit(masks[cell])) {
          sharedUndecided = true;
          break;
        }
      }
      if (!sharedUndecided) continue;

      const allCells = new Set([...map1.keys(), ...map2.keys()]);
      const entries = [];
      for (const cell of allCells) {
        const a = map1.get(cell);
        const b = map2.get(cell);
        const dS = (a?.wS ?? 0) - (b?.wS ?? 0);
        const dK = (a?.wK ?? 0) - (b?.wK ?? 0);
        const dT = (a?.wT ?? 0) - (b?.wT ?? 0);
        if (dS === 0 && dK === 0 && dT === 0) continue;
        entries.push({ cell, dS, dK, dT });
      }
      if (!entries.length) continue;
      const diffTarget = targets[ray1.id] - targets[ray2.id];
      const l1 = rayLabel(ray1.side, ray1.index);
      const l2 = rayLabel(ray2.side, ray2.index);
      const t1 = targets[ray1.id];
      const t2 = targets[ray2.id];
      const diffLabel = diffTarget === 0 ? '0' : diffTarget > 0 ? `+${diffTarget}` : `${diffTarget}`;
      const res = checkLinearDifference(
        board,
        entries,
        diffTarget,
        'rayPairDifference',
        [ray1.id, ray2.id],
        () => `Strahl ${l1} (${t1}) und Strahl ${l2} (${t2}) teilen sich Felder. Zieht man beide voneinander ab (Unterschied: ${diffLabel}), zählen gemeinsame Felder mit gleichem Licht nicht mehr mit.`,
      );
      if (res) return res;
    }
  }
  return null;
}

function applyRayInventoryCoupling(board) {
  const { rays, targets, inventory, emptyCells } = board;

  for (let r = 0; r < rays.length; r++) {
    const ray = rays[r];
    const map = new Map();
    for (const cw of ray.cellWeights) map.set(cw.cell, cw);
    const tRay = targets[ray.id];

    for (const obj of SUNPATH_OBJECTS) {
      const invTarget = inventory[obj];
      const iS = obj === 'S' ? 1 : 0;
      const iK = obj === 'K' ? 1 : 0;
      const iT = obj === 'T' ? 1 : 0;

      // Equation: ray - inv[obj] = tRay - invTarget
      const entriesSub = [];
      for (const cell of emptyCells) {
        const cw = map.get(cell);
        const dS = (cw?.wS ?? 0) - iS;
        const dK = (cw?.wK ?? 0) - iK;
        const dT = (cw?.wT ?? 0) - iT;
        if (dS === 0 && dK === 0 && dT === 0) continue;
        entriesSub.push({ cell, dS, dK, dT });
      }
      if (entriesSub.length) {
        const res = checkLinearDifference(
          board,
          entriesSub,
          tRay - invTarget,
          'rayInventoryCoupling',
          [ray.id],
          () => `Vergleicht man Strahl ${rayLabel(ray.side, ray.index)} (${tRay}) mit der Gesamtzahl an ${OBJECT_NAMES[obj]} (${invTarget}) im Inventar (Unterschied: ${tRay - invTarget}), geht dieser Fall nicht auf.`,
        );
        if (res) return res;
      }

      // Equation: ray + inv[obj] = tRay + invTarget
      const entriesAdd = [];
      for (const cell of emptyCells) {
        const cw = map.get(cell);
        const dS = (cw?.wS ?? 0) + iS;
        const dK = (cw?.wK ?? 0) + iK;
        const dT = (cw?.wT ?? 0) + iT;
        if (dS === 0 && dK === 0 && dT === 0) continue;
        entriesAdd.push({ cell, dS, dK, dT });
      }
      if (entriesAdd.length) {
        const res = checkLinearDifference(
          board,
          entriesAdd,
          tRay + invTarget,
          'rayInventoryCoupling',
          [ray.id],
          () => `Zählt man Strahl ${rayLabel(ray.side, ray.index)} (${tRay}) und die Gesamtzahl an ${OBJECT_NAMES[obj]} (${invTarget}) im Inventar zusammen (Summe: ${tRay + invTarget}), geht dieser Fall nicht auf.`,
        );
        if (res) return res;
      }
    }
  }
  return null;
}

const SIMPLE_RULES = [
  applyRayBounds,
  applyInventoryBounds,
];

const ADVANCED_RULES = [
  applyRayExactDomain,
  applyRayPairDifference,
  applyRayInventoryCoupling,
];

const RULES = [
  ...SIMPLE_RULES,
  ...ADVANCED_RULES,
];

export function nextSunpathHintMove(board) {
  let unresolved = 0;
  for (const cell of board.emptyCells) {
    const m = board.masks[cell];
    if (!m) return { contradiction: true, move: null };
    if (!isSingleBit(m)) unresolved++;
  }
  if (unresolved === 0) return { contradiction: false, move: null };

  // Prefer any direct 1-step placement from simple rules over a partial elimination.
  let bestSimpleElim = null;
  for (const step of SIMPLE_RULES) {
    const snap = board.masks.slice();
    const res = step(board);
    board.masks.set(snap);
    if (!res) continue;
    if (res.contradiction) return { contradiction: true, move: null };
    if (res.move?.value) return { contradiction: false, move: res.move };
    if (res.move && !bestSimpleElim) bestSimpleElim = res.move;
  }
  if (bestSimpleElim) {
    return { contradiction: false, move: bestSimpleElim };
  }

  // Otherwise return the first single-step deduction from advanced rules.
  for (const step of ADVANCED_RULES) {
    const snap = board.masks.slice();
    const res = step(board);
    board.masks.set(snap);
    if (!res) continue;
    if (res.contradiction) return { contradiction: true, move: null };
    if (res.move) return { contradiction: false, move: res.move };
  }

  return { contradiction: false, move: null };
}

export function deduceSunpath(board, { stopOnFirstPlacement = false } = {}) {
  const rules = {};
  const moves = [];

  while (true) {
    let resolvedCount = 0;
    for (const cell of board.emptyCells) {
      const m = board.masks[cell];
      if (!m) return { contradiction: true, stuck: false, rules, moves };
      if (isSingleBit(m)) resolvedCount++;
    }
    if (resolvedCount === board.emptyCells.length) {
      // Final verification that all rays and inventories are satisfied
      const entries = {};
      for (const cell of board.emptyCells) entries[cell] = bitToObj(board.masks[cell]);
      for (const ray of board.rays) {
        if (evaluateRay(ray, entries).count !== board.targets[ray.id]) {
          return { contradiction: true, stuck: false, rules, moves };
        }
      }
      const counts = { S: 0, K: 0, T: 0 };
      for (const cell of board.emptyCells) counts[entries[cell]]++;
      for (const obj of SUNPATH_OBJECTS) {
        if (counts[obj] !== board.inventory[obj]) {
          return { contradiction: true, stuck: false, rules, moves };
        }
      }
      return { contradiction: false, stuck: false, rules, moves };
    }

    let progressed = false;
    for (const step of RULES) {
      const res = step(board);
      if (!res) continue;
      if (res.contradiction) {
        return { contradiction: true, stuck: false, rules, moves };
      }
      if (res.move) {
        rules[res.move.rule] = (rules[res.move.rule] ?? 0) + 1;
        moves.push(res.move);
        if (stopOnFirstPlacement && res.move.value) {
          return { contradiction: false, stuck: false, rules, moves };
        }
        progressed = true;
        break;
      }
    }

    if (!progressed) {
      return { contradiction: false, stuck: true, rules, moves };
    }
  }
}
