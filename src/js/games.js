import '@fontsource-variable/nunito';
import { levels } from './levels.js';
import { dailyRecipe, firstGeneratedDay } from './calendar.js';
import { dayKey, edge, puzzle, suggestEdge } from './river.js';
import { pieces, trackPuzzle, trackHint } from './tracks.js';
import { drawTracks, setupTracks, trackError } from './track-board.js';
import { fieldColors, fieldHint, fieldsError, fieldsPuzzle } from './fields.js';
import { drawFields, setupFields } from './fields-board.js';
import { nextSnakeEdgeState, snakeError, snakeHint, snakePuzzle } from './snake.js';
import { drawSnake, setupSnake } from './snake-board.js';
import { zoodokuError, zoodokuHint, zoodokuLevels, zoodokuPuzzle } from './zoodoku.js';
import { drawZoodoku, setupZoodoku } from './zoodoku-board.js';
import { aquariumError, aquariumHint, aquariumPuzzle, aquariumStates } from './aquarium.js';
import { drawAquarium, setupAquarium } from './aquarium-board.js';
import { sunpathError, sunpathHint, sunpathLevels, sunpathObjects, sunpathPuzzle } from './sunpath.js';
import { drawSunpath, setupSunpath } from './sunpath-board.js';
import { bridgesError, bridgesHint, bridgesLevels, bridgesPuzzle } from './bridges.js';
import { drawBridges, setupBridges } from './bridges-board.js';
import {
  startAquariumWinAnimation,
  startBridgesWinAnimation,
  startFieldsWinAnimation,
  startRiverWinAnimation,
  startSnakeWinAnimation,
  startSunpathWinAnimation,
  startTrackWinAnimation,
  startZoodokuWinAnimation,
  stopWinAnimation,
} from './win-animation.js';
import {
  LONG_PRESS_MOVE_TOLERANCE,
  LONG_PRESS_MS,
  findRiverSegment,
} from './segment-highlight.js';
import riverArt from '../river.svg';
import trainArt from '../train.svg';
import fieldsArt from '../fields.svg';
import snakeArt from '../snake.svg';
import zooArt from '../zoo.svg';
import aquariumArt from '../aquarium.svg';
import sunpathArt from '../sunpath.svg';
import bridgesArt from '../bridges.svg';

const SVG_NS = 'http://www.w3.org/2000/svg';
const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const memory = new Map();
const GAME_ORDER = ['river', 'tracks', 'fields', 'snake', 'zoodoku', 'aquarium', 'sunpath', 'bridges'];
const GAME_META = {
  river: {
    storage: 'flussschleife',
    title: 'Flussschleife',
    home: '#heute',
    archive: '#archiv',
    play: '#spiel',
    guide: '#riverGuide',
    art: riverArt,
    tint: '#dff6f5',
    summary: 'Zeichne einen Fluss durch alle freien Felder und schließe ihn zu einer Schleife.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8q5-4 10 0t10 0M2 15q5-4 10 0t10 0"/></svg>',
    winText: 'Geschafft! Dein Fluss fließt im Kreis.',
    prompt: 'Ziehe von Feld zu Feld. Tippe auf eine Grenze für ×.',
  },
  tracks: {
    storage: 'gleiswechsel',
    title: 'Gleiswechsel',
    home: '#gleiswechsel',
    archive: '#gleisarchiv',
    play: '#gleis',
    guide: '#trackGuide',
    art: trainArt,
    tint: '#e6f5f0',
    summary: 'Verbinde beide Streckenenden anhand der Randzahlen zu einer durchgehenden Bahnlinie.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M9 14h.1m5.9 0h.1M9 18l-3 3m9-3 3 3"/></svg>',
    winText: 'Geschafft! Die Strecke ist frei.',
    prompt: 'Wähle ein Werkzeug und tippe auf ein Feld.',
  },
  fields: {
    storage: 'farbfelder',
    title: 'Farbfelder',
    home: '#farbfelder',
    archive: '#felderarchiv',
    play: '#felder',
    guide: '#fieldsGuide',
    art: fieldsArt,
    tint: '#dff4ec',
    summary: 'Färbe jedes Feld grün oder blau, sodass passende Regionen entstehen, die sich nicht berühren.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
    winText: 'Geschafft! Alle Farbfelder passen perfekt.',
    prompt: 'Tippe auf ein Feld: 1× Grün, 2× Blau, 3× Leer.',
  },
  snake: {
    storage: 'schlangenring',
    title: 'Schlangenring',
    home: '#schlangenring',
    archive: '#schlangenarchiv',
    play: '#schlange',
    guide: '#snakeGuide',
    art: snakeArt,
    tint: '#f7eed8',
    summary: 'Lege eine geschlossene Schlange entlang der Punkte passend zu allen Zahlenfeldern.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15c0-6 4-10 9-10 4 0 6 3 6 6s-2 6-6 6c-3 0-5-2-5-4.5S11 9 13.5 9"/><circle cx="14.5" cy="9" r="1"/></svg>',
    winText: 'Geschafft! Die Schlange hat ihren Kreis geschlossen.',
    prompt: 'Tippe auf eine Kante: 1× Schlange, 2× ×, 3× Leer.',
  },
  zoodoku: {
    storage: 'zoodoku',
    title: 'Zoodoku',
    home: '#zoodoku',
    archive: '#zooarchiv',
    play: '#zoo',
    guide: '#zoodokuGuide',
    art: zooArt,
    tint: '#fdf2dc',
    summary: 'Platziere jedes Tier im Zoo und finde mit den Hinweisen heraus, wer allein mit Pippa war.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="9.5" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9.5" r="2"/><path d="M8.5 16.5c0-2.5 1.8-4 3.5-4s3.5 1.5 3.5 4c0 1.8-1.4 2.8-3.5 2.8s-3.5-1-3.5-2.8z"/></svg>',
    winText: 'Geschafft! Alle Tiere stehen am richtigen Platz.',
    prompt: 'Tier auswählen, tippen für Notiz, halten oder „Setzen“ zum Platzieren.',
  },
  aquarium: {
    storage: 'aquarium',
    title: 'Aquarium',
    home: '#aquarium',
    archive: '#aquariumarchiv',
    play: '#becken',
    guide: '#aquariumGuide',
    art: aquariumArt,
    tint: '#dff5fb',
    summary: 'Fülle abgeschlossene Becken nach den Randzahlen mit Wasser – innerhalb jedes Beckens gilt die Schwerkraft.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 12q4.5-2.5 9 0t9 0"/><circle cx="9" cy="16" r="1"/><circle cx="15" cy="15" r="1.2"/></svg>',
    winText: 'Geschafft! Alle Becken sind perfekt gefüllt.',
    prompt: 'Tippe auf ein Feld: 1× Wasser, 2× × (leer), 3× Offen.',
  },
  sunpath: {
    storage: 'sonnenpfad',
    title: 'Sonnenpfad',
    home: '#sonnenpfad',
    archive: '#sonnenarchiv',
    play: '#sonne',
    guide: '#sunpathGuide',
    art: sunpathArt,
    tint: '#fff5db',
    summary: 'Platziere Sonnenblumen, Kristalle und Bäume im Sonnen- und Regenbogenlicht passend zu allen Randzahlen.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17a8 8 0 0 1 16 0M7.5 17a4.5 4.5 0 0 1 9 0"/><circle cx="12" cy="6.5" r="2"/></svg>',
    winText: 'Geschafft! Strahlend gelöst – alle Sonnen- und Regenbogenpfade leuchten.',
    prompt: 'Tippe auf eine Randzahl für den Lichtstrahl. Wähle unten ein Objekt oder Notiz.',
  },
  bridges: {
    storage: 'inselbruecken',
    title: 'Inselbrücken',
    home: '#inselbruecken',
    archive: '#brueckenarchiv',
    play: '#bruecke',
    guide: '#bridgesGuide',
    art: bridgesArt,
    tint: '#fdeee6',
    summary: 'Verbinde alle Inseln durch einfache und doppelte Holzbrücken zu einem einzigen zusammenhängenden Inselnetz.',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="3"/><circle cx="18.5" cy="12" r="3"/><path d="M8.5 10.2h7M8.5 13.8h7"/></svg>',
    winText: 'Geschafft! Alle Inseln sind über leuchtende Brücken verbunden.',
    prompt: 'Ziehe von einer Insel zur nächsten oder tippe zwischen zwei Inseln (1× einfach, 2× doppelt).',
  },
};

