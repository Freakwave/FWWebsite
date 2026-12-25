import { snakeSolved } from './puzzle.js';
import {
  LONG_PRESS_MOVE_TOLERANCE,
  LONG_PRESS_MS,
  findSnakeSegment,
} from '../../shared/segment-highlight.js';

export const SNAKE_STEP = 50;
export const SNAKE_PAD = 24;

const SVG_NS = 'http://www.w3.org/2000/svg';
const getBoardEl = () => document.querySelector('#snakeBoard');

let currentGrid = null;
let currentState = null;
let onChangeCb = null;
let hintOptions = null;
let dragState = null;
let highlightActive = false;

function clearSnakeHighlight() {
  const boardEl = getBoardEl();
  highlightActive = false;
  if (!boardEl) return;
  boardEl.classList.remove('highlighting');
  boardEl.querySelector('.snake-highlight-layer')?.remove();
  for (const dot of boardEl.querySelectorAll('.snake-dots circle.segment-highlight')) {
    dot.classList.remove('segment-highlight');
  }
}

function applySnakeHighlight(segment) {
  const boardEl = getBoardEl();
  if (!currentGrid || !segment?.edges?.size) return;
  clearSnakeHighlight();
  const { geom } = currentGrid;
  const segLines = [];
  for (const e of segment.edges) {
    const { x1, y1, x2, y2 } = edgeEndpoints(e, geom);
    segLines.push(`M${x1} ${y1}L${x2} ${y2}`);
  }
  const d = segLines.join(' ');
  const layer = document.createElementNS(SVG_NS, 'g');
  layer.setAttribute('class', 'snake-highlight-layer');
  for (const cls of ['snake-hl-glow', 'snake-hl-outline', 'snake-hl-body', 'snake-hl-scales']) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', cls);
    path.setAttribute('d', d);
    layer.append(path);
  }
  const dotsGroup = boardEl.querySelector('.snake-dots');
  if (dotsGroup) boardEl.insertBefore(layer, dotsGroup);
  else boardEl.append(layer);

  const dots = boardEl.querySelectorAll('.snake-dots circle');
  for (const v of segment.vertices) {
    dots[v]?.classList.add('segment-highlight');
  }
  boardEl.classList.add('highlighting');
  highlightActive = true;
}

function cancelDragState() {
  if (dragState?.timer != null) clearTimeout(dragState.timer);
  dragState = null;
}

export function vertexPoint(v, w) {
  const vx = v % (w + 1);
  const vy = Math.floor(v / (w + 1));
  return [SNAKE_PAD + vx * SNAKE_STEP, SNAKE_PAD + vy * SNAKE_STEP];
}

