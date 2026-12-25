import { aquariumSolved, aquariumStates } from './puzzle.js';
import { attachLongPress, findAquariumTank } from '../../shared/segment-highlight.js';

const getAquariumGrid = () => document.querySelector('#aquariumGrid');
const position = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

let currentGrid = null;
let longPress = null;

function clearAquariumHighlight() {
  const aquariumGrid = getAquariumGrid();
  aquariumGrid.classList.remove('highlighting');
  for (const el of aquariumGrid.querySelectorAll('button.segment-highlight')) {
    el.classList.remove('segment-highlight');
  }
}

function resolveAquariumCell(event) {
  const aquariumGrid = getAquariumGrid();
  if (!currentGrid || aquariumGrid.classList.contains('solved')) return null;
  const btn = event.target?.closest?.('button[data-cell]');
  if (btn && aquariumGrid.contains(btn)) return Number(btn.dataset.cell);
  const rect = aquariumGrid.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const { w, h } = currentGrid;
  const col = Math.floor(((event.clientX - rect.left) / rect.width) * (w + 1));
  const row = Math.floor(((event.clientY - rect.top) / rect.height) * (h + 1));
  if (col < 0 || col >= w || row < 1 || row > h) return null;
  return (row - 1) * w + col;
}

export function setupAquarium(grid, onToggle, options = {}) {
  const aquariumGrid = getAquariumGrid();
  const { w, h, tanks, rowTargets, colTargets } = grid;
  currentGrid = grid;
  longPress?.destroy();
  clearAquariumHighlight();
  aquariumGrid.classList.remove('solved');
  aquariumGrid.querySelector('.win-overlay')?.remove();
  aquariumGrid.style.setProperty('--cols', w);
  aquariumGrid.style.setProperty('--rows', h);
  aquariumGrid.replaceChildren();

  // Column target clues across row 1 (indices 0 .. w-1).
  for (let x = 0; x < w; x++) {
    const clue = document.createElement('span');
    clue.className = 'aq-clue aq-col-clue';
    clue.textContent = String(colTargets[x]);
    clue.title = `Spalte ${x + 1}`;
    clue.style.gridColumn = String(x + 1);
    clue.style.gridRow = '1';
    aquariumGrid.append(clue);
  }

  // Row target clues down column w+1 (indices w .. w+h-1).
  for (let y = 0; y < h; y++) {
    const clue = document.createElement('span');
    clue.className = 'aq-clue aq-row-clue';
    clue.textContent = String(rowTargets[y]);
    clue.title = `Zeile ${y + 1}`;
    clue.style.gridColumn = String(w + 1);
    clue.style.gridRow = String(y + 2);
    aquariumGrid.append(clue);
  }

  // Grid cells (indices w+h .. w+h+w*h-1).
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    const t = tanks[i];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'aq-cell';
    button.dataset.cell = String(i);
    button.dataset.tank = String(t);
    button.style.gridColumn = String(x + 1);
    button.style.gridRow = String(y + 2);

    if (y === 0 || tanks[i - w] !== t) button.classList.add('wall-n');
    if (x === w - 1 || tanks[i + 1] !== t) button.classList.add('wall-e');
    if (y === h - 1 || tanks[i + w] !== t) button.classList.add('wall-s');
    if (x === 0 || tanks[i - 1] !== t) button.classList.add('wall-w');

    button.onclick = () => onToggle(i, 1);
    button.oncontextmenu = event => {
      event.preventDefault();
      onToggle(i, -1);
    };
    button.onkeydown = event => {
      if (event.key === 'w' || event.key === 'W') {
        event.preventDefault();
        onToggle(i, 'W');
      } else if (event.key === 'x' || event.key === 'X') {
        event.preventDefault();
        onToggle(i, 'X');
      } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
        event.preventDefault();
        onToggle(i, '');
      } else {
        const step = { ArrowUp: -w, ArrowDown: w, ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = i + step;
        if (next < 0 || next >= w * h || (Math.abs(step) === 1 && Math.floor(next / w) !== Math.floor(i / w))) return;
        aquariumGrid.children[w + h + next]?.focus();
      }
    };

    aquariumGrid.append(button);
  }

  longPress = attachLongPress(aquariumGrid, {
    resolveTarget: resolveAquariumCell,
    onActivate: cell => {
      const tank = findAquariumTank(currentGrid, cell);
      if (!tank) return false;
      aquariumGrid.classList.add('highlighting');
      const offset = currentGrid.w + currentGrid.h;
      for (const idx of tank.cells) {
        aquariumGrid.children[offset + idx]?.classList.add('segment-highlight');
      }
      return true;
    },
    onDeactivate: clearAquariumHighlight,
    shouldDismiss: options.hasHint,
    onDismiss: options.onDismissHint,
  });
}

