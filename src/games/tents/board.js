import { orthoNeighbors, touchNeighbors } from './deductions.js';
import { isTentsSolved } from './puzzle.js';

function computeVisibleTentConflicts(grid, playerCells) {
  const { w, h, n, treeSet } = grid;
  const placedTents = [];
  for (let i = 0; i < n; i++) {
    if (!treeSet.has(i) && playerCells[i] === 'T') placedTents.push(i);
  }
  const tentSet = new Set(placedTents);
  const conflicting = new Set();
  for (const idx of placedTents) {
    for (const nb of touchNeighbors(w, h, idx)) {
      if (tentSet.has(nb)) {
        conflicting.add(idx);
        conflicting.add(nb);
      }
    }
    if (!orthoNeighbors(w, h, idx).some(nb => treeSet.has(nb))) {
      conflicting.add(idx);
    }
  }
  return conflicting;
}

const TREE_SVG = `<svg class="tents-svg" viewBox="0 0 36 36" aria-hidden="true">
  <ellipse cx="18" cy="31.5" rx="9" ry="2.6" fill="#2d5f3e" opacity=".28"/>
  <rect x="15.5" y="24" width="5" height="7.5" rx="1.4" fill="#7c4e2d"/>
  <path d="M18 4.5 9.5 16h3.2L8 25.5h20L23.3 16h3.2Z" fill="#2d7a4f" stroke="#1c5436" stroke-width="1.3" stroke-linejoin="round"/>
  <path d="M18 6 12.2 14.8h2.6L11 23.2h7Z" fill="#3c9661" opacity=".65"/>
</svg>`;

const TENT_SVG = `<svg class="tents-svg" viewBox="0 0 36 36" aria-hidden="true">
  <ellipse cx="18" cy="30.8" rx="11.5" ry="2.8" fill="#5e3d1c" opacity=".25"/>
  <path d="M18 6.5 5.5 29h25Z" fill="#f0832b" stroke="#a64812" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M18 6.5 11.2 29h13.6Z" fill="#ff9f43"/>
  <path d="M18 17.5 14 29h8Z" fill="#462b1c"/>
  <path d="M18 6.5v11" stroke="#ffe7be" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>
  <path d="M18 6.5 16.5 3.6M18 6.5l1.5-2.9" stroke="#a64812" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

let activeGrid = null;
let boardAction = null;
let boardOpts = {};

export function setupTents(grid, onAction, options = {}) {
  activeGrid = grid;
  boardAction = onAction;
  boardOpts = options;

  const host = document.querySelector('#tentsGrid');
  if (!host) return;
  host.style.setProperty('--cols', String(grid.w));
  host.style.setProperty('--rows', String(grid.h));
  host.classList.remove('solved');

  const frag = document.createDocumentFragment();

  // Top row: column clues + empty corner
  for (let x = 0; x < grid.w; x++) {
    const clue = document.createElement('div');
    clue.className = 'tents-clue tents-col-clue';
    clue.dataset.col = String(x);
    clue.style.gridColumn = String(x + 1);
    clue.style.gridRow = '1';
    clue.textContent = String(grid.colClues[x]);
    clue.setAttribute('aria-label', `Spalte ${x + 1}: ${grid.colClues[x]} Zelte`);
    frag.appendChild(clue);
  }
  const corner = document.createElement('div');
  corner.className = 'tents-corner';
  corner.style.gridColumn = String(grid.w + 1);
  corner.style.gridRow = '1';
  corner.setAttribute('aria-hidden', 'true');
  frag.appendChild(corner);

  // Rows: w cells + 1 row clue
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const idx = y * grid.w + x;
      if (grid.treeSet.has(idx)) {
        const treeEl = document.createElement('div');
        treeEl.className = 'tents-cell is-tree';
        treeEl.dataset.cell = String(idx);
        treeEl.style.gridColumn = String(x + 1);
        treeEl.style.gridRow = String(y + 2);
        treeEl.innerHTML = TREE_SVG;
        treeEl.setAttribute('aria-label', `Baum, Spalte ${x + 1}, Zeile ${y + 1}`);
        frag.appendChild(treeEl);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tents-cell';
        btn.dataset.cell = String(idx);
        btn.style.gridColumn = String(x + 1);
        btn.style.gridRow = String(y + 2);
        btn.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: offen`);
        btn.addEventListener('click', e => {
          e.preventDefault();
          if (boardOpts.hasHint?.()) {
            boardOpts.onDismissHint?.();
            return;
          }
          boardAction?.(idx, 1);
        });
        btn.addEventListener('contextmenu', e => {
          e.preventDefault();
          if (boardOpts.hasHint?.()) {
            boardOpts.onDismissHint?.();
            return;
          }
          boardAction?.(idx, -1);
        });
        frag.appendChild(btn);
      }
    }
    const rowClue = document.createElement('div');
    rowClue.className = 'tents-clue tents-row-clue';
    rowClue.dataset.row = String(y);
    rowClue.style.gridColumn = String(grid.w + 1);
    rowClue.style.gridRow = String(y + 2);
    rowClue.textContent = String(grid.rowClues[y]);
    rowClue.setAttribute('aria-label', `Zeile ${y + 1}: ${grid.rowClues[y]} Zelte`);
    frag.appendChild(rowClue);
  }

  host.replaceChildren(frag);
}

