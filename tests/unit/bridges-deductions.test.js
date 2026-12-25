import { describe, expect, it } from 'vitest';
import {
  bridgesModel,
  buildBridgeGraph,
  deduceBridges,
  findNextBridgeDeduction,
  nextBridgesHintMove,
} from '../../src/games/bridges/deductions.js';

function makeGraph(w, h, specs) {
  const islands = specs.map(([x, y, target], id) => ({ id, x, y, target }));
  return buildBridgeGraph(w, h, islands);
}

describe('bridges-deductions', () => {
  it('fills exact capacity (island-capacity) when remaining equals free capacity', () => {
    // Island 0 at (0,0) needs 4 and has only 2 neighbors (max 2 each) -> both must be 2
    const graph = makeGraph(5, 5, [
      [0, 0, 4],
      [2, 0, 2],
      [0, 2, 2],
    ]);
    const board = bridgesModel(graph);
    const move = findNextBridgeDeduction(board);
    expect(move).toBeTruthy();
    expect(move.rule).toBe('island-capacity');
    expect(move.action).toBe('bridge');
    expect(move.setMin).toBe(2);

    const res = deduceBridges(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(board.min[0]).toBe(2);
    expect(board.min[1]).toBe(2);
  });

  it('forces at least 1 bridge via pigeonhole (island-pigeonhole) when remaining exceeds other neighbors', () => {
    // Island 0 needs 3 with 2 neighbors (max 2 each); neighbors also connect to (2,2) so no island has exact capacity
    const graph = makeGraph(5, 5, [
      [0, 0, 3],
      [2, 0, 3],
      [0, 2, 2],
      [2, 2, 2],
    ]);
    const board = bridgesModel(graph);
    const move = findNextBridgeDeduction(board);
    expect(move).toBeTruthy();
    expect(move.rule).toBe('island-pigeonhole');
    expect(move.action).toBe('bridge');
    expect(move.setMin).toBe(1);
  });

  it('prevents isolated sub-components (no-isolated-component) for 1-1 and 2-2 pairs', () => {
    // (0,0)=1, (2,0)=1, (2,2)=2, (0,2)=2:
    // The two 1s cannot connect directly (would isolate {0,1} from {2,3}).
    const graph = makeGraph(5, 5, [
      [0, 0, 1],
      [2, 0, 1],
      [0, 2, 2],
      [2, 2, 2],
    ]);
    const board = bridgesModel(graph);
    const res = deduceBridges(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(res.rules['no-isolated-component']).toBeGreaterThan(0);
    // Edge 0-1 (between the two 1s) must be 0
    const e01 = graph.edgeById.get('0-1');
    expect(board.min[e01.index]).toBe(0);
    expect(board.max[e01.index]).toBe(0);
  });

  it('enforces crossing exclusions (bridge-crossing) when perpendicular bridges intersect', () => {
    // Horizontal edge (0,2)-(4,2) crosses vertical edge (2,0)-(2,4)
    const graph = makeGraph(5, 5, [
      [2, 0, 1],
      [0, 2, 2],
      [4, 2, 2],
      [2, 4, 1],
    ]);
    // With horizontal bridge placed between (0,2) and (4,2), the vertical crossing edge has max = 0
    const board = bridgesModel(graph, { bridges: { '1-2': 1 } });
    const vEdge = graph.edgeById.get('0-3');
    expect(board.max[vEdge.index]).toBe(0);
  });

  it('forces connectivity cut-edges (connectivity-bridge) when removing an edge disconnects the graph', () => {
    // Two clusters connected by a single possible bridge (2,0)-(4,0)
    const graph = makeGraph(7, 5, [
      [0, 0, 1],
      [2, 0, 2],
      [4, 0, 2],
      [6, 0, 1],
    ]);
    const board = bridgesModel(graph);
    const res = deduceBridges(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    const midEdge = graph.edgeById.get('1-2');
    expect(board.min[midEdge.index]).toBe(1);
  });

  it('incorporates player × marks in nextBridgesHintMove without repeating already-marked exclusions', () => {
    const graph = makeGraph(5, 5, [
      [0, 0, 1],
      [2, 0, 1],
      [0, 2, 2],
      [2, 2, 2],
    ]);
    // Without marks, hint may exclude 0-1 via no-isolated-component
    const h1 = nextBridgesHintMove(graph, { bridges: {}, marks: [] });
    expect(h1).toBeTruthy();
    // With 0-1 already marked × by player, hint directly gives a bridge placement instead of repeating ×
    const h2 = nextBridgesHintMove(graph, { bridges: {}, marks: ['0-1'] });
    expect(h2).toBeTruthy();
    expect(h2.action).toBe('bridge');
    expect(h2.edgeId).not.toBe('0-1');
  });

  it('caps edge capacity using neighbor remaining degree (neighbor-cap)', () => {
    // Every island has >= 2 neighbors so basicOnly gets stuck;
    // (0,0)=1 caps (0,0)-(2,0) to max=1 via neighbor-cap.
    const graph = makeGraph(5, 5, [
      [0, 0, 1],
      [2, 0, 4],
      [4, 0, 2],
      [0, 2, 2],
      [2, 2, 3],
    ]);
    const basicBoard = bridgesModel(graph);
    const basicRes = deduceBridges(basicBoard, { basicOnly: true });
    expect(basicRes.stuck).toBe(true);

    const move = findNextBridgeDeduction(basicBoard);
    expect(move).toBeTruthy();
    expect(move.rule).toBe('neighbor-cap');
    expect(move.setMax).toBe(1);
  });

  it('forbids a crossing edge that would sever all connections between two halves (crossing-disconnect)', () => {
    const g = makeGraph(9, 9, [
      [0, 0, 2], [5, 0, 3], [8, 0, 2],
      [0, 2, 4], [2, 2, 3], [6, 2, 3], [8, 2, 4],
      [0, 4, 2], [8, 4, 2],
      [2, 5, 3], [4, 5, 3], [6, 5, 3],
      [2, 7, 2], [4, 7, 3], [6, 7, 2],
      [0, 8, 2], [5, 8, 3], [8, 8, 2],
    ]);
    const board = bridgesModel(g);
    // Horizontal edge 7-8 ((0,4)-(8,4)) crosses ALL vertical bridges connecting the lower block to the rest
    const res = deduceBridges(board);
    expect(res.contradiction).toBe(false);
    expect(res.rules['crossing-disconnect']).toBeGreaterThan(0);
    expect(board.max[g.edgeById.get('7-8').index]).toBe(0);
  });

  it('forces double or single bridges on single-exit cuts via region-parity (Handshaking Lemma)', () => {
    // Left 2x2 region {0=(0,0,2), 1=(2,0,4), 2=(0,2,2), 3=(2,2,2)} has even target sum (10)
    // and only ONE exit edge 1-4 ((2,0)-(4,0)) to the right region {4,5,6,7} (note y=1/y=3 avoids row overlap).
    const gEven = makeGraph(7, 5, [
      [0, 0, 2], // 0
      [2, 0, 4], // 1 (neighbors: 0, 3, 4 -> cap 6, target 4)
      [0, 2, 2], // 2
      [2, 2, 2], // 3
      [4, 0, 4], // 4 (neighbors: 1, 5, 6 -> cap 6, target 4)
      [6, 0, 2], // 5
      [4, 3, 2], // 6 (y=3 so no horizontal edge to 3 at y=2!)
      [6, 3, 2], // 7
    ]);
    const bEven = bridgesModel(gEven);
    expect(deduceBridges(bEven, { basicOnly: true }).stuck).toBe(true);
    const move = findNextBridgeDeduction(bEven);
    expect(move).toBeTruthy();
    expect(move.rule).toBe('region-parity');
    expect(move.edgeId).toBe('1-4');
    expect(move.setMin).toBe(2);
  });
});
