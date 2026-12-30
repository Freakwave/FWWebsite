import { expect, it } from 'vitest';
import { deduceRiver, tiles as riverTiles } from '../../src/games/river/deductions.js';
import { deduceTracks, tiles as trackTiles } from '../../src/games/tracks/deductions.js';

const filled = trackTiles.slice(1).reduce((mask, _, i) => mask | (1 << (i + 1)), 0);
const domain = (...shapes) => shapes.reduce((mask, shape) => mask | (1 << trackTiles.indexOf(shape)), 0);

function makeAdj(w, h) {
  const adj = new Int16Array(w * h * 4).fill(-1);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    adj.set([i >= w ? i - w : -1, x < w - 1 ? i + 1 : -1,
      i + w < w * h ? i + w : -1, x ? i - 1 : -1], i * 4);
  }
  return adj;
}

function riverBoard(w, h, masks, { target = w * h } = {}) {
  return { w, h, adj: makeAdj(w, h), masks: Uint8Array.from(masks), target };
}

function trackBoard(w, h, masks, { lines = [], target = w * h } = {}) {
  return { w, h, adj: makeAdj(w, h), masks: Uint8Array.from(masks), lines, target };
}

const all = Array(9).fill(filled);
const cycleBoard = () => {
  const masks = all.slice();
  masks[0] = domain('ES');
  masks[1] = domain('EW');
  masks[2] = domain('SW');
  masks[3] = domain('NE', 'NS');
  masks[4] = domain('EW', 'ES');
  masks[5] = domain('NW');
  return riverBoard(3, 3, masks);
};

const ruleCount = (result, name) => result.rules[name];

// --- Flussschleife (river) deduction stages ---

it('river: eliminates only a premature subtour', () => {
  const positive = cycleBoard();
  const negative = cycleBoard();
  negative.masks[4] = domain('ES');
  const positiveResult = deduceRiver(positive);
  const negativeResult = deduceRiver(negative);
  expect(positiveResult.moves.some(move => move.name === 'Zyklusvermeidung' &&
    move.edge?.a === 3 && move.edge?.b === 4)).toBe(true);
  expect(negativeResult.moves.some(move => move.name === 'Zyklusvermeidung' &&
    move.edge?.a === 3 && move.edge?.b === 4)).toBe(false);
});

it('river: forces two-passage cut edge in a 2x2 loop', () => {
  expect(riverTiles).toEqual(trackTiles);
  const twoPassage = riverBoard(2, 2, Array(4).fill(filled));
  expect(ruleCount(deduceRiver(twoPassage), 'Engpassregel')).toBeGreaterThan(0);
});

it('river: forces both passages across a walled half-board bottleneck cut', () => {
  // 4x4 grid with vertical wall between col 1 and col 2 on rows 1 and 2 (cells 5-6 and 9-10 blocked),
  // leaving only two passages (1-2 and 13-14) between the left half and right half.
  const masks = Array(16).fill(filled);
  for (let i = 0; i < 16; i++) {
    const x = i % 4, y = Math.floor(i / 4);
    if (y === 0) masks[i] &= ~(domain('NS', 'NE', 'NW'));
    if (y === 3) masks[i] &= ~(domain('NS', 'ES', 'SW'));
    if (x === 0) masks[i] &= ~(domain('EW', 'NW', 'SW'));
    if (x === 3) masks[i] &= ~(domain('EW', 'NE', 'ES'));
  }
  // Block horizontal edges (5,6) and (9,10)
  const blockE = domain('EW', 'NE', 'ES');
  const blockW = domain('EW', 'NW', 'SW');
  masks[5] &= ~blockE; masks[6] &= ~blockW;
  masks[9] &= ~blockE; masks[10] &= ~blockW;
  const res = deduceRiver(riverBoard(4, 4, masks));
  expect(res.moves.some(m => m.name === 'Engpassregel' &&
    ((m.edge?.a === 1 && m.edge?.b === 2) || (m.edge?.a === 13 && m.edge?.b === 14)) &&
    m.edge.include)).toBe(true);
});

// --- Gleiswechsel (tracks) deduction stages ---