export function drawTents(grid, playerCells, hint = null) {
  const host = document.querySelector('#tentsGrid');
  if (!host) return false;

  const solved = isTentsSolved(grid, playerCells);
  const conflicting = solved ? new Set() : computeVisibleTentConflicts(grid, playerCells);
  const relatedSet = new Set(hint?.related ?? []);

  host.classList.toggle('solved', solved);

  // Update row & column clue states
  const rowCounts = new Array(grid.h).fill(0);
  const colCounts = new Array(grid.w).fill(0);
  for (let i = 0; i < grid.n; i++) {
    if (playerCells[i] === 'T') {
      rowCounts[Math.floor(i / grid.w)]++;
      colCounts[i % grid.w]++;
    }
  }

  for (const el of host.querySelectorAll('.tents-col-clue')) {
    const x = Number(el.dataset.col);
    el.classList.toggle('complete', colCounts[x] === grid.colClues[x]);
    el.classList.toggle('excess', colCounts[x] > grid.colClues[x]);
  }
  for (const el of host.querySelectorAll('.tents-row-clue')) {
    const y = Number(el.dataset.row);
    el.classList.toggle('complete', rowCounts[y] === grid.rowClues[y]);
    el.classList.toggle('excess', rowCounts[y] > grid.rowClues[y]);
  }

  // Update cells
  for (const el of host.querySelectorAll('.tents-cell')) {
    const idx = Number(el.dataset.cell);
    const x = idx % grid.w;
    const y = Math.floor(idx / grid.w);
    const isTree = grid.treeSet.has(idx);
    const val = isTree ? '' : (playerCells[idx] ?? '');

    el.classList.toggle('is-tent', val === 'T');
    el.classList.toggle('is-grass', val === 'X');
    el.classList.toggle('suggested', hint != null && (hint.cell === idx || relatedSet.has(idx)));
    el.classList.toggle('hint-target', hint?.cell === idx);
    el.classList.toggle('hint-t', hint?.cell === idx && hint?.value === 'T');
    el.classList.toggle('hint-x', hint?.cell === idx && hint?.value === 'X');
    el.classList.toggle('is-conflict', Boolean(!hint && conflicting.has(idx) && val === 'T'));

    if (!isTree) {
      el.disabled = solved;
      if (val === 'T') {
        if (!el.querySelector('.tents-svg')) el.innerHTML = TENT_SVG;
        el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: Zelt`);
      } else if (val === 'X') {
        el.textContent = '×';
        el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: Gras`);
      } else {
        el.textContent = '';
        el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: offen`);
      }
      if (solved && val === 'T') {
        el.style.setProperty('--step', String(Math.floor(idx / grid.w) + (idx % grid.w)));
      }
    }
  }

  return solved;
}

export function cleanupTentsBoard() {
  activeGrid = null;
  boardAction = null;
  boardOpts = {};
}
