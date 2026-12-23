export const LONG_PRESS_MS = 650;
export const LONG_PRESS_MOVE_TOLERANCE = 10;

const TRACK_PORTS = {
  EW: ['E', 'W'],
  NS: ['N', 'S'],
  NE: ['N', 'E'],
  ES: ['E', 'S'],
  SW: ['S', 'W'],
  NW: ['N', 'W'],
};

const OPPOSITE_PORT = { N: 'S', S: 'N', E: 'W', W: 'E' };

function trackNeighbor(cell, dir, w, h) {
  const x = cell % w;
  const y = Math.floor(cell / w);
  if (dir === 'N') return y > 0 ? cell - w : -1;
  if (dir === 'S') return y < h - 1 ? cell + w : -1;
  if (dir === 'E') return x < w - 1 ? cell + 1 : -1;
  if (dir === 'W') return x > 0 ? cell - 1 : -1;
  return -1;
}

/**
 * Find the connected river stream component touching `startCell`.
 * Returns `{ edges: Set<string>, cells: Set<number> }` or `null` if no stream touches `startCell`.
 */
export function findRiverSegment(paths, startCell) {
  if (!paths?.length || startCell == null || startCell < 0) return null;
  const adj = new Map();
  for (const id of paths) {
    const [a, b] = id.split(':').map(Number);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ nb: b, id });
    adj.get(b).push({ nb: a, id });
  }
  if (!adj.has(startCell)) return null;

  const cells = new Set([startCell]);
  const edges = new Set();
  const queue = [startCell];
  while (queue.length) {
    const cur = queue.pop();
    for (const { nb, id } of adj.get(cur) ?? []) {
      edges.add(id);
      if (!cells.has(nb)) {
        cells.add(nb);
        queue.push(nb);
      }
    }
  }
  return { edges, cells };
}

/**
 * Find the port-connected track segment containing `startCell`.
 * Only concrete 2-port track pieces (EW, NS, NE, ES, SW, NW) connect.
 * Returns `{ cells: Set<number> }` or `null` if `startCell` does not hold a track piece.
 */
export function findTrackSegment(grid, tiles, startCell) {
  if (!grid || !tiles || startCell == null || startCell < 0 || startCell >= tiles.length) return null;
  const startPorts = TRACK_PORTS[tiles[startCell]];
  if (!startPorts) return null;

  const { w, h } = grid;
  const cells = new Set([startCell]);
  const queue = [startCell];
  while (queue.length) {
    const cur = queue.pop();
    const ports = TRACK_PORTS[tiles[cur]];
    if (!ports) continue;
    for (const dir of ports) {
      const nb = trackNeighbor(cur, dir, w, h);
      if (nb < 0 || cells.has(nb)) continue;
      const nbPorts = TRACK_PORTS[tiles[nb]];
      if (nbPorts?.includes(OPPOSITE_PORT[dir])) {
        cells.add(nb);
        queue.push(nb);
      }
    }
  }
  return { cells };
}

/**
 * Find the 4-connected same-color region containing `startCell` in Farbfelder.
 * Returns `{ cells: Set<number>, color: 'G' | 'B' }` or `null` if `startCell` is empty.
 */
export function findFieldRegion(grid, colors, startCell) {
  if (!grid || !colors || startCell == null || startCell < 0 || startCell >= colors.length) return null;
  const color = colors[startCell];
  if (color !== 'G' && color !== 'B') return null;

  const { w, h } = grid;
  const cells = new Set([startCell]);
  const queue = [startCell];
  while (queue.length) {
    const cur = queue.pop();
    const x = cur % w;
    const y = Math.floor(cur / w);
    const nbs = [];
    if (y > 0) nbs.push(cur - w);
    if (x < w - 1) nbs.push(cur + 1);
    if (y < h - 1) nbs.push(cur + w);
    if (x > 0) nbs.push(cur - 1);
    for (const nb of nbs) {
      if (!cells.has(nb) && colors[nb] === color) {
        cells.add(nb);
        queue.push(nb);
      }
    }
  }
  return { cells, color };
}

/**
 * Find the vertex-connected snake segment containing `startEdge` in Schlangenring.
 * Returns `{ edges: Set<number>, vertices: Set<number> }` or `null` if `startEdge` is not placed.
 */
export function findSnakeSegment(geom, paths, startEdge) {
  if (!geom || !paths?.length || startEdge == null || startEdge < 0) return null;
  const pathSet = paths instanceof Set ? paths : new Set(paths);
  if (!pathSet.has(startEdge)) return null;

  const edges = new Set([startEdge]);
  const vertices = new Set();
  const queue = [startEdge];
  while (queue.length) {
    const cur = queue.pop();
    const [u, v] = geom.edgeVertices[cur];
    for (const vertex of [u, v]) {
      if (vertices.has(vertex)) continue;
      vertices.add(vertex);
      for (const nbEdge of geom.vertexEdges[vertex]) {
        if (pathSet.has(nbEdge) && !edges.has(nbEdge)) {
          edges.add(nbEdge);
          queue.push(nbEdge);
        }
      }
    }
  }
  return { edges, vertices };
}