let mode = 'river', level = 0;
const saveVersion = 5;
const keyFor = (gameMode, date, index, version = saveVersion) =>
  `${GAME_META[gameMode].storage}:${version}:${date}:${index}`;
const key = (date, index, version = saveVersion) => keyFor(mode, date, index, version);
const playLinkFor = (gameMode, date, index) =>
  `${GAME_META[gameMode].play}/${date}${index ? `/${index}` : ''}`;
const playLink = (date, index) => playLinkFor(mode, date, index);
const freshStateFor = gameMode => ({
  ...(gameMode === 'tracks'
    ? { tiles: {} }
    : gameMode === 'fields' || gameMode === 'aquarium'
      ? { cells: {} }
      : gameMode === 'sunpath'
        ? { cells: {}, notes: {} }
        : gameMode === 'zoodoku'
          ? { placements: {}, notes: {}, marks: [] }
          : gameMode === 'bridges'
            ? { bridges: {}, marks: [] }
            : { paths: [], marks: [] }),
  seconds: 0,
  solved: false,
});
const freshState = () => freshStateFor(mode);
const playedFor = (gameMode, saved) => (
  gameMode === 'tracks'
    ? Object.keys(saved.tiles ?? {}).length
    : gameMode === 'fields' || gameMode === 'aquarium'
      ? Object.keys(saved.cells ?? {}).length
      : gameMode === 'sunpath'
        ? (Object.keys(saved.cells ?? {}).length || Object.keys(saved.notes ?? {}).length || 0)
        : gameMode === 'zoodoku'
          ? (Object.keys(saved.placements ?? {}).length || Object.keys(saved.notes ?? {}).length || saved.marks?.length || 0)
          : gameMode === 'bridges'
            ? (Object.keys(saved.bridges ?? {}).length || saved.marks?.length || 0)
            : (saved.paths?.length || saved.marks?.length || 0)
);
const played = saved => playedFor(mode, saved);
const displayDate = (day, year = false) => new Date(day).toLocaleDateString('de-DE', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...(year && { year: 'numeric' }),
});

function isOverviewHash(hash) {
  return !hash || hash === '#' || hash === '#start';
}

function detectMode(hash) {
  if (hash.startsWith('#gleis')) return 'tracks';
  if (hash.startsWith('#farbfelder') || hash.startsWith('#felder')) return 'fields';
  if (hash.startsWith('#schlang')) return 'snake';
  if (hash.startsWith('#zoo')) return 'zoodoku';
  if (hash.startsWith('#aquarium') || hash.startsWith('#becken')) return 'aquarium';
  if (hash.startsWith('#sonne')) return 'sunpath';
  if (hash.startsWith('#inselbr') || hash.startsWith('#bruecke')) return 'bridges';
  return 'river';
}

function load(id, gameMode = mode) {
  if (memory.has(id)) return memory.get(id);
  try {
    const saved = JSON.parse(localStorage.getItem(id));
    if (saved) {
      memory.set(id, saved);
      return saved;
    }
  } catch (error) {
    console.error(error);
    $('#warning').textContent = 'Der Spielstand konnte nicht geladen werden.';
  }
  return freshStateFor(gameMode);
}

function loadFor(gameMode, date, index) {
  return load(keyFor(gameMode, date, index), gameMode);
}

function save() {
  state.seconds = elapsed();
  state.updated = Date.now();
  const id = key(day, level);
  memory.set(id, state);
  try {
    localStorage.setItem(id, JSON.stringify(state));
  } catch (error) {
    console.error(error);
    $('#warning').textContent = 'Speichern nicht möglich. Dein Fortschritt bleibt nur bis zum Neuladen erhalten.';
  }
}

function streak(overview = false) {
  const solved = overview
    ? date => GAME_ORDER.some(m => levels.some((_, i) => loadFor(m, date, i).solved))
    : date => levels.some((_, i) => loadFor(mode, date, i).solved);
  let days = 0;
  const start = solved(dayKey()) ? 0 : 1;
  while (solved(dayKey(start + days))) days++;
  $('#streak b').textContent = `${days} ${days === 1 ? 'Tag' : 'Tage'}`;
}

function progressFor(gameMode, date) {
  const saves = levels.map((_, i) => loadFor(gameMode, date, i));
  const completed = saves.filter(saved => saved.solved).length;
  const latest = saves.reduce((best, saved, i) =>
    !saved.solved && playedFor(gameMode, saved) && saved.updated > (saves[best]?.updated ?? 0) ? i : best, -1);
  const index = latest >= 0 ? latest : Math.max(0, saves.findIndex(saved => !saved.solved));
  const status = completed ? `${completed} von ${levels.length} gelöst` :
    latest >= 0 ? `${levels[index].name} begonnen` : `${levels.length} Stufen`;
  return {
    link: playLinkFor(gameMode, date, index),
    saved: saves[index],
    saves,
    completed,
    started: latest >= 0,
    status,
    complete: completed === levels.length,
  };
}

function progress(date) {
  return progressFor(mode, date);
}

