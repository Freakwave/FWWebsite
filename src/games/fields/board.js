import { fieldColors, fieldsSolved } from './puzzle.js';
import { buildFieldsRegions } from './win-animation.js';
import { attachLongPress, findFieldRegion } from '../../shared/segment-highlight.js';

const getFieldGrid = () => document.querySelector('#fieldGrid');
const position = (cell, w) => `Zeile ${Math.floor(cell / w) + 1}, Spalte ${cell % w + 1}`;

let currentGrid = null;
let currentColors = null;
let longPress = null;

function clearFieldsHighlight() {
  const fieldGrid = getFieldGrid();
  fieldGrid.classList.remove('highlighting');
  for (const el of fieldGrid.querySelectorAll('button.segment-highlight')) {
    el.classList.remove('segment-highlight');
  }
}

function resolveFieldCell(event) {
  const fieldGrid = getFieldGrid();
  if (!currentGrid || fieldGrid.classList.contains('solved')) return null;
  const btn = event.target?.closest?.('button[data-cell]');
  if (btn && fieldGrid.contains(btn)) return Number(btn.dataset.cell);
  const rect = fieldGrid.getBoundingClientRect();
  const innerW = fieldGrid.clientWidth || rect.width;
  const innerH = fieldGrid.clientHeight || rect.height;
  if (!innerW || !innerH) return null;
  const { w, h } = currentGrid;
  const col = Math.floor(((event.clientX - (rect.left + fieldGrid.clientLeft)) / innerW) * w);
  const row = Math.floor(((event.clientY - (rect.top + fieldGrid.clientTop)) / innerH) * h);
  if (col < 0 || col >= w || row < 0 || row >= h) return null;
  return row * w + col;
}

function analyzeClueStatus(grid, colors) {
  const { w, h, clues } = grid;
  const n = w * h;
  const clueMap = new Map(clues.map(c => [c.cell, c]));
  const visited = new Uint8Array(n);
  const status = new Map(); // clue.cell -> 'complete' | 'excess' | ''

  for (let i = 0; i < n; i++) {
    const col = colors[i];
    if (!col || visited[i]) continue;
    const queue = [i];
    visited[i] = 1;
    const comp = [];
    const compClues = [];
    while (queue.length) {
      const cur = queue.pop();
      comp.push(cur);
      const clue = clueMap.get(cur);
      if (clue) compClues.push(clue);
      const x = cur % w;
      const y = Math.floor(cur / w);
      const nbs = [];
      if (y > 0) nbs.push(cur - w);
      if (x < w - 1) nbs.push(cur + 1);
      if (y < h - 1) nbs.push(cur + w);
      if (x > 0) nbs.push(cur - 1);
      for (const nb of nbs) {
        if (!visited[nb] && colors[nb] === col) {
          visited[nb] = 1;
          queue.push(nb);
        }
      }
    }
    if (compClues.length > 1) {
      for (const clue of compClues) status.set(clue.cell, 'excess');
    } else if (compClues.length === 1) {
      const clue = compClues[0];
      if (clue.size !== null) {
        if (comp.length === clue.size) status.set(clue.cell, 'complete');
        else if (comp.length > clue.size) status.set(clue.cell, 'excess');
      }
    }
  }
  return status;
}

