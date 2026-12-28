import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { kuromasuOrtho } from './deductions.js';
import { kuromasuError, kuromasuHint, kuromasuPuzzle, kuromasuStates } from './puzzle.js';
import { cleanupKuromasuBoard, drawKuromasu, setupKuromasu } from './board.js';
import { startKuromasuWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { kuromasuLexicon } from './lexicon.js';

const KUROMASU_CYCLE = ['', 'H', 'X'];

export function isHayBaleBlocked(grid, cells, cell) {
  if (grid.clues[cell] > 0) return true;
  return kuromasuOrtho(grid.w, grid.h, cell).some(nb => cells[nb] === 'H');
}

export default {
  id: 'kuromasu',
  storage: 'schaefchenblick',
  title: 'Schäfchenblick',
  home: gameHomePath('kuromasu'),
  archive: gameArchivePath('kuromasu'),
  play: gameHomePath('kuromasu'),
  boardEl: '#kuromasuGrid',
  boardMarkup: `
    <div id="kuromasu">
      <div id="kuromasuGrid" role="group" aria-label="Schäfchenblick-Spielfeld"></div>
    </div>
  `,
  art: heroArt,
  tint: '#edf5e6',
  topTint: '#d8f0fc',
  summary: 'Lege Heuballen auf die Wiese, sodass jedes Schäfchen genau seine Zahl an freien Wiesenfeldern überblickt.',
  heroText: 'Lege goldene Heuballen auf die Wiese: Jedes Schäfchen zählt alle freien Wiesenfelder, die es geradeaus in alle vier Richtungen sieht (inklusive eigenem Feld). Heuballen dürfen sich nicht berühren und die Wiese bleibt zusammenhängend.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="4"/><circle cx="15" cy="12" r="4"/><circle cx="12" cy="9" r="4"/><circle cx="12" cy="14" r="3.5"/><path d="M9 17.5V20M15 17.5V20"/></svg>',
  winText: () => 'Geschafft! Alle Schäfchen haben freien Blick und hüpfen fröhlich über die verbundene Wiese.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="#ffffff" stroke="#5c6e55" stroke-width="1.3"/><circle cx="18" cy="12" r="5" fill="#ffffff" stroke="#5c6e55" stroke-width="1.3"/><circle cx="15" cy="9" r="5.2" fill="#ffffff" stroke="#5c6e55" stroke-width="1.3"/><circle cx="15" cy="12" r="5" fill="#ffffff"/><ellipse cx="22.5" cy="11.5" rx="3.8" ry="3.2" fill="#3a332d"/><circle cx="23.6" cy="10.8" r="0.9" fill="#ffffff"/><circle cx="7" cy="16" r="3.8" fill="#f5ca54" stroke="#996314" stroke-width="1.1"/></svg><span>Wiese vereint!</span>',
  prompt: 'Tippe auf ein Feld: 1× Heuballen, 2× × (Wiese), 3× Offen.',
  guideHtml: `
    <p>Jedes <strong>Schäfchen</strong> auf der Wiese trägt eine Zahl. Sie verrät, wie viele freie <strong>Wiesenfelder</strong> es waagerecht und senkrecht geradeaus sieht – <strong>sein eigenes Feld zählt mit</strong>.</p>
    <p><strong>Heuballen:</strong> Goldene Heuballen versperren den Blick der Schäfchen. Zwei Heuballen dürfen niemals waagerecht oder senkrecht direkt nebeneinander liegen.</p>
    <p><strong>Zusammenhängende Wiese:</strong> Alle freien Wiesenfelder (einschließlich der Schäfchen) müssen eine einzige zusammenhängende Fläche bilden, damit alle Schäfchen zueinander laufen können.</p>
    <p><strong>Steuerung:</strong> Tippe einmal für einen <strong>Heuballen</strong>, zweimal für <strong>× (freie Wiese)</strong> und dreimal zum Leeren (Rechtsklick wechselt rückwärts). Direkt neben einem gesetzten Heuballen setzt ein Tipp sofort ein ×. Freie Wiesenfelder müssen für den Sieg nicht markiert werden.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<ellipse cx="25" cy="58" rx="11" ry="9" fill="#f5ca54" stroke="#996314" stroke-width="1.4"/>
       <path d="M25 58m-5.5 0a5.5 4.5 0 1 1 11 0a3 2.5 0 1 1-6 0" fill="none" stroke="#b57819" stroke-width="1.2" stroke-linecap="round"/>
       <circle cx="48" cy="55" r="7" fill="#ffffff" stroke="#5c6e55" stroke-width="1.2"/>
       <circle cx="57" cy="55" r="7" fill="#ffffff" stroke="#5c6e55" stroke-width="1.2"/>
       <circle cx="52.5" cy="50" r="7.5" fill="#ffffff" stroke="#5c6e55" stroke-width="1.2"/>
       <circle cx="52.5" cy="55" r="7" fill="#ffffff"/>
       <ellipse cx="63" cy="53" rx="4.8" ry="4" fill="#3a332d"/>
       <circle cx="64.4" cy="52" r="1.1" fill="#ffffff"/>`,
    );
  },
  createState: () => ({ cells: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.cells ?? {}).length,
  loadPuzzle: (day, level) => kuromasuPuzzle(day, level),
  setup: setupKuromasu,
  draw: (grid, state, hint) => drawKuromasu(grid, state.cells, hint),
  applyAction(grid, state, cell, action = 1) {
    if (state.solved || grid.clues[cell] > 0) return null;
    const current = state.cells[cell] ?? '';
    const nextVal = typeof action === 'number'
      ? (action === 1 && current === '' && isHayBaleBlocked(grid, state.cells, cell)
        ? 'X'
        : KUROMASU_CYCLE[(KUROMASU_CYCLE.indexOf(current) + action + KUROMASU_CYCLE.length) % KUROMASU_CYCLE.length])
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
    const conflict = kuromasuError(grid, state.cells);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = kuromasuError(grid, state.cells);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = kuromasuHint(grid, state.cells);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: `${hint.reason} Vorschlag: ${kuromasuStates[hint.value]}.`, hint, isHint: true };
  },
  cleanup: cleanupKuromasuBoard,
  startWinAnimation: startKuromasuWinAnimation,
  lexicon: kuromasuLexicon,
};
