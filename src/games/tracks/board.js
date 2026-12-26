import { countLine, pieces } from './puzzle.js';
import { buildTrackRoute } from './win-animation.js';
import { attachLongPress, findTrackSegment } from '../../shared/segment-highlight.js';

const getRailway = () => document.querySelector('#railway');
const getPalette = () => document.querySelector('#palette');
const position = (cell, n) => `Zeile ${Math.floor(cell / n) + 1}, Spalte ${cell % n + 1}`;

let currentGrid = null;
let currentTiles = null;
let longPress = null;

function clearTrackHighlight() {
  const railway = getRailway();
  railway.classList.remove('highlighting');
  for (const el of railway.querySelectorAll('button.segment-highlight')) {
    el.classList.remove('segment-highlight');
  }
}

function resolveTrackCell(event) {
  const railway = getRailway();
  if (!currentGrid || railway.classList.contains('solved')) return null;
  const btn = event.target?.closest?.('button[data-cell]');
  if (btn && railway.contains(btn)) return Number(btn.dataset.cell);
  const rect = railway.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const { w, h } = currentGrid;
  const col = Math.floor(((event.clientX - rect.left) / rect.width) * (w + 1));
  const row = Math.floor(((event.clientY - rect.top) / rect.height) * (h + 1));
  if (col < 0 || col >= w || row < 1 || row > h) return null;
  return (row - 1) * w + col;
}

function tile(piece, forPalette = false) {
  if (piece === '×') return forPalette ? '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#mark-x"/></svg>' : piece;
  if (piece === '?') {
    return `<svg class="rails" viewBox="0 0 48 48" aria-hidden="true">
      <g stroke-linecap="butt">
        <path d="M0 24H48M24 0V48" stroke="#d8d8d1" stroke-width="31" stroke-dasharray="4 8" stroke-dashoffset="-3"/>
        <path d="M0 15.25H48M0 32.75H48M15.25 0V48M32.75 0V48" stroke="#9da5a8" stroke-width="4.5"/>
      </g>
      <text x="24" y="36" text-anchor="middle" font-size="34" font-weight="950"
        fill="currentColor" stroke="var(--tile)" stroke-width="3" paint-order="stroke">?</text>
    </svg>`;
  }
  if (!piece) return '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#eraser"/></svg>';
  const angle = { EW: 0, NS: 90, NE: 0, ES: 90, SW: 180, NW: 270 }[piece];
  const straight = piece === 'EW' || piece === 'NS';
  const path = straight ? 'M0 24H48' : 'M24 0A24 24 0 0 0 48 24';
  return `<svg class="rails" viewBox="0 0 48 48" aria-hidden="true">
    <g transform="rotate(${angle} 24 24)" stroke-linecap="butt">
      <path d="${path}" stroke="#b87b44" stroke-width="31" stroke-dasharray="4 ${straight ? 8 : 5.425}" stroke-dashoffset="-3"/>
      <path d="${path}" stroke="currentColor" stroke-width="22"/>
      <path d="${path}" stroke="var(--tile)" stroke-width="13"/>
      <path d="${path}" stroke="#b87b44" stroke-width="13" stroke-dasharray="4 ${straight ? 8 : 5.425}" stroke-dashoffset="-3"/>
    </g></svg>`;
}

export function setupTracks(grid, place, options = {}) {
  const palette = getPalette();
  const railway = getRailway();
  const { w: n, h, given, lines } = grid;
  currentGrid = grid;
  currentTiles = given.slice();
  longPress?.destroy();
  clearTrackHighlight();
  railway.classList.remove('solved');
  railway.style.setProperty('--size', n);
  railway.style.setProperty('--rows', h);
  railway.replaceChildren();
  palette.replaceChildren();
  let selected;
  for (const [piece, label] of Object.entries(pieces)) {
    const button = document.createElement('button');
    button.innerHTML = tile(piece, true);
    if (!piece) button.dataset.tool = 'erase';
    else if (piece === '×') button.dataset.tool = 'mark';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      selected = piece;
      palette.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
    };
    palette.append(button);
    if (piece === '?') button.click();
  }
  for (const [i, line] of lines.entries()) {
    const clue = document.createElement('span');
    clue.textContent = line.target;
    clue.title = line.label;
    clue.style.gridColumn = i < n ? i + 1 : n + 1;
    clue.style.gridRow = i < n ? 1 : i - n + 2;
    railway.append(clue);
  }
  given.forEach((piece, i) => {
    const button = document.createElement('button');
    button.dataset.cell = String(i);
    button.classList.toggle('given', !!piece);
    button.style.gridColumn = i % n + 1;
    button.style.gridRow = Math.floor(i / n) + 2;
    button.onclick = () => place(i, selected);
    button.onkeydown = event => {
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n };
      const delta = moves[event.key];
      if (!delta) return;
      event.preventDefault();
      let next = i + delta;
      while (next >= 0 && next < n * h) {
        if ((delta === -1 && next % n === n - 1) || (delta === 1 && next % n === 0)) break;
        const target = railway.children[lines.length + next];
        if (target && !target.disabled) { target.focus(); break; }
        next += delta;
      }
    };
    railway.append(button);
  });
  longPress = attachLongPress(railway, {
    resolveTarget: resolveTrackCell,
    onActivate: cell => {
      const segment = findTrackSegment(currentGrid, currentTiles, cell);
      if (!segment) return false;
      railway.classList.add('highlighting');
      for (const idx of segment.cells) {
        railway.children[currentGrid.lines.length + idx]?.classList.add('segment-highlight');
      }
      return true;
    },
    onDeactivate: clearTrackHighlight,
    shouldDismiss: options.hasHint,
    onDismiss: options.onDismissHint,
  });
}

