import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LONG_PRESS_MS,
  createLongPressController,
  findAquariumTank,
  findFieldRegion,
  findRiverSegment,
  findSnakeSegment,
  findTrackSegment,
} from '../../src/shared/segment-highlight.js';
import { snakeEdgeGeometry } from '../../src/games/snake/deductions.js';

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

  it('finds all cells of an Aquarium tank for long-press highlighting', () => {
    const grid = {
      tanks: [0, 0, 1, 0, 1, 1],
      tankCells: [[0, 1, 3], [2, 4, 5]],
    };
    const tank0 = findAquariumTank(grid, 3);
    expect(tank0.tankId).toBe(0);
    expect([...tank0.cells].sort((a, b) => a - b)).toEqual([0, 1, 3]);

    const tank1 = findAquariumTank(grid, 5);
    expect(tank1.tankId).toBe(1);
    expect([...tank1.cells].sort((a, b) => a - b)).toEqual([2, 4, 5]);

    expect(findAquariumTank(grid, 9)).toBeNull();
  });

  it('keeps long-press highlight active on release and dismisses on the next press without firing a click', () => {
    vi.useFakeTimers();
    const onActivate = vi.fn(() => true);
    const onDeactivate = vi.fn();
    let hintOpen = false;
    let controller;
    const onDismiss = vi.fn(() => {
      hintOpen = false;
      // Simulate draw() calling cancel() during hint dismissal.
      controller.cancel();
    });
    controller = createLongPressController({
      resolveTarget: e => e.targetCell,
      onActivate,
      onDeactivate,
      shouldDismiss: () => hintOpen,
      onDismiss,
    });

    // 1. Hold for LONG_PRESS_MS activates and stays active after pointerup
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

    // Releasing the finger keeps the highlight visible and suppresses the release click
    controller.onPointerUp({ pointerId: 1 });
    expect(onDeactivate).not.toHaveBeenCalled();
    expect(controller.isActive()).toBe(true);

    const releaseClick = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onClickCapture(releaseClick);
    expect(releaseClick.preventDefault).toHaveBeenCalled();
    expect(releaseClick.stopPropagation).toHaveBeenCalled();
    vi.runAllTimers();

    // 2. Next press on the board dismisses the sticky highlight and suppresses its click
    const dismissDown = { button: 0, pointerId: 2, pointerType: 'mouse', clientX: 20, clientY: 20, targetCell: 1, preventDefault: vi.fn() };
    controller.onPointerDown(dismissDown);
    expect(onDeactivate).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
    controller.onPointerUp({ pointerId: 2 });
    const dismissClick = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onClickCapture(dismissClick);
    expect(dismissClick.preventDefault).toHaveBeenCalled();
    expect(dismissClick.stopPropagation).toHaveBeenCalled();
    vi.runAllTimers();

    // 3. Subsequent quick tap works normally (no highlight, no click suppression)
    onActivate.mockClear();
    controller.onPointerDown({ button: 0, pointerId: 3, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2 });
    vi.advanceTimersByTime(100);
    controller.onPointerUp({ pointerId: 3 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onActivate).not.toHaveBeenCalled();
    const normalClick = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onClickCapture(normalClick);
    expect(normalClick.preventDefault).not.toHaveBeenCalled();

    // 4. Moving beyond tolerance cancels before activation
    controller.onPointerDown({ button: 0, pointerId: 4, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2 });
    controller.onPointerMove({ pointerId: 4, clientX: 30, clientY: 10 });
    vi.advanceTimersByTime(LONG_PRESS_MS + 100);
    expect(onActivate).not.toHaveBeenCalled();

    // 5. External hint dismissal consumes the next board click even if onDismiss triggers cancel()
    hintOpen = true;
    controller.onPointerDown({ button: 0, pointerId: 5, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2, preventDefault: vi.fn() });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    controller.onPointerUp({ pointerId: 5 });
    const hintDismissClick = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onClickCapture(hintDismissClick);
    expect(hintDismissClick.preventDefault).toHaveBeenCalled();
    expect(hintDismissClick.stopPropagation).toHaveBeenCalled();
    vi.runAllTimers();

    // 6. Desktop right-click (button 2) is not intercepted when no highlight/hint is active
    const rightCtx = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    controller.onPointerDown({ button: 2, pointerId: 6, pointerType: 'mouse', clientX: 10, clientY: 10, targetCell: 2 });
    controller.onContextMenuCapture(rightCtx);
    expect(rightCtx.preventDefault).not.toHaveBeenCalled();
  });
});
