import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { orthoNeighbors, touchNeighbors } from './deductions.js';
import { tentsError, tentsHint, tentsPuzzle, tentsStates } from './puzzle.js';
import { cleanupTentsBoard, drawTents, setupTents } from './board.js';
import { startTentsWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { tentsLexicon } from './lexicon.js';

const TENTS_CYCLE = ['', 'T', 'X'];

export function isTentBlocked(grid, cells, cell) {
  const { w, h, treeSet, rowClues, colClues } = grid;
  if (treeSet.has(cell)) return true;
  if (touchNeighbors(w, h, cell).some(nb => cells[nb] === 'T')) return true;
  if (!orthoNeighbors(w, h, cell).some(nb => treeSet.has(nb))) return true;
  const x = cell % w;
  const y = Math.floor(cell / w);
  let rowCount = 0;
  for (let cx = 0; cx < w; cx++) if (cells[y * w + cx] === 'T') rowCount++;
  if (rowCount >= rowClues[y]) return true;
  let colCount = 0;
  for (let cy = 0; cy < h; cy++) if (cells[cy * w + x] === 'T') colCount++;
  if (colCount >= colClues[x]) return true;
  return false;
}

export default {
  id: 'tents',
  storage: 'zeltplatz',
  title: 'Zeltplatz',
  home: gameHomePath('tents'),
  archive: gameArchivePath('tents'),
  play: gameHomePath('tents'),
  boardEl: '#tentsGrid',
  boardMarkup: `
    <div id="tents">
      <div id="tentsGrid" role="group" aria-label="Zeltplatz-Spielfeld"></div>
    </div>
  `,
  art: heroArt,
  tint: '#dbe9ee',
  topTint: '#d8ebf6',
  summary: 'Stelle neben jeden Baum ein Zelt nach den Randzahlen – ohne dass sich Zelte berühren.',
  heroText: 'Stelle neben jeden Baum genau ein Zelt. Die Zahlen am Rand zeigen, wie viele Zelte pro Zeile und Spalte stehen – Zelte dürfen sich nicht einmal diagonal berühren.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 3.5 19h17Z"/><path d="M12 12 9.5 19h5Z"/></svg>',
  winText: () => 'Geschafft! Alle Zelte leuchten gemütlich im Abendwald.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M16 3 4.5 21h23Z" fill="#f0832b" stroke="#a64812" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 12 12.2 21h7.6Z" fill="#ffe999"/><circle cx="7" cy="7" r="1.5" fill="#ffe999"/><circle cx="25.5" cy="8.5" r="1.3" fill="#ffe999"/><circle cx="23" cy="4.2" r="1" fill="#fff6c7"/></svg><span>Lager beleuchtet!</span>',
  prompt: 'Tippe auf ein Feld: 1× Zelt, 2× × (Gras), 3× Offen.',
  guideHtml: `
    <p>Auf der Lichtung stehen <strong>Bäume</strong>. Zu jedem Baum gehört genau ein <strong>Zelt</strong>, das waagerecht oder senkrecht direkt angrenzt.</p>
    <p><strong>Abstand:</strong> Zwei Zelte dürfen sich niemals berühren – auch nicht über Eck (diagonal).</p>
    <p><strong>Randzahlen:</strong> Oben steht die Anzahl der Zelte pro Spalte, rechts die Anzahl pro Zeile. Grün bedeutet erreicht, Rot bedeutet überschritten.</p>
    <p><strong>Steuerung:</strong> Tippe einmal für ein <strong>Zelt</strong>, zweimal für <strong>× (Gras)</strong> und dreimal zum Leeren (Rechtsklick wechselt rückwärts). Neben einem gesetzten Zelt, ohne angrenzenden Baum oder in bereits vollen Zeilen/Spalten setzt ein Tipp direkt ein ×. Freie Grasfelder müssen für den Sieg nicht markiert werden.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<path fill="#2d7a4f" d="M15 58h16l-4.5-9h3L23 36l-6.5 13h3Z"/>
       <rect x="21.5" y="58" width="3" height="6" fill="#7c4e2d"/>
       <path fill="#f0832b" stroke="#a64812" stroke-width="1.3" stroke-linejoin="round" d="M52 44 38 66h28Z"/>
       <path fill="#ffe999" d="M52 54 47.5 66h9Z"/>
       <circle cx="40" cy="36" r="1.8" fill="#fff6c7"/>
       <circle cx="64" cy="40" r="1.4" fill="#fff6c7"/>`,
    );
  },
  createState: () => ({ cells: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.cells ?? {}).length,
  loadPuzzle: (day, level) => tentsPuzzle(day, level),
  setup: setupTents,
  draw: (grid, state, hint) => drawTents(grid, state.cells, hint),
  applyAction(grid, state, cell, action = 1) {
    if (state.solved || grid.treeSet.has(cell)) return null;
    const current = state.cells[cell] ?? '';
    const nextVal = typeof action === 'number'
      ? (action === 1 && current === '' && isTentBlocked(grid, state.cells, cell)
        ? 'X'
        : TENTS_CYCLE[(TENTS_CYCLE.indexOf(current) + action + TENTS_CYCLE.length) % TENTS_CYCLE.length])
      : action;
    if (nextVal === current) return null;
    const nextCells = { ...state.cells };
    if (!nextVal) delete nextCells[cell];
    else nextCells[cell] = nextVal;
    return {
      prev: { cells: state.cells },
      next: { cells: nextCells },
    };
  },
  verify(grid, state) {
    const conflict = tentsError(grid, state.cells);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = tentsError(grid, state.cells);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = tentsHint(grid, state.cells);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: `${hint.reason} Vorschlag: ${tentsStates[hint.value]}.`, hint, isHint: true };
  },
  cleanup: cleanupTentsBoard,
  startWinAnimation: startTentsWinAnimation,
  lexicon: tentsLexicon,
};
