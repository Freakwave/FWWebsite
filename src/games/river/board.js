import { edge } from './puzzle.js';
import {
  LONG_PRESS_MOVE_TOLERANCE,
  LONG_PRESS_MS,
  findRiverSegment,
} from '../../shared/segment-highlight.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const getBoardEl = () => document.querySelector('#board');

let currentGrid = null;
let currentState = null;
let currentOnChange = null;
let currentOptions = {};
let gesture = null;
let cursor = 0;
let highlightActive = false;

export function clearRiverHighlight() {
  highlightActive = false;
  const board = getBoardEl();
  if (!board) return;
  board.classList.remove('highlighting');
  board.querySelector('.river-highlight-layer')?.remove();
  for (const el of board.querySelectorAll('.stream.segment-highlight')) {
    el.classList.remove('segment-highlight');
  }
}

function applyRiverHighlight(segment) {
  const board = getBoardEl();
  if (!board || !currentGrid || !segment?.edges?.size) return;
  clearRiverHighlight();
  const { w } = currentGrid;
  const x = i => (i % w) * 50 + 25;
  const y = i => Math.floor(i / w) * 50 + 25;
  const segLines = [];
  for (const id of segment.edges) {
    const [a, b] = id.split(':').map(Number);
    segLines.push(`M${x(a)} ${y(a)}L${x(b)} ${y(b)}`);
    board.querySelector(`.stream[data-edge="${id}"]`)?.classList.add('segment-highlight');
  }
  const layer = document.createElementNS(SVG_NS, 'g');
  layer.setAttribute('class', 'river-highlight-layer');
  const glow = document.createElementNS(SVG_NS, 'path');
  glow.setAttribute('class', 'river-hl-glow');
  glow.setAttribute('d', segLines.join(' '));
  layer.append(glow);
  const firstStream = board.querySelector('.stream');
  if (firstStream) board.insertBefore(layer, firstStream);
  else board.append(layer);
  board.classList.add('highlighting');
  highlightActive = true;
}

export function cancelRiverGesture(clearHighlight = true) {
  if (gesture?.timer != null) clearTimeout(gesture.timer);
  gesture = null;
  if (clearHighlight) clearRiverHighlight();
}

function pointerPosition(board, event) {
  const rect = board.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * currentGrid.w;
  const y = ((event.clientY - rect.top) / rect.height) * currentGrid.h;
  if (x < 0 || x >= currentGrid.w || y < 0 || y >= currentGrid.h) return null;
  return { x, y, cell: Math.floor(y) * currentGrid.w + Math.floor(x) };
}

export function setupRiver(grid, onChange, options = {}) {
  const board = getBoardEl();
  cancelRiverGesture(true);
  currentGrid = grid;
  currentState = null;
  currentOnChange = onChange;
  currentOptions = options;
  cursor = grid.cells.find(i => !grid.islands.has(i)) ?? 0;

  if (!board) return;
  board.classList.remove('solved');
  board.style.setProperty('--ratio', grid.w / grid.h);
  board.setAttribute('viewBox', `0 0 ${grid.w * 50} ${grid.h * 50}`);

  board.oncontextmenu = event => {
    event.preventDefault();
  };

  board.onpointerdown = event => {
    if (!currentGrid || !currentState || currentState.solved) return;
    if (highlightActive) {
      event.preventDefault();
      cancelRiverGesture(true);
      return;
    }
    if (currentOptions.hasHint?.()) {
      event.preventDefault();
      currentOptions.onDismissHint?.();
      return;
    }
    const point = pointerPosition(board, event);
    if (!point || gesture || event.button !== 0) return;
    board.setPointerCapture(event.pointerId);
    const currentGesture = {
      ...point,
      clientX: event.clientX,
      clientY: event.clientY,
      pointer: event.pointerId,
      moved: false,
      longPressed: false,
      timer: null,
    };
    currentGesture.timer = setTimeout(() => {
      currentGesture.timer = null;
      if (gesture !== currentGesture || currentGesture.moved || currentState?.solved) return;
      const segment = findRiverSegment(currentState.paths, currentGesture.cell);
      if (!segment) return;
      currentGesture.longPressed = true;
      applyRiverHighlight(segment);
    }, LONG_PRESS_MS);
    gesture = currentGesture;
    cursor = point.cell;
  };

  board.onpointermove = event => {
    if (gesture?.pointer !== event.pointerId || !currentGrid || !currentState || currentState.solved) return;
    if (gesture.longPressed) return;
    if (
      gesture.timer != null &&
      Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) > LONG_PRESS_MOVE_TOLERANCE
    ) {
      clearTimeout(gesture.timer);
      gesture.timer = null;
    }
    const point = pointerPosition(board, event);
    if (!point || point.cell === gesture.cell) return;
    if (gesture.timer != null) {
      clearTimeout(gesture.timer);
      gesture.timer = null;
    }
    gesture.moved = true;
    const dx = Math.floor(point.x) - (gesture.cell % currentGrid.w);
    const dy = Math.floor(point.y) - Math.floor(gesture.cell / currentGrid.w);
    if (dx && dy) return;
    const step = Math.sign(dx) || Math.sign(dy) * currentGrid.w;
    while (gesture.cell !== point.cell && !currentState?.solved) {
      const a = gesture.cell;
      cursor = gesture.cell += step;
      const id = edge(a, cursor);
      if (currentGrid.links[a].includes(id)) currentOnChange?.(id, false);
    }
  };

  board.onpointerup = event => {
    if (gesture?.pointer !== event.pointerId || !currentGrid) return;
    if (gesture.timer != null) {
      clearTimeout(gesture.timer);
      gesture.timer = null;
    }
    if (gesture.longPressed) {
      gesture = null;
      return;
    }
    board.onpointermove(event);
    const { x, y, cell, moved } = gesture;
    gesture = null;
    if (moved) return;
    const dx = (x % 1) - 0.5;
    const dy = (y % 1) - 0.5;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.2) return;
    const next = cell + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * currentGrid.w);
    const id = edge(cell, next);
    if (currentGrid.links[cell].includes(id)) currentOnChange?.(id, true);
  };

  board.onpointercancel = event => {
    if (gesture?.pointer === event.pointerId) cancelRiverGesture(false);
  };

  board.onlostpointercapture = event => {
    if (gesture?.pointer === event.pointerId) cancelRiverGesture(false);
  };

  board.onkeydown = event => {
    if (!currentGrid || !currentState || currentState.solved) return;
    const step = {
      ArrowUp: -currentGrid.w,
      ArrowDown: currentGrid.w,
      ArrowLeft: -1,
      ArrowRight: 1,
    }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = cursor + step;
    if (
      next < 0 ||
      next >= currentGrid.cells.length ||
      Math.abs((next % currentGrid.w) - (cursor % currentGrid.w)) > 1
    ) {
      return;
    }
    const id = edge(cursor, next);
    const allowed = currentGrid.links[cursor].includes(id) && !currentGrid.walls.has(id);
    cursor = next;
    if (allowed && (event.shiftKey || event.altKey)) currentOnChange?.(id, event.altKey);
    else drawRiver(currentGrid, currentState, null);
  };
}