function thumbnail(date) {
  const n = Date.parse(date) / 86400000;
  const bend = 12 + n % 19;
  const motif = mode === 'tracks'
    ? `<path fill="none" stroke="var(--tree)" stroke-width="4" d="M40 36 21 80M45 36 60 80M34 45h17M29 55h26M23 69h37"/>`
    : mode === 'fields'
      ? `<path fill="var(--stream)" d="M0 54Q34 44 64 56T80 54V80H0Z"/>
         <path stroke="white" opacity=".75" stroke-width="2" stroke-linecap="round" fill="none" d="M12 64q10-3 20 0m18 5q10-3 20 0"/>
         <path fill="#138d61" d="M0 64Q26 56 44 68V80H0Z"/>
         <g stroke="#f6cf55" stroke-width="2.4" stroke-linecap="round" fill="none">
           <path d="M12 76 14 54M22 77 25 56M32 78 34 59"/>
         </g>`
      : mode === 'snake'
        ? `<path fill="none" stroke="#0c5d42" stroke-width="8.5" stroke-linecap="round" d="M46 47c14-4 22 4 20 14-2 9-14 13-26 12-12-1-22-7-22-15 0-7 8-11 16-10"/>
           <path fill="none" stroke="#1cb079" stroke-width="5.5" stroke-linecap="round" d="M46 47c14-4 22 4 20 14-2 9-14 13-26 12-12-1-22-7-22-15 0-7 8-11 16-10"/>
           <path fill="none" stroke="#f6cf58" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 9" d="M46 47c14-4 22 4 20 14-2 9-14 13-26 12-12-1-22-7-22-15 0-7 8-11 16-10"/>
           <circle cx="35" cy="48" r="4.2" fill="#1cb079" stroke="#0c5d42" stroke-width="1.3"/>
           <circle cx="36.5" cy="46.8" r="1.2" fill="#ffe270"/>`
        : mode === 'zoodoku'
          ? `<rect x="10" y="54" width="60" height="4" rx="2" fill="#b77743"/>
             <rect x="10" y="64" width="60" height="4" rx="2" fill="#9c6134"/>
             <rect x="20" y="48" width="5" height="32" rx="2" fill="#b77743"/>
             <rect x="55" y="48" width="5" height="32" rx="2" fill="#b77743"/>
             <circle cx="40" cy="54" r="10" fill="#253b54"/>
             <ellipse cx="40" cy="56" rx="6.5" ry="7.5" fill="#fff"/>
             <path d="M37 54h6l-3 4.5z" fill="#ff9e2c"/>
             <circle cx="53" cy="59" r="5" fill="#ffca3a" stroke="#c87d0d" stroke-width="1.2"/>`
          : mode === 'aquarium'
            ? `<path fill="#32b5e0" d="M0 48Q20 42 40 48T80 48V80H0Z"/>
               <path stroke="#e8fcff" stroke-width="2.2" stroke-linecap="round" fill="none" d="M10 53q10-3 20 0m22 1q10-3 20 0"/>
               <circle cx="20" cy="64" r="2.2" fill="#e8fcff" opacity=".85"/>
               <circle cx="24" cy="56" r="1.5" fill="#e8fcff" opacity=".85"/>
               <path fill="#ff8f2b" d="M51 64l11-6q-2 6 0 12Z"/>
               <ellipse cx="44" cy="64" rx="10" ry="6.2" fill="#ff7d2c"/>
               <path fill="#fffaf0" d="M41 58.2q1.5 5.8 0 11.6h3q1.5-5.8 0-11.6Z"/>
               <circle cx="38.5" cy="62.8" r="1.4" fill="#123450"/>`
            : mode === 'sunpath'
              ? `<path fill="none" stroke="#ff8fa3" stroke-width="4" d="M10 68a30 30 0 0 1 60 0"/>
                 <path fill="none" stroke="#ffd166" stroke-width="4" d="M14 68a26 26 0 0 1 52 0"/>
                 <path fill="none" stroke="#7ae5b8" stroke-width="4" d="M18 68a22 22 0 0 1 44 0"/>
                 <path fill="none" stroke="#7cc6fe" stroke-width="4" d="M22 68a18 18 0 0 1 36 0"/>
                 <circle cx="26" cy="62" r="7" fill="#ffb703"/>
                 <circle cx="26" cy="62" r="3.2" fill="#5e3116"/>
                 <polygon points="56,51 63,60 59,72 53,72 49,60" fill="#7c4dff"/>
                 <polygon points="56,51 63,60 56,62" fill="#3cd3c4"/>`
              : mode === 'bridges'
                ? `<rect y="48" width="80" height="32" fill="#2aa0bd"/>
                   <path fill="none" stroke="#704019" stroke-width="5.5" stroke-linecap="round" d="M18 60q22-11 44 0"/>
                   <path fill="none" stroke="#df9b52" stroke-width="3.2" stroke-linecap="round" d="M18 60q22-11 44 0"/>
                   <ellipse cx="18" cy="64" rx="14" ry="7" fill="#32a86e"/>
                   <ellipse cx="62" cy="64" rx="14" ry="7" fill="#2a9962"/>
                   <path d="M58 60l2-20h4l2 20Z" fill="#fffaf0"/>
                   <rect x="59.2" y="47" width="5.6" height="4" fill="#e04f35"/>
                   <circle cx="62" cy="38" r="2.8" fill="#ffe175"/>
                   <circle cx="40" cy="54" r="2.8" fill="#ffe175"/>`
                : `<path fill="var(--stream)" d="M42 36Q${-bend} 45 37 54T20 80H60Q83 56 44 50T48 36Z"/>`;
  return `<svg class="thumb t${n % 6}" viewBox="0 0 80 80" aria-hidden="true">
    <g transform="${n % 2 ? 'translate(80 0) scale(-1 1)' : ''}">
      <circle cx="54" cy="20" r="10" fill="var(--sun)"/>
      <path fill="currentColor" opacity=".45" d="M0 33 19 10 43 35 61 23 80 39V80H0Z"/>
      <path fill="currentColor" d="M0 30Q35 48 80 30V80H0Z"/>
      ${motif}
      ${mode === 'fields' || mode === 'snake' || mode === 'zoodoku' || mode === 'aquarium' || mode === 'sunpath' ? '' : '<path fill="var(--tree)" d="M11 52h18l-5-9h3l-7-15-7 15h3ZM56 50h12l-6-17Z"/>'}
      ${mode === 'fields' || mode === 'snake' || mode === 'zoodoku' || mode === 'aquarium' || mode === 'sunpath' ? '' : '<path stroke="white" opacity=".8" stroke-width="2" stroke-linecap="round" d="M39 70h9m-6-5h4M29 47h5"/>'}
    </g></svg>`;
}

function archiveCard(date) {
  const { link, status, complete } = progress(date);
  return `<a class="card" href="${link}">${thumbnail(date)}
    <div><strong>${displayDate(date)}</strong>
    <small>${status}</small></div>${icon(complete ? 'check' : 'arrow')}</a>`;
}

function renderOverview(currentDay) {
  $('#overviewDate').textContent = displayDate(currentDay, true);
  let solvedGames = 0;
  const dots = [];
  const cards = GAME_ORDER.map(id => {
    const meta = GAME_META[id];
    const hasToday = !!dailyRecipe(id, currentDay, 0);
    const prog = progressFor(id, currentDay);
    if (prog.completed > 0) solvedGames++;
    dots.push(`<span class="summary-dot${prog.complete ? ' is-all' : prog.completed > 0 ? ' is-done' : prog.started ? ' is-started' : ''}" title="${meta.title}: ${prog.status}"></span>`);
    const statusClass = prog.complete ? 'is-complete' : prog.completed > 0 ? 'is-progress' : prog.started ? 'is-started' : '';
    const statusLabel = !hasToday
      ? 'Archiv'
      : prog.complete
        ? `${icon('check')}Alle gelöst`
        : prog.completed > 0
          ? `${prog.completed} von ${levels.length} gelöst`
          : prog.started
            ? 'Begonnen'
            : `${levels.length} Stufen`;
    const ctaText = !hasToday
      ? 'Zum Archiv'
      : prog.complete
        ? 'Ansehen'
        : prog.started || prog.completed > 0
          ? 'Weiterspielen'
          : 'Zum Spiel';
    const levelDots = levels.map((lvl, i) => {
      const saved = prog.saves[i];
      const cls = saved.solved ? 'is-solved' : playedFor(id, saved) ? 'is-started' : '';
      return `<span class="level-pill ${cls}" title="${lvl.name}">${lvl.name}</span>`;
    }).join('');
    return `<a class="game-card${prog.complete ? ' is-complete' : ''}" href="${meta.home}" data-game="${id}">
      <div class="game-card-art" style="--card-tint:${meta.tint}">
        <img src="${meta.art}" alt="" loading="lazy">
        <span class="game-card-status ${statusClass}">${statusLabel}</span>
      </div>
      <div class="game-card-body">
        <div class="game-card-title">${meta.icon}<h2>${meta.title}</h2></div>
        <p>${meta.summary}</p>
        <div class="game-card-foot">
          <div class="level-dots" aria-hidden="true">${levelDots}</div>
          <span class="game-card-cta">${ctaText}${icon('arrow')}</span>
        </div>
      </div>
    </a>`;
  });
  $('#dailySummary').innerHTML = `<div class="summary-label">Heute gelöst: <b>${solvedGames} / ${GAME_ORDER.length}</b></div><div class="summary-dots" aria-hidden="true">${dots.join('')}</div>`;
  $('#gameCards').innerHTML = cards.join('');
}

function renderWinNextGames(currentDay) {
  const others = GAME_ORDER.filter(id => id !== mode).map(id => {
    const meta = GAME_META[id];
    const hasDay = !!dailyRecipe(id, currentDay, 0);
    const prog = progressFor(id, currentDay);
    const rank = !hasDay ? 3 : prog.complete ? 2 : prog.completed > 0 ? 1 : 0;
    return { id, meta, hasDay, prog, rank };
  });
  others.sort((a, b) => a.rank - b.rank);
  $('#winGameList').innerHTML = others.map(({ id, meta, hasDay, prog }) => {
    const href = hasDay ? prog.link : meta.home;
    const cls = prog.complete ? 'is-done' : prog.completed > 0 ? 'is-partial' : '';
    const sub = !hasDay
      ? 'Zur Spielseite'
      : prog.complete
        ? 'Alle gelöst'
        : prog.completed > 0
          ? `${prog.completed}/${levels.length} gelöst`
          : prog.started
            ? 'Weiterspielen'
            : 'Jetzt spielen';
    return `<a class="win-game-chip ${cls}" href="${href}" data-game="${id}">
      ${meta.icon}
      <span class="win-game-info"><strong>${meta.title}</strong><small>${sub}</small></span>
      ${icon(prog.complete ? 'check' : 'arrow')}
    </a>`;
  }).join('');
}