export function edgeEndpoints(e, geom) {
  const [u, v] = geom.edgeVertices[e];
  const [x1, y1] = vertexPoint(u, geom.w);
  const [x2, y2] = vertexPoint(v, geom.w);
  return { x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
}

function findNearestEdge(event, grid) {
  const boardEl = getBoardEl();
  const rect = boardEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return -1;
  const vbW = grid.w * SNAKE_STEP + SNAKE_PAD * 2;
  const vbH = grid.h * SNAKE_STEP + SNAKE_PAD * 2;
  const px = ((event.clientX - rect.left) / rect.width) * vbW;
  const py = ((event.clientY - rect.top) / rect.height) * vbH;

  let bestEdge = -1;
  let bestDist = 19; // generous hit radius in SVG units
  const { geom } = grid;
  for (let e = 0; e < geom.edgeCount; e++) {
    const { x1, y1, x2, y2 } = edgeEndpoints(e, geom);
    let dist;
    if (y1 === y2) {
      // Horizontal edge
      const clampedX = Math.max(x1, Math.min(x2, px));
      dist = Math.hypot(px - clampedX, py - y1);
      // Avoid ambiguity right on top of a dot when dragging
      if (Math.abs(px - x1) < 8 || Math.abs(px - x2) < 8) dist += 6;
    } else {
      // Vertical edge
      const clampedY = Math.max(y1, Math.min(y2, py));
      dist = Math.hypot(px - x1, py - clampedY);
      if (Math.abs(py - y1) < 8 || Math.abs(py - y2) < 8) dist += 6;
    }
    if (dist < bestDist) {
      bestDist = dist;
      bestEdge = e;
    }
  }
  return bestEdge;
}

let cursorEdge = 0;

export function cleanupSnakeBoard() {
  cancelDragState();
  clearSnakeHighlight();
}

export function setupSnake(grid, onChange, options = {}) {
  const boardEl = getBoardEl();
  cancelDragState();
  clearSnakeHighlight();
  currentGrid = grid;
  currentState = null;
  onChangeCb = onChange;
  hintOptions = options;
  cursorEdge = 0;

  const vbW = grid.w * SNAKE_STEP + SNAKE_PAD * 2;
  const vbH = grid.h * SNAKE_STEP + SNAKE_PAD * 2;
  boardEl.classList.remove('solved');
  boardEl.querySelector('.snake-win-layer')?.remove();
  boardEl.style.setProperty('--ratio', String(vbW / vbH));
  boardEl.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
  boardEl.tabIndex = 0;
  boardEl.setAttribute('aria-description', 'Pfeiltasten zum Wählen einer Kante, Leertaste oder Enter für Schlange, X für Ausschluss.');

  boardEl.onkeydown = event => {
    if (!currentGrid || !onChangeCb || boardEl.classList.contains('solved')) return;
    const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (dirs[event.key]) {
      event.preventDefault();
      const [dx, dy] = dirs[event.key];
      const { geom } = currentGrid;
      const cur = geom.edgeVertices[cursorEdge];
      const [ax, ay] = vertexPoint(cur[0], geom);
      const [bx, by] = vertexPoint(cur[1], geom);
      const cx = (ax + bx) / 2, cy = (ay + by) / 2;
      let best = cursorEdge, bestScore = Infinity;
      for (let e = 0; e < geom.edgeCount; e++) {
        if (e === cursorEdge) continue;
        const [v1, v2] = geom.edgeVertices[e];
        const [x1, y1] = vertexPoint(v1, geom);
        const [x2, y2] = vertexPoint(v2, geom);
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        const proj = (mx - cx) * dx + (my - cy) * dy;
        if (proj <= 1) continue;
        const perp = Math.abs((mx - cx) * dy - (my - cy) * dx);
        const score = proj + perp * 2.5;
        if (score < bestScore) { bestScore = score; best = e; }
      }
      cursorEdge = best;
      drawSnake(currentGrid, currentState, null);
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (hintOptions?.hasHint?.()) { hintOptions.onDismissHint?.(); return; }
      onChangeCb(cursorEdge, { rightClick: false });
    } else if (event.key.toLowerCase() === 'x') {
      event.preventDefault();
      if (hintOptions?.hasHint?.()) { hintOptions.onDismissHint?.(); return; }
      onChangeCb(cursorEdge, { rightClick: true });
    }
  };

  boardEl.oncontextmenu = event => {
    event.preventDefault();
  };

  boardEl.onpointerdown = event => {
    if (!currentGrid || !onChangeCb || boardEl.classList.contains('solved')) return;
    if (highlightActive) {
      event.preventDefault();
      cancelDragState();
      clearSnakeHighlight();
      return;
    }
    if (hintOptions?.hasHint?.()) {
      event.preventDefault();
      cancelDragState();
      hintOptions.onDismissHint?.();
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    const e = findNearestEdge(event, currentGrid);
    if (e < 0) return;
    event.preventDefault();
    cancelDragState();
    boardEl.setPointerCapture?.(event.pointerId);

    if (event.button === 2) {
      const target = onChangeCb(e, { rightClick: true });
      if (target) {
        dragState = {
          pointerId: event.pointerId,
          startEdge: e,
          startX: event.clientX,
          startY: event.clientY,
          rightClick: true,
          committed: true,
          target,
          visited: new Set([e]),
          longPressed: false,
          timer: null,
        };
      }
      return;
    }

    const gesture = {
      pointerId: event.pointerId,
      startEdge: e,
      startX: event.clientX,
      startY: event.clientY,
      rightClick: false,
      committed: false,
      target: null,
      visited: new Set([e]),
      longPressed: false,
      timer: null,
    };
    gesture.timer = setTimeout(() => {
      gesture.timer = null;
      if (dragState !== gesture || gesture.committed || boardEl.classList.contains('solved')) return;
      const segment = findSnakeSegment(currentGrid.geom, currentState?.paths, gesture.startEdge);
      if (!segment) return;
      gesture.longPressed = true;
      applySnakeHighlight(segment);
    }, LONG_PRESS_MS);
    dragState = gesture;
  };

  boardEl.onpointermove = event => {
    if (!dragState || dragState.pointerId !== event.pointerId || !currentGrid || !onChangeCb) return;
    if (boardEl.classList.contains('solved')) {
      cancelDragState();
      return;
    }
    if (dragState.longPressed) return;
    const moved = Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY);
    if (moved > LONG_PRESS_MOVE_TOLERANCE && dragState.timer != null) {
      clearTimeout(dragState.timer);
      dragState.timer = null;
    }
    const e = findNearestEdge(event, currentGrid);
    if (e < 0 || dragState.visited.has(e)) return;
    if (!dragState.committed) {
      if (dragState.timer != null) {
        clearTimeout(dragState.timer);
        dragState.timer = null;
      }
      const target = onChangeCb(dragState.startEdge, { rightClick: dragState.rightClick });
      dragState.committed = true;
      dragState.target = target;
      if (!target || boardEl.classList.contains('solved')) return;
    }
    if (!dragState.target) return;
    dragState.visited.add(e);
    onChangeCb(e, { forcedTarget: dragState.target });
  };

  boardEl.onpointerup = event => {
    if (dragState?.pointerId !== event.pointerId) return;
    const finished = dragState;
    if (finished.timer != null) clearTimeout(finished.timer);
    dragState = null;
    if (finished.longPressed) return;
    if (!finished.committed && currentGrid && onChangeCb && !boardEl.classList.contains('solved')) {
      onChangeCb(finished.startEdge, { rightClick: finished.rightClick });
    }
  };

  const abortDrag = event => {
    if (dragState?.pointerId === event.pointerId) cancelDragState();
  };
  boardEl.onpointercancel = abortDrag;
  boardEl.onlostpointercapture = abortDrag;
}

export function drawSnake(grid, state, hint) {
  const boardEl = getBoardEl();
  const { w, h, geom, clues } = grid;
  currentGrid = grid;
  currentState = state;
  clearSnakeHighlight();
  const pathSet = new Set(state?.paths ?? []);
  const markSet = new Set(state?.marks ?? []);
  const solved = snakeSolved(grid, state);
  const involvedCells = new Set(hint?.cells ?? []);

  const parts = [];

  // 1. Subtle dashed grid guides.
  parts.push('<g class="snake-guides">');
  for (let e = 0; e < geom.edgeCount; e++) {
    const { x1, y1, x2, y2 } = edgeEndpoints(e, geom);
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  parts.push('</g>');

  // 2. Hint cell highlights.
  if (involvedCells.size && !solved) {
    parts.push('<g class="snake-hint-cells">');
    for (const c of involvedCells) {
      const cx = SNAKE_PAD + (c % w) * SNAKE_STEP;
      const cy = SNAKE_PAD + Math.floor(c / w) * SNAKE_STEP;
      parts.push(`<rect x="${cx + 5}" y="${cy + 5}" width="${SNAKE_STEP - 10}" height="${SNAKE_STEP - 10}" rx="10" class="snake-hint-cell"/>`);
    }
    parts.push('</g>');
  }

  // 3. Clue numbers with live completion/excess feedback.
  parts.push('<g class="snake-clues">');
  for (let c = 0; c < geom.cellCount; c++) {
    const val = clues[c];
    if (val === null || val === undefined) continue;
    let on = 0;
    for (const e of geom.cellEdges[c]) if (pathSet.has(e)) on++;
    const cls = on > val ? 'clue-over' : on === val ? 'clue-ok' : '';
    const tx = SNAKE_PAD + (c % w + 0.5) * SNAKE_STEP;
    const ty = SNAKE_PAD + (Math.floor(c / w) + 0.5) * SNAKE_STEP;
    parts.push(`<text x="${tx}" y="${ty}" class="${cls}" dominant-baseline="central" text-anchor="middle">${val}</text>`);
  }
  parts.push('</g>');

  // 4. Placed snake segments (layered dark emerald outline, vibrant emerald body, golden scale dots).
  const segLines = [];
  for (const e of pathSet) {
    const { x1, y1, x2, y2 } = edgeEndpoints(e, geom);
    segLines.push(`M${x1} ${y1}L${x2} ${y2}`);
  }
  if (segLines.length) {
    const d = segLines.join(' ');
    parts.push(`<g class="snake-static-layer">
      <path class="snake-seg-outline" d="${d}"/>
      <path class="snake-seg-body" d="${d}"/>
      <path class="snake-seg-scales" d="${d}"/>
    </g>`);
  }

  // 5. Exclusion marks (×).
  if (markSet.size) {
    parts.push('<g class="snake-marks">');
    for (const e of markSet) {
      const { mx, my } = edgeEndpoints(e, geom);
      parts.push(`<path class="snake-mark" d="M${mx - 5} ${my - 5}l10 10m-10 0 10-10"/>`);
    }
    parts.push('</g>');
  }

  // 6. Hint edge overlay.
  if (hint && hint.edge !== undefined && !solved) {
    const { x1, y1, x2, y2, mx, my } = edgeEndpoints(hint.edge, geom);
    if (hint.include === false) {
      parts.push(`<path class="snake-hint-off" d="M${mx - 6} ${my - 6}l12 12m-12 0 12-12"/>`);
    } else {
      parts.push(`<line class="snake-hint-on" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    }
  }

  // 7. Grid vertex dots.
  parts.push('<g class="snake-dots">');
  for (let v = 0; v < geom.vertexCount; v++) {
    const [vx, vy] = vertexPoint(v, w);
    const active = geom.vertexEdges[v].some(e => pathSet.has(e));
    parts.push(`<circle cx="${vx}" cy="${vy}" r="${active ? 4.1 : 3.4}" class="${active ? 'active' : ''}"/>`);
  }
  parts.push('</g>');

  // 8. Invisible hit targets for accessibility & Playwright/test inspection.
  parts.push('<g class="snake-hits">');
  for (let e = 0; e < geom.edgeCount; e++) {
    const { x1, y1, x2, y2 } = edgeEndpoints(e, geom);
    parts.push(`<line class="snake-hit" data-edge="${e}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  parts.push('</g>');

  if (!solved && cursorEdge >= 0 && cursorEdge < geom.edgeCount) {
    const [v1, v2] = geom.edgeVertices[cursorEdge];
    const [x1, y1] = vertexPoint(v1, geom);
    const [x2, y2] = vertexPoint(v2, geom);
    parts.push(`<path class="snake-cursor" d="M${x1} ${y1}L${x2} ${y2}"/>`);
  }
  boardEl.innerHTML = parts.join('');
  boardEl.classList.toggle('solved', solved);
  return solved;
}