export function drawRiver(grid, state, hint = null) {
  const board = getBoardEl();
  currentGrid = grid;
  currentState = state;
  clearRiverHighlight();
  const { w, h, cells, edges, walls, islands, solution } = grid;
  const x = i => (i % w) * 50 + 25;
  const y = i => Math.floor(i / w) * 50 + 25;
  const line = (a, b, kind, id) =>
    `<path class="${kind}"${id ? ` data-edge="${id}"` : ''} d="M${x(a)} ${y(a)}L${x(b)} ${y(b)}"/>`;
  const parts = [];
  for (const i of cells) {
    if (i % w === 0 && i) parts.push(`<path d="M0 ${y(i) - 25}h${w * 50}"/>`);
    if (i && i < w) parts.push(`<path d="M${x(i) - 25} 0v${h * 50}"/>`);
    if (islands.has(i)) {
      parts.push(
        `<g transform="translate(${x(i)} ${y(i)})"><rect x="-23" y="-23" width="46" height="46" rx="12" fill="#b9e49a"/><path d="M-12 11 -6 1H-9L0-15 9 1H6L12 11Z" fill="#248363"/></g>`,
      );
    } else {
      parts.push(`<circle cx="${x(i)}" cy="${y(i)}" r="2" fill="#aec9ce"/>`);
    }
  }
  for (const { id, a, b } of edges) {
    const origin = `M${(x(a) + x(b)) / 2} ${(y(a) + y(b)) / 2}`;
    if (walls.has(id)) parts.push(`<path class="wall" d="${origin}${b - a === 1 ? 'm0-22v44' : 'm-22 0h44'}"/>`);
    if (state.marks.includes(id)) parts.push(`<path class="mark" d="${origin}m-5-5 10 10m-10 0 10-10"/>`);
    if (state.paths.includes(id)) parts.push(line(a, b, 'stream', id));
  }
  if (hint) {
    for (const cell of hint.cells ?? [hint.cell]) {
      parts.push(`<circle cx="${x(cell)}" cy="${y(cell)}" r="16" class="hint-origin"/>`);
    }
    if (hint.include === false) {
      const mx = (x(hint.cell) + x(hint.next)) / 2;
      const my = (y(hint.cell) + y(hint.next)) / 2;
      parts.push(`<path class="suggestion-exclude" d="M${mx - 6} ${my - 6}l12 12m-12 0 12-12"/>`);
    } else {
      parts.push(line(hint.cell, hint.next, 'suggestion'));
    }
  }
  parts.push(`<rect class="cursor" x="${x(cursor) - 21}" y="${y(cursor) - 21}" width="42" height="42" rx="9"/>`);
  if (board) {
    board.innerHTML = parts.join('');
  }
  const solved = state.paths.length === solution.size && state.paths.every(id => solution.has(id));
  board?.classList.toggle('solved', solved);
  return solved;
}
