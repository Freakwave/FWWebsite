import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { puzzle as riverPuzzle, suggestEdge } from './puzzle.js';
import { cancelRiverGesture, drawRiver, setupRiver } from './board.js';
import { startRiverWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { riverLexicon } from './lexicon.js';

function errorEdge(grid, state) {
  return state.paths.find(id => !grid.solution.has(id)) || state.marks.find(id => grid.solution.has(id));
}

export default {
  id: 'river',
  storage: 'flussschleife',
  title: 'Flussschleife',
  home: gameHomePath('river'),
  archive: gameArchivePath('river'),
  play: gameHomePath('river'),
  boardEl: '#board',
  boardMarkup: '<svg id="board" tabindex="0" role="application" aria-label="Flussschleife. Pfeiltasten bewegen, Umschalt zeichnet, Alt markiert."></svg>',
  art: heroArt,
  tint: '#dff6f5',
  summary: 'Zeichne einen Fluss durch alle freien Felder und schließe ihn zu einer Schleife.',
  heroText: 'Zeichne einen Fluss durch alle freien Felder und schließe ihn zu einer Schleife.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8q5-4 10 0t10 0M2 15q5-4 10 0t10 0"/></svg>',
  winText: () => 'Geschafft! Dein Fluss fließt im Kreis.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><ellipse cx="16" cy="19.5" rx="11" ry="2.2" fill="#167eb2" opacity=".32"/><path d="M3 13 15 16 29 13 16 20Z" fill="#e95c32"/><path d="M8 17 16 4 24 17Z" fill="#fff9df"/><path d="M16 4 24 17 16 19Z" fill="#ffda91"/><path d="M3 13 23 20H9Z" fill="#ffad33"/><path d="M9 20 29 13 23 20Z" fill="#ff7839"/></svg><span>Im Fluss!</span>',
  prompt: 'Ziehe von Feld zu Feld. Tippe auf eine Grenze für ×.',
  guideHtml: `
    <p>Verbinde alle freien Felder zu <strong>einer geschlossenen Schleife</strong>. Jedes Feld hat genau zwei Anschlüsse. Keine Kreuzungen oder Abzweigungen!</p>
    <p><strong>Zeichnen:</strong> Ziehe von Feldmitte zu Feldmitte, waagerecht oder senkrecht. Ziehe über eine Linie zurück, um sie zu löschen.</p>
    <p><strong>Hindernisse:</strong> Umfließe grüne Inseln und dunkle Mauern. Tippe zwischen zwei Felder, um mit einem × einen Weg auszuschließen oder die Markierung zu entfernen.</p>
    <p><strong>Tipp:</strong> Die gestrichelte Linie zeigt einen möglichen nächsten Schritt. Unter dem Spielfeld steht, warum er nötig ist. Du zeichnest selbst.</p>
    <p><strong>Tastatur:</strong> Mit Pfeiltasten bewegen, mit Umschalt zeichnen oder löschen, mit Alt markieren.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    const n = Date.parse(date) / 86400000;
    const bend = 12 + (n % 19);
    return buildThumbnail(
      date,
      `<path fill="var(--stream)" d="M42 36Q${-bend} 45 37 54T20 80H60Q83 56 44 50T48 36Z"/>`,
      { treesAndWaves: true },
    );
  },
  createState: () => ({ paths: [], marks: [], seconds: 0, solved: false }),
  isStarted: saved => saved.paths?.length || saved.marks?.length || 0,
  loadPuzzle: (day, level) => riverPuzzle(day, level),
  setup: setupRiver,
  draw: drawRiver,
  cleanup: () => cancelRiverGesture(true),
  applyAction(grid, state, id, mark = false) {
    if (state.solved || grid.walls.has(id)) return null;
    const { paths, marks } = state;
    const remove = list => list.filter(item => item !== id);
    if (mark && paths.includes(id)) return null;
    if (!mark && !paths.includes(id)) {
      const full = id.split(':').some(cell => grid.links[cell].filter(link => paths.includes(link)).length >= 2);
      if (full) {
        return { feedback: 'Hier sind schon zwei Anschlüsse. Ziehe zurück, um zu löschen.' };
      }
    }
    const nextPaths = !mark ? (paths.includes(id) ? remove(paths) : [...paths, id]) : paths;
    const nextMarks = mark && !marks.includes(id) ? [...marks, id] : remove(marks);
    return {
      prev: { paths, marks },
      next: { paths: nextPaths, marks: nextMarks },
    };
  },
  verify(grid, state) {
    const id = errorEdge(grid, state);
    if (!id) return { message: 'Bisher stimmt alles!' };
    const a = Number(id.split(':')[0]);
    return {
      message: `Prüfe ${state.paths.includes(id) ? 'die Linie' : 'das ×'} bei Zeile ${Math.floor(a / grid.w) + 1}, Spalte ${(a % grid.w) + 1}.`,
    };
  },
  hint(grid, state) {
    if (errorEdge(grid, state)) return this.verify(grid, state);
    const hint = suggestEdge(grid, state);
    if (!hint) return { message: 'Derzeit lässt sich keine Kante rein deduktiv ableiten.' };
    return { message: hint.message, hint, isHint: true };
  },
  startWinAnimation: startRiverWinAnimation,
  lexicon: riverLexicon,
};
