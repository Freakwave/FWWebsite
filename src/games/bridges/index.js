import { gameArchivePath, gameHomePath } from '../../shared/routes.js';
import { buildThumbnail } from '../../shared/thumbnail.js';
import { bridgesError, bridgesHint, bridgesLevels, bridgesPuzzle } from './puzzle.js';
import { cleanupBridgesBoard, drawBridges, setupBridges } from './board.js';
import { startBridgesWinAnimation } from './win-animation.js';
import heroArt from './hero.svg';
import { bridgesLexicon } from './lexicon.js';

export default {
  id: 'bridges',
  storage: 'inselbruecken',
  title: 'Inselbrücken',
  home: gameHomePath('bridges'),
  archive: gameArchivePath('bridges'),
  play: gameHomePath('bridges'),
  boardEl: '#bridgesBoard',
  boardMarkup: `
    <div id="bridges">
      <svg id="bridgesBoard" role="application" aria-label="Inselbrücken-Spielfeld"></svg>
    </div>
  `,
  art: heroArt,
  tint: '#fdeee6',
  summary: 'Verbinde alle Inseln durch einfache und doppelte Holzbrücken zu einem einzigen zusammenhängenden Inselnetz.',
  heroText: 'Verbinde alle Inseln durch einfache und doppelte Holzbrücken zu einem einzigen zusammenhängenden Inselnetz.',
  icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="3"/><circle cx="18.5" cy="12" r="3"/><path d="M8.5 10.2h7M8.5 13.8h7"/></svg>',
  winText: () => 'Geschafft! Alle Inseln sind über leuchtende Brücken verbunden.',
  winBadge: '<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M2 20q7-2.5 14 0t14 0" fill="none" stroke="#39b6e6" stroke-width="2.2" stroke-linecap="round"/><path d="M5 17q10-7.5 20 0" fill="none" stroke="#6e411a" stroke-width="3.6" stroke-linecap="round"/><path d="M5 17q10-7.5 20 0" fill="none" stroke="#df9b52" stroke-width="2" stroke-linecap="round"/><circle cx="5.5" cy="18" r="3.4" fill="#2ea86e"/><circle cx="25.5" cy="18" r="3.6" fill="#2ea86e"/><path d="M23.5 16l1-10h2l1 10Z" fill="#fffaf0" stroke="#1c3c55" stroke-width=".8"/><rect x="24.1" y="9.8" width="2.8" height="2.4" fill="#e04f35"/><circle cx="25.5" cy="5.2" r="1.8" fill="#ffe175"/><circle cx="15" cy="12" r="2.2" fill="#ffe175" stroke="#d96b18" stroke-width=".7"/></svg><span>Alle Inseln verbunden!</span>',
  prompt: 'Ziehe von einer Insel zur nächsten oder tippe zwischen zwei Inseln (1× einfach, 2× doppelt).',
  guideHtml: `
    <p><strong>Ziel:</strong> Verbinde alle Inseln mit <strong>einfachen oder doppelten Holzbrücken</strong>, sodass alle Inseln ein einziges zusammenhängendes Inselnetz bilden.</p>
    <p><strong>Regeln:</strong> Brücken verlaufen nur waagerecht oder senkrecht zwischen benachbarten Inseln und dürfen einander <strong>nicht kreuzen</strong>. Die Zahl auf jeder Insel gibt genau an, wie viele Brücken dort ankommen (eine Doppelbrücke zählt als 2). Grün bedeutet komplett, Rot bedeutet zu viele Brücken.</p>
    <p><strong>Brücken bauen:</strong> Ziehe von einer Insel in die gewünschte Richtung, tippe direkt auf den Wasserweg zwischen zwei Inseln oder tippe nacheinander zwei Nachbarinseln an. 1× ergibt eine einfache Brücke, 2× eine Doppelbrücke, 3× löscht die Verbindung.</p>
    <p><strong>Markierungen &amp; Übersicht:</strong> Mit Rechtsklick auf einen Wasserweg setzt du ein <strong>×</strong> zum Ausschließen. Halte eine Insel kurz gedrückt, um ihre gesamte verbundene Inselgruppe hervorzuheben.</p>
  `,
  levelLabel: i => `${bridgesLevels[i].name} · ${bridgesLevels[i].w} × ${bridgesLevels[i].h}`,
  thumbnail(date) {
    return buildThumbnail(
      date,
      `<rect y="48" width="80" height="32" fill="#2aa0bd"/>
       <path fill="none" stroke="#704019" stroke-width="5.5" stroke-linecap="round" d="M18 60q22-11 44 0"/>
       <path fill="none" stroke="#df9b52" stroke-width="3.2" stroke-linecap="round" d="M18 60q22-11 44 0"/>
       <ellipse cx="18" cy="64" rx="14" ry="7" fill="#32a86e"/>
       <ellipse cx="62" cy="64" rx="14" ry="7" fill="#2a9962"/>
       <path d="M58 60l2-20h4l2 20Z" fill="#fffaf0"/>
       <rect x="59.2" y="47" width="5.6" height="4" fill="#e04f35"/>
       <circle cx="62" cy="38" r="2.8" fill="#ffe175"/>
       <circle cx="40" cy="54" r="2.8" fill="#ffe175"/>`,
    );
  },
  createState: () => ({ bridges: {}, marks: [], seconds: 0, solved: false }),
  isStarted: saved => Object.keys(saved.bridges ?? {}).length || saved.marks?.length || 0,
  loadPuzzle: (day, level) => bridgesPuzzle(day, level),
  setup: setupBridges,
  draw: drawBridges,
  applyAction(grid, state, edgeId, options = {}) {
    if (state.solved) return null;
    const edge = grid.edgeById.get(edgeId);
    if (!edge) return null;
    const prevBridges = { ...(state.bridges ?? {}) };
    const prevMarks = [...(state.marks ?? [])];
    const nextBridges = { ...prevBridges };
    const nextMarks = prevMarks.filter(id => id !== edgeId);

    if (options.toggleMark) {
      if (prevBridges[edgeId]) {
        delete nextBridges[edgeId];
        nextMarks.push(edgeId);
      } else if (!prevMarks.includes(edgeId)) {
        nextMarks.push(edgeId);
      }
    } else {
      const current = Number(prevBridges[edgeId] ?? 0);
      const nextCount = (current + 1) % 3;
      if (nextCount > 0) {
        const crosses = grid.crosses[edge.index].some(c => (prevBridges[grid.edges[c].id] ?? 0) >= 1);
        if (crosses) {
          return { feedback: 'Brücken dürfen einander nicht kreuzen.' };
        }
        nextBridges[edgeId] = nextCount;
      } else {
        delete nextBridges[edgeId];
      }
    }

    return {
      prev: { bridges: prevBridges, marks: prevMarks },
      next: { bridges: nextBridges, marks: nextMarks },
    };
  },
  verify(grid, state) {
    const conflict = bridgesError(grid, state);
    return {
      message: conflict?.message || 'Bisher stimmt alles!',
      hint: conflict ? { ...conflict, isError: true } : null,
    };
  },
  hint(grid, state) {
    const conflict = bridgesError(grid, state);
    if (conflict) return { message: conflict.message, hint: { ...conflict, isError: true } };
    const hint = bridgesHint(grid, state);
    if (!hint) return { message: 'Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.' };
    return { message: hint.message, hint, isHint: true };
  },
  cleanup: cleanupBridgesBoard,
  startWinAnimation: startBridgesWinAnimation,
  lexicon: bridgesLexicon,
};
