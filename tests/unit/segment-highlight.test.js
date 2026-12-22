import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LONG_PRESS_MS,
  createLongPressController,
  findFieldRegion,
  findRiverSegment,
  findSnakeSegment,
  findTrackSegment,
} from '../../src/js/segment-highlight.js';
import { snakeEdgeGeometry } from '../../src/js/snake-deductions.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('segment-highlight', () => {
  it('traces only the connected river stream component for Flussschleife', () => {
    // Component A: 0-1-4-5, Component B: 2-3
    const paths = ['0:1', '1:4', '4:5', '2:3'];
    const segA = findRiverSegment(paths, 4);
    expect([...segA.edges].sort()).toEqual(['0:1', '1:4', '4:5']);
    expect([...segA.cells].sort((a, b) => a - b)).toEqual([0, 1, 4, 5]);

    const segB = findRiverSegment(paths, 3);
    expect([...segB.edges]).toEqual(['2:3']);
    expect([...segB.cells].sort((a, b) => a - b)).toEqual([2, 3]);

    expect(findRiverSegment(paths, 7)).toBeNull();
  });

  it('traces port-connected track pieces for Gleiswechsel and ignores non-connecting neighbors', () => {
    // 3x3 board:
    // row 0: EW(0)  SW(1)  NS(2)   <- cell 2 (NS) is adjacent to SW(1) but ports do not match!
    // row 1: ''(3)  NE(4)  EW(5)   <- 0->1->4->5 is one connected track
    // row 2: ?(6)   ×(7)   ''(8)
    const grid = { w: 3, h: 3 };
    const tiles = ['EW', 'SW', 'NS', '', 'NE', 'EW', '?', '×', ''];

    const seg = findTrackSegment(grid, tiles, 5);
    expect([...seg.cells].sort((a, b) => a - b)).toEqual([0, 1, 4, 5]);

    const isolated = findTrackSegment(grid, tiles, 2);
    expect([...isolated.cells]).toEqual([2]);

    expect(findTrackSegment(grid, tiles, 3)).toBeNull();
    expect(findTrackSegment(grid, tiles, 6)).toBeNull();
    expect(findTrackSegment(grid, tiles, 7)).toBeNull();
  });

  it('traces 4-connected same-color areas for Farbfelder without merging diagonals', () => {
    // 3x3 board:
    // G G B
    // B G B
    // G '' B
    // Cell 6 (G) is only diagonally adjacent to cell 4 (G), so it is a separate region.
    const grid = { w: 3, h: 3 };
    const colors = ['G', 'G', 'B', 'B', 'G', 'B', 'G', '', 'B'];

    const greenMain = findFieldRegion(grid, colors, 0);
    expect(greenMain.color).toBe('G');
    expect([...greenMain.cells].sort((a, b) => a - b)).toEqual([0, 1, 4]);

    const greenCorner = findFieldRegion(grid, colors, 6);
    expect([...greenCorner.cells]).toEqual([6]);

    const blueRight = findFieldRegion(grid, colors, 8);
    expect(blueRight.color).toBe('B');
    expect([...blueRight.cells].sort((a, b) => a - b)).toEqual([2, 5, 8]);

    expect(findFieldRegion(grid, colors, 7)).toBeNull();
  });

  it('traces vertex-connected snake edges for Schlangenring', () => {
    const geom = snakeEdgeGeometry(3, 3);
    // Horizontal edges: top row of vertices has edges 0, 1, 2 (connecting v0-v1-v2-v3).
    // Vertical edge from v3 down to v7:
    const v3Down = geom.vertexEdges[3].find(e => e !== 2);
    // Separate disconnected edge on bottom-left (between v8 and v12):
    const bottomLeftVert = geom.vertexEdges[12].find(e => {
      const [u, v] = geom.edgeVertices[e];
      return (u === 8 && v === 12) || (u === 12 && v === 8);
    });

    const paths = [0, 1, 2, v3Down, bottomLeftVert];
    const seg = findSnakeSegment(geom, paths, 1);
    expect([...seg.edges].sort((a, b) => a - b)).toEqual([0, 1, 2, v3Down].sort((a, b) => a - b));
    expect(seg.edges.has(bottomLeftVert)).toBe(false);

    const other = findSnakeSegment(geom, paths, bottomLeftVert);
    expect([...other.edges]).toEqual([bottomLeftVert]);

    expect(findSnakeSegment(geom, paths, 4)).toBeNull();
  });

  it('activates long-press after delay, suppresses click on release, and cancels on move or quick tap', () => {
    vi.useFakeTimers();
    const onActivate = vi.fn(() => true);
    const onDeactivate = vi.fn();
    const controller = createLongPressController({
      resolveTarget: e => e.targetCell,
      onActivate,
      onDeactivate,
    });

    // 1. Hold for LONG_PRESS_MS activates and suppresses click
    controller.onPointerDown({ button: 0, pointerId: 1, pointerType: 'touch', clientX: 50, clientY: 50, targetCell: 4 });
    vi.advanceTimersByTime(LONG_PRESS_MS - 10);
    expect(onActivate).not.toHaveBeenCalled();

    // Pending touch hold suppresses contextmenu
    const ctxEvent = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onContextMenuCapture(ctxEvent);
    expect(ctxEvent.preventDefault).toHaveBeenCalled();

    vi.advanceTimersByTime(10);
    expect(onActivate).toHaveBeenCalledWith(4);
    expect(controller.isActive()).toBe(true);

    controller.onPointerUp({ pointerId: 1 });
    expect(onDeactivate).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);

    const clickEvent = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onClickCapture(clickEvent);
    expect(clickEvent.preventDefault).toHaveBeenCalled();
    expect(clickEvent.stopPropagation).toHaveBeenCalled();

    // 2. Moving beyond tolerance cancels before activation
    onActivate.mockClear();
    controller.onPointerDown({ button: 0, pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2 });
    controller.onPointerMove({ pointerId: 2, clientX: 30, clientY: 10 });
    vi.advanceTimersByTime(LONG_PRESS_MS + 100);
    expect(onActivate).not.toHaveBeenCalled();

    // 3. Quick tap does not activate or suppress click
    controller.onPointerDown({ button: 0, pointerId: 3, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2 });
    vi.advanceTimersByTime(100);
    controller.onPointerUp({ pointerId: 3 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onActivate).not.toHaveBeenCalled();
    const normalClick = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onClickCapture(normalClick);
    expect(normalClick.preventDefault).not.toHaveBeenCalled();

    // 4. Desktop right-click (button 2) is not intercepted
    const rightCtx = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onPointerDown({ button: 2, pointerId: 4, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2 });
    controller.onContextMenuCapture(rightCtx);
    expect(rightCtx.preventDefault).not.toHaveBeenCalled();
  });
});