export function drawTracks(grid, entries, hint) {
  const railway = getRailway();
  const { w: n, lines, given, solution } = grid;
  const tiles = Object.assign(given.slice(), entries);
  currentGrid = grid;
  currentTiles = tiles;
  longPress?.cancel();
  clearTrackHighlight();
  const involved = new Set(hint?.cells ?? [hint?.cell]);
  const edgeCells = new Set(hint?.edge ? [hint.edge.a, hint.edge.b] : []);
  const overlay = cell => {
    if (!hint?.edge || !edgeCells.has(cell)) return '';
    const side = hint.edge.b - hint.edge.a === 1
      ? (cell === hint.edge.a ? 'E' : 'W')
      : (cell === hint.edge.a ? 'S' : 'N');
    const end = { N: 'M24 24V0', E: 'M24 24H48', S: 'M24 24V48', W: 'M24 24H0' }[side];
    const exclude = hint.edge.include === false;
    const mark = { N: [24, 4], E: [44, 24], S: [24, 44], W: [4, 24] }[side];
    return `<svg class="hint-edge-overlay${exclude ? ' hint-exclude' : ''}" viewBox="0 0 48 48" aria-hidden="true">
      <path d="${end}"/>${exclude ? `<path d="M${mark[0] - 5} ${mark[1] - 5}l10 10m-10 0 10-10"/>` : ''}
    </svg>`;
  };
  const solved = solution.every((piece, i) => piece ? piece === tiles[i] : !tiles[i] || tiles[i] === '×');
  const routeOrder = solved ? new Map(buildTrackRoute(grid)?.cells.map((cell, idx) => [cell, idx]) ?? []) : null;
  railway.classList.toggle('solved', solved);
  if (!solved) railway.querySelector('.win-overlay')?.remove();
  lines.forEach((line, i) => {
    const count = countLine(line, tiles);
    const clue = railway.children[i];
    clue.className = count === line.target ? 'complete' : count > line.target ? 'excess' : '';
    clue.title = `${line.label}: ${count} von ${line.target}`;
  });
  tiles.forEach((piece, i) => {
    const button = railway.children[lines.length + i];
    const step = routeOrder?.get(i);
    button.disabled = solved || !!given[i];
    button.classList.toggle('suggested', involved.has(i));
    button.classList.toggle('hint-edge', edgeCells.has(i));
    button.classList.toggle('route-cell', solved && step !== undefined);
    button.classList.toggle('off-route', solved && step === undefined);
    if (solved && step !== undefined) button.style.setProperty('--step', String(step));
    else button.style.removeProperty('--step');
    button.dataset.hintRule = involved.has(i) ? hint.rule ?? '' : '';
    button.setAttribute('aria-label', `${position(i, n)}: ${piece ? pieces[piece] : 'frei'}${given[i] ? ', vorgegeben' : ''}`);
    button.innerHTML = (piece ? tile(piece) : '') + overlay(i);
  });
  return solved;
}

export function cleanupTracksBoard() {
  longPress?.destroy();
  longPress = null;
}

export function trackError({ w: n, solution }, entries) {
  for (const [index, piece] of Object.entries(entries)) {
    const cell = Number(index);
    const actual = solution[cell];
    if (piece === '?' ? !actual : piece === '×' ? !!actual : piece !== actual) {
      return { cell, message: `Prüfe deine Eingabe in ${position(cell, n)}.` };
    }
  }
}