const board = $('#board');
let today, day, grid, state, started, gesture, cursor, activeHint = null, riverHighlightActive = false;
const history = [];
const selector = $('#level');
const levelLabel = i => mode === 'zoodoku'
  ? `${zoodokuLevels[i].name} · ${zoodokuLevels[i].size} × ${zoodokuLevels[i].size}`
  : mode === 'sunpath'
    ? `${sunpathLevels[i].name} · ${sunpathLevels[i].w} × ${sunpathLevels[i].h}`
    : mode === 'bridges'
      ? `${bridgesLevels[i].name} · ${bridgesLevels[i].w} × ${bridgesLevels[i].h}`
      : `${levels[i].name} · ${levels[i].w} × ${levels[i].h}`;
levels.forEach((_, i) => selector.add(new Option(levelLabel(i), i)));
selector.onchange = () => { location.hash = playLink(day, Number(selector.value)); };

function route() {
  pause();
  stopWinAnimation();
  cancelRiverGesture();
  activeHint = null;
  $('#game').classList.remove('solved', 'mode-zoodoku');
  board.classList.remove('solved');
  today = dayKey();
  const overview = isOverviewHash(location.hash);
  if (overview) {
    day = null;
    $('#overview').hidden = false;
    $('#games').hidden = true;
    $('#home').hidden = true;
    $('#archive').hidden = true;
    $('#game').hidden = true;
    $('nav').hidden = true;
    $('#guideTitle').textContent = 'So funktioniert Giemsa';
    $('#overviewGuide').hidden = false;
    for (const info of Object.values(GAME_META)) {
      $(info.guide).hidden = true;
    }
    streak(true);
    renderOverview(today);
    window.scrollTo(0, 0);
    return;
  }

  const archiveStart = firstGeneratedDay ?? today;
  const archiveLength = Math.max(0, Math.floor((Date.parse(today) - Date.parse(archiveStart)) / 86400000));
  const dates = Array.from({ length: archiveLength + 1 }, (_, i) => dayKey(i));
  mode = detectMode(location.hash);
  const meta = GAME_META[mode];
  const archive = location.hash === meta.archive;
  level = Number(location.hash.split('/')[2] ?? 0);
  day = levels[level] && dates.find(date => location.hash === playLink(date, level));
  levels.forEach((_, i) => { selector.options[i].textContent = levelLabel(i); });

  $('#overview').hidden = true;
  $('#overviewGuide').hidden = true;
  $('nav').hidden = false;
  $('#game h1').textContent = $('.copy h1').textContent = meta.title;
  $('#guideTitle').textContent = `So geht ${meta.title}`;
  for (const [id, info] of Object.entries(GAME_META)) {
    const active = id === mode;
    $(info.guide).hidden = !active;
  }
  for (const el of $$('.copy p[data-game], .hero img[data-game]')) {
    el.hidden = el.dataset.game !== mode;
  }
  $('#navToday').href = meta.home;
  $('#navArchive').href = $('#archive .row a').href = $('#more').href = meta.archive;
  $('#games').hidden = !!day;
  for (const tab of $$('#games a[data-game]')) {
    const tabMeta = GAME_META[tab.dataset.game];
    tab.href = archive ? tabMeta.archive : tabMeta.home;
    if (tab.dataset.game === mode) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  $('#home').hidden = archive || !!day;
  $('#archive').hidden = !!day;
  $('#game').hidden = !day;
  $('#game').classList.toggle('mode-zoodoku', mode === 'zoodoku');
  const past = archive || (!!day && day !== today);
  $('nav [aria-current]')?.removeAttribute('aria-current');
  $(past ? '#navArchive' : '#navToday').setAttribute('aria-current', 'page');
  streak(false);
  if (day) {
    grid = mode === 'tracks'
      ? trackPuzzle(day, level)
      : mode === 'fields'
        ? fieldsPuzzle(day, level)
        : mode === 'snake'
          ? snakePuzzle(day, level)
          : mode === 'zoodoku'
            ? zoodokuPuzzle(day, level)
            : mode === 'aquarium'
              ? aquariumPuzzle(day, level)
              : mode === 'sunpath'
                ? sunpathPuzzle(day, level)
                : mode === 'bridges'
                  ? bridgesPuzzle(day, level)
                  : puzzle(day, level);
    selector.value = String(level);
    history.length = 0;
    gesture = null;
    $('#back').href = past ? meta.archive : meta.home;
    $('#back span').textContent = past ? 'Archiv' : 'Heute';
    $('#date').textContent = displayDate(day, true);
    if (!grid) {
      board.setAttribute('hidden', '');
      $('#tracks').hidden = true;
      $('#fields').hidden = true;
      $('#snake').hidden = true;
      $('#zoodoku').hidden = true;
      $('#aquarium').hidden = true;
      $('#sunpath').hidden = true;
      $('#bridges').hidden = true;
      $('#controls').hidden = true;
      $('#restart').hidden = true;
      $('#proof').hidden = true;
      $('#timer').hidden = true;
      $('#winBadge').hidden = true;
      $('#winMeta').hidden = true;
      $('#winActions').hidden = false;
      $('#winNextGames').hidden = true;
      $('#nextLevel').hidden = true;
      $('#feedback').textContent = 'Für diesen Tag wurde noch kein Spiel generiert.';
      $('#more').className = 'primary';
      $('#more').hidden = false;
      window.scrollTo(0, 0);
      return;
    }
    state = load(key(day, level));
    $('#controls').hidden = false;
    $('#restart').hidden = false;
    $('#timer').hidden = false;
    $('#feedback').textContent = '';
    board.toggleAttribute('hidden', mode !== 'river');
    $('#tracks').hidden = mode !== 'tracks';
    $('#fields').hidden = mode !== 'fields';
    $('#snake').hidden = mode !== 'snake';
    $('#zoodoku').hidden = mode !== 'zoodoku';
    $('#aquarium').hidden = mode !== 'aquarium';
    $('#sunpath').hidden = mode !== 'sunpath';
    $('#bridges').hidden = mode !== 'bridges';
    const boardOptions = { hasHint: () => !!activeHint, onDismissHint: dismissHint };
    if (mode === 'tracks') setupTracks(grid, placeTrack, boardOptions);
    else if (mode === 'fields') setupFields(grid, toggleField, boardOptions);
    else if (mode === 'snake') setupSnake(grid, toggleSnakeEdge, boardOptions);
    else if (mode === 'zoodoku') setupZoodoku(grid, handleZoodokuAction, boardOptions);
    else if (mode === 'aquarium') setupAquarium(grid, toggleAquarium, boardOptions);
    else if (mode === 'sunpath') setupSunpath(grid, handleSunpathAction, boardOptions);
    else if (mode === 'bridges') setupBridges(grid, handleBridgeAction, boardOptions);
    else {
      cursor = grid.cells.find(i => !grid.islands.has(i));
      board.style.setProperty('--ratio', grid.w / grid.h);
      board.setAttribute('viewBox', `0 0 ${grid.w * 50} ${grid.h * 50}`);
    }
    draw();
    resume();
  } else {
    const hasToday = !!dailyRecipe(mode, today, 0);
    if (hasToday) {
      const { link, saved, status } = progress(today);
      $('#play').href = link;
      $('#play span').textContent = saved.solved ? 'Lösung ansehen' :
        played(saved) ? 'Weiterspielen' : 'Jetzt spielen';
      $('#difficulty').textContent = status;
    } else {
      $('#play').href = meta.archive;
      $('#play span').textContent = 'Zum Archiv';
      $('#difficulty').textContent = 'Für heute wurde noch kein Spiel generiert.';
    }
    $('#archive h2').textContent = archive ? 'Archiv · Alle Rätsel' : 'Die letzten Tage';
    $('#archive .row a').hidden = archive;
    $('#days').innerHTML = dates.slice(1, archive ? undefined : 7).map(archiveCard).join('');
  }
  window.scrollTo(0, 0);
}

function elapsed() {
  return started == null ? state.seconds : (performance.now() - started) / 1000;
}

function timer() {
  const s = Math.floor(elapsed());
  $('#timer').textContent = [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function pause() {
  if (started != null) save();
  started = null;
}

function resume() {
  if (!day) return;
  if (!state.solved && started == null && !document.hidden && !$('dialog').open) {
    started = performance.now() - state.seconds * 1000;
  }
  timer();
}

function clearRiverHighlight() {
  riverHighlightActive = false;
  board.classList.remove('highlighting');
  board.querySelector('.river-highlight-layer')?.remove();
  for (const el of board.querySelectorAll('.stream.segment-highlight')) {
    el.classList.remove('segment-highlight');
  }
}

function applyRiverHighlight(segment) {
  if (!grid || !segment?.edges?.size) return;
  clearRiverHighlight();
  const { w } = grid;
  const x = i => (i % w) * 50 + 25;
  const y = i => Math.floor(i / w) * 50 + 25;
  const segLines = [];
  for (const id of segment.edges) {
    const [a, b] = id.split(':').map(Number);
    segLines.push(`M${x(a)} ${y(a)}L${x(b)} ${y(b)}`);
    board.querySelector(`.stream[data-edge="${id}"]`)?.classList.add('segment-highlight');
  }
  const layer = document.createElementNS(SVG_NS, 'g');
  layer.setAttribute('class', 'river-highlight-layer');
  const glow = document.createElementNS(SVG_NS, 'path');
  glow.setAttribute('class', 'river-hl-glow');
  glow.setAttribute('d', segLines.join(' '));
  layer.append(glow);
  const firstStream = board.querySelector('.stream');
  if (firstStream) board.insertBefore(layer, firstStream);
  else board.append(layer);
  board.classList.add('highlighting');
  riverHighlightActive = true;
}

function cancelRiverGesture(clearHighlight = true) {
  if (gesture?.timer != null) clearTimeout(gesture.timer);
  gesture = null;
  if (clearHighlight) clearRiverHighlight();
}

function dismissHint() {
  if (!activeHint) return;
  activeHint = null;
  draw();
}

function drawRiver(hint) {
  clearRiverHighlight();
  const { w, h, cells, edges, walls, islands, solution } = grid;
  const x = i => (i % w) * 50 + 25;
  const y = i => Math.floor(i / w) * 50 + 25;
  const line = (a, b, kind, id) => `<path class="${kind}"${id ? ` data-edge="${id}"` : ''} d="M${x(a)} ${y(a)}L${x(b)} ${y(b)}"/>`;
  const parts = [];
  for (const i of cells) {
    if (i % w === 0 && i) parts.push(`<path d="M0 ${y(i)-25}h${w*50}"/>`);
    if (i && i < w) parts.push(`<path d="M${x(i)-25} 0v${h*50}"/>`);
    if (islands.has(i)) {
      parts.push(`<g transform="translate(${x(i)} ${y(i)})"><rect x="-23" y="-23" width="46" height="46" rx="12" fill="#b9e49a"/><path d="M-12 11 -6 1H-9L0-15 9 1H6L12 11Z" fill="#248363"/></g>`);
    } else parts.push(`<circle cx="${x(i)}" cy="${y(i)}" r="2" fill="#aec9ce"/>`);
  }
  for (const { id, a, b } of edges) {
    const origin = `M${(x(a)+x(b))/2} ${(y(a)+y(b))/2}`;
    if (walls.has(id)) parts.push(`<path class="wall" d="${origin}${b-a === 1 ? 'm0-22v44' : 'm-22 0h44'}"/>`);
    if (state.marks.includes(id)) parts.push(`<path class="mark" d="${origin}m-5-5 10 10m-10 0 10-10"/>`);
    if (state.paths.includes(id)) parts.push(line(a, b, 'stream', id));
  }
  if (hint) {
    for (const cell of hint.cells ?? [hint.cell]) {
      parts.push(`<circle cx="${x(cell)}" cy="${y(cell)}" r="16" class="hint-origin"/>`);
    }
    if (hint.include === false) {
      const mx = (x(hint.cell) + x(hint.next)) / 2;
      const my = (y(hint.cell) + y(hint.next)) / 2;
      parts.push(`<path class="suggestion-exclude" d="M${mx - 6} ${my - 6}l12 12m-12 0 12-12"/>`);
    } else parts.push(line(hint.cell, hint.next, 'suggestion'));
  }
  parts.push(`<rect class="cursor" x="${x(cursor)-21}" y="${y(cursor)-21}" width="42" height="42" rx="9"/>`);
  board.innerHTML = parts.join('');
  const solved = state.paths.length === solution.size && state.paths.every(id => solution.has(id));
  board.classList.toggle('solved', solved);
  return solved;
}

const winBadgeMarkup = () => {
  if (mode === 'tracks') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M2 18h4l1.5-4H4.5Z" fill="#e35635"/><rect x="5" y="9" width="13" height="8" rx="3.5" fill="#e45132"/><rect x="8.5" y="9" width="1.6" height="8" fill="#ffd06a"/><rect x="13" y="9" width="1.6" height="8" fill="#ffd06a"/><rect x="7" y="5" width="3.5" height="4.5" rx="1" fill="#193954"/><rect x="6.2" y="4" width="5" height="1.8" rx=".8" fill="#ef6536"/><rect x="11.8" y="6.5" width="3.2" height="3" rx="1.4" fill="#ffb545"/><rect x="17" y="5" width="7.5" height="12" rx="1.6" fill="#119a90"/><rect x="16.2" y="3.8" width="9" height="2.2" rx="1" fill="#214460"/><rect x="18.6" y="7" width="4.2" height="4.2" rx="1" fill="#fff0c3"/><rect x="25.2" y="7.5" width="5.8" height="9.5" rx="1.4" fill="#ffb244"/><rect x="24.6" y="6.5" width="6.8" height="1.8" rx=".8" fill="#254760"/><rect x="26.8" y="9.2" width="2.6" height="3.2" rx=".8" fill="#fff3cf"/><circle cx="9" cy="18.5" r="2.6" fill="#153651"/><circle cx="15" cy="18.5" r="2.6" fill="#153651"/><circle cx="21" cy="18.5" r="2.6" fill="#153651"/><circle cx="28" cy="18.5" r="2.3" fill="#153651"/><circle cx="9" cy="18.5" r="1.1" fill="#f2ae4e"/><circle cx="15" cy="18.5" r="1.1" fill="#f2ae4e"/><circle cx="21" cy="18.5" r="1.1" fill="#f2ae4e"/><circle cx="28" cy="18.5" r="1" fill="#f2ae4e"/></svg><span>Freie Fahrt!</span>`;
  }
  if (mode === 'fields') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M5 19q5-3 11 0t11 0" fill="none" stroke="#39b6e6" stroke-width="2.6" stroke-linecap="round"/><path d="M16 17V6" fill="none" stroke="#0d9268" stroke-width="2" stroke-linecap="round"/><ellipse cx="13" cy="11" rx="2.4" ry="3.8" transform="rotate(-26 13 11)" fill="#f4c245"/><ellipse cx="19" cy="10" rx="2.4" ry="3.8" transform="rotate(26 19 10)" fill="#f9d666"/><ellipse cx="16" cy="5.8" rx="2.1" ry="3.6" fill="#ffe585"/></svg><span>Erntezeit!</span>`;
  }
  if (mode === 'snake') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M19 6c6-1 9 3 8 8-1 5-7 7-13 6-6-1-10-4-9-9 1-4 4-6 8-5" fill="none" stroke="#0c5d42" stroke-width="4.4" stroke-linecap="round"/><path d="M19 6c6-1 9 3 8 8-1 5-7 7-13 6-6-1-10-4-9-9 1-4 4-6 8-5" fill="none" stroke="#1cb079" stroke-width="2.8" stroke-linecap="round"/><path d="M19 6c6-1 9 3 8 8-1 5-7 7-13 6-6-1-10-4-9-9 1-4 4-6 8-5" fill="none" stroke="#f6cf58" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="1 4.5"/><circle cx="13.5" cy="6.5" r="2.7" fill="#1cb079" stroke="#0c5d42" stroke-width=".9"/><circle cx="14.2" cy="5.8" r=".85" fill="#ffe270"/><path d="M16.2 6.5h2.4l1-1m-1 1 1 1" fill="none" stroke="#e8553a" stroke-width=".9" stroke-linecap="round"/></svg><span>Ring frei!</span>`;
  }
  if (mode === 'zoodoku') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><circle cx="16" cy="14" r="7.5" fill="#ffca3a" stroke="#c87d0d" stroke-width="1.6"/><ellipse cx="13.5" cy="11.5" rx="2" ry="3.2" transform="rotate(-24 13.5 11.5)" fill="#fff7cc"/><path d="M16 6.5q1.5-4 5.5-5" fill="none" stroke="#6e421f" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="20.5" cy="5.2" rx="3.8" ry="2" transform="rotate(-20 20.5 5.2)" fill="#2fa36b"/></svg><span>Fall gelöst!</span>`;
  }
  if (mode === 'aquarium') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M4 19q6-3 12 0t12 0" fill="none" stroke="#39b6e6" stroke-width="2.2" stroke-linecap="round"/><path fill="#ff8f2b" stroke="#c94b1e" stroke-width="1.2" stroke-linejoin="round" d="M21 11 28 6.5q-1.8 4.5 0 9Z"/><ellipse cx="14" cy="11" rx="8.2" ry="5.2" fill="#ff7d2c" stroke="#c94b1e" stroke-width="1.2"/><path fill="#fffaf0" d="M12 6.2q1.2 4.8 0 9.6h2.4q1.2-4.8 0-9.6Z"/><circle cx="9.6" cy="9.8" r="1.4" fill="#ffffff"/><circle cx="9.2" cy="9.8" r=".75" fill="#123450"/><circle cx="5" cy="6" r="1.4" fill="#bff2ff"/><circle cx="7.5" cy="3.8" r="1" fill="#bff2ff"/></svg><span>Fisch im Wasser!</span>`;
  }
  if (mode === 'sunpath') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M4 20a12 12 0 0 1 24 0" fill="none" stroke="#ff8fa3" stroke-width="2.6" stroke-linecap="round"/><path d="M7 20a9 9 0 0 1 18 0" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round"/><path d="M10 20a6 6 0 0 1 12 0" fill="none" stroke="#7ae5b8" stroke-width="2.6" stroke-linecap="round"/><path d="M13 20a3 3 0 0 1 6 0" fill="none" stroke="#7cc6fe" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="6.2" r="3" fill="#ffb703"/></svg><span>Strahlend gelöst!</span>`;
  }
  if (mode === 'bridges') {
    return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M2 20q7-2.5 14 0t14 0" fill="none" stroke="#39b6e6" stroke-width="2.2" stroke-linecap="round"/><path d="M5 17q10-7.5 20 0" fill="none" stroke="#6e411a" stroke-width="3.6" stroke-linecap="round"/><path d="M5 17q10-7.5 20 0" fill="none" stroke="#df9b52" stroke-width="2" stroke-linecap="round"/><circle cx="5.5" cy="18" r="3.4" fill="#2ea86e"/><circle cx="25.5" cy="18" r="3.6" fill="#2ea86e"/><path d="M23.5 16l1-10h2l1 10Z" fill="#fffaf0" stroke="#1c3c55" stroke-width=".8"/><rect x="24.1" y="9.8" width="2.8" height="2.4" fill="#e04f35"/><circle cx="25.5" cy="5.2" r="1.8" fill="#ffe175"/><circle cx="15" cy="12" r="2.2" fill="#ffe175" stroke="#d96b18" stroke-width=".7"/></svg><span>Alle Inseln verbunden!</span>`;
  }
  return `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><ellipse cx="16" cy="19.5" rx="11" ry="2.2" fill="#167eb2" opacity=".32"/><path d="M3 13 15 16 29 13 16 20Z" fill="#e95c32"/><path d="M8 17 16 4 24 17Z" fill="#fff9df"/><path d="M16 4 24 17 16 19Z" fill="#ffda91"/><path d="M3 13 23 20H9Z" fill="#ffad33"/><path d="M9 20 29 13 23 20Z" fill="#ff7839"/></svg><span>Im Fluss!</span>`;
};

