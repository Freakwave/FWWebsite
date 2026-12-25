import { bridgesSolved } from './puzzle.js';
import { LONG_PRESS_MOVE_TOLERANCE, LONG_PRESS_MS } from '../../shared/segment-highlight.js';

export const BRIDGE_STEP = 54;
export const BRIDGE_PAD = 32;
export const ISLAND_RADIUS = 18.5;

const SVG_NS = 'http://www.w3.org/2000/svg';
const getBoardEl = () => document.querySelector('#bridgesBoard');

let currentGrid = null;
let currentState = null;
let onChangeCb = null;
let hintOptions = null;
let selectedIsland = -1;
let dragState = null;
let highlightActive = false;

export function islandPoint(island) {
  return [
    BRIDGE_PAD + island.x * BRIDGE_STEP,
    BRIDGE_PAD + island.y * BRIDGE_STEP,
  ];
}

export function bridgeViewBox(grid) {
  const vbW = (grid.w - 1) * BRIDGE_STEP + BRIDGE_PAD * 2;
  const vbH = (grid.h - 1) * BRIDGE_STEP + BRIDGE_PAD * 2;
  return { vbW, vbH };
}

function eventSvgPoint(event, grid) {
  const rect = getBoardEl().getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const { vbW, vbH } = bridgeViewBox(grid);
  return [
    ((event.clientX - rect.left) / rect.width) * vbW,
    ((event.clientY - rect.top) / rect.height) * vbH,
  ];
}

function findIslandAt(px, py, grid) {
  let best = -1;
  let bestDist = ISLAND_RADIUS + 7;
  for (const isl of grid.islands) {
    const [cx, cy] = islandPoint(isl);
    const dist = Math.hypot(px - cx, py - cy);
    if (dist < bestDist) {
      bestDist = dist;
      best = isl.id;
    }
  }
  return best;
}

function isEdgeBlockedByCrossing(edge, grid, state) {
  const bridges = state?.bridges ?? {};
  for (const c of grid.crosses[edge.index]) {
    const other = grid.edges[c];
    if ((bridges[other.id] ?? 0) >= 1) return true;
  }
  return false;
}

function findCorridorAt(px, py, grid, state) {
  let bestEdge = null;
  let bestDist = 17;
  for (const edge of grid.edges) {
    const [x1, y1] = islandPoint(grid.islands[edge.a]);
    const [x2, y2] = islandPoint(grid.islands[edge.b]);
    let dist;
    if (edge.dir === 'H') {
      if (px < x1 + ISLAND_RADIUS * 0.7 || px > x2 - ISLAND_RADIUS * 0.7) continue;
      dist = Math.abs(py - y1);
    } else {
      if (py < y1 + ISLAND_RADIUS * 0.7 || py > y2 - ISLAND_RADIUS * 0.7) continue;
      dist = Math.abs(px - x1);
    }
    if (dist < bestDist) {
      // Prefer edges that are not blocked by a crossing bridge when two corridors cross
      const blocked = isEdgeBlockedByCrossing(edge, grid, state);
      if (blocked && bestEdge && !isEdgeBlockedByCrossing(bestEdge, grid, state)) continue;
      bestDist = dist;
      bestEdge = edge;
    }
  }
  return bestEdge;
}

function findNeighborInDirection(islandId, dx, dy, grid) {
  const isl = grid.islands[islandId];
  const wantHorizontal = Math.abs(dx) >= Math.abs(dy);
  for (const eIdx of grid.incident[islandId]) {
    const edge = grid.edges[eIdx];
    const other = grid.islands[edge.a === islandId ? edge.b : edge.a];
    if (wantHorizontal && edge.dir === 'H') {
      if ((dx > 0 && other.x > isl.x) || (dx < 0 && other.x < isl.x)) return edge;
    } else if (!wantHorizontal && edge.dir === 'V') {
      if ((dy > 0 && other.y > isl.y) || (dy < 0 && other.y < isl.y)) return edge;
    }
  }
  return null;
}

function findConnectedComponent(grid, state, startIsland) {
  const bridges = state?.bridges ?? {};
  const visited = new Set([startIsland]);
  const edges = new Set();
  const stack = [startIsland];
  while (stack.length) {
    const u = stack.pop();
    for (const eIdx of grid.incident[u]) {
      const edge = grid.edges[eIdx];
      if ((bridges[edge.id] ?? 0) < 1) continue;
      edges.add(edge.id);
      const v = edge.a === u ? edge.b : edge.a;
      if (!visited.has(v)) {
        visited.add(v);
        stack.push(v);
      }
    }
  }
  return { islands: visited, edges };
}

