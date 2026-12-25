import { expect, it } from 'vitest';
import { deduce, tiles } from '../../src/shared/deductions.js';

const filled = tiles.slice(1).reduce((mask, _, i) => mask | (1 << (i + 1)), 0);
const domain = (...shapes) => shapes.reduce((mask, shape) => mask | (1 << tiles.indexOf(shape)), 0);

function board(w, h, masks, { railway = false, target = w * h } = {}) {
  const adj = new Int16Array(w * h * 4).fill(-1);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    adj.set([i >= w ? i - w : -1, x < w - 1 ? i + 1 : -1,
      i + w < w * h ? i + w : -1, x ? i - 1 : -1], i * 4);
  }
  return { w, h, adj, masks: Uint8Array.from(masks), lines: [], railway, target };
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
  return board(3, 3, masks);
};

const ruleCount = (result, name) => result.rules[name];

it('applies local node deduction only when a neighbor removes a port', () => {
  const positive = board(2, 1, [domain('EW', 'NS'), domain('NS')], { railway: true });
  const negative = board(2, 1, [domain('EW', 'NS'), domain('EW', 'NS')], { railway: true });
  expect(ruleCount(deduce(positive), 'Lokale Knotendeduktion')).toBeGreaterThan(0);
  expect(ruleCount(deduce(negative), 'Lokale Knotendeduktion')).toBe(0);
});

it('eliminates only a premature subtour', () => {
  const positive = cycleBoard();
  const negative = cycleBoard();
  negative.masks[4] = domain('ES');
  const positiveResult = deduce(positive);
  const negativeResult = deduce(negative);
  expect(positiveResult.moves.some(move => move.rule === 1 &&
    move.edge?.a === 3 && move.edge?.b === 4)).toBe(true);
  expect(negativeResult.moves.some(move => move.rule === 1 &&
    move.edge?.a === 3 && move.edge?.b === 4)).toBe(false);
});

it('forces a cut edge between mandatory railway cells, not optional regions', () => {
  const positive = board(3, 1, Array(3).fill(filled), { railway: true });
  const negative = board(3, 1, [filled, filled | 1, filled | 1], { railway: true });
  const twoPassage = board(2, 2, Array(4).fill(filled));
  expect(ruleCount(deduce(positive), 'Engpassregel')).toBeGreaterThan(0);
  expect(ruleCount(deduce(negative), 'Engpassregel')).toBe(0);
  expect(ruleCount(deduce(twoPassage), 'Engpassregel')).toBeGreaterThan(0);
});

it('uses even boundary crossings for a closed route', () => {
  const positive = board(2, 1, [domain('NE', 'NW'), filled | 1], { railway: true });
  const negative = board(3, 2, Array(6).fill(filled | 1), { railway: true });
  expect(ruleCount(deduce(positive), 'Grenzkreuzungs- und Paritätsregel')).toBeGreaterThan(0);
  expect(ruleCount(deduce(negative), 'Grenzkreuzungs- und Paritätsregel')).toBe(0);
});

it('uses checkerboard balance only when every required balancing cell is forced', () => {
  const positiveMasks = [filled, filled | 1, filled, 1, 1, 1];
  const negativeMasks = [filled, filled | 1, filled, 1, 1, filled | 1];
  const impossibleMasks = [filled, 1, filled, 1, 1, 1];
  const positiveAdj = board(3, 2, positiveMasks, { railway: true });
  const negativeAdj = board(3, 2, negativeMasks, { railway: true });
  const impossibleAdj = board(3, 2, impossibleMasks, { railway: true });
  positiveAdj.adj.fill(-1);
  negativeAdj.adj.fill(-1);
  impossibleAdj.adj.fill(-1);
  expect(ruleCount(deduce(positiveAdj), 'Schachbrett-Parität')).toBeGreaterThan(0);
  expect(ruleCount(deduce(negativeAdj), 'Schachbrett-Parität')).toBe(0);
  expect(deduce(impossibleAdj).contradiction).toContain('Schachbrett-Parität');
});