function playWinAnimation() {
  if (!state?.solved || !grid) return;
  if (mode === 'tracks') startTrackWinAnimation($('#railway'), grid);
  else if (mode === 'fields') startFieldsWinAnimation($('#fieldGrid'), grid);
  else if (mode === 'snake') startSnakeWinAnimation($('#snakeBoard'), grid);
  else if (mode === 'zoodoku') startZoodokuWinAnimation($('#zooBoard'), grid);
  else if (mode === 'aquarium') startAquariumWinAnimation($('#aquariumGrid'), grid);
  else if (mode === 'sunpath') startSunpathWinAnimation($('#sunpathBoard'), grid);
  else if (mode === 'bridges') startBridgesWinAnimation($('#bridgesBoard'), grid);
  else startRiverWinAnimation(board, grid);
}

function draw(message = '', hint = null, { isHint = false } = {}) {
  activeHint = isHint && hint ? hint : null;
  const proof = $('#proof');
  proof.hidden = !hint?.steps?.length;
  proof.open = false;
  if (!proof.hidden) {
    proof.querySelector('ol').replaceChildren(...hint.steps.map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
  }
  state.solved = mode === 'tracks'
    ? drawTracks(grid, state.tiles, hint)
    : mode === 'fields'
      ? drawFields(grid, state.cells, hint)
      : mode === 'snake'
        ? drawSnake(grid, state, hint)
        : mode === 'zoodoku'
          ? drawZoodoku(grid, state, hint)
          : mode === 'aquarium'
            ? drawAquarium(grid, state.cells, hint)
            : mode === 'sunpath'
              ? drawSunpath(grid, state, hint)
              : mode === 'bridges'
                ? drawBridges(grid, state, hint)
                : drawRiver(hint);
  if (state.solved) activeHint = null;
  $('#giveHint').setAttribute('aria-pressed', String(!!activeHint));
  $('#palette').hidden = state.solved;
  $('#game').classList.toggle('solved', state.solved);
  $('#winBadge').hidden = !state.solved;
  $('#winMeta').hidden = !state.solved;
  $('#winActions').hidden = !state.solved;
  $('#winNextGames').hidden = !state.solved;
  if (state.solved) {
    pause();
    timer();
    if (mode === 'zoodoku') {
      const culprit = grid.animals[grid.culprit];
      const room = grid.roomInfo[grid.culpritRoom];
      message = `Geschafft! ${culprit.name} (${culprit.species}) war allein mit Pippa ${room.dativ} – der Nasch-Dieb ist überführt!`;
    } else {
      message = GAME_META[mode].winText;
    }
    $('#winBadge').innerHTML = winBadgeMarkup();
    $('#winTime b').textContent = $('#timer').textContent;
    $('#winLevel').textContent = levelLabel(level);
    const nextIndex = levels.findIndex((_, i) => i > level && !load(key(day, i)).solved);
    const nextBtn = $('#nextLevel');
    if (nextIndex >= 0) {
      nextBtn.href = playLink(day, nextIndex);
      nextBtn.querySelector('span').textContent = `${levels[nextIndex].name} spielen`;
      nextBtn.hidden = false;
      $('#more').className = 'secondary';
    } else {
      nextBtn.hidden = true;
      $('#more').className = 'primary';
    }
    renderWinNextGames(day);
    playWinAnimation();
  } else {
    stopWinAnimation();
    $('#nextLevel').hidden = true;
    $('#more').className = 'primary';
  }
  $('#feedback').textContent = message || GAME_META[mode].prompt;
  $('#controls').hidden = state.solved;
  $('#more').hidden = !state.solved;
  $('#restart').hidden = state.solved;
  $('#undoMove').disabled = !history.length;
}

function cloneZoodokuState() {
  return {
    placements: { ...(state.placements ?? {}) },
    notes: Object.fromEntries(Object.entries(state.notes ?? {}).map(([k, v]) => [k, [...v]])),
    marks: [...(state.marks ?? [])],
  };
}

function handleZoodokuAction(action) {
  if (state.solved) return;
  const prev = cloneZoodokuState();
  const next = cloneZoodokuState();
  let changed = false;

  if (action.type === 'togglePlace') {
    const { animal, cell } = action;
    if (next.placements[animal] === cell) {
      delete next.placements[animal];
      changed = true;
    } else {
      // Remove any other animal currently occupying this cell
      for (const [aStr, c] of Object.entries(next.placements)) {
        if (c === cell) delete next.placements[aStr];
      }
      next.placements[animal] = cell;
      delete next.notes[cell];
      next.marks = next.marks.filter(m => m !== cell);
      changed = true;
    }
  } else if (action.type === 'toggleNote' || action.type === 'setNote') {
    const { animal, cell } = action;
    const occupied = Object.values(next.placements).includes(cell);
    if (!occupied) {
      const list = next.notes[cell] ?? [];
      const has = list.includes(animal);
      const want = action.type === 'setNote' ? action.value : !has;
      if (want && !has) {
        next.notes[cell] = [...list, animal];
        next.marks = next.marks.filter(m => m !== cell);
        changed = true;
      } else if (!want && has) {
        const filtered = list.filter(id => id !== animal);
        if (filtered.length) next.notes[cell] = filtered;
        else delete next.notes[cell];
        changed = true;
      }
    }
  } else if (action.type === 'toggleMark' || action.type === 'setMark') {
    const { cell } = action;
    const occupied = Object.values(next.placements).includes(cell);
    if (!occupied) {
      const has = next.marks.includes(cell);
      const want = action.type === 'setMark' ? action.value : !has;
      if (want && !has) {
        next.marks.push(cell);
        delete next.notes[cell];
        changed = true;
      } else if (!want && has) {
        next.marks = next.marks.filter(m => m !== cell);
        changed = true;
      }
    }
  } else if (action.type === 'eraseCell') {
    const { cell } = action;
    for (const [aStr, c] of Object.entries(next.placements)) {
      if (c === cell) { delete next.placements[aStr]; changed = true; }
    }
    if (next.notes[cell]?.length) { delete next.notes[cell]; changed = true; }
    if (next.marks.includes(cell)) { next.marks = next.marks.filter(m => m !== cell); changed = true; }
  } else if (action.type === 'clearAllNotes') {
    if (Object.keys(next.notes).length || next.marks.length) {
      next.notes = {};
      next.marks = [];
      changed = true;
    }
  }

  if (!changed) return;
  history.push(prev);
  Object.assign(state, next);
  draw();
  save();
  if (state.solved) streak();
}

function placeTrack(cell, piece) {
  if (state.solved || grid.given[cell] || (!piece && !state.tiles[cell])) return;
  history.push({ tiles: state.tiles });
  state.tiles = { ...state.tiles };
  if (!piece || state.tiles[cell] === piece) delete state.tiles[cell];
  else state.tiles[cell] = piece;
  draw();
  save();
  if (state.solved) streak();
}

const FIELD_CYCLE = ['', 'G', 'B'];
function toggleField(cell, action = 1) {
  if (state.solved || grid.clues.some(c => c.cell === cell)) return;
  const current = state.cells[cell] ?? '';
  let next;
  if (typeof action === 'number') {
    const idx = FIELD_CYCLE.indexOf(current);
    next = FIELD_CYCLE[(idx + action + FIELD_CYCLE.length) % FIELD_CYCLE.length];
  } else {
    next = action;
  }
  if (next === current) return;
  history.push({ cells: state.cells });
  state.cells = { ...state.cells };
  if (!next) delete state.cells[cell];
  else state.cells[cell] = next;
  draw();
  save();
  if (state.solved) streak();
}

const AQUARIUM_CYCLE = ['', 'W', 'X'];
function toggleAquarium(cell, action = 1) {
  if (state.solved) return;
  const current = state.cells[cell] ?? '';
  let next;
  if (typeof action === 'number') {
    const idx = AQUARIUM_CYCLE.indexOf(current);
    next = AQUARIUM_CYCLE[(idx + action + AQUARIUM_CYCLE.length) % AQUARIUM_CYCLE.length];
  } else {
    next = action;
  }
  if (next === current) return;
  history.push({ cells: state.cells });
  state.cells = { ...state.cells };
  if (!next) delete state.cells[cell];
  else state.cells[cell] = next;
  draw();
  save();
  if (state.solved) streak();
}

const SUNPATH_CYCLE = ['', 'S', 'K', 'T'];
function cloneSunpathState() {
  return {
    cells: { ...(state.cells ?? {}) },
    notes: Object.fromEntries(Object.entries(state.notes ?? {}).map(([k, v]) => [k, [...v]])),
  };
}

function handleSunpathAction(action) {
  if (state.solved || grid.clouds[action.cell]) return;
  const prev = cloneSunpathState();
  const next = cloneSunpathState();
  const { cell } = action;
  let changed = false;

  if (action.type === 'togglePlace') {
    const { obj } = action;
    if (next.cells[cell] === obj) {
      delete next.cells[cell];
      changed = true;
    } else {
      next.cells[cell] = obj;
      delete next.notes[cell];
      changed = true;
    }
  } else if (action.type === 'toggleNote') {
    const { obj } = action;
    if (!next.cells[cell]) {
      const list = next.notes[cell] ?? [];
      if (list.includes(obj)) {
        const filtered = list.filter(x => x !== obj);
        if (filtered.length) next.notes[cell] = filtered;
        else delete next.notes[cell];
      } else {
        next.notes[cell] = [...list, obj];
      }
      changed = true;
    }
  } else if (action.type === 'eraseCell') {
    if (next.cells[cell]) {
      delete next.cells[cell];
      changed = true;
    }
    if (next.notes[cell]?.length) {
      delete next.notes[cell];
      changed = true;
    }
  } else if (action.type === 'cycleCell') {
    const current = next.cells[cell] ?? '';
    const idx = SUNPATH_CYCLE.indexOf(current);
    const val = SUNPATH_CYCLE[(idx + (action.dir ?? 1) + SUNPATH_CYCLE.length) % SUNPATH_CYCLE.length];
    if (val !== current) {
      if (!val) delete next.cells[cell];
      else {
        next.cells[cell] = val;
        delete next.notes[cell];
      }
      changed = true;
    }
  }

  if (!changed) return;
  history.push(prev);
  Object.assign(state, next);
  draw();
  save();
  if (state.solved) streak();
}

function handleBridgeAction(edgeId, options = {}) {
  if (state.solved) return;
  const edge = grid.edgeById.get(edgeId);
  if (!edge) return;
  const prevBridges = { ...(state.bridges ?? {}) };
  const prevMarks = [...(state.marks ?? [])];
  const nextBridges = { ...prevBridges };
  let nextMarks = prevMarks.filter(id => id !== edgeId);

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
        $('#feedback').textContent = 'Brücken dürfen einander nicht kreuzen.';
        return;
      }
      nextBridges[edgeId] = nextCount;
    } else {
      delete nextBridges[edgeId];
    }
  }

  history.push({ bridges: prevBridges, marks: prevMarks });
  state.bridges = nextBridges;
  state.marks = nextMarks;
  draw();
  save();
  if (state.solved) streak();
}

