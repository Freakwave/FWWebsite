import { akariOrtho } from './deductions.js';
import { akariError, computeAkariLighting, isAkariSolved } from './puzzle.js';

const LANTERN_SVG = `<svg class="akari-svg" viewBox="0 0 36 36" aria-hidden="true">
  <circle cx="18" cy="18" r="14" fill="#ffe794" opacity=".45"/>
  <path d="M13 8.5h10l-1.5 3h-7Z" fill="#6b4b2a"/>
  <rect x="11.5" y="11" width="13" height="14.5" rx="3.5" fill="#ffd45c" stroke="#a65b14" stroke-width="1.6"/>
  <path d="M18 13.8q3 3.6 0 7.2q-3-3.6 0-7.2Z" fill="#fffaf0"/>
  <rect x="13" y="25.2" width="10" height="3" rx="1.2" fill="#6b4b2a"/>
  <path d="M18 4.8v3.7" stroke="#6b4b2a" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

let boardAction = null;
let boardOpts = {};

export function setupAkari(grid, onAction, options = {}) {
  boardAction = onAction;
  boardOpts = options;

  const host = document.querySelector('#akariGrid');
  if (!host) return;
  host.style.setProperty('--cols', String(grid.w));
  host.style.setProperty('--rows', String(grid.h));
  host.classList.remove('solved');

  const frag = document.createDocumentFragment();
  for (let i = 0; i < grid.n; i++) {
    const x = i % grid.w;
    const y = Math.floor(i / grid.w);
    const wv = grid.walls[i];

    if (wv !== -2) {
      const wall = document.createElement('div');
      wall.className = 'akari-cell is-wall';
      wall.dataset.cell = String(i);
      if (wv >= 0) {
        wall.classList.add('has-clue');
        wall.textContent = String(wv);
        wall.setAttribute('aria-label', `Mauer mit Zahl ${wv}, Spalte ${x + 1}, Zeile ${y + 1}`);
      } else {
        wall.setAttribute('aria-label', `Mauer, Spalte ${x + 1}, Zeile ${y + 1}`);
      }
      frag.appendChild(wall);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'akari-cell is-open';
      btn.dataset.cell = String(i);
      btn.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: unbeleuchtet`);
      btn.addEventListener('click', e => {
        e.preventDefault();
        if (boardOpts.hasHint?.()) {
          boardOpts.onDismissHint?.();
          return;
        }
        boardAction?.(i, 1);
      });
      btn.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (boardOpts.hasHint?.()) {
          boardOpts.onDismissHint?.();
          return;
        }
        boardAction?.(i, -1);
      });
      frag.appendChild(btn);
    }
  }

  host.replaceChildren(frag);
}

export function drawAkari(grid, playerCells, hint = null) {
  const host = document.querySelector('#akariGrid');
  if (!host) return false;

  const solved = isAkariSolved(grid, playerCells);
  const { lit, conflicting } = computeAkariLighting(grid, playerCells);
  const relatedSet = new Set(hint?.related ?? []);

  host.classList.toggle('solved', solved);

  for (const el of host.querySelectorAll('.akari-cell')) {
    const idx = Number(el.dataset.cell);
    const x = idx % grid.w;
    const y = Math.floor(idx / grid.w);
    const wv = grid.walls[idx];

    el.classList.toggle('suggested', hint != null && (hint.cell === idx || relatedSet.has(idx)));
    el.classList.toggle('hint-target', hint?.cell === idx);
    el.classList.toggle('hint-l', hint?.cell === idx && hint?.value === 'L');
    el.classList.toggle('hint-x', hint?.cell === idx && hint?.value === 'X');

    if (wv !== -2) {
      if (wv >= 0) {
        let cnt = 0;
        for (const nb of akariOrtho(grid.w, grid.h, idx)) {
          if (playerCells[nb] === 'L') cnt++;
        }
        el.classList.toggle('complete', cnt === wv);
        el.classList.toggle('excess', cnt > wv);
      }
      continue;
    }

    const val = playerCells[idx] ?? '';
    const isLit = lit[idx] === 1;
    const isConflict = conflicting.has(idx);

    el.disabled = solved;
    el.classList.toggle('is-lantern', val === 'L');
    el.classList.toggle('is-mark', val === 'X');
    el.classList.toggle('is-lit', isLit);
    el.classList.toggle('is-conflict', isConflict);

    if (val === 'L') {
      if (!el.querySelector('.akari-svg')) el.innerHTML = LANTERN_SVG;
      el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: Laterne${isConflict ? ' (Konflikt)' : ''}`);
    } else if (val === 'X') {
      el.textContent = '×';
      el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: markiert (${isLit ? 'beleuchtet' : 'unbeleuchtet'})`);
    } else {
      el.textContent = '';
      el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: ${isLit ? 'beleuchtet' : 'unbeleuchtet'}`);
    }

    if (solved) {
      el.style.setProperty('--step', String(x + y));
    }
  }

  return solved;
}

export function cleanupAkariBoard() {
  boardAction = null;
  boardOpts = {};
}
