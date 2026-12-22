import { snakeSolved } from './snake.js';

export const SNAKE_STEP = 50;
export const SNAKE_PAD = 24;

const boardEl = document.querySelector('#snakeBoard');
const toolsEl = document.querySelector('#snakeTools');

let currentGrid = null;
let currentTool = 'path'; // 'path' | 'mark'
let onChangeCb = null;
let dragState = null;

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

function renderTools() {
  if (!toolsEl) return;
  toolsEl.innerHTML = `
    <button type="button" data-tool="path" aria-pressed="${currentTool === 'path'}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17C8 17 8 7 12 7s4 10 8 10" stroke="#189e6e" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="19" cy="17" r="2.2" fill="#f6c952" stroke="none"/></svg>
      Schlange
    </button>
    <button type="button" data-tool="mark" aria-pressed="${currentTool === 'mark'}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="#d35c40" stroke-width="2.6" stroke-linecap="round"/></svg>
      × Ausschließen
    </button>
  `;
  for (const btn of toolsEl.querySelectorAll('button')) {
    btn.onclick = () => {
      currentTool = btn.dataset.tool;
      renderTools();
    };
  }
}

export function setupSnake(grid, onChange) {
  currentGrid = grid;
  onChangeCb = onChange;
  currentTool = 'path';
  dragState = null;

  const vbW = grid.w * SNAKE_STEP + SNAKE_PAD * 2;
  const vbH = grid.h * SNAKE_STEP + SNAKE_PAD * 2;
  boardEl.classList.remove('solved');
  boardEl.querySelector('.snake-win-layer')?.remove();
  boardEl.style.setProperty('--ratio', String(vbW / vbH));
  boardEl.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);

  renderTools();

  boardEl.oncontextmenu = event => {
    event.preventDefault();
  };

  boardEl.onpointerdown = event => {
    if (!currentGrid || !onChangeCb || boardEl.classList.contains('solved')) return;
    if (event.button !== 0 && event.button !== 2) return;
    const e = findNearestEdge(event, currentGrid);
    if (e < 0) return;
    event.preventDefault();
    const isMark = event.button === 2 || currentTool === 'mark';
    const action = onChangeCb(e, isMark ? 'mark' : 'path', null);
    if (action) {
      boardEl.setPointerCapture?.(event.pointerId);
      dragState = {
        pointerId: event.pointerId,
        mode: isMark ? 'mark' : 'path',
        action, // 'add' | 'remove'
        visited: new Set([e]),
      };
    }
  };

  boardEl.onpointermove = event => {
    if (!dragState || dragState.pointerId !== event.pointerId || !currentGrid || !onChangeCb) return;
    if (boardEl.classList.contains('solved')) {
      dragState = null;
      return;
    }
    const e = findNearestEdge(event, currentGrid);
    if (e < 0 || dragState.visited.has(e)) return;
    dragState.visited.add(e);
    onChangeCb(e, dragState.mode, dragState.action);
  };

  const endDrag = event => {
    if (dragState?.pointerId === event.pointerId) dragState = null;
  };
  boardEl.onpointerup = endDrag;
  boardEl.onpointercancel = endDrag;
  boardEl.onlostpointercapture = endDrag;
}

export function drawSnake(grid, state, hint) {
  const { w, h, geom, clues } = grid;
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

  boardEl.innerHTML = parts.join('');
  boardEl.classList.toggle('solved', solved);
  if (toolsEl) toolsEl.hidden = solved;
  return solved;
}
