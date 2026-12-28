import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { akariOrtho, visibleCells } from './deductions.js';
import { akariError, akariHint, akariPuzzle, akariStates } from './puzzle.js';
import { cleanupAkariBoard, drawAkari, setupAkari } from './board.js';
import { startAkariWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { akariLexicon } from './lexicon.js';

const AKARI_CYCLE = ['', 'L', 'X'];

export function isLanternBlocked(grid, cells, cell) {
  const { w, h, walls } = grid;
  if (walls[cell] !== -2) return true;
  if (visibleCells(w, h, walls, cell).some(v => v !== cell && cells[v] === 'L')) return true;
  for (const nb of akariOrtho(w, h, cell)) {
    const wv = walls[nb];
    if (wv >= 0) {
      let cnt = 0;
      for (const wnb of akariOrtho(w, h, nb)) if (cells[wnb] === 'L') cnt++;
      if (cnt >= wv) return true;
    }
  }
  return false;
}

export default {
  id: 'akari',
  storage: 'laternenhof',
  title: 'Laternenhof',
  home: gameHomePath('akari'),
  archive: gameArchivePath('akari'),
  play: gameHomePath('akari'),
  boardEl: '#akariGrid',
  boardMarkup: `
    <div id="akari">
      <div id="akariGrid" role="group" aria-label="Laternenhof-Spielfeld"></div>
    </div>
  `,
  art: heroArt,
  tint: '#e9e5ee',
  topTint: '#dce8f6',
  summary: 'Erleuchte alle Felder im Hof mit Laternen passend zu den Mauerzahlen – ohne dass Laternen sich anstrahlen.',
  heroText: 'Stelle Laternen im Hof auf, sodass jedes Feld beleuchtet wird. Zahlen auf den Mauern zeigen die genaue Anzahl angrenzender Laternen, und keine zwei Laternen dürfen sich anstrahlen.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h6M12 2v3"/><rect x="7" y="5" width="10" height="12" rx="3"/><path d="M9 20h6M12 9v4"/></svg>',
  winText: () => 'Geschafft! Der gesamte Laternenhof strahlt in warmem Goldlicht.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><circle cx="16" cy="12" r="10.5" fill="#ffe794" opacity=".55"/><path d="M12 5h8l-1 2.2h-6Z" fill="#6b4b2a"/><rect x="11" y="7" width="10" height="11" rx="2.6" fill="#ffd45c" stroke="#a65b14" stroke-width="1.3"/><path d="M16 9.5q2.3 2.8 0 5.6q-2.3-2.8 0-5.6Z" fill="#fffaf0"/><rect x="12" y="18" width="8" height="2.4" rx="1" fill="#6b4b2a"/></svg><span>Hof erleuchtet!</span>',
  prompt: 'Tippe auf ein Feld: 1× Laterne, 2× × (keine Laterne), 3× Offen.',
  guideHtml: `
    <p>Erleuchte jedes Feld im Hof mit <strong>Laternen</strong>. Jede Laterne strahlt waagerecht und senkrecht in alle vier Richtungen bis zur nächsten Backsteinmauer.</p>
    <p><strong>Mauerzahlen:</strong> Eine Zahl auf einer Mauer verrät, wie viele Laternen waagerecht oder senkrecht direkt an diese Mauer grenzen. Grün bedeutet erreicht, Rot bedeutet überschritten.</p>
    <p><strong>Blendfrei:</strong> Keine zwei Laternen dürfen in derselben freien Reihe oder Spalte stehen, ohne dass eine Mauer dazwischen liegt.</p>
    <p><strong>Steuerung:</strong> Tippe einmal für eine <strong>Laterne</strong>, zweimal für <strong>× (keine Laterne)</strong> und dreimal zum Leeren (Rechtsklick wechselt rückwärts). Auf bereits beleuchteten Feldern oder neben erfüllten bzw. 0-Mauern setzt ein Tipp direkt ein ×.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<rect x="14" y="42" width="16" height="28" rx="2" fill="#a44230" stroke="#5c2319" stroke-width="1"/>
       <line x1="14" y1="51" x2="30" y2="51" stroke="#5c2319" stroke-width="1"/>
       <line x1="14" y1="60" x2="30" y2="60" stroke="#5c2319" stroke-width="1"/>
       <rect x="52" y="46" width="14" height="24" rx="2" fill="#a44230" stroke="#5c2319" stroke-width="1"/>
       <line x1="52" y1="54" x2="66" y2="54" stroke="#5c2319" stroke-width="1"/>
       <line x1="52" y1="62" x2="66" y2="62" stroke="#5c2319" stroke-width="1"/>
       <circle cx="41" cy="52" r="14" fill="#ffe794" opacity=".6"/>
       <rect x="35" y="44" width="12" height="15" rx="3" fill="#ffd45c" stroke="#a65b14" stroke-width="1.4"/>
       <path d="M41 47.5q2.5 3.5 0 7q-2.5-3.5 0-7Z" fill="#fffaf0"/>`,
    );
  },
  createState: () => ({ cells: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.cells ?? {}).length,
  loadPuzzle: (day, level) => akariPuzzle(day, level),
  setup: setupAkari,
  draw: (grid, state, hint) => drawAkari(grid, state.cells, hint),
  applyAction(grid, state, cell, action = 1) {
    if (state.solved || grid.walls[cell] !== -2) return null;
    const current = state.cells[cell] ?? '';
    const nextVal = typeof action === 'number'
      ? (action === 1 && current === '' && isLanternBlocked(grid, state.cells, cell)
        ? 'X'
        : AKARI_CYCLE[(AKARI_CYCLE.indexOf(current) + action + AKARI_CYCLE.length) % AKARI_CYCLE.length])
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
    const conflict = akariError(grid, state.cells);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = akariError(grid, state.cells);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = akariHint(grid, state.cells);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: `${hint.reason} Vorschlag: ${akariStates[hint.value]}.`, hint, isHint: true };
  },
  cleanup: cleanupAkariBoard,
  startWinAnimation: startAkariWinAnimation,
  lexicon: akariLexicon,
};