function toggleSnakeEdge(edgeIndex, options = {}) {
  if (state.solved) return null;
  const target = nextSnakeEdgeState(grid, state, edgeIndex, options);
  if (!target) return null;
  const { paths, marks } = state;
  const remove = list => list.filter(item => item !== edgeIndex);
  history.push({ paths, marks });
  if (target === 'path') {
    state.paths = [...paths, edgeIndex];
    state.marks = remove(marks);
  } else if (target === 'mark') {
    state.paths = remove(paths);
    state.marks = [...marks, edgeIndex];
  } else {
    state.paths = remove(paths);
    state.marks = remove(marks);
  }
  draw();
  save();
  if (state.solved) streak();
  return target;
}

function change(id, mark = false) {
  if (state.solved || grid.walls.has(id)) return;
  const { paths, marks } = state;
  const remove = (list) => list.filter(item => item !== id);
  if (mark && paths.includes(id)) return;
  if (!mark && !paths.includes(id)) {
    const full = id.split(':').some(cell => grid.links[cell].filter(link => paths.includes(link)).length >= 2);
    if (full) {
      $('#feedback').textContent = 'Hier sind schon zwei Anschlüsse. Ziehe zurück, um zu löschen.';
      return;
    }
  }
  history.push({ paths, marks });
  if (!mark) state.paths = paths.includes(id) ? remove(paths) : [...paths, id];
  state.marks = mark && !marks.includes(id) ? [...marks, id] : remove(marks);
  draw();
  save();
  if (state.solved) streak();
}

