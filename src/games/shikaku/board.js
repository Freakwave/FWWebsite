import { rectContains, rectsOverlap } from './deductions.js';
import { isShikakuSolved } from './puzzle.js';

const BED_PALETTE = [
  { bg: '#e9f6df', border: '#5c9347', badge: '#386b27' }, // sage/herb
  { bg: '#f3ebfb', border: '#8763b5', badge: '#5d3d8a' }, // lavender
  { bg: '#fff5d9', border: '#d49a2a', badge: '#99670f' }, // sunflower
  { bg: '#fde9e8', border: '#c95c5a', badge: '#943533' }, // strawberry
  { bg: '#e0f5f1', border: '#3d9989', badge: '#226d60' }, // mint
  { bg: '#ffefe0', border: '#d47c38', badge: '#9c4e15' }, // marigold
];

let activeGrid = null;
let boardAction = null;
let boardOpts = {};
let dragStart = null;
let dragCurrent = null;
let dragging = false;
let pointerId = null;

function cellFromPoint(host, grid, clientX, clientY) {
  const rect = host.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = Math.floor(((clientX - rect.left) / rect.width) * grid.w);
  const y = Math.floor(((clientY - rect.top) / rect.height) * grid.h);
  return {
    x: Math.max(0, Math.min(grid.w - 1, x)),
    y: Math.max(0, Math.min(grid.h - 1, y)),
  };
}

function normalizedRect(a, b) {
  return {
    x1: Math.min(a.x, b.x),
    y1: Math.min(a.y, b.y),
    x2: Math.max(a.x, b.x),
    y2: Math.max(a.y, b.y),
  };
}

function updatePreview(host, grid) {
  let preview = host.querySelector('.shikaku-preview');
  if (!dragging || !dragStart || !dragCurrent) {
    if (preview) preview.remove();
    return;
  }
  if (!preview) {
    preview = document.createElement('div');
    preview.className = 'shikaku-preview';
    host.appendChild(preview);
  }
  const r = normalizedRect(dragStart, dragCurrent);
  const area = (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1);
  preview.style.left = `${(r.x1 / grid.w) * 100}%`;
  preview.style.top = `${(r.y1 / grid.h) * 100}%`;
  preview.style.width = `${((r.x2 - r.x1 + 1) / grid.w) * 100}%`;
  preview.style.height = `${((r.y2 - r.y1 + 1) / grid.h) * 100}%`;
  preview.textContent = String(area);
}

