import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { fieldColors, fieldHint, fieldsError, fieldsPuzzle } from './puzzle.js';
import { cleanupFieldsBoard, drawFields, setupFields } from './board.js';
import { startFieldsWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { fieldsLexicon } from './lexicon.js';

const FIELD_CYCLE = ['', 'G', 'B'];

export default {
  id: 'fields',
  storage: 'farbfelder',
  title: 'Farbfelder',
  home: gameHomePath('fields'),
  archive: gameArchivePath('fields'),
  play: gameHomePath('fields'),
  boardEl: '#fieldGrid',
  boardMarkup: `
    <div id="fields">
      <div id="fieldGrid" role="group" aria-label="Farbfelder-Spielfeld"></div>
    </div>
  `,
  art: heroArt,
  tint: '#dff4ec',
  summary: 'Färbe jedes Feld grün oder blau, sodass passende Regionen entstehen, die sich nicht berühren.',
  heroText: 'Färbe jedes Feld grün oder blau, sodass passende Farbfelder entstehen, die sich nicht berühren.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
  winText: () => 'Geschafft! Alle Farbfelder passen perfekt.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M5 19q5-3 11 0t11 0" fill="none" stroke="#39b6e6" stroke-width="2.6" stroke-linecap="round"/><path d="M16 17V6" fill="none" stroke="#0d9268" stroke-width="2" stroke-linecap="round"/><ellipse cx="13" cy="11" rx="2.4" ry="3.8" transform="rotate(-26 13 11)" fill="#f4c245"/><ellipse cx="19" cy="10" rx="2.4" ry="3.8" transform="rotate(26 19 10)" fill="#f9d666"/><ellipse cx="16" cy="5.8" rx="2.1" ry="3.6" fill="#ffe585"/></svg><span>Erntezeit!</span>',
  prompt: 'Tippe auf ein Feld: 1× Grün, 2× Blau, 3× Leer.',
  guideHtml: `
    <p>Färbe jedes Feld <strong>grün oder blau</strong>, sodass zusammenhängende Farbfelder in der richtigen Größe entstehen.</p>
    <p><strong>Zahlen:</strong> Jedes Feld hat genau eine vorgegebene Zahl (oder ein <strong>?</strong>). Die Zahl zeigt, aus wie vielen waagerecht und senkrecht verbundenen Feldern dieses Farbfeld besteht.</p>
    <p><strong>Rätselfelder (?):</strong> Ein ? steht für ein Farbfeld unbekannter Größe (mindestens 1 Feld). Seine Größe ergibt sich logisch aus den Nachbarn.</p>
    <p><strong>Farbtrennung:</strong> Zwei verschiedene Felder derselben Farbe dürfen sich nicht an einer Kante berühren – nur diagonal über Ecken.</p>
    <p><strong>Steuerung:</strong> Tippe einmal für Grün, zweimal für Blau und dreimal zum Leeren (Rechtsklick wechselt rückwärts). Mit <strong>Tipp</strong> siehst du den nächsten rein logischen Schritt.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<path fill="var(--stream)" d="M0 54Q34 44 64 56T80 54V80H0Z"/>
       <path stroke="white" opacity=".75" stroke-width="2" stroke-linecap="round" fill="none" d="M12 64q10-3 20 0m18 5q10-3 20 0"/>
       <path fill="#138d61" d="M0 64Q26 56 44 68V80H0Z"/>
       <g stroke="#f6cf55" stroke-width="2.4" stroke-linecap="round" fill="none">
         <path d="M12 76 14 54M22 77 25 56M32 78 34 59"/>
       </g>`,
    );
  },
  createState: () => ({ cells: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.cells ?? {}).length,
  loadPuzzle: (day, level) => fieldsPuzzle(day, level),
  setup: setupFields,
  draw: (grid, state, hint) => drawFields(grid, state.cells, hint),
  applyAction(grid, state, cell, action = 1) {
    if (state.solved || grid.clues.some(c => c.cell === cell)) return null;
    const current = state.cells[cell] ?? '';
    const nextVal = typeof action === 'number'
      ? FIELD_CYCLE[(FIELD_CYCLE.indexOf(current) + action + FIELD_CYCLE.length) % FIELD_CYCLE.length]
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
    const conflict = fieldsError(grid, state.cells);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = fieldsError(grid, state.cells);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = fieldHint(grid, state.cells);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: `${hint.reason} Vorschlag: ${fieldColors[hint.color]}.`, hint, isHint: true };
  },
  cleanup: cleanupFieldsBoard,
  startWinAnimation: startFieldsWinAnimation,
  lexicon: fieldsLexicon,
};