function position(event) {
  const rect = board.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * grid.w;
  const y = (event.clientY - rect.top) / rect.height * grid.h;
  if (x < 0 || x >= grid.w || y < 0 || y >= grid.h) return null;
  return { x, y, cell: Math.floor(y) * grid.w + Math.floor(x) };
}

board.oncontextmenu = event => {
  event.preventDefault();
};

board.onpointerdown = event => {
  if (state.solved) return;
  if (riverHighlightActive) {
    event.preventDefault();
    cancelRiverGesture(true);
    return;
  }
  if (activeHint) {
    event.preventDefault();
    dismissHint();
    return;
  }
  const point = position(event);
  if (!point || gesture || event.button !== 0) return;
  board.setPointerCapture(event.pointerId);
  const currentGesture = {
    ...point,
    clientX: event.clientX,
    clientY: event.clientY,
    pointer: event.pointerId,
    moved: false,
    longPressed: false,
    timer: null,
  };
  currentGesture.timer = setTimeout(() => {
    currentGesture.timer = null;
    if (gesture !== currentGesture || currentGesture.moved || state.solved) return;
    const segment = findRiverSegment(state.paths, currentGesture.cell);
    if (!segment) return;
    currentGesture.longPressed = true;
    applyRiverHighlight(segment);
  }, LONG_PRESS_MS);
  gesture = currentGesture;
  cursor = point.cell;
};

