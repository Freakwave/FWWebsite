import { computeKuromasuState, isKuromasuSolved } from './puzzle.js';

export const HAY_BALE_SVG = `<svg class="kuromasu-svg" viewBox="0 0 36 36" aria-hidden="true">
  <ellipse cx="18" cy="30.5" rx="12" ry="3.2" fill="#5e471b" opacity=".28"/>
  <circle cx="18" cy="18.5" r="12.2" fill="#e5a933" stroke="#996314" stroke-width="1.5"/>
  <circle cx="18" cy="18.5" r="9.4" fill="#f5ca54"/>
  <path d="M18 18.5m-6.6 0a6.6 6.6 0 1 1 13.2 0a4.6 4.6 0 1 1-9.2 0a2.5 2.5 0 1 1 5 0" fill="none" stroke="#b57819" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M8.5 13.5q9.5-3.2 19 0M8.5 23.5q9.5 3.2 19 0" fill="none" stroke="#a6641e" stroke-width="1.4" stroke-linecap="round" opacity=".82"/>
  <path d="M9.5 11.2l-2.4-1.4M27 12.2l2.6-1.1M26.5 25l2.5 1.3" stroke="#d99626" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

export function sheepClueSvg(num) {
  return `<svg class="kuromasu-svg kuromasu-sheep-svg" viewBox="0 0 36 36" aria-hidden="true">
    <ellipse cx="18" cy="32" rx="11" ry="2.6" fill="#2d5a2b" opacity=".22"/>
    <rect x="11.5" y="25.5" width="2.8" height="5.5" rx="1.2" fill="#3a332d"/>
    <rect x="21.7" y="25.5" width="2.8" height="5.5" rx="1.2" fill="#3a332d"/>
    <ellipse cx="7.5" cy="13.5" rx="3.4" ry="2.1" transform="rotate(-24 7.5 13.5)" fill="#3a332d"/>
    <ellipse cx="28.5" cy="13.5" rx="3.4" ry="2.1" transform="rotate(24 28.5 13.5)" fill="#3a332d"/>
    <g fill="#ffffff" stroke="#5c6e55" stroke-width="1.25">
      <circle cx="11.5" cy="13.5" r="5.4"/>
      <circle cx="24.5" cy="13.5" r="5.4"/>
      <circle cx="18" cy="10.5" r="6"/>
      <circle cx="10.8" cy="20.5" r="5.5"/>
      <circle cx="25.2" cy="20.5" r="5.5"/>
      <circle cx="18" cy="23.5" r="5.8"/>
    </g>
    <circle cx="18" cy="17.8" r="8.6" fill="#ffffff"/>
    <circle cx="14.2" cy="8.8" r="1.15" fill="#3a332d"/>
    <circle cx="21.8" cy="8.8" r="1.15" fill="#3a332d"/>
    <text x="18" y="18.4" text-anchor="middle" dominant-baseline="central" font-family="Nunito, system-ui, sans-serif" font-size="${num >= 10 ? 11.5 : 13}" font-weight="800" fill="#1e3c24" stroke="none">${num}</text>
  </svg>`;
}

let boardAction = null;
let boardOpts = {};

export function setupKuromasu(grid, onAction, options = {}) {
  boardAction = onAction;
  boardOpts = options;

  const host = document.querySelector('#kuromasuGrid');
  if (!host) return;
  host.style.setProperty('--cols', String(grid.w));
  host.style.setProperty('--rows', String(grid.h));
  host.classList.remove('solved');

  const frag = document.createDocumentFragment();
  for (let i = 0; i < grid.n; i++) {
    const x = i % grid.w;
    const y = Math.floor(i / grid.w);
    const clue = grid.clues[i];

    if (clue > 0) {
      const el = document.createElement('div');
      el.className = 'kuromasu-cell is-clue';
      el.dataset.cell = String(i);
      el.innerHTML = sheepClueSvg(clue);
      el.setAttribute('aria-label', `Schäfchen mit Zahl ${clue}, Spalte ${x + 1}, Zeile ${y + 1}`);
      frag.appendChild(el);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kuromasu-cell is-open';
      btn.dataset.cell = String(i);
      btn.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: offene Wiese`);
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

export function drawKuromasu(grid, playerCells, hint = null) {
  const host = document.querySelector('#kuromasuGrid');
  if (!host) return false;

  const solved = isKuromasuSolved(grid, playerCells);
  const { conflicting, clueStatus } = computeKuromasuState(grid, playerCells);
  const relatedSet = new Set(hint?.related ?? []);

  host.classList.toggle('solved', solved);

  for (const el of host.querySelectorAll('.kuromasu-cell')) {
    const idx = Number(el.dataset.cell);
    const x = idx % grid.w;
    const y = Math.floor(idx / grid.w);
    const clue = grid.clues[idx];

    el.classList.toggle('suggested', hint != null && (hint.cell === idx || relatedSet.has(idx)));
    el.classList.toggle('hint-target', hint?.cell === idx);
    el.classList.toggle('hint-h', hint?.cell === idx && hint?.value === 'H');
    el.classList.toggle('hint-x', hint?.cell === idx && hint?.value === 'X');

    if (clue > 0) {
      const st = clueStatus.get(idx);
      el.classList.toggle('complete', Boolean(st?.complete));
      el.classList.toggle('excess', Boolean(st?.tooSmall));
      if (solved) el.style.setProperty('--step', String(x + y));
      continue;
    }

    const val = playerCells[idx] ?? '';
    const isConflict = conflicting.has(idx);

    el.disabled = solved;
    el.classList.toggle('is-bale', val === 'H');
    el.classList.toggle('is-mark', val === 'X');
    el.classList.toggle('is-conflict', isConflict);

    if (val === 'H') {
      if (!el.querySelector('.kuromasu-svg')) el.innerHTML = HAY_BALE_SVG;
      el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: Heuballen${isConflict ? ' (Konflikt)' : ''}`);
    } else if (val === 'X') {
      el.textContent = '×';
      el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: markiert als freie Wiese`);
    } else {
      el.textContent = '';
      el.setAttribute('aria-label', `Spalte ${x + 1}, Zeile ${y + 1}: offene Wiese`);
    }

    if (solved) el.style.setProperty('--step', String(x + y));
  }

  return solved;
}

export function cleanupKuromasuBoard() {
  boardAction = null;
  boardOpts = {};
}
