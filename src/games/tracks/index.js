import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { levels } from '../../shared/levels.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { pieces, trackHint, trackPuzzle } from './puzzle.js';
import { cleanupTracksBoard, drawTracks, setupTracks, trackError } from './board.js';
import { startTrackWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { tracksLexicon } from './lexicon.js';

export default {
  id: 'tracks',
  storage: 'gleiswechsel',
  title: 'Gleiswechsel',
  home: gameHomePath('tracks'),
  archive: gameArchivePath('tracks'),
  play: gameHomePath('tracks'),
  boardEl: '#railway',
  boardMarkup: `
    <div id="tracks">
      <div id="railway" role="group" aria-label="Gleisplan"></div>
      <div id="palette" role="group" aria-label="Werkzeug auswählen"></div>
    </div>
  `,
  art: heroArt,
  tint: '#e6f5f0',
  summary: 'Verbinde beide Streckenenden anhand der Randzahlen zu einer durchgehenden Bahnlinie.',
  heroText: 'Verbinde die beiden Streckenenden. Die Zahlen am Rand verraten, wie viele Gleise du brauchst.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M9 14h.1m5.9 0h.1M9 18l-3 3m9-3 3 3"/></svg>',
  winText: () => 'Geschafft! Die Strecke ist frei.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M2 18h4l1.5-4H4.5Z" fill="#e35635"/><rect x="5" y="9" width="13" height="8" rx="3.5" fill="#e45132"/><rect x="8.5" y="9" width="1.6" height="8" fill="#ffd06a"/><rect x="13" y="9" width="1.6" height="8" fill="#ffd06a"/><rect x="7" y="5" width="3.5" height="4.5" rx="1" fill="#193954"/><rect x="6.2" y="4" width="5" height="1.8" rx=".8" fill="#ef6536"/><rect x="11.8" y="6.5" width="3.2" height="3" rx="1.4" fill="#ffb545"/><rect x="17" y="5" width="7.5" height="12" rx="1.6" fill="#119a90"/><rect x="16.2" y="3.8" width="9" height="2.2" rx="1" fill="#214460"/><rect x="18.6" y="7" width="4.2" height="4.2" rx="1" fill="#fff0c3"/><rect x="25.2" y="7.5" width="5.8" height="9.5" rx="1.4" fill="#ffb244"/><rect x="24.6" y="6.5" width="6.8" height="1.8" rx=".8" fill="#254760"/><rect x="26.8" y="9.2" width="2.6" height="3.2" rx=".8" fill="#fff3cf"/><circle cx="9" cy="18.5" r="2.6" fill="#153651"/><circle cx="15" cy="18.5" r="2.6" fill="#153651"/><circle cx="21" cy="18.5" r="2.6" fill="#153651"/><circle cx="28" cy="18.5" r="2.3" fill="#153651"/><circle cx="9" cy="18.5" r="1.1" fill="#f2ae4e"/><circle cx="15" cy="18.5" r="1.1" fill="#f2ae4e"/><circle cx="21" cy="18.5" r="1.1" fill="#f2ae4e"/><circle cx="28" cy="18.5" r="1" fill="#f2ae4e"/></svg><span>Freie Fahrt!</span>',
  prompt: 'Wähle ein Werkzeug und tippe auf ein Feld.',
  guideHtml: `
    <p>Verbinde die beiden Gleise, die über den Rand führen, zu <strong>einer durchgehenden Strecke</strong>. Keine Abzweigungen, Kreuzungen oder geschlossenen Runden. Die hinterlegten Gleise sind fest.</p>
    <p><strong>Randzahlen:</strong> Oben steht die Anzahl der Gleisfelder pro Spalte, rechts die pro Zeile. Grün bedeutet erreicht, Rot bedeutet überschritten.</p>
    <p><strong>Gleise legen:</strong> Wähle eine Gerade oder Kurve und tippe auf ein Feld. Erneutes Antippen mit demselben Werkzeug entfernt das Stück.</p>
    <p><strong>Notizen:</strong> Die graue Kreuzung mit ? merkt ein Gleis vor, dessen Form noch offen ist. Sie zählt für die Randzahlen, ist aber kein fertiges Gleis. Ein × markiert ein leeres Feld. Leere Felder müssen nicht markiert werden. Der Radierer entfernt deine Eingaben.</p>
    <p><strong>Tipp:</strong> Das umrandete Feld und die Erklärung zeigen den nächsten Schritt. Du setzt ihn selbst um.</p>
  `,
  levelLabel: i => `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      '<path fill="none" stroke="var(--tree)" stroke-width="4" d="M40 36 21 80M45 36 60 80M34 45h17M29 55h26M23 69h37"/>',
      { treesAndWaves: true },
    );
  },
  createState: () => ({ tiles: {}, seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.tiles ?? {}).length,
  loadPuzzle: (day, level) => trackPuzzle(day, level),
  setup: setupTracks,
  draw: (grid, state, hint) => drawTracks(grid, state.tiles, hint),
  applyAction(grid, state, cell, piece) {
    if (state.solved || grid.given[cell] || (!piece && !state.tiles[cell])) return null;
    const nextTiles = { ...state.tiles };
    if (!piece || nextTiles[cell] === piece) delete nextTiles[cell];
    else nextTiles[cell] = piece;
    return {
      prev: { tiles: state.tiles },
      next: { tiles: nextTiles },
    };
  },
  verify(grid, state) {
    const conflict = trackError(grid, state.tiles);
    return { message: conflict?.message || 'Bisher stimmt alles!', hint: conflict };
  },
  hint(grid, state) {
    const conflict = trackError(grid, state.tiles);
    if (conflict) return { message: conflict.message, hint: conflict };
    const hint = trackHint(grid, Object.assign(grid.given.slice(), state.tiles));
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return {
      message: `${hint.reason} Vorschlag: ${pieces[hint.piece]}${hint.piece.length === 1 ? ` (${hint.piece})` : ''}.`,
      hint,
      isHint: true,
    };
  },
  cleanup: cleanupTracksBoard,
  startWinAnimation: startTrackWinAnimation,
  lexicon: tracksLexicon,
};
