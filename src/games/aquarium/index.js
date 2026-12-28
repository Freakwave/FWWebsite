import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { aquariumError, aquariumHint, aquariumPuzzle, aquariumStates } from './puzzle.js';
import { cleanupAquariumBoard, drawAquarium, setupAquarium } from './board.js';
import { startAquariumWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { aquariumLexicon } from './lexicon.js';

const AQUARIUM_CYCLE = ['', 'W', 'X'];

export function isWaterBlocked(grid, cells, cell) {
  const { w, h, rowTargets, colTargets } = grid;
  const x = cell % w;
  const y = Math.floor(cell / w);
  let rowCount = 0;
  for (let cx = 0; cx < w; cx++) if (cells[y * w + cx] === 'W') rowCount++;
  if (rowCount >= rowTargets[y]) return true;
  let colCount = 0;
  for (let cy = 0; cy < h; cy++) if (cells[cy * w + x] === 'W') colCount++;
  if (colCount >= colTargets[x]) return true;
  return false;
}

export default {
  id: 'aquarium',
  storage: 'aquarium',
  title: 'Aquarium',
  home: gameHomePath('aquarium'),
  archive: gameArchivePath('aquarium'),
  play: gameHomePath('aquarium'),
  boardEl: '#aquariumGrid',
  boardMarkup: `
    <div id="aquarium">
      <div id="aquariumGrid" role="group" aria-label="Aquarium-Spielfeld"></div>
    </div>
  `,
  art: heroArt,
  tint: '#dff5fb',
  topTint: '#ccf3fc',
  summary: 'Fülle abgeschlossene Becken nach den Randzahlen mit Wasser – innerhalb jedes Beckens gilt die Schwerkraft.',
  heroText: 'Fülle die Becken mit Wasser passend zu den Randzahlen – die Schwerkraft zieht das Wasser in jedem Becken nach unten.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 12q4.5-2.5 9 0t9 0"/><circle cx="9" cy="16" r="1"/><circle cx="15" cy="15" r="1.2"/></svg>',
  winText: () => 'Geschafft! Alle Becken sind perfekt gefüllt.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M4 19q6-3 12 0t12 0" fill="none" stroke="#39b6e6" stroke-width="2.2" stroke-linecap="round"/><path fill="#ff8f2b" stroke="#c94b1e" stroke-width="1.2" stroke-linejoin="round" d="M21 11 28 6.5q-1.8 4.5 0 9Z"/><ellipse cx="14" cy="11" rx="8.2" ry="5.2" fill="#ff7d2c" stroke="#c94b1e" stroke-width="1.2"/><path fill="#fffaf0" d="M12 6.2q1.2 4.8 0 9.6h2.4q1.2-4.8 0-9.6Z"/><circle cx="9.6" cy="9.8" r="1.4" fill="#ffffff"/><circle cx="9.2" cy="9.8" r=".75" fill="#123450"/><circle cx="5" cy="6" r="1.4" fill="#bff2ff"/><circle cx="7.5" cy="3.8" r="1" fill="#bff2ff"/></svg><span>Fisch im Wasser!</span>',
  prompt: 'Tippe auf ein Feld: 1× Wasser, 2× × (leer), 3× Offen.',
  guideHtml: `
    <p>Das Spielfeld ist durch dicke Wände in abgeschlossene <strong>Becken</strong> unterteilt. Fülle die richtigen Felder mit <strong>Wasser</strong>.</p>
    <p><strong>Randzahlen:</strong> Oben steht, wie viele Felder pro Spalte mit Wasser gefüllt sind, rechts die Anzahl pro Zeile. Grün bedeutet erreicht, Rot bedeutet überschritten.</p>
    <p><strong>Schwerkraft:</strong> Innerhalb jedes Beckens sinkt das Wasser nach unten: Ist ein Feld mit Wasser gefüllt, müssen auch alle Felder auf derselben Höhe und darunter im selben Becken gefüllt sein.</p>
    <p><strong>Steuerung:</strong> Tippe einmal für <strong>Wasser</strong>, zweimal für <strong>× (leer)</strong> und dreimal zum Leeren (Rechtsklick wechselt rückwärts). In bereits vollen oder 0-Zeilen/-Spalten setzt ein Tipp direkt ein ×. Halte ein Feld kurz gedrückt, um das ganze Becken hervorzuheben. Leere Felder müssen für den Sieg nicht mit × markiert werden.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<path fill="#32b5e0" d="M0 48Q20 42 40 48T80 48V80H0Z"/>
       <path stroke="#e8fcff" stroke-width="2.2" stroke-linecap="round" fill="none" d="M10 53q10-3 20 0m22 1q10-3 20 0"/>
       <circle cx="20" cy="64" r="2.2" fill="#e8fcff" opacity=".85"/>
       <circle cx="24" cy="56" r="1.5" fill="#e8fcff" opacity=".85"/>
       <path fill="#ff8f2b" d="M51 64l11-6q-2 6 0 12Z"/>
       <ellipse cx="44" cy="64" rx="10" ry="6.2" fill="#ff7d2c"/>
       <path fill="#fffaf0" d="M41 58.2q1.5 5.8 0 11.6h3q1.5-5.8 0-11.6Z"/>
       <circle cx="38.5" cy="62.8" r="1.4" fill="#123450"/>`,
    );
  },
  createState: () => ({ cells: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.cells ?? {}).length,
  loadPuzzle: (day, level) => aquariumPuzzle(day, level),
  setup: setupAquarium,
  draw: (grid, state, hint) => drawAquarium(grid, state.cells, hint),
  applyAction(grid, state, cell, action = 1) {
    if (state.solved) return null;
    const current = state.cells[cell] ?? '';
    const nextVal = typeof action === 'number'
      ? (action === 1 && current === '' && isWaterBlocked(grid, state.cells, cell)
        ? 'X'
        : AQUARIUM_CYCLE[(AQUARIUM_CYCLE.indexOf(current) + action + AQUARIUM_CYCLE.length) % AQUARIUM_CYCLE.length])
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
    const conflict = aquariumError(grid, state.cells);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = aquariumError(grid, state.cells);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = aquariumHint(grid, state.cells);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: `${hint.reason} Vorschlag: ${aquariumStates[hint.value]}.`, hint, isHint: true };
  },
  cleanup: cleanupAquariumBoard,
  startWinAnimation: startAquariumWinAnimation,
  lexicon: aquariumLexicon,
};
