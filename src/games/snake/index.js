import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { nextSnakeEdgeState, snakeError, snakeHint, snakePuzzle } from './puzzle.js';
import { cleanupSnakeBoard, drawSnake, setupSnake } from './board.js';
import { startSnakeWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { snakeLexicon } from './lexicon.js';

export default {
  id: 'snake',
  storage: 'schlangenring',
  title: 'Schlangenring',
  home: gameHomePath('snake'),
  archive: gameArchivePath('snake'),
  play: gameHomePath('snake'),
  boardEl: '#snakeBoard',
  boardMarkup: `
    <div id="snake">
      <svg id="snakeBoard" role="application" aria-label="Schlangenring-Spielfeld"></svg>
    </div>
  `,
  art: heroArt,
  tint: '#f7eed8',
  summary: 'Lege eine geschlossene Schlange entlang der Punkte passend zu allen Zahlenfeldern.',
  heroText: 'Lege eine geschlossene Schlange entlang der Punkte. Jede Zahl verrät, wie viele Kanten um das Feld zur Schlange gehören.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15c0-6 4-10 9-10 4 0 6 3 6 6s-2 6-6 6c-3 0-5-2-5-4.5S11 9 13.5 9"/><circle cx="14.5" cy="9" r="1"/></svg>',
  winText: () => 'Geschafft! Die Schlange hat ihren Kreis geschlossen.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M19 6c6-1 9 3 8 8-1 5-7 7-13 6-6-1-10-4-9-9 1-4 4-6 8-5" fill="none" stroke="#0c5d42" stroke-width="4.4" stroke-linecap="round"/><path d="M19 6c6-1 9 3 8 8-1 5-7 7-13 6-6-1-10-4-9-9 1-4 4-6 8-5" fill="none" stroke="#1cb079" stroke-width="2.8" stroke-linecap="round"/><path d="M19 6c6-1 9 3 8 8-1 5-7 7-13 6-6-1-10-4-9-9 1-4 4-6 8-5" fill="none" stroke="#f6cf58" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="1 4.5"/><circle cx="13.5" cy="6.5" r="2.7" fill="#1cb079" stroke="#0c5d42" stroke-width=".9"/><circle cx="14.2" cy="5.8" r=".85" fill="#ffe270"/><path d="M16.2 6.5h2.4l1-1m-1 1 1 1" fill="none" stroke="#e8553a" stroke-width=".9" stroke-linecap="round"/></svg><span>Ring frei!</span>',
  prompt: 'Tippe auf eine Kante: 1× Schlange, 2× ×, 3× Leer.',
  guideHtml: `
    <p>Verbinde benachbarte Punkte zu <strong>einer einzigen geschlossenen Schlange</strong> – ohne Kreuzungen, Abzweigungen oder lose Enden.</p>
    <p><strong>Zahlen:</strong> Jede Zahl (0–3) verrät genau, wie viele der vier Kanten rund um dieses Feld zur Schlange gehören. Leere Felder dürfen beliebig viele Kanten haben.</p>
    <p><strong>Steuerung:</strong> Tippe einmal für die Schlange, ein zweites Mal für ein <strong>×</strong> und ein drittes Mal zum Leeren (Rechtsklick setzt direkt ×). Wenn an einem Punkt schon zwei Schlangenkanten liegen oder alle anderen Wege durch × bzw. den Rand blockiert sind, setzt ein Tipp direkt ein ×.</p>
    <p><strong>Tipp:</strong> Das hervorgehobene Feld und die markierte Kante zeigen dir den nächsten rein logischen Schritt.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<path fill="none" stroke="#0c5d42" stroke-width="8.5" stroke-linecap="round" d="M46 47c14-4 22 4 20 14-2 9-14 13-26 12-12-1-22-7-22-15 0-7 8-11 16-10"/>
       <path fill="none" stroke="#1cb079" stroke-width="5.5" stroke-linecap="round" d="M46 47c14-4 22 4 20 14-2 9-14 13-26 12-12-1-22-7-22-15 0-7 8-11 16-10"/>
       <path fill="none" stroke="#f6cf58" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 9" d="M46 47c14-4 22 4 20 14-2 9-14 13-26 12-12-1-22-7-22-15 0-7 8-11 16-10"/>
       <circle cx="35" cy="48" r="4.2" fill="#1cb079" stroke="#0c5d42" stroke-width="1.3"/>
       <circle cx="36.5" cy="46.8" r="1.2" fill="#ffe270"/>`,
    );
  },
  createState: () => ({ paths: [], marks: [], seconds: 0, solved: false }),
  isStarted: saved => saved.paths?.length || saved.marks?.length || 0,
  loadPuzzle: (day, level) => snakePuzzle(day, level),
  setup: setupSnake,
  draw: drawSnake,
  applyAction(grid, state, edgeIndex, options = {}) {
    if (state.solved) return null;
    const target = nextSnakeEdgeState(grid, state, edgeIndex, options);
    if (!target) return null;
    const { paths, marks } = state;
    const remove = list => list.filter(item => item !== edgeIndex);
    const next = target === 'path'
      ? { paths: [...paths, edgeIndex], marks: remove(marks) }
      : target === 'mark'
        ? { paths: remove(paths), marks: [...marks, edgeIndex] }
        : { paths: remove(paths), marks: remove(marks) };
    return { prev: { paths, marks }, next, result: target };
  },
  verify(grid, state) {
    const conflict = snakeError(grid, state);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = snakeError(grid, state);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = snakeHint(grid, state);
    if (!hint) return { message: 'Derzeit lässt sich keine Kante rein deduktiv ableiten.' };
    return {
      message: `${hint.reason} Vorschlag: ${hint.include ? 'Schlange legen' : 'mit × ausschließen'}.`,
      hint,
      isHint: true,
    };
  },
  cleanup: cleanupSnakeBoard,
  startWinAnimation: startSnakeWinAnimation,
  lexicon: snakeLexicon,
};