it('tracks: applies local node deduction only when a neighbor removes a port', () => {
  const positive = trackBoard(2, 1, [domain('EW', 'NS'), domain('NS')]);
  const negative = trackBoard(2, 1, [domain('EW', 'NS'), domain('EW', 'NS')]);
  expect(ruleCount(deduceTracks(positive), 'Lokale Knotendeduktion')).toBeGreaterThan(0);
  expect(ruleCount(deduceTracks(negative), 'Lokale Knotendeduktion')).toBe(0);
});

it('tracks: eliminates adjacent optional edge when line remaining budget is 1 (Linien-Kapazität)', () => {
  // 3x2 grid: row 0 has target 1, all cells optional. No horizontal edge in row 0 can be used.
  const row0 = { cells: [0, 1, 2], label: 'Zeile 1', target: 1 };
  const positive = trackBoard(3, 2, Array(6).fill(filled | 1), { lines: [row0], target: 4 });
  const negative = trackBoard(3, 2, Array(6).fill(filled | 1), { lines: [{ ...row0, target: 2 }], target: 4 });
  const posRes = deduceTracks(positive);
  const negRes = deduceTracks(negative);
  expect(ruleCount(posRes, 'Linien-Kapazität')).toBeGreaterThan(0);
  expect(posRes.moves.some(m => m.name === 'Linien-Kapazität' && m.edge?.a === 0 && m.edge?.b === 1 && !m.edge.include)).toBe(true);
  expect(ruleCount(negRes, 'Linien-Kapazität')).toBe(0);
});

it('tracks: eliminates optional corridor cell whose forced run exceeds remaining line budget', () => {
  // 4x1 grid: row 0 has target 2, cells 0..3 all restricted to EW or empty (no N/S neighbors).
  // Cell 1 if track requires both cell 0 and cell 2 -> 3 optional cells > rem 2.
  const row0 = { cells: [0, 1, 2, 3], label: 'Zeile 1', target: 2 };
  const masks = [domain('', 'EW'), domain('', 'EW'), domain('', 'EW'), domain('', 'EW')];
  const positive = trackBoard(4, 1, masks, { lines: [row0], target: 2 });
  const negative = trackBoard(4, 1, masks, { lines: [{ ...row0, target: 4 }], target: 4 });
  expect(ruleCount(deduceTracks(positive), 'Linien-Kapazität')).toBeGreaterThan(0);
  expect(ruleCount(deduceTracks(negative), 'Linien-Kapazität')).toBe(0);
});

it('tracks: eliminates optional cells outside forced-bend neighborhoods when line budget is exhausted', () => {
  // 4x2 grid: row 0 has target 2. Cell 1 is mandatory and must turn E or W (NE | NW), so rem = 1.
  // Its optional along-neighbors are {0, 2}; cell 3 is outside {0, 2} and must become empty.
  const row0 = { cells: [0, 1, 2, 3], label: 'Zeile 1', target: 2 };
  const masks = [
    filled | 1, domain('NE', 'NW'), filled | 1, filled | 1,
    filled | 1, filled | 1, filled | 1, filled | 1,
  ];
  const positive = trackBoard(4, 2, masks, { lines: [row0], target: 4 });
  const negative = trackBoard(4, 2, masks, { lines: [{ ...row0, target: 3 }], target: 4 });
  const posRes = deduceTracks(positive);
  const negRes = deduceTracks(negative);
  expect(posRes.moves.some(m => m.name === 'Linien-Kapazität' && m.cell === 3)).toBe(true);
  expect(positive.masks[3]).toBe(domain(''));
  expect(negRes.moves.some(m => m.name === 'Linien-Kapazität' && m.cell === 3)).toBe(false);
});

it('tracks: prevents premature Start-to-Ziel connection shorter than target', () => {
  // 3x2 grid: exit A at cell 0 (West exit -> EW or SW), exit B at cell 1 (North exit -> NS or NE or NW),
  // target = 5. Connecting 0-1 directly would make a path of length 2 < 5.
  const masks = [
    domain('EW', 'SW'), // cell 0: forced W exit
    domain('NW', 'NE', 'NS'), // cell 1: forced N exit
    filled | 1,
    filled | 1,
    filled | 1,
    filled | 1,
  ];
  const positive = trackBoard(3, 2, masks, { target: 5 });
  const negative = trackBoard(3, 2, masks, { target: 2 });
  const posRes = deduceTracks(positive);
  const negRes = deduceTracks(negative);
  expect(posRes.moves.some(m => m.name === 'Zyklusvermeidung' && m.edge?.a === 0 && m.edge?.b === 1 && !m.edge.include)).toBe(true);
  expect(negRes.moves.some(m => m.name === 'Zyklusvermeidung' && m.edge?.a === 0 && m.edge?.b === 1 && !m.edge.include)).toBe(false);
});