export function drawAquarium(grid, entries, hint) {
  const aquariumGrid = getAquariumGrid();
  const { w, h, tanks, rowTargets, colTargets } = grid;
  const n = w * h;
  currentGrid = grid;
  longPress?.cancel();
  clearAquariumHighlight();

  const solved = aquariumSolved(grid, entries);
  const involved = new Set(hint?.cells ?? (hint?.cell !== undefined ? [hint.cell] : []));

  aquariumGrid.classList.toggle('solved', solved);
  if (!solved) aquariumGrid.querySelector('.win-overlay')?.remove();

  // Count water per column and row.
  const colCounts = new Int16Array(w);
  const rowCounts = new Int16Array(h);
  for (let i = 0; i < n; i++) {
    if (entries[i] === 'W') {
      colCounts[i % w]++;
      rowCounts[Math.floor(i / w)]++;
    }
  }

  for (let x = 0; x < w; x++) {
    const clue = aquariumGrid.children[x];
    if (!clue) continue;
    const count = colCounts[x];
    const target = colTargets[x];
    clue.className = `aq-clue aq-col-clue${count === target ? ' complete' : count > target ? ' excess' : ''}`;
    clue.title = `Spalte ${x + 1}: ${count} von ${target}`;
  }

  for (let y = 0; y < h; y++) {
    const clue = aquariumGrid.children[w + y];
    if (!clue) continue;
    const count = rowCounts[y];
    const target = rowTargets[y];
    clue.className = `aq-clue aq-row-clue${count === target ? ' complete' : count > target ? ' excess' : ''}`;
    clue.title = `Zeile ${y + 1}: ${count} von ${target}`;
  }

  const offset = w + h;
  for (let i = 0; i < n; i++) {
    const button = aquariumGrid.children[offset + i];
    if (!button) continue;
    const val = entries[i] ?? '';
    const isWater = val === 'W';
    const isEmpty = val === 'X';
    const y = Math.floor(i / w);
    const aboveSameTankWater = y > 0 && tanks[i - w] === tanks[i] && entries[i - w] === 'W';

    button.disabled = solved;
    button.classList.toggle('water', isWater);
    button.classList.toggle('water-surface', isWater && !aboveSameTankWater);
    button.classList.toggle('empty-mark', isEmpty);
    button.classList.toggle('suggested', involved.has(i));
    button.classList.toggle('hint-target', hint?.cell === i);
    button.classList.toggle('hint-w', hint?.cell === i && hint?.value === 'W');
    button.classList.toggle('hint-x', hint?.cell === i && hint?.value === 'X');
    button.dataset.hintRule = involved.has(i) ? hint?.rule ?? '' : '';
    button.textContent = isEmpty ? '×' : '';

    if (solved) {
      button.style.setProperty('--step', String(h - 1 - y));
    } else {
      button.style.removeProperty('--step');
    }

    const stateLabel = aquariumStates[val] || 'Offen';
    button.setAttribute('aria-label', `${position(i, w)}, Becken ${tanks[i] + 1}: ${stateLabel}`);
  }

  return solved;
}

export function cleanupAquariumBoard() {
  longPress?.destroy();
  longPress = null;
}