function clearBridgeHighlight() {
  highlightActive = false;
  const board = getBoardEl();
  if (!board) return;
  board.classList.remove('highlighting');
  for (const el of board.querySelectorAll('.segment-highlight')) {
    el.classList.remove('segment-highlight');
  }
}

function applyBridgeHighlight(component) {
  if (!component?.islands?.size) return;
  clearBridgeHighlight();
  for (const id of component.islands) {
    getBoardEl().querySelector(`.bridge-island[data-island="${id}"]`)?.classList.add('segment-highlight');
  }
  for (const edgeId of component.edges) {
    getBoardEl().querySelector(`.bridge-span[data-edge="${edgeId}"]`)?.classList.add('segment-highlight');
  }
  getBoardEl().classList.add('highlighting');
  highlightActive = true;
}

function cancelDrag() {
  if (dragState?.timer != null) clearTimeout(dragState.timer);
  dragState = null;
}

function clearSelection() {
  if (selectedIsland === -1) return;
  selectedIsland = -1;
  if (currentGrid && currentState) {
    drawBridges(currentGrid, currentState, null);
  }
}

export function cleanupBridgesBoard() {
  cancelDrag();
  clearBridgeHighlight();
}

export function setupBridges(grid, onChange, options = {}) {
  cancelDrag();
  clearBridgeHighlight();
  currentGrid = grid;
  currentState = null;
  onChangeCb = onChange;
  hintOptions = options;
  selectedIsland = -1;

  const el = getBoardEl();
  const { vbW, vbH } = bridgeViewBox(grid);
  el.classList.remove('solved');
  el.querySelector('.bridges-win-layer')?.remove();
  el.style.setProperty('--ratio', String(vbW / vbH));
  el.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
  el.tabIndex = 0;
  el.setAttribute('aria-description', 'Pfeiltasten zum Auswählen einer Insel, Umschalttaste plus Pfeiltaste zum Bauen einer Brücke, Escape zum Aufheben.');

  el.onkeydown = event => {
    if (!currentGrid || !onChangeCb || el.classList.contains('solved')) return;
    const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (event.key === 'Escape') {
      if (selectedIsland !== -1) { event.preventDefault(); clearSelection(); }
      return;
    }
    if (dirs[event.key]) {
      event.preventDefault();
      if (hintOptions?.hasHint?.()) { hintOptions.onDismissHint?.(); return; }
      if (selectedIsland === -1) {
        selectedIsland = 0;
        drawBridges(currentGrid, currentState, null);
        return;
      }
      const [dx, dy] = dirs[event.key];
      if (event.shiftKey) {
        const edge = findNeighborInDirection(selectedIsland, dx, dy, currentGrid);
        if (edge) onChangeCb(edge.id, { cycle: true });
        return;
      }
      const cur = currentGrid.islands[selectedIsland];
      let best = selectedIsland, bestScore = Infinity;
      for (let i = 0; i < currentGrid.islands.length; i++) {
        if (i === selectedIsland) continue;
        const isl = currentGrid.islands[i];
        const proj = (isl.x - cur.x) * dx + (isl.y - cur.y) * dy;
        if (proj <= 0) continue;
        const perp = Math.abs((isl.x - cur.x) * dy - (isl.y - cur.y) * dx);
        const score = proj + perp * 2;
        if (score < bestScore) { bestScore = score; best = i; }
      }
      selectedIsland = best;
      drawBridges(currentGrid, currentState, null);
    }
  };

  el.oncontextmenu = event => {
    event.preventDefault();
  };

  getBoardEl().onpointerdown = event => {
    if (!currentGrid || !onChangeCb || getBoardEl().classList.contains('solved')) return;
    if (highlightActive) {
      event.preventDefault();
      cancelDrag();
      clearBridgeHighlight();
      return;
    }
    if (hintOptions?.hasHint?.()) {
      event.preventDefault();
      cancelDrag();
      hintOptions.onDismissHint?.();
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    const pt = eventSvgPoint(event, currentGrid);
    if (!pt) return;
    const [px, py] = pt;

    const islId = findIslandAt(px, py, currentGrid);
    if (islId >= 0) {
      event.preventDefault();
      cancelDrag();
      getBoardEl().setPointerCapture?.(event.pointerId);

      if (event.button === 2) {
        // Right-click on island clears selection
        clearSelection();
        return;
      }

      const gesture = {
        pointerId: event.pointerId,
        islandId: islId,
        startX: event.clientX,
        startY: event.clientY,
        svgX: px,
        svgY: py,
        dragged: false,
        longPressed: false,
        timer: null,
      };
      gesture.timer = setTimeout(() => {
        gesture.timer = null;
        if (dragState !== gesture || gesture.dragged || getBoardEl().classList.contains('solved')) return;
        const comp = findConnectedComponent(currentGrid, currentState, islId);
        if (comp.edges.size > 0) {
          gesture.longPressed = true;
          selectedIsland = -1;
          applyBridgeHighlight(comp);
        }
      }, LONG_PRESS_MS);
      dragState = gesture;
      return;
    }

    const edge = findCorridorAt(px, py, currentGrid, currentState);
    if (edge) {
      event.preventDefault();
      selectedIsland = -1;
      if (event.button === 2) {
        onChangeCb(edge.id, { toggleMark: true });
      } else {
        onChangeCb(edge.id, { cycle: true });
      }
      return;
    }

    if (selectedIsland !== -1) {
      clearSelection();
    }
  };

  getBoardEl().onpointermove = event => {
    if (!dragState || dragState.pointerId !== event.pointerId || !currentGrid || !onChangeCb) return;
    if (dragState.longPressed || dragState.dragged) return;
    const dx = event.clientX - dragState.startX;
    const dy = event.clientY - dragState.startY;
    const moved = Math.hypot(dx, dy);
    if (moved > LONG_PRESS_MOVE_TOLERANCE && dragState.timer != null) {
      clearTimeout(dragState.timer);
      dragState.timer = null;
    }
    if (moved >= 18) {
      const edge = findNeighborInDirection(dragState.islandId, dx, dy, currentGrid);
      dragState.dragged = true;
      selectedIsland = -1;
      if (edge) {
        onChangeCb(edge.id, { cycle: true });
      }
    }
  };

  getBoardEl().onpointerup = event => {
    if (dragState?.pointerId !== event.pointerId) return;
    const finished = dragState;
    if (finished.timer != null) clearTimeout(finished.timer);
    dragState = null;
    if (finished.longPressed || finished.dragged || getBoardEl().classList.contains('solved')) return;

    const islId = finished.islandId;
    if (selectedIsland === -1) {
      selectedIsland = islId;
      drawBridges(currentGrid, currentState, null);
    } else if (selectedIsland === islId) {
      selectedIsland = -1;
      drawBridges(currentGrid, currentState, null);
    } else {
      // Check if islId is a visible neighbor of selectedIsland
      const edgeId = selectedIsland < islId
        ? `${selectedIsland}-${islId}`
        : `${islId}-${selectedIsland}`;
      const edge = currentGrid.edgeById.get(edgeId);
      if (edge) {
        selectedIsland = -1;
        onChangeCb(edge.id, { cycle: true });
      } else {
        selectedIsland = islId;
        drawBridges(currentGrid, currentState, null);
      }
    }
  };

  const abortDrag = event => {
    if (dragState?.pointerId === event.pointerId) cancelDrag();
  };
  getBoardEl().onpointercancel = abortDrag;
  getBoardEl().onlostpointercapture = abortDrag;
}

function bridgePathMarkup(edge, grid, count, cls) {
  const [x1, y1] = islandPoint(grid.islands[edge.a]);
  const [x2, y2] = islandPoint(grid.islands[edge.b]);
  if (count === 1) {
    return `<g class="${cls}" data-edge="${edge.id}"><line class="bridge-shadow" x1="${x1}" y1="${y1 + 2.5}" x2="${x2}" y2="${y2 + 2.5}"/><line class="bridge-outline" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="bridge-plank" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="bridge-slats" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/></g>`;
  }
  const off = 5.4;
  const dx = edge.dir === 'V' ? off : 0;
  const dy = edge.dir === 'H' ? off : 0;
  return `<g class="${cls} double" data-edge="${edge.id}">`
    + `<line class="bridge-shadow" x1="${x1 - dx}" y1="${y1 - dy + 2.2}" x2="${x2 - dx}" y2="${y2 - dy + 2.2}"/>`
    + `<line class="bridge-shadow" x1="${x1 + dx}" y1="${y1 + dy + 2.2}" x2="${x2 + dx}" y2="${y2 + dy + 2.2}"/>`
    + `<line class="bridge-outline" x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 - dx}" y2="${y2 - dy}"/>`
    + `<line class="bridge-outline" x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}"/>`
    + `<line class="bridge-plank" x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 - dx}" y2="${y2 - dy}"/>`
    + `<line class="bridge-plank" x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}"/>`
    + `<line class="bridge-slats" x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 - dx}" y2="${y2 - dy}"/>`
    + `<line class="bridge-slats" x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}"/>`
    + `</g>`;
}

export function drawBridges(grid, state, hint) {
  currentGrid = grid;
  currentState = state;
  clearBridgeHighlight();

  const bridges = state?.bridges ?? {};
  const markSet = new Set(state?.marks ?? []);
  const solved = bridgesSolved(grid, state);
  if (solved) selectedIsland = -1;

  const { vbW, vbH } = bridgeViewBox(grid);
  const parts = [];

  // Subtle sea grid dots
  const islandCoords = new Set(grid.islands.map(i => i.y * grid.w + i.x));
  const dots = [];
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (islandCoords.has(y * grid.w + x)) continue;
      const cx = BRIDGE_PAD + x * BRIDGE_STEP;
      const cy = BRIDGE_PAD + y * BRIDGE_STEP;
      dots.push(`<circle cx="${cx}" cy="${cy}" r="1.7" class="bridge-sea-dot"/>`);
    }
  }
  parts.push(`<g class="bridge-sea-dots" aria-hidden="true">${dots.join('')}</g>`);

  // Interactive invisible corridor hit targets (also used by keyboard / E2E / pointer)
  // Plus faint guide corridors when an island is selected
  const guides = [];
  for (const edge of grid.edges) {
    const [x1, y1] = islandPoint(grid.islands[edge.a]);
    const [x2, y2] = islandPoint(grid.islands[edge.b]);
    const isSelectedNeighbor = selectedIsland !== -1
      && (edge.a === selectedIsland || edge.b === selectedIsland)
      && !isEdgeBlockedByCrossing(edge, grid, state);
    if (isSelectedNeighbor) {
      guides.push(`<line class="bridge-guide" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    }
  }
  if (guides.length) {
    parts.push(`<g class="bridge-guides" aria-hidden="true">${guides.join('')}</g>`);
  }

  // Exclusion marks (×)
  const markParts = [];
  for (const edge of grid.edges) {
    if (!markSet.has(edge.id) || (bridges[edge.id] ?? 0) > 0) continue;
    const [x1, y1] = islandPoint(grid.islands[edge.a]);
    const [x2, y2] = islandPoint(grid.islands[edge.b]);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    markParts.push(`<path class="bridge-mark" data-edge="${edge.id}" d="M${mx - 5.5} ${my - 5.5}l11 11m-11 0 11-11"/>`);
  }
  if (markParts.length) {
    parts.push(`<g class="bridge-marks">${markParts.join('')}</g>`);
  }

  // Placed bridges
  const spanParts = [];
  for (const edge of grid.edges) {
    const count = Number(bridges[edge.id] ?? 0);
    if (count === 1 || count === 2) {
      spanParts.push(bridgePathMarkup(edge, grid, count, 'bridge-span'));
    }
  }
  parts.push(`<g class="bridge-spans">${spanParts.join('')}</g>`);

  // Hint / Error overlay on corridor
  if (hint?.edgeId) {
    const edge = grid.edgeById.get(hint.edgeId);
    if (edge) {
      const [x1, y1] = islandPoint(grid.islands[edge.a]);
      const [x2, y2] = islandPoint(grid.islands[edge.b]);
      if (hint.isError) {
        parts.push(`<line class="bridge-hint-error" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
      } else if (hint.action === 'mark') {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        parts.push(`<path class="bridge-hint-exclude" d="M${mx - 7} ${my - 7}l14 14m-14 0 14-14"/>`);
      } else if (hint.action === 'bridge') {
        if (hint.count === 2) {
          const off = 5.4;
          const dx = edge.dir === 'V' ? off : 0;
          const dy = edge.dir === 'H' ? off : 0;
          parts.push(`<line class="bridge-hint-line" x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 - dx}" y2="${y2 - dy}"/>`);
          parts.push(`<line class="bridge-hint-line" x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}"/>`);
        } else {
          parts.push(`<line class="bridge-hint-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
        }
      }
    }
  }

  // Islands
  const hintedIslands = new Set(hint?.islands ?? []);
  const islandParts = [];
  for (const isl of grid.islands) {
    const [cx, cy] = islandPoint(isl);
    let placed = 0;
    for (const eIdx of grid.incident[isl.id]) {
      placed += Number(bridges[grid.edges[eIdx].id] ?? 0);
    }
    const classes = ['bridge-island'];
    if (placed === isl.target) classes.push('satisfied');
    else if (placed > isl.target) classes.push('excess');
    if (isl.id === selectedIsland) classes.push('selected');
    if (hintedIslands.has(isl.id)) classes.push(hint?.isError ? 'error' : 'hinted');

    islandParts.push(
      `<g class="${classes.join(' ')}" data-island="${isl.id}" transform="translate(${cx} ${cy})">`
      + `<circle class="island-foam" r="${ISLAND_RADIUS + 3.5}"/>`
      + `<circle class="island-disk" r="${ISLAND_RADIUS}"/>`
      + `<text class="island-num" y="1">${isl.target}</text>`
      + `</g>`,
    );
  }
  parts.push(`<g class="bridge-islands">${islandParts.join('')}</g>`);

  const el = getBoardEl();
  el.innerHTML = parts.join('');
  el.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
  el.classList.toggle('solved', solved);
  return solved;
}