it('tracks: forces a cut edge between mandatory railway cells, not optional regions', () => {
  const positive = trackBoard(3, 1, Array(3).fill(filled));
  const negative = trackBoard(3, 1, [filled, filled | 1, filled | 1]);
  const posRes = deduceTracks(positive);
  const negRes = deduceTracks(negative);
  expect(posRes.moves.some(m => m.name === 'Engpassregel' && m.edge?.include)).toBe(true);
  expect(negRes.moves.some(m => m.name === 'Engpassregel' && m.edge?.include)).toBe(false);
});

it('tracks: marks articulation-point optional cell between mandatory cells as required', () => {
  // 3x3 bowtie: top-left 2x2 {0,1,3,4} and bottom-right 2x2 {4,5,7,8} share only optional center cell 4.
  // No bridge edges exist (each 2x2 is 2-edge-connected), so only cut-vertex analysis forces cell 4.
  const positive = trackBoard(3, 3, [
    filled, filled | 1, domain(''),
    filled | 1, filled | 1, filled | 1,
    domain(''), filled | 1, filled,
  ], { target: 5 });
  const negative = trackBoard(3, 3, [
    filled, filled | 1, domain(''),
    filled | 1, filled | 1, filled | 1,
    domain(''), filled | 1, filled | 1,
  ], { target: 5 });
  const posRes = deduceTracks(positive);
  const negRes = deduceTracks(negative);
  expect(posRes.moves.some(m => m.name === 'Engpassregel' && m.cell === 4)).toBe(true);
  expect(negRes.moves.some(m => m.name === 'Engpassregel' && m.cell === 4)).toBe(false);
});

it('tracks: prunes optional cells in disconnected components with no mandatory cells', () => {
  // 3x1 grid: cell 0 is mandatory (only N/S), cell 1 is empty, cell 2 is optional (isolated from cell 0).
  const positive = trackBoard(3, 1, [domain('NS'), domain(''), filled | 1], { target: 1 });
  const posRes = deduceTracks(positive);
  expect(ruleCount(posRes, 'Engpassregel')).toBeGreaterThan(0);
  expect(positive.masks[2]).toBe(domain(''));
});

it('tracks: uses even boundary crossings for a closed route', () => {
  const positive = trackBoard(2, 1, [domain('NE', 'NW'), filled | 1]);
  const negative = trackBoard(3, 2, Array(6).fill(filled | 1));
  expect(ruleCount(deduceTracks(positive), 'Grenzkreuzungs- und Paritätsregel')).toBeGreaterThan(0);
  expect(ruleCount(deduceTracks(negative), 'Grenzkreuzungs- und Paritätsregel')).toBe(0);
});

it('tracks: uses checkerboard balance (both exit-exact and fallback)', () => {
  const positiveMasks = [filled, filled | 1, filled, 1, 1, 1];
  const negativeMasks = [filled, filled | 1, filled, 1, 1, filled | 1];
  const impossibleMasks = [filled, 1, filled, 1, 1, 1];
  const positiveAdj = trackBoard(3, 2, positiveMasks);
  const negativeAdj = trackBoard(3, 2, negativeMasks);
  const impossibleAdj = trackBoard(3, 2, impossibleMasks);
  positiveAdj.adj.fill(-1);
  negativeAdj.adj.fill(-1);
  impossibleAdj.adj.fill(-1);
  expect(ruleCount(deduceTracks(positiveAdj), 'Schachbrett-Parität')).toBeGreaterThan(0);
  expect(ruleCount(deduceTracks(negativeAdj), 'Schachbrett-Parität')).toBe(0);
  expect(deduceTracks(impossibleAdj).contradiction).toContain('Schachbrett-Parität');
});