board.onpointermove = event => {
  if (gesture?.pointer !== event.pointerId || state.solved) return;
  if (gesture.longPressed) return;
  if (gesture.timer != null &&
      Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) > LONG_PRESS_MOVE_TOLERANCE) {
    clearTimeout(gesture.timer);
    gesture.timer = null;
  }
  const point = position(event);
  if (!point || point.cell === gesture.cell) return;
  if (gesture.timer != null) {
    clearTimeout(gesture.timer);
    gesture.timer = null;
  }
  gesture.moved = true;
  const dx = Math.floor(point.x) - gesture.cell % grid.w;
  const dy = Math.floor(point.y) - Math.floor(gesture.cell / grid.w);
  if (dx && dy) return;
  const step = Math.sign(dx) || Math.sign(dy) * grid.w;
  while (gesture.cell !== point.cell && !state.solved) {
    const a = gesture.cell;
    cursor = gesture.cell += step;
    const id = edge(a, cursor);
    if (grid.links[a].includes(id)) change(id);
  }
};

board.onpointerup = event => {
  if (gesture?.pointer !== event.pointerId) return;
  if (gesture.timer != null) {
    clearTimeout(gesture.timer);
    gesture.timer = null;
  }
  if (gesture.longPressed) {
    gesture = null;
    return;
  }
  board.onpointermove(event);
  const { x, y, cell, moved } = gesture;
  gesture = null;
  if (moved) return;
  const dx = x % 1 - .5;
  const dy = y % 1 - .5;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < .2) return;
  const next = cell + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * grid.w);
  const id = edge(cell, next);
  if (grid.links[cell].includes(id)) change(id, true);
};
board.onpointercancel = event => {
  if (gesture?.pointer === event.pointerId) cancelRiverGesture(false);
};
board.onlostpointercapture = event => {
  if (gesture?.pointer === event.pointerId) cancelRiverGesture(false);
};
board.onkeydown = event => {
  const step = { ArrowUp: -grid.w, ArrowDown: grid.w, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step || state.solved) return;
  event.preventDefault();
  const next = cursor + step;
  if (next < 0 || next >= grid.cells.length || Math.abs(next % grid.w - cursor % grid.w) > 1) return;
  const id = edge(cursor, next);
  const allowed = grid.links[cursor].includes(id) && !grid.walls.has(id);
  cursor = next;
  if (allowed && (event.shiftKey || event.altKey)) change(id, event.altKey);
  else draw();
};

$('#undoMove').onclick = () => {
  Object.assign(state, history.pop());
  draw();
  save();
};
$('#restart').onclick = () => {
  if (!confirm('Alle Eingaben für dieses Rätsel löschen?')) return;
  history.length = 0;
  state = freshState();
  started = null;
  resume();
  draw();
  save();
};
function error() {
  return state.paths.find(id => !grid.solution.has(id)) || state.marks.find(id => grid.solution.has(id));
}
function verify() {
  if (mode === 'tracks') {
    const conflict = trackError(grid, state.tiles);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  if (mode === 'fields') {
    const conflict = fieldsError(grid, state.cells);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  if (mode === 'snake') {
    const conflict = snakeError(grid, state);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  if (mode === 'zoodoku') {
    const conflict = zoodokuError(grid, state);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  if (mode === 'aquarium') {
    const conflict = aquariumError(grid, state.cells);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  if (mode === 'sunpath') {
    const conflict = sunpathError(grid, state.cells);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  if (mode === 'bridges') {
    const conflict = bridgesError(grid, state);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict ? { ...conflict, isError: true } : null);
  }
  const id = error();
  if (!id) return draw('Bisher stimmt alles!');
  const a = Number(id.split(':')[0]);
  draw(`Prüfe ${state.paths.includes(id) ? 'die Linie' : 'das ×'} bei Zeile ${Math.floor(a/grid.w)+1}, Spalte ${a%grid.w+1}.`);
}
$('#verify').onclick = verify;
$('#giveHint').onclick = () => {
  if (activeHint) {
    dismissHint();
    return;
  }
  if (mode === 'tracks') {
    const conflict = trackError(grid, state.tiles);
    if (conflict) return draw(conflict.message, conflict);
    const hint = trackHint(grid, Object.assign(grid.given.slice(), state.tiles));
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    return draw(`${hint.reason} Vorschlag: ${pieces[hint.piece]}${hint.piece.length === 1 ? ` (${hint.piece})` : ''}.`, hint, { isHint: true });
  }
  if (mode === 'fields') {
    const conflict = fieldsError(grid, state.cells);
    if (conflict) return draw(conflict.message, conflict);
    const hint = fieldHint(grid, state.cells);
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    return draw(`${hint.reason} Vorschlag: ${fieldColors[hint.color]}.`, hint, { isHint: true });
  }
  if (mode === 'snake') {
    const conflict = snakeError(grid, state);
    if (conflict) return draw(conflict.message, conflict);
    const hint = snakeHint(grid, state);
    if (!hint) return draw('Derzeit lässt sich keine Kante rein deduktiv ableiten.');
    return draw(`${hint.reason} Vorschlag: ${hint.include ? 'Schlange legen' : 'mit × ausschließen'}.`, hint, { isHint: true });
  }
  if (mode === 'zoodoku') {
    const conflict = zoodokuError(grid, state);
    if (conflict) return draw(conflict.message, conflict);
    const hint = zoodokuHint(grid, state);
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    return draw(hint.message, hint, { isHint: true });
  }
  if (mode === 'aquarium') {
    const conflict = aquariumError(grid, state.cells);
    if (conflict) return draw(conflict.message, conflict);
    const hint = aquariumHint(grid, state.cells);
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    return draw(`${hint.reason} Vorschlag: ${aquariumStates[hint.value]}.`, hint, { isHint: true });
  }
  if (mode === 'sunpath') {
    const conflict = sunpathError(grid, state.cells);
    if (conflict) return draw(conflict.message, conflict);
    const hint = sunpathHint(grid, state.cells, state.notes);
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    const suggestion = hint.value
      ? ` Vorschlag: ${sunpathObjects[hint.value]}.`
      : hint.removed
        ? ` Ausschließen: ${sunpathObjects[hint.removed]}.`
        : '';
    return draw(`${hint.reason}${suggestion}`, hint, { isHint: true });
  }
  if (mode === 'bridges') {
    const conflict = bridgesError(grid, state);
    if (conflict) return draw(conflict.message, { ...conflict, isError: true });
    const hint = bridgesHint(grid, state);
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    return draw(hint.message, hint, { isHint: true });
  }
  if (error()) return verify();
  const hint = suggestEdge(grid, state);
  if (!hint) return draw('Derzeit lässt sich keine Kante rein deduktiv ableiten.');
  draw(hint.message, hint, { isHint: true });
};
$('#rules').onclick = () => {
  pause();
  $('dialog').showModal();
};
$('dialog').onclose = resume;
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', resume);
document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
setInterval(() => {
  if (!day && today !== dayKey()) route();
  if (started != null) timer();
}, 1000);
route();