/**
 * Find all cells belonging to the same Aquarium tank as `startCell`.
 * Returns `{ cells: Set<number>, tankId: number }` or `null` if invalid.
 */
export function findAquariumTank(grid, startCell) {
  if (!grid?.tanks || !grid?.tankCells || startCell == null || startCell < 0 || startCell >= grid.tanks.length) {
    return null;
  }
  const tankId = grid.tanks[startCell];
  const list = grid.tankCells[tankId];
  if (!list?.length) return null;
  return { cells: new Set(list), tankId };
}

/**
 * Shared long-press gesture helper for grid-button boards (Gleiswechsel & Farbfelder).
 * Triggers `onActivate(target)` after `delay` ms without moving past `moveTolerance` px.
 * Once activated, the highlight stays visible after release; the next press on the board
 * dismisses the highlight (or an external hint via `shouldDismiss`/`onDismiss`) without
 * executing any board action.
 */
export function createLongPressController({
  resolveTarget,
  onActivate,
  onDeactivate,
  shouldDismiss,
  onDismiss,
  delay = LONG_PRESS_MS,
  moveTolerance = LONG_PRESS_MOVE_TOLERANCE,
}) {
  let pointerId = null;
  let dismissingPointerId = null;
  let isTouchHold = false;
  let startX = 0;
  let startY = 0;
  let timer = null;
  let active = false;
  let suppressClick = false;
  let suppressContext = false;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const clearPending = () => {
    clearTimer();
    pointerId = null;
    isTouchHold = false;
  };

  const scheduleSuppressReset = () => {
    setTimeout(() => {
      suppressClick = false;
      suppressContext = false;
    }, 0);
  };

  const onPointerDown = event => {
    clearPending();
    if (active || shouldDismiss?.()) {
      const wasActive = active;
      active = false;
      event.preventDefault?.();
      if (wasActive) onDeactivate();
      else onDismiss?.();
      dismissingPointerId = event.pointerId;
      suppressClick = true;
      suppressContext = true;
      return;
    }
    if (event.button !== 0) return;
    suppressClick = false;
    suppressContext = false;
    const target = resolveTarget(event);
    if (target == null) return;
    pointerId = event.pointerId;
    isTouchHold = event.pointerType === 'touch';
    startX = event.clientX;
    startY = event.clientY;
    timer = setTimeout(() => {
      timer = null;
      if (pointerId === null) return;
      if (onActivate(target)) {
        active = true;
        suppressClick = true;
        suppressContext = true;
      }
    }, delay);
  };

  const onPointerMove = event => {
    if (pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > moveTolerance) {
      clearTimer();
      if (!active) {
        pointerId = null;
        isTouchHold = false;
      }
    }
  };

  const onPointerUp = event => {
    if (dismissingPointerId === event.pointerId) {
      dismissingPointerId = null;
      scheduleSuppressReset();
      return;
    }
    if (pointerId !== event.pointerId) return;
    clearPending();
    if (active) {
      // Keep the highlight visible after release, but suppress the synthetic click
      // from releasing the long-press itself.
      scheduleSuppressReset();
    }
  };

  const onClickCapture = event => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const onContextMenuCapture = event => {
    if (!suppressContext && !isTouchHold) return;
    suppressContext = false;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onClickCapture,
    onContextMenuCapture,
    cancelPending: clearPending,
    cancel: () => {
      clearPending();
      dismissingPointerId = null;
      suppressClick = false;
      suppressContext = false;
      if (active) {
        active = false;
        onDeactivate();
      }
    },
    isActive: () => active,
  };
}

/**
 * Attach a long-press controller to `element`, returning a cleanup/cancel handle.
 */
export function attachLongPress(element, options) {
  const controller = createLongPressController(options);
  const onBlur = () => controller.cancelPending();

  element.addEventListener('pointerdown', controller.onPointerDown);
  window.addEventListener('pointermove', controller.onPointerMove);
  window.addEventListener('pointerup', controller.onPointerUp);
  window.addEventListener('pointercancel', controller.onPointerCancel);
  window.addEventListener('blur', onBlur);
  element.addEventListener('click', controller.onClickCapture, true);
  element.addEventListener('contextmenu', controller.onContextMenuCapture, true);

  return {
    cancel: controller.cancel,
    destroy: () => {
      controller.cancel();
      element.removeEventListener('pointerdown', controller.onPointerDown);
      window.removeEventListener('pointermove', controller.onPointerMove);
      window.removeEventListener('pointerup', controller.onPointerUp);
      window.removeEventListener('pointercancel', controller.onPointerCancel);
      window.removeEventListener('blur', onBlur);
      element.removeEventListener('click', controller.onClickCapture, true);
      element.removeEventListener('contextmenu', controller.onContextMenuCapture, true);
    },
  };
}