export function setupFields(grid, onToggle, options = {}) {
  const fieldGrid = getFieldGrid();
  const { w, h, clues } = grid;
  const clueMap = new Map(clues.map(c => [c.cell, c]));
  currentGrid = grid;
  currentColors = Array.from({ length: w * h }, (_, i) => clueMap.get(i)?.color ?? '');
  longPress?.destroy();
  clearFieldsHighlight();
  fieldGrid.classList.remove('solved');
  fieldGrid.querySelector('.win-overlay')?.remove();
  fieldGrid.style.setProperty('--cols', w);
  fieldGrid.style.setProperty('--rows', h);
  fieldGrid.replaceChildren();

  for (let i = 0; i < w * h; i++) {
    const clue = clueMap.get(i);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.cell = String(i);
    if (clue) {
      button.classList.add('clue', clue.color === 'G' ? 'color-g' : 'color-b');
      if (clue.size === null) button.classList.add('mystery');
      button.textContent = clue.size === null ? '?' : String(clue.size);
      button.disabled = true;
    } else {
      button.onclick = () => onToggle(i, 1);
      button.oncontextmenu = event => {
        event.preventDefault();
        onToggle(i, -1);
      };
      button.onkeydown = event => {
        if (event.key === 'g' || event.key === 'G') {
          event.preventDefault();
          onToggle(i, 'G');
        } else if (event.key === 'b' || event.key === 'B') {
          event.preventDefault();
          onToggle(i, 'B');
        } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
          event.preventDefault();
          onToggle(i, '');
        } else {
          const step = { ArrowUp: -w, ArrowDown: w, ArrowLeft: -1, ArrowRight: 1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const next = i + step;
          if (next < 0 || next >= w * h || (Math.abs(step) === 1 && Math.floor(next / w) !== Math.floor(i / w))) return;
          fieldGrid.children[next]?.focus();
        }
      };
    }
    fieldGrid.append(button);
  }

  longPress = attachLongPress(fieldGrid, {
    resolveTarget: resolveFieldCell,
    onActivate: cell => {
      const region = findFieldRegion(currentGrid, currentColors, cell);
      if (!region) return false;
      fieldGrid.classList.add('highlighting');
      for (const idx of region.cells) {
        fieldGrid.children[idx]?.classList.add('segment-highlight');
      }
      return true;
    },
    onDeactivate: clearFieldsHighlight,
    shouldDismiss: options.hasHint,
    onDismiss: options.onDismissHint,
  });
}

export function drawFields(grid, entries, hint) {
  const fieldGrid = getFieldGrid();
  const { w, h, clues } = grid;
  const n = w * h;
  const clueMap = new Map(clues.map(c => [c.cell, c]));
  const colors = Array.from({ length: n }, (_, i) => clueMap.get(i)?.color ?? entries[i] ?? '');
  currentGrid = grid;
  currentColors = colors;
  longPress?.cancel();
  clearFieldsHighlight();
  const solved = fieldsSolved(grid, entries);
  const clueStatus = analyzeClueStatus(grid, colors);
  const involved = new Set(hint?.cells ?? (hint?.cell !== undefined ? [hint.cell] : []));
  const regionSteps = solved ? buildFieldsRegions(grid)?.cellStep : null;

  fieldGrid.classList.toggle('solved', solved);
  if (!solved) fieldGrid.querySelector('.win-overlay')?.remove();

  for (let i = 0; i < n; i++) {
    const button = fieldGrid.children[i];
    if (!button) continue;
    const clue = clueMap.get(i);
    const col = colors[i];
    button.disabled = solved || !!clue;
    button.classList.toggle('color-g', col === 'G');
    button.classList.toggle('color-b', col === 'B');
    button.classList.toggle('complete', clueStatus.get(i) === 'complete');
    button.classList.toggle('excess', clueStatus.get(i) === 'excess');
    button.classList.toggle('suggested', involved.has(i));
    button.classList.toggle('hint-target', hint?.cell === i);
    button.classList.toggle('hint-g', hint?.cell === i && hint?.color === 'G');
    button.classList.toggle('hint-b', hint?.cell === i && hint?.color === 'B');
    button.dataset.hintRule = involved.has(i) ? hint?.rule ?? '' : '';

    if (solved && regionSteps) {
      button.style.setProperty('--step', String(regionSteps.get(i) ?? 0));
    } else {
      button.style.removeProperty('--step');
    }

    const colorLabel = fieldColors[col] || 'Leer';
    const clueText = clue
      ? `, ${clue.size === null ? 'Rätselfeld' : `Feldgröße ${clue.size}`}, vorgegeben`
      : '';
    button.setAttribute('aria-label', `${position(i, w)}: ${colorLabel}${clueText}`);
  }

  return solved;
}

export function cleanupFieldsBoard() {
  longPress?.destroy();
  longPress = null;
}
