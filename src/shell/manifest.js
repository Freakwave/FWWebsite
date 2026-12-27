import riverArt from '../games/river/hero.svg';
import tracksArt from '../games/tracks/hero.svg';
import fieldsArt from '../games/fields/hero.svg';
import snakeArt from '../games/snake/hero.svg';
import zoodokuArt from '../games/zoodoku/hero.svg';
import aquariumArt from '../games/aquarium/hero.svg';
import sunpathArt from '../games/sunpath/hero.svg';
import bridgesArt from '../games/bridges/hero.svg';
import tentsArt from '../games/tents/hero.svg';
import akariArt from '../games/akari/hero.svg';
import shikakuArt from '../games/shikaku/hero.svg';
import kuromasuArt from '../games/kuromasu/hero.svg';

/**
 * Lightweight game manifest used by the shell for overview cards, tab navigation,
 * progress calculation, and on-demand dynamic loading of each game's engine chunk.
 */
export const GAME_MANIFEST = [
  {
    id: 'river',
    storage: 'flussschleife',
    title: 'Flussschleife',
    home: '#heute',
    archive: '#archiv',
    play: '#spiel',
    hashPrefixes: ['#heute', '#archiv', '#spiel'],
    art: riverArt,
    tint: '#dff6f5',
    topTint: '#dbf2fb',
    duration: '3–8 Min.',
    summary: 'Zeichne einen Fluss durch alle freien Felder und schließe ihn zu einer Schleife.',
    heroText: 'Zeichne einen Fluss durch alle freien Felder – ohne Wände zu kreuzen – und schließe ihn zu einer Schleife.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10q4.5-4 9 0t9 0M3 15q4.5-4 9 0t9 0"/></svg>',
    createState: () => ({ paths: [], marks: [], seconds: 0, solved: false }),
    isStarted: saved => saved.paths?.length || saved.marks?.length || 0,
    load: () => import('../games/river/index.js'),
  },
  {
    id: 'tracks',
    storage: 'gleiswechsel',
    title: 'Gleiswechsel',
    home: '#gleiswechsel',
    archive: '#gleisarchiv',
    play: '#gleis',
    hashPrefixes: ['#gleis'],
    art: tracksArt,
    tint: '#e6f5f0',
    topTint: '#ddf2f8',
    duration: '4–10 Min.',
    summary: 'Verbinde beide Streckenenden anhand der Randzahlen zu einer durchgehenden Bahnlinie.',
    heroText: 'Verbinde die beiden Streckenenden. Die Zahlen am Rand verraten, wie viele Gleise du brauchst.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M9 14h.1m5.9 0h.1M9 18l-3 3m9-3 3 3"/></svg>',
    createState: () => ({ tiles: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.tiles ?? {}).length,
    load: () => import('../games/tracks/index.js'),
  },
  {
    id: 'fields',
    storage: 'farbfelder',
    title: 'Farbfelder',
    home: '#farbfelder',
    archive: '#felderarchiv',
    play: '#felder',
    hashPrefixes: ['#farbfelder', '#felder'],
    art: fieldsArt,
    tint: '#dff4ec',
    topTint: '#d8eff8',
    duration: '3–8 Min.',
    summary: 'Färbe jedes Feld grün oder blau, sodass passende Regionen entstehen, die sich nicht berühren.',
    heroText: 'Färbe jedes Feld grün oder blau, sodass passende Farbfelder entstehen, die sich nicht berühren.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
    createState: () => ({ cells: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.cells ?? {}).length,
    load: () => import('../games/fields/index.js'),
  },
  {
    id: 'snake',
    storage: 'schlangenring',
    title: 'Schlangenring',
    home: '#schlangenring',
    archive: '#schlangenarchiv',
    play: '#schlange',
    hashPrefixes: ['#schlang'],
    art: snakeArt,
    tint: '#f7eed8',
    topTint: '#dcf3fb',
    duration: '4–10 Min.',
    summary: 'Lege eine geschlossene Schlange entlang der Punkte passend zu allen Zahlenfeldern.',
    heroText: 'Lege eine geschlossene Schlange entlang der Punkte. Jede Zahl verrät, wie viele Kanten um das Feld zur Schlange gehören.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15c0-6 4-10 9-10 4 0 6 3 6 6s-2 6-6 6c-3 0-5-2-5-4.5S11 9 13.5 9"/><circle cx="14.5" cy="9" r="1"/></svg>',
    createState: () => ({ paths: [], marks: [], seconds: 0, solved: false }),
    isStarted: saved => saved.paths?.length || saved.marks?.length || 0,
    load: () => import('../games/snake/index.js'),
  },
  {
    id: 'zoodoku',
    storage: 'zoodoku',
    title: 'Zoodoku',
    home: '#zoodoku',
    archive: '#zooarchiv',
    play: '#zoo',
    hashPrefixes: ['#zoo'],
    art: zoodokuArt,
    tint: '#fdf2dc',
    topTint: '#dbf1fb',
    duration: '5–12 Min.',
    summary: 'Platziere jedes Tier im Zoo und finde mit den Hinweisen heraus, wer allein mit Pippa war.',
    heroText: 'Platziere jedes Tier im Zoo – genau eines pro Zeile und Spalte – und finde heraus, wer allein mit Pippa im Gehege war.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="9.5" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9.5" r="2"/><path d="M8.5 16.5c0-2.5 1.8-4 3.5-4s3.5 1.5 3.5 4c0 1.8-1.4 2.8-3.5 2.8s-3.5-1-3.5-2.8z"/></svg>',
    createState: () => ({ placements: {}, notes: {}, marks: [], seconds: 0, solved: false }),
    isStarted: saved =>
      Object.keys(saved.placements ?? {}).length ||
      Object.keys(saved.notes ?? {}).length ||
      saved.marks?.length ||
      0,
    load: () => import('../games/zoodoku/index.js'),
  },
  {
    id: 'aquarium',
    storage: 'aquarium',
    title: 'Aquarium',
    home: '#aquarium',
    archive: '#aquariumarchiv',
    play: '#becken',
    hashPrefixes: ['#aquarium', '#becken'],
    art: aquariumArt,
    tint: '#dff5fb',
    topTint: '#ccf3fc',
    duration: '3–8 Min.',
    summary: 'Fülle abgeschlossene Becken nach den Randzahlen mit Wasser – innerhalb jedes Beckens gilt die Schwerkraft.',
    heroText: 'Fülle die Becken mit Wasser passend zu den Randzahlen – die Schwerkraft zieht das Wasser in jedem Becken nach unten.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 12q4.5-2.5 9 0t9 0"/><circle cx="9" cy="16" r="1"/><circle cx="15" cy="15" r="1.2"/></svg>',
    createState: () => ({ cells: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.cells ?? {}).length,
    load: () => import('../games/aquarium/index.js'),
  },
  {
    id: 'sunpath',
    storage: 'sonnenpfad',
    title: 'Sonnenpfad',
    home: '#sonnenpfad',
    archive: '#sonnenarchiv',
    play: '#sonne',
    hashPrefixes: ['#sonne'],
    art: sunpathArt,
    tint: '#fff5db',
    topTint: '#d6effc',
    duration: '4–10 Min.',
    summary: 'Platziere Sonnenblumen, Kristalle und Bäume im Sonnen- und Regenbogenlicht passend zu allen Randzahlen.',
    heroText: 'Fülle alle Felder mit Sonnenblumen, Kristallen und Bäumen – Regenwolken lenken Sonnenstrahlen ab und verwandeln sie in Regenbogenlicht.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17a8 8 0 0 1 16 0"/><path d="M7.5 17a4.5 4.5 0 0 1 9 0"/><circle cx="12" cy="7" r="2"/></svg>',
    createState: () => ({ cells: {}, notes: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.cells ?? {}).length || Object.keys(saved.notes ?? {}).length,
    load: () => import('../games/sunpath/index.js'),
  },
  {
    id: 'bridges',
    storage: 'inselbruecken',
    title: 'Inselbrücken',
    home: '#inselbruecken',
    archive: '#brueckenarchiv',
    play: '#bruecke',
    hashPrefixes: ['#inselbr', '#bruecke'],
    art: bridgesArt,
    tint: '#fdeee6',
    topTint: '#fbe7dc',
    duration: '4–12 Min.',
    summary: 'Verbinde alle Inseln durch einfache und doppelte Holzbrücken zu einem einzigen zusammenhängenden Inselnetz.',
    heroText: 'Verbinde alle Inseln durch einfache und doppelte Holzbrücken zu einem einzigen zusammenhängenden Inselnetz.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="3"/><circle cx="18.5" cy="12" r="3"/><path d="M8.5 10.2h7M8.5 13.8h7"/></svg>',
    createState: () => ({ bridges: {}, marks: [], seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.bridges ?? {}).length || saved.marks?.length || 0,
    load: () => import('../games/bridges/index.js'),
  },
  {
    id: 'tents',
    storage: 'zeltplatz',
    title: 'Zeltplatz',
    home: '#zeltplatz',
    archive: '#zeltarchiv',
    play: '#zelt',
    hashPrefixes: ['#zelt'],
    art: tentsArt,
    tint: '#dbe9ee',
    topTint: '#d8ebf6',
    duration: '3–10 Min.',
    summary: 'Stelle neben jeden Baum ein Zelt nach den Randzahlen – ohne dass sich Zelte berühren.',
    heroText: 'Stelle neben jeden Baum genau ein Zelt. Die Zahlen am Rand zeigen, wie viele Zelte pro Zeile und Spalte stehen – Zelte dürfen sich nicht einmal diagonal berühren.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 3.5 19h17Z"/><path d="M12 12 9.5 19h5Z"/></svg>',
    createState: () => ({ cells: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.cells ?? {}).length,
    load: () => import('../games/tents/index.js'),
  },
  {
    id: 'akari',
    storage: 'laternenhof',
    title: 'Laternenhof',
    home: '#laternenhof',
    archive: '#laternenarchiv',
    play: '#laterne',
    hashPrefixes: ['#laterne'],
    art: akariArt,
    tint: '#e9e5ee',
    topTint: '#dce8f6',
    duration: '3–10 Min.',
    summary: 'Erleuchte alle Felder im Hof mit Laternen passend zu den Mauerzahlen – ohne dass Laternen sich anstrahlen.',
    heroText: 'Stelle Laternen im Hof auf, sodass jedes helle Feld beleuchtet wird. Zahlen auf den Mauern zeigen die genaue Anzahl angrenzender Laternen, und keine zwei Laternen dürfen sich anstrahlen.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h6M12 2v3"/><rect x="7" y="5" width="10" height="12" rx="3"/><path d="M9 20h6M12 9v4"/></svg>',
    createState: () => ({ cells: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.cells ?? {}).length,
    load: () => import('../games/akari/index.js'),
  },
  {
    id: 'shikaku',
    storage: 'gartenbeete',
    title: 'Gartenbeete',
    home: '#gartenbeete',
    archive: '#beetearchiv',
    play: '#beet',
    hashPrefixes: ['#gartenbeete', '#beet'],
    art: shikakuArt,
    tint: '#eef6e4',
    topTint: '#d9effa',
    duration: '3–9 Min.',
    summary: 'Teile den ganzen Garten in rechteckige Beete auf – jedes Beet enthält genau eine Zahl passend zu seiner Fläche.',
    heroText: 'Zerlege den gesamten Garten in rechteckige Beete. Jedes Beet enthält genau eine Zahl, die seiner Fläche aus Breite mal Höhe entspricht.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="11" height="8" rx="2"/><rect x="16" y="3" width="5" height="18" rx="2"/><rect x="3" y="13" width="11" height="8" rx="2"/></svg>',
    createState: () => ({ rects: [], seconds: 0, solved: false }),
    isStarted: saved => saved.rects?.length ?? 0,
    load: () => import('../games/shikaku/index.js'),
  },
  {
    id: 'kuromasu',
    storage: 'schaefchenblick',
    title: 'Schäfchenblick',
    home: '#schaefchenblick',
    archive: '#schaefchenarchiv',
    play: '#schaefchen',
    hashPrefixes: ['#schaefchen'],
    art: kuromasuArt,
    tint: '#edf5e6',
    topTint: '#d8f0fc',
    duration: '4–10 Min.',
    summary: 'Lege Heuballen auf die Wiese, sodass jedes Schäfchen genau seine Zahl an freien Wiesenfeldern überblickt.',
    heroText: 'Lege goldene Heuballen auf die Wiese: Jedes Schäfchen zählt alle freien Wiesenfelder, die es geradeaus in alle vier Richtungen sieht (inklusive eigenem Feld). Heuballen dürfen sich nicht berühren und die Wiese bleibt zusammenhängend.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="4"/><circle cx="15" cy="12" r="4"/><circle cx="12" cy="9" r="4"/><circle cx="12" cy="14" r="3.5"/><path d="M9 17.5V20M15 17.5V20"/></svg>',
    createState: () => ({ cells: {}, seconds: 0, solved: false }),
    isStarted: saved => Object.keys(saved.cells ?? {}).length,
    load: () => import('../games/kuromasu/index.js'),
  },
];

export const GAME_ORDER = GAME_MANIFEST.map(game => game.id);
export const GAME_META_BY_ID = Object.fromEntries(GAME_MANIFEST.map(game => [game.id, game]));

const loadedModules = new Map();

export function detectGameId(hash) {
  for (const game of GAME_MANIFEST) {
    if (game.id === 'river') continue;
    if (game.hashPrefixes.some(prefix => hash.startsWith(prefix))) return game.id;
  }
  return 'river';
}

export function getLoadedGames() {
  return [...loadedModules.values()];
}

export async function loadGameModule(id) {
  if (loadedModules.has(id)) return loadedModules.get(id);
  const meta = GAME_META_BY_ID[id];
  if (!meta) throw new Error(`Unknown game: ${id}`);
  const mod = await meta.load();
  const game = mod.default;
  loadedModules.set(id, game);
  return game;
}
