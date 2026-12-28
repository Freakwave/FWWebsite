import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { shikakuError, shikakuHint, shikakuPuzzle } from './puzzle.js';
import { applyShikakuAction, cleanupShikakuBoard, drawShikaku, setupShikaku } from './board.js';
import { startShikakuWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { shikakuLexicon } from './lexicon.js';

export default {
  id: 'shikaku',
  storage: 'gartenbeete',
  title: 'Gartenbeete',
  home: gameHomePath('shikaku'),
  archive: gameArchivePath('shikaku'),
  play: gameHomePath('shikaku'),
  boardEl: '#shikakuGrid',
  boardMarkup: `
    <div id="shikaku">
      <div id="shikakuGrid" role="group" aria-label="Gartenbeete-Spielfeld"></div>
    </div>
  `,
  art: heroArt,
  tint: '#eef6e4',
  topTint: '#d9effa',
  summary: 'Teile den ganzen Garten in rechteckige Beete auf – jedes Beet enthält genau eine Zahl passend zu seiner Fläche.',
  heroText: 'Zerlege den gesamten Garten in rechteckige Beete. Jedes Beet enthält genau eine Zahl, die seiner Fläche aus Breite mal Höhe entspricht.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="11" height="8" rx="2"/><rect x="16" y="3" width="5" height="18" rx="2"/><rect x="3" y="13" width="11" height="8" rx="2"/></svg>',
  winText: () => 'Geschafft! Alle Gartenbeete stehen in voller Blüte.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><rect x="3" y="13" width="26" height="8" rx="2.5" fill="#9c6b3b" stroke="#6b4420" stroke-width="1.2"/><rect x="5" y="15" width="22" height="4" rx="1.2" fill="#5e9947"/><circle cx="11" cy="8.5" r="4.2" fill="#ffca3a"/><circle cx="11" cy="8.5" r="2" fill="#7c4a1d"/><circle cx="21" cy="9" r="3.4" fill="#9466cc"/><circle cx="21" cy="5.5" r="2.2" fill="#b084e6"/><line x1="11" y1="12.5" x2="11" y2="15.5" stroke="#3f8a42" stroke-width="1.6"/><line x1="21" y1="12" x2="21" y2="15.5" stroke="#3f8a42" stroke-width="1.6"/></svg><span>Garten in Blüte!</span>',
  prompt: 'Ziehe ein Rechteck über die Felder, um ein Beet anzulegen. Tippe auf ein Beet, um es zu entfernen.',
  guideHtml: `
    <p>Teile das gesamte Spielfeld lückenlos in rechteckige <strong>Gartenbeete</strong> auf.</p>
    <p><strong>Fläche &amp; Zahl:</strong> Jedes Beet enthält genau eine Zahl. Diese Zahl gibt an, aus wie vielen Feldern (Breite × Höhe) das Beet besteht – zum Beispiel 2 × 3 oder 1 × 6 für eine 6.</p>
    <p><strong>Kein Überlappen:</strong> Beete dürfen sich nicht überschneiden und kein Feld darf am Ende frei bleiben.</p>
    <p><strong>Steuerung:</strong> Ziehe mit Maus oder Finger ein Rechteck auf. Wenn du über ein bestehendes Beet ziehst, wird es ersetzt. Tippe kurz auf ein Beet, um es wieder zu entfernen.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<rect x="10" y="44" width="28" height="24" rx="3" fill="#e9f6df" stroke="#5c9347" stroke-width="2.2"/>
       <rect x="42" y="44" width="28" height="12" rx="3" fill="#f3ebfb" stroke="#8763b5" stroke-width="2.2"/>
       <rect x="42" y="59" width="28" height="11" rx="3" fill="#fff5d9" stroke="#d49a2a" stroke-width="2.2"/>
       <circle cx="24" cy="56" r="4.5" fill="#ffca3a"/>
       <circle cx="24" cy="56" r="2" fill="#7c4a1d"/>`,
    );
  },
  createState: () => ({ rects: [], seconds: 0, solved: false }),
  isStarted: saved => saved.rects?.length ?? 0,
  loadPuzzle: (day, level) => shikakuPuzzle(day, level),
  setup: setupShikaku,
  draw: (grid, state, hint) => drawShikaku(grid, state.rects ?? [], hint),
  applyAction: (grid, state, action) => applyShikakuAction(grid, state, action),
  verify(grid, state) {
    const conflict = shikakuError(grid, state.rects ?? []);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = shikakuError(grid, state.rects ?? []);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = shikakuHint(grid, state.rects ?? []);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: hint.reason, hint, isHint: true };
  },
  cleanup: cleanupShikakuBoard,
  startWinAnimation: startShikakuWinAnimation,
  lexicon: shikakuLexicon,
};