export function setupShikaku(grid, onAction, options = {}) {
  activeGrid = grid;
  boardAction = onAction;
  boardOpts = options;
  dragStart = null;
  dragCurrent = null;
  dragging = false;
  pointerId = null;

  const host = document.querySelector('#shikakuGrid');
  if (!host) return;
  host.style.setProperty('--cols', String(grid.w));
  host.style.setProperty('--rows', String(grid.h));
  host.classList.remove('solved');

  const clueMap = new Map(grid.clues.map(c => [c.cell, c]));
  const frag = document.createDocumentFragment();

  for (let i = 0; i < grid.n; i++) {
    const x = i % grid.w;
    const y = Math.floor(i / grid.w);
    const cell = document.createElement('div');
    cell.className = 'shikaku-cell';
    cell.dataset.cell = String(i);
    const clue = clueMap.get(i);
    if (clue) {
      cell.classList.add('has-clue');
      cell.innerHTML = `<span class="shikaku-num">${clue.area}</span>`;
      cell.setAttribute('aria-label', `Beet-Zahl ${clue.area}, Spalte ${x + 1}, Zeile ${y + 1}`);
    } else {
      cell.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}`);
    }
    frag.appendChild(cell);
  }

  const rectLayer = document.createElement('div');
  rectLayer.className = 'shikaku-rects';
  rectLayer.setAttribute('aria-hidden', 'true');
  frag.appendChild(rectLayer);

  host.replaceChildren(frag);

  host.onpointerdown = e => {
    if (e.button === 2 || host.classList.contains('solved')) return;
    if (boardOpts.hasHint?.()) {
      boardOpts.onDismissHint?.();
      return;
    }
    const pos = cellFromPoint(host, grid, e.clientX, e.clientY);
    if (!pos) return;
    e.preventDefault();
    pointerId = e.pointerId;
    host.setPointerCapture?.(e.pointerId);
    dragStart = pos;
    dragCurrent = pos;
    dragging = true;
    updatePreview(host, grid);
  };

  host.onpointermove = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    const pos = cellFromPoint(host, grid, e.clientX, e.clientY);
    if (!pos) return;
    if (pos.x !== dragCurrent.x || pos.y !== dragCurrent.y) {
      dragCurrent = pos;
      updatePreview(host, grid);
    }
  };

  const finishDrag = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    const start = dragStart;
    const end = cellFromPoint(host, grid, e.clientX, e.clientY) ?? dragCurrent;
    dragging = false;
    dragStart = null;
    dragCurrent = null;
    pointerId = null;
    updatePreview(host, grid);

    const r = normalizedRect(start, end);
    const isSingleTap = r.x1 === r.x2 && r.y1 === r.y2;
    boardAction?.(isSingleTap ? { type: 'tap', x: r.x1, y: r.y1 } : { type: 'add', rect: r });
  };

  host.onpointerup = finishDrag;
  host.onpointercancel = () => {
    dragging = false;
    dragStart = null;
    dragCurrent = null;
    pointerId = null;
    updatePreview(host, grid);
  };
}

export function drawShikaku(grid, playerRects, hint = null) {
  const host = document.querySelector('#shikakuGrid');
  if (!host) return false;

  const solved = isShikakuSolved(grid, playerRects);
  host.classList.toggle('solved', solved);

  const clueAt = new Int16Array(grid.n).fill(-1);
  grid.clues.forEach((c, i) => { clueAt[c.cell] = i; });

  const rectLayer = host.querySelector('.shikaku-rects');
  if (rectLayer) {
    const frag = document.createDocumentFragment();
    playerRects.forEach((r, idx) => {
      const inside = [];
      for (let y = r.y1; y <= r.y2; y++) {
        for (let x = r.x1; x <= r.x2; x++) {
          const ci = clueAt[y * grid.w + x];
          if (ci !== -1) inside.push(ci);
        }
      }
      const area = (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1);
      const valid = inside.length === 1 && grid.clues[inside[0]].area === area;
      const paletteIdx = (inside.length === 1 ? inside[0] : idx) % BED_PALETTE.length;
      const pal = BED_PALETTE[paletteIdx];

      const box = document.createElement('div');
      box.className = `shikaku-bed${valid ? ' is-valid' : ' is-invalid'}`;
      box.style.left = `${(r.x1 / grid.w) * 100}%`;
      box.style.top = `${(r.y1 / grid.h) * 100}%`;
      box.style.width = `${((r.x2 - r.x1 + 1) / grid.w) * 100}%`;
      box.style.height = `${((r.y2 - r.y1 + 1) / grid.h) * 100}%`;
      box.style.setProperty('--bed-bg', pal.bg);
      box.style.setProperty('--bed-border', pal.border);
      if (solved) box.style.setProperty('--step', String(idx));
      frag.appendChild(box);
    });

    if (hint?.rect) {
      const hr = hint.rect;
      const hintBox = document.createElement('div');
      hintBox.className = 'shikaku-hint-rect';
      hintBox.style.left = `${(hr.x1 / grid.w) * 100}%`;
      hintBox.style.top = `${(hr.y1 / grid.h) * 100}%`;
      hintBox.style.width = `${((hr.x2 - hr.x1 + 1) / grid.w) * 100}%`;
      hintBox.style.height = `${((hr.y2 - hr.y1 + 1) / grid.h) * 100}%`;
      frag.appendChild(hintBox);
    }

    rectLayer.replaceChildren(frag);
  }

  // Highlight clue cells & solved/covered state
  const relatedSet = new Set(hint?.related ?? []);
  for (const el of host.querySelectorAll('.shikaku-cell')) {
    const idx = Number(el.dataset.cell);
    const x = idx % grid.w;
    const y = Math.floor(idx / grid.w);
    const ownerRect = playerRects.find(r => rectContains(r, x, y));
    el.classList.toggle('is-covered', !!ownerRect);
    el.classList.toggle('suggested', relatedSet.has(idx));
  }

  return solved;
}

export function applyShikakuAction(grid, state, action) {
  if (state.solved || !action) return null;
  const rects = state.rects ?? [];

  if (action.type === 'tap') {
    const hitIdx = rects.findIndex(r => rectContains(r, action.x, action.y));
    if (hitIdx === -1) return null;
    const nextRects = rects.filter((_, i) => i !== hitIdx);
    return { prev: { rects }, next: { rects: nextRects } };
  }

  if (action.type === 'add' && action.rect) {
    const r = action.rect;
    // Replace any overlapping existing rectangles cleanly
    const nextRects = rects.filter(existing => !rectsOverlap(existing, r));
    nextRects.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 });
    return { prev: { rects }, next: { rects: nextRects } };
  }

  return null;
}

export function cleanupShikakuBoard() {
  activeGrid = null;
  boardAction = null;
  boardOpts = {};
  dragStart = null;
  dragCurrent = null;
  dragging = false;
  pointerId = null;
}
