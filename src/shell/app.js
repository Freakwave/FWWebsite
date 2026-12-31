import '@fontsource-variable/nunito';
import { levels } from '../shared/levels.js';
import { dailyRecipe, dayKey, firstGeneratedDay } from '../shared/calendar.js';
import { stopWinAnimation } from '../shared/win-fx.js';
import { gamePlayPath, parseAppRoute } from '../shared/routes.js';
import {
  GAME_MANIFEST,
  GAME_META_BY_ID,
  GAME_ORDER,
  getLoadedGames,
  loadGameModule,
} from './manifest.js';
import { computeStats, formatDuration } from './stats.js';
import { buildShareText, copyShareText } from './share.js';
import { monthKey, renderArchiveCalendarHtml, shiftMonth } from './archive-calendar.js';
import { renderGuideTechniquesHtml } from './lexicon.js';
import { isChunkLoadError, shouldAttemptChunkReload } from './chunk-recovery.js';
import { createSyncController } from './sync.js';
import {
  getAnnouncement,
  getPuzzleOverride,
  loadSiteConfig,
  reportClientError,
  trackChunkRecovery,
  trackHelpOpen,
  trackHint,
  trackNextGame,
  trackProgress,
  trackReset,
  trackShare,
  trackSolve,
  trackStart,
  trackUndo,
  trackVisit,
} from './telemetry.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const memory = new Map();
const restartedKeys = new Set();

const MAX_HISTORY = 200;
const ARCHIVE_PAGE_SIZE = 18;

let mode = 'river';
let currentGame = null;
let routeToken = 0;
let level = 0;
let today, day, grid, state, started, activeHint = null;
let hasRoutedOnce = false;
let archiveVisibleCount = ARCHIVE_PAGE_SIZE;
let archiveDatesCache = [];
let archiveAllDatesCache = [];
let archiveFilter = 'all';
let archiveMonth = null;
let shareResetTimer = null;
let isReloadingForChunk = false;
const history = [];
const redoHistory = [];

function showLoadError(message, { showReload = false } = {}) {
  const warning = $('#warning');
  if (!warning) return;
  warning.textContent = message;
  if (showReload) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'warning-reload';
    btn.textContent = 'Seite neu laden';
    btn.onclick = () => location.reload();
    warning.append(' ', btn);
  }
  window.scrollTo(0, 0);
}

function recoverFromChunkError(error) {
  if (isReloadingForChunk) return true;
  if (isChunkLoadError(error) && shouldAttemptChunkReload(window.sessionStorage)) {
    isReloadingForChunk = true;
    trackChunkRecovery(location.pathname);
    location.reload();
    return true;
  }
  return false;
}

const saveVersion = 5;
const activeGame = () => currentGame;
const activeMeta = () => GAME_META_BY_ID[mode];
const keyFor = (gameMode, date, index, version = saveVersion) =>
  `${GAME_META_BY_ID[gameMode].storage}:${version}:${date}:${index}`;
const key = (date, index, version = saveVersion) => keyFor(mode, date, index, version);
const playLinkFor = (gameMode, date, index) => gamePlayPath(gameMode, date, index);
const playLink = (date, index) => playLinkFor(mode, date, index);
const freshStateFor = gameMode => GAME_META_BY_ID[gameMode].createState();
const freshState = () => freshStateFor(mode);
const playedFor = (gameMode, saved) => GAME_META_BY_ID[gameMode].isStarted(saved);
const played = saved => playedFor(mode, saved);
const displayDate = (dayValue, year = false) => new Date(dayValue).toLocaleDateString('de-DE', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  ...(year && { year: 'numeric' }),
});

function navigate(path, { replace = false } = {}) {
  if (path === location.pathname && !replace) return;
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
  route();
}

function isOverviewPath(pathname) {
  return parseAppRoute(pathname)?.type === 'overview';
}

function isStatsPath(pathname) {
  return parseAppRoute(pathname)?.type === 'stats';
}

function setGameGuide(game) {
  $('#guideTitle').textContent = `So geht ${game.title}`;
  $('#guideBody').innerHTML = `<div id="${game.id}Guide">${game.guideHtml}${renderGuideTechniquesHtml(game.lexicon)}</div>`;
}

function setOverviewGuide() {
  $('#guideTitle').textContent = 'So funktioniert Giemsa';
  $('#guideBody').innerHTML = overviewGuideHtml();
}

function overviewGuideHtml() {
  const names = GAME_MANIFEST.map(g => `<strong>${g.title}</strong>`);
  const list = names.length > 1
    ? `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`
    : names[0] ?? '';
  return `<div id="overviewGuide">
    <p>Bei <strong>Giemsa</strong> warten jeden Tag ${GAME_MANIFEST.length} verschiedene Logikrätsel auf dich: ${list}.</p>
    <p><strong>Direkt loslegen:</strong> Wähle auf der Startseite einfach eine Spielkarte, um zur Seite des Spiels zu gelangen – oder springe nach dem Lösen eines Rätsels direkt zum nächsten Spiel.</p>
    <p><strong>Tipps &amp; Archiv:</strong> Jedes Rätsel lässt sich rein logisch lösen. Im Archiv kannst du außerdem alle bisherigen Tage nachspielen.</p>
  </div>`;
}

function renderGameTabs() {
  $('#games').innerHTML = GAME_MANIFEST.map(game =>
    `<a href="${game.home}" data-game="${game.id}">${game.icon}${game.title}</a>`,
  ).join('');
}

function sanitizeState(gameMode, saved) {
  const base = freshStateFor(gameMode);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const merged = { ...base, ...saved };
  merged.seconds = typeof merged.seconds === 'number' && Number.isFinite(merged.seconds) && merged.seconds >= 0
    ? merged.seconds
    : 0;
  merged.hintsUsed = typeof merged.hintsUsed === 'number' && Number.isFinite(merged.hintsUsed) && merged.hintsUsed >= 0
    ? Math.floor(merged.hintsUsed)
    : 0;
  merged.movesCount = typeof merged.movesCount === 'number' && Number.isFinite(merged.movesCount) && merged.movesCount >= 0
    ? Math.floor(merged.movesCount)
    : 0;
  merged.undoCount = typeof merged.undoCount === 'number' && Number.isFinite(merged.undoCount) && merged.undoCount >= 0
    ? Math.floor(merged.undoCount)
    : 0;
  merged.lastHintRule = typeof merged.lastHintRule === 'string' && merged.lastHintRule.trim()
    ? merged.lastHintRule.trim().slice(0, 80)
    : null;
  if (typeof merged.resetAt === 'number' && Number.isFinite(merged.resetAt) && merged.resetAt > 0) {
    merged.resetAt = Math.floor(merged.resetAt);
  } else {
    delete merged.resetAt;
  }
  merged.solved = Boolean(merged.solved);
  return merged;
}

function load(id, gameMode = mode) {
  if (memory.has(id)) return memory.get(id);
  try {
    const raw = localStorage.getItem(id);
    if (raw) {
      const saved = sanitizeState(gameMode, JSON.parse(raw));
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
    if ($('#warning').textContent) $('#warning').textContent = '';
  } catch (error) {
    console.error(error);
    $('#warning').textContent = 'Speichern nicht möglich. Dein Fortschritt bleibt nur bis zum Neuladen erhalten.';
  }
  syncController?.schedulePush(Boolean(state.solved));
}

function streakDays(overview = false) {
  const solved = overview
    ? date => GAME_ORDER.some(m => levels.some((_, i) => loadFor(m, date, i).solved))
    : date => levels.some((_, i) => loadFor(mode, date, i).solved);
  let days = 0;
  const start = solved(dayKey()) ? 0 : 1;
  while (solved(dayKey(start + days))) days++;
  return days;
}

function progressFor(gameMode, date) {
  const saves = levels.map((_, i) => loadFor(gameMode, date, i));
  const completed = saves.filter(saved => saved.solved).length;
  const latest = saves.reduce((best, saved, i) =>
    !saved.solved && playedFor(gameMode, saved) && saved.updated > (saves[best]?.updated ?? 0) ? i : best, -1);
  const index = latest >= 0 ? latest : Math.max(0, saves.findIndex(saved => !saved.solved));
  const status = completed
    ? `${completed} von ${levels.length} gelöst`
    : latest >= 0
      ? `${levels[index].name} begonnen`
      : `${levels.length} Stufen`;
  return {
    index,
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

function archiveCard(date) {
  const { link, status, complete } = progress(date);
  return `<a class="card" href="${link}">${activeGame().thumbnail(date)}
    <div><strong>${displayDate(date)}</strong>
    <small>${status}</small></div>${icon(complete ? 'check' : 'arrow')}</a>`;
}

function renderOverview(currentDay) {
  $('#overviewDate').textContent = displayDate(currentDay, true);
  $('#overviewSubtitle').textContent =
    `${GAME_MANIFEST.length} tägliche Logikrätsel in je ${levels.length} Stufen – wähle ein Spiel und starte direkt in dein heutiges Rätsel.`;
  let solvedGames = 0;
  const dots = [];
  const cards = GAME_MANIFEST.map(game => {
    const hasToday = !!dailyRecipe(game.id, currentDay, 0);
    const prog = progressFor(game.id, currentDay);
    if (prog.completed > 0) solvedGames++;
    dots.push(`<span class="summary-dot${prog.complete ? ' is-all' : prog.completed > 0 ? ' is-done' : prog.started ? ' is-started' : ''}" title="${game.title}: ${prog.status}"></span>`);
    const statusClass = prog.complete ? 'is-complete' : prog.completed > 0 ? 'is-progress' : prog.started ? 'is-started' : '';
    const statusLabel = !hasToday
      ? 'Archiv'
      : prog.complete
        ? `${icon('check')}Alle gelöst`
        : prog.completed > 0
          ? `${prog.completed} von ${levels.length} gelöst`
          : prog.started
            ? 'Begonnen'
            : '';
    const levelDots = levels.map((lvl, i) => {
      const saved = prog.saves[i];
      const cls = saved.solved ? 'is-solved' : playedFor(game.id, saved) ? 'is-started' : '';
      const label = saved.solved
        ? `${lvl.name} gelöst – ansehen`
        : playedFor(game.id, saved)
          ? `${lvl.name} weiterspielen`
          : `${lvl.name} starten`;
      return hasToday
        ? `<a class="level-pill ${cls}" href="${playLinkFor(game.id, currentDay, i)}" aria-label="${label}" title="${lvl.name}">${lvl.name}</a>`
        : `<span class="level-pill ${cls}" title="${lvl.name}">${lvl.name}</span>`;
    }).join('');
    return `<article class="game-card${prog.complete ? ' is-complete' : ''}" data-game="${game.id}">
      <div class="game-card-art" style="--card-tint:${game.tint}">
        <img src="${game.art}" alt="" loading="lazy">
        ${statusLabel ? `<span class="game-card-status ${statusClass}">${statusLabel}</span>` : ''}
      </div>
      <div class="game-card-body">
        <div class="game-card-title">
          <a class="game-card-link" href="${game.home}">${game.icon}<h2>${game.title}</h2></a>
          <button type="button" class="game-card-help" data-help-game="${game.id}" aria-label="Anleitung für ${game.title}" title="Anleitung &amp; Techniken für ${game.title}">${icon('help')}</button>
        </div>
        <p>${game.summary}</p>
        <div class="game-card-foot">
          <div class="level-dots"${hasToday ? ` role="group" aria-label="Stufe für ${game.title} wählen"` : ' aria-hidden="true"'}>${levelDots}</div>
        </div>
      </div>
    </article>`;
  });
  $('#dailySummary').innerHTML = `<div class="summary-label">Heute gelöst: <b>${solvedGames} / ${GAME_MANIFEST.length}</b></div><div class="summary-dots" aria-hidden="true">${dots.join('')}</div>`;
  $('#gameCards').innerHTML = cards.join('');
}

function renderStats(currentDay) {
  const data = computeStats(GAME_MANIFEST, levels, loadFor, currentDay, firstGeneratedDay ?? currentDay);

  const kpis = [
    { value: String(data.totalSolved), label: 'Gelöste Rätsel' },
    { value: `${data.currentStreak} ${data.currentStreak === 1 ? 'Tag' : 'Tage'}`, label: 'Aktuelle Serie' },
    { value: `${data.longestStreak} ${data.longestStreak === 1 ? 'Tag' : 'Tage'}`, label: 'Längste Serie' },
    { value: String(data.activeDays), label: 'Aktive Tage' },
    { value: String(data.totalNoHint), label: 'Ohne Tipps gelöst' },
    { value: String(data.perfectGameDays), label: 'Alle 3 Stufen geschafft' },
  ];
  $('#statsKpis').innerHTML = kpis.map(k =>
    `<div class="stat-kpi"><strong>${k.value}</strong><span>${k.label}</span></div>`,
  ).join('');

  // Group 84 heatmap days into 12 columns of 7 days (Mon-Sun aligned)
  const firstPad = data.heatmap[0]?.weekday ?? 0;
  const cells = [
    ...Array.from({ length: firstPad }, () => '<span class="hm-cell is-pad" aria-hidden="true"></span>'),
    ...data.heatmap.map(d => {
      const label = `${displayDate(d.date, true)}: ${d.count} ${d.count === 1 ? 'Rätsel' : 'Rätsel'} gelöst`;
      return `<span class="hm-cell l${d.intensity}" title="${label}" aria-label="${label}"></span>`;
    }),
  ];
  $('#statsHeatmap').innerHTML = `<div class="hm-weekdays" aria-hidden="true"><span>Mo</span><span>Mi</span><span>Fr</span><span>So</span></div><div class="hm-grid">${cells.join('')}</div>`;

  $('#statsGames').innerHTML = data.perGame.map(item => {
    const meta = GAME_META_BY_ID[item.id];
    const levelBadges = levels.map((lvl, i) => {
      const best = item.bestByLevel[i];
      return `<span class="stat-level"><em>${lvl.name}</em><b>${best !== null ? formatDuration(best) : '–'}</b></span>`;
    }).join('');
    return `<a class="stat-game-row" href="${meta.home}" data-game="${item.id}">
      <div class="stat-game-title">${meta.icon}<div><strong>${item.title}</strong><small>${item.solved} gelöst · Ø ${item.avgSeconds !== null ? formatDuration(item.avgSeconds) : '–'} · ${item.noHintSolved} ohne Tipp</small></div></div>
      <div class="stat-game-levels">${levelBadges}</div>
    </a>`;
  }).join('');
}

function renderArchiveCalendar() {
  const calEl = $('#archiveCalendar');
  if (!calEl || calEl.hidden) return;
  const availableSet = new Set(archiveAllDatesCache);
  const minMonth = monthKey(firstGeneratedDay ?? today);
  const maxMonth = monthKey(today);
  if (!archiveMonth || archiveMonth < minMonth || archiveMonth > maxMonth) {
    archiveMonth = maxMonth;
  }
  calEl.innerHTML = renderArchiveCalendarHtml({
    ym: archiveMonth,
    today,
    minMonth,
    maxMonth,
    availableSet,
    progressFn: progress,
    levelCount: levels.length,
  });
}

function matchesArchiveFilter(date) {
  if (archiveFilter === 'all') return true;
  const prog = progress(date);
  if (archiveFilter === 'solved') return prog.complete;
  if (archiveFilter === 'started') return prog.started || (prog.completed > 0 && !prog.complete);
  if (archiveFilter === 'unsolved') return !prog.complete;
  return true;
}

function renderArchivePage(dates, isFullArchive) {
  const pastDates = dates.slice(1);
  const toolbar = $('#archiveToolbar');
  const calEl = $('#archiveCalendar');

  if (!isFullArchive) {
    toolbar.hidden = true;
    calEl.hidden = true;
    $('#days').innerHTML = pastDates.slice(0, 6).map(archiveCard).join('');
    $('#archiveMore').hidden = true;
    return;
  }

  archiveAllDatesCache = dates;
  archiveDatesCache = pastDates;
  toolbar.hidden = false;
  calEl.hidden = false;

  for (const btn of $$('#archiveToolbar .filter-pill')) {
    btn.classList.toggle('is-active', btn.dataset.filter === archiveFilter);
  }
  const unsolvedPool = dates.filter(d => !progress(d).complete);
  $('#randomArchiveBtn').disabled = unsolvedPool.length === 0;

  renderArchiveCalendar();

  const filtered = pastDates.filter(matchesArchiveFilter);
  const shown = filtered.slice(0, archiveVisibleCount);
  $('#days').innerHTML = shown.length
    ? shown.map(archiveCard).join('')
    : '<p class="archive-empty">Keine Archivtage für diesen Filter gefunden.</p>';
  $('#archiveMore').hidden = shown.length >= filtered.length;
}

function renderWinNextGames(currentDay) {
  const others = GAME_MANIFEST.filter(game => game.id !== mode).map(game => {
    const hasDay = !!dailyRecipe(game.id, currentDay, 0);
    const prog = progressFor(game.id, currentDay);
    const rank = !hasDay ? 3 : prog.complete ? 2 : prog.completed > 0 ? 1 : 0;
    return { game, hasDay, prog, rank };
  });
  others.sort((a, b) => a.rank - b.rank);
  $('#winGameList').innerHTML = others.map(({ game, hasDay, prog }) => {
    const href = hasDay ? prog.link : game.home;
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
    return `<a class="win-game-chip ${cls}" href="${href}" data-game="${game.id}">
      ${game.icon}
      <span class="win-game-info"><strong>${game.title}</strong><small>${sub}</small></span>
      ${icon(prog.complete ? 'check' : 'arrow')}
    </a>`;
  }).join('');
}

const selector = $('#level');
levels.forEach((lvl, i) => selector.add(new Option(lvl.name, i)));
selector.onchange = () => { navigate(playLink(day, Number(selector.value))); };
renderGameTabs();

function dismissHint() {
  if (!activeHint) return;
  activeHint = null;
  draw();
}

function focusHeading(selectorStr) {
  if (!hasRoutedOnce) return;
  const heading = $(selectorStr);
  if (heading) heading.focus({ preventScroll: true });
}

function progressSnapshot() {
  if (!state) return {};
  return {
    movesCount: state.movesCount ?? 0,
    filledCount: Number(activeMeta()?.isStarted?.(state)) || 0,
    durationSec: Math.floor(elapsed() || state.seconds || 0),
    hintsUsed: state.hintsUsed ?? 0,
    undoCount: state.undoCount ?? 0,
    lastHintRule: state.lastHintRule ?? null,
  };
}

function handleBoardAction(...args) {
  const outcome = activeGame().applyAction(grid, state, ...args);
  if (!outcome) return null;
  if (outcome.feedback) {
    $('#feedback').textContent = outcome.feedback;
    return null;
  }
  history.push({ prev: outcome.prev, next: outcome.next });
  if (history.length > MAX_HISTORY) history.shift();
  redoHistory.length = 0;
  Object.assign(state, outcome.next);
  state.movesCount = (state.movesCount ?? 0) + 1;
  if (day && !state.solved) trackStart(mode, day, level);
  draw();
  save();
  return outcome.result ?? null;
}

async function route(options) {
  const preserveScroll = options?.preserveScroll === true;
  const token = ++routeToken;
  pause();
  stopWinAnimation();
  for (const loaded of getLoadedGames()) loaded.cleanup?.();
  activeHint = null;
  $('#warning').textContent = '';
  $('#boardHost').replaceChildren();
  $('#game').classList.remove('solved', ...getLoadedGames().map(g => g.gameClass).filter(Boolean));
  today = dayKey();
  trackVisit(today);

  const parsed = parseAppRoute(location.pathname);

  if (!parsed || parsed.type === 'overview') {
    day = null;
    document.title = 'Giemsa – Deine tägliche Spielpause';
    $('#overview').hidden = false;
    $('#stats').hidden = true;
    $('#games').hidden = true;
    $('#home').hidden = true;
    $('#archive').hidden = true;
    $('#game').hidden = true;
    $('nav').hidden = true;
    $('#statsBtn')?.removeAttribute('aria-current');
    setOverviewGuide();
    renderOverview(today);
    if (!preserveScroll) {
      window.scrollTo(0, 0);
      focusHeading('#overview h1');
    }
    hasRoutedOnce = true;
    return;
  }

  if (parsed.type === 'stats') {
    day = null;
    document.title = 'Statistiken – Giemsa';
    $('#overview').hidden = true;
    $('#stats').hidden = false;
    $('#games').hidden = true;
    $('#home').hidden = true;
    $('#archive').hidden = true;
    $('#game').hidden = true;
    $('nav').hidden = true;
    $('#statsBtn')?.setAttribute('aria-current', 'page');
    setOverviewGuide();
    renderStats(today);
    if (!preserveScroll) {
      window.scrollTo(0, 0);
      focusHeading('#stats h1');
    }
    hasRoutedOnce = true;
    return;
  }

  $('#stats').hidden = true;
  $('#statsBtn')?.removeAttribute('aria-current');

  const archiveStart = firstGeneratedDay ?? today;
  const archiveLength = Math.max(0, Math.floor((Date.parse(today) - Date.parse(archiveStart)) / 86400000));
  const dates = Array.from({ length: archiveLength + 1 }, (_, i) => dayKey(i));
  mode = parsed.gameId;
  let game;
  try {
    game = await loadGameModule(mode);
  } catch (error) {
    console.error(error);
    if (token !== routeToken) return;
    if (recoverFromChunkError(error)) return;
    showLoadError('Das Spiel konnte nicht geladen werden. Bitte lade die Seite neu.', { showReload: true });
    return;
  }
  if (token !== routeToken) return;
  currentGame = game;

  const archive = parsed.type === 'archive';
  level = parsed.type === 'play' ? parsed.level : 0;
  day = parsed.type === 'play' && levels[level] ? dates.find(date => date === parsed.date) : null;
  levels.forEach((_, i) => { selector.options[i].textContent = game.levelLabel(i); });

  $('#overview').hidden = true;
  $('nav').hidden = false;
  $('#game h1').textContent = $('.copy h1').textContent = game.title;
  $('#heroCopy').textContent = game.heroText;
  $('#heroArt').src = game.art;
  $('.hero').style.setProperty('--hero-tint', game.tint);
  $('.hero').style.setProperty('--hero-top-tint', activeMeta().topTint ?? game.tint);
  const durationEl = $('#duration');
  if (durationEl) durationEl.textContent = activeMeta().duration ?? '3–10 Min.';
  setGameGuide(game);
  $('#navToday').href = game.home;
  $('#navArchive').href = $('#archive .row a').href = $('#more').href = game.archive;
  $('#games').hidden = !!day;
  let activeTabEl = null;
  for (const tab of $$('#games a[data-game]')) {
    const tabGame = GAME_META_BY_ID[tab.dataset.game];
    tab.href = archive ? tabGame.archive : tabGame.home;
    if (tab.dataset.game === mode) {
      tab.setAttribute('aria-current', 'page');
      activeTabEl = tab;
    } else {
      tab.removeAttribute('aria-current');
    }
  }
  if (!day && activeTabEl) {
    activeTabEl.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'instant' });
  }
  $('#home').hidden = archive || !!day;
  $('#archive').hidden = !!day;
  $('#game').hidden = !day;
  if (game.gameClass) $('#game').classList.add(game.gameClass);
  const past = archive || (!!day && day !== today);
  $('nav [aria-current]')?.removeAttribute('aria-current');
  $(past ? '#navArchive' : '#navToday').setAttribute('aria-current', 'page');

  if (day) {
    document.title = `${game.title} (${levels[level].name}) – Giemsa`;
    grid = game.loadPuzzle(day, level);
    selector.value = String(level);
    history.length = 0;
    redoHistory.length = 0;
    $('#back').href = past ? game.archive : game.home;
    $('#back span').textContent = past ? 'Archiv' : 'Heute';
    $('#date').textContent = displayDate(day, true);
    const puzzleOverride = getPuzzleOverride(day, mode, level);
    const noticeEl = $('#puzzleNotice');
    if (noticeEl) {
      if (puzzleOverride?.status === 'notice' && puzzleOverride.reason) {
        noticeEl.textContent = puzzleOverride.reason;
        noticeEl.hidden = false;
      } else {
        noticeEl.textContent = '';
        noticeEl.hidden = true;
      }
    }
    if (!grid || puzzleOverride?.status === 'disabled') {
      $('#boardHost').innerHTML = '';
      $('#controls').hidden = true;
      $('#restart').hidden = true;
      $('#proof').hidden = true;
      $('#timer').hidden = true;
      $('#winBadge').hidden = true;
      $('#winMeta').hidden = true;
      $('#winActions').hidden = false;
      $('#winNextGames').hidden = true;
      $('#nextLevel').hidden = true;
      $('#feedback').textContent = puzzleOverride?.status === 'disabled'
        ? (puzzleOverride.reason || 'Dieses Rätsel ist vorübergehend nicht verfügbar.')
        : 'Für diesen Tag wurde noch kein Spiel generiert.';
      $('#more').className = 'primary';
      $('#more').hidden = false;
      if (!preserveScroll) {
        window.scrollTo(0, 0);
        focusHeading('#game h1');
      }
      hasRoutedOnce = true;
      return;
    }
    state = load(key(day, level));
    $('#controls').hidden = false;
    $('#restart').hidden = false;
    $('#timer').hidden = false;
    $('#feedback').textContent = '';
    $('#boardHost').innerHTML = game.boardMarkup;
    const boardOptions = { hasHint: () => !!activeHint, onDismissHint: dismissHint };
    game.setup(grid, handleBoardAction, boardOptions);
    draw();
    resume();
    if (!preserveScroll) {
      window.scrollTo(0, 0);
      focusHeading('#game h1');
    }
  } else {
    document.title = archive ? `Archiv · ${game.title} – Giemsa` : `${game.title} – Giemsa`;
    archiveVisibleCount = ARCHIVE_PAGE_SIZE;
    archiveFilter = 'all';
    archiveMonth = null;
    const hasToday = !!dailyRecipe(mode, today, 0);
    const homeLevelsEl = $('#homeLevels');
    if (hasToday) {
      const { index, link, saved, saves, status } = progress(today);
      $('#play').href = link;
      $('#play span').textContent = saved.solved
        ? 'Lösung ansehen'
        : played(saved)
          ? 'Weiterspielen'
          : 'Jetzt spielen';
      $('#difficulty').textContent = status;
      if (homeLevelsEl) {
        homeLevelsEl.innerHTML = levels.map((lvl, i) => {
          const lvlSave = saves[i];
          const cls = [
            'home-level-pill',
            lvlSave.solved ? 'is-solved' : played(lvlSave) ? 'is-started' : '',
            i === index ? 'is-next' : '',
          ].filter(Boolean).join(' ');
          const stateLabel = lvlSave.solved
            ? 'gelöst'
            : played(lvlSave)
              ? 'begonnen'
              : 'starten';
          const badge = lvlSave.solved ? icon('check') : '';
          return `<a class="${cls}" href="${playLink(today, i)}" aria-label="${lvl.name} (${stateLabel})">${badge}<span>${lvl.name}</span></a>`;
        }).join('');
        homeLevelsEl.hidden = false;
      }
    } else {
      $('#play').href = game.archive;
      $('#play span').textContent = 'Zum Archiv';
      $('#difficulty').textContent = 'Für heute wurde noch kein Spiel generiert.';
      if (homeLevelsEl) {
        homeLevelsEl.innerHTML = '';
        homeLevelsEl.hidden = true;
      }
    }
    $('#archive h2').textContent = archive ? 'Archiv · Alle Rätsel' : 'Die letzten Tage';
    $('#archive .row a').hidden = archive;
    renderArchivePage(dates, archive);
    if (!preserveScroll) {
      window.scrollTo(0, 0);
      if (!archive) focusHeading('#home h1');
    }
  }
  hasRoutedOnce = true;
}

function elapsed() {
  return started == null ? state.seconds : (performance.now() - started) / 1000;
}

function timer() {
  const s = Math.max(0, Math.floor(elapsed() || 0));
  $('#timer').textContent = [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function pause() {
  if (started != null) {
    save();
    if (day && state && !state.solved) {
      trackProgress(mode, day, level, { ...progressSnapshot(), trigger: 'pause' });
    }
  }
  started = null;
}

function anyDialogOpen() {
  return Boolean($('#guideDialog')?.open || $('#confirmDialog')?.open || $('#syncDialog')?.open);
}

function resume() {
  if (!day) return;
  if (!state.solved && started == null && !document.hidden && !anyDialogOpen()) {
    started = performance.now() - state.seconds * 1000;
  }
  timer();
}

function playWinAnimation() {
  if (!state?.solved || !grid) return;
  const game = activeGame();
  game.startWinAnimation($(game.boardEl), grid);
}

function draw(message = '', hint = null, { isHint = false } = {}) {
  const game = activeGame();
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
  const wasSolved = Boolean(state.solved);
  state.solved = game.draw(grid, state, hint);
  if (state.solved) activeHint = null;
  if (!wasSolved && state.solved && day) {
    restartedKeys.delete(key(day, level));
    const snap = progressSnapshot();
    trackSolve(mode, day, level, snap.durationSec, snap.hintsUsed, snap);
  }
  $('#giveHint').setAttribute('aria-pressed', String(!!activeHint));
  const paletteEl = $('#palette');
  if (paletteEl) paletteEl.hidden = state.solved;
  $('#game').classList.toggle('solved', state.solved);
  $('#winBadge').hidden = !state.solved;
  $('#winMeta').hidden = !state.solved;
  $('#winActions').hidden = !state.solved;
  $('#winNextGames').hidden = !state.solved;
  $('#shareFeedback').hidden = true;
  $('#shareFeedback').textContent = '';
  $('#shareResult').querySelector('span').textContent = 'Teilen';
  if (state.solved) {
    pause();
    timer();
    message = game.winText(grid);
    $('#winBadge').innerHTML = game.winBadge;
    $('#winTime b').textContent = $('#timer').textContent;
    $('#winLevel').textContent = game.levelLabel(level);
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
  $('#feedback').textContent = message || game.prompt;
  $('#controls').hidden = state.solved;
  $('#more').hidden = !state.solved;
  $('#restart').hidden = state.solved;
  $('#undoMove').disabled = !history.length;
}

function undoMove() {
  if (!history.length || !day || state?.solved) return;
  const entry = history.pop();
  redoHistory.push(entry);
  Object.assign(state, entry.prev);
  state.undoCount = (state.undoCount ?? 0) + 1;
  trackUndo(mode, day, level);
  draw();
  save();
}

function redoMove() {
  if (!redoHistory.length || !day || state?.solved) return;
  const entry = redoHistory.pop();
  history.push(entry);
  Object.assign(state, entry.next);
  draw();
  save();
}

$('#undoMove').onclick = undoMove;

$('#archiveMore').onclick = () => {
  archiveVisibleCount += ARCHIVE_PAGE_SIZE;
  renderArchivePage([today, ...archiveDatesCache], true);
};

$('#archiveToolbar').addEventListener('click', event => {
  const pill = event.target.closest('.filter-pill');
  if (pill) {
    archiveFilter = pill.dataset.filter || 'all';
    archiveVisibleCount = ARCHIVE_PAGE_SIZE;
    renderArchivePage(archiveAllDatesCache, true);
    return;
  }
  if (event.target.closest('#randomArchiveBtn')) {
    const unsolved = archiveAllDatesCache.filter(d => !progress(d).complete);
    if (!unsolved.length) return;
    const chosen = unsolved[Math.floor(Math.random() * unsolved.length)];
    navigate(progress(chosen).link);
  }
});

$('#archiveCalendar').addEventListener('click', event => {
  const btn = event.target.closest('.cal-nav');
  if (!btn || btn.disabled) return;
  const delta = Number(btn.dataset.calShift || 0);
  if (!delta) return;
  archiveMonth = shiftMonth(archiveMonth ?? monthKey(today), delta);
  renderArchiveCalendar();
});

$('#shareResult').onclick = async () => {
  if (!day || !state?.solved) return;
  const game = activeGame();
  const text = buildShareText({
    gameId: mode,
    gameTitle: game.title,
    date: day,
    levelName: levels[level].name,
    seconds: state.seconds,
    hintsUsed: state.hintsUsed ?? 0,
    streakDays: streakDays(false),
    levelSolvedFlags: levels.map((_, i) => load(key(day, i)).solved),
  });
  const ok = await copyShareText(text);
  trackShare(mode, day, level);
  const btnLabel = $('#shareResult span');
  const fb = $('#shareFeedback');
  fb.textContent = ok
    ? 'Ergebnis spoilerfrei kopiert!'
    : 'Kopieren nicht möglich – bitte manuell teilen.';
  fb.hidden = false;
  if (ok) {
    btnLabel.textContent = 'Kopiert!';
    clearTimeout(shareResetTimer);
    shareResetTimer = setTimeout(() => {
      if (btnLabel) btnLabel.textContent = 'Teilen';
    }, 2400);
  }
};

const confirmDialog = $('#confirmDialog');
$('#restart').onclick = () => {
  pause();
  confirmDialog.returnValue = '';
  confirmDialog.showModal();
};
confirmDialog.onclose = () => {
  if (confirmDialog.returnValue === 'confirm') {
    if (day) {
      restartedKeys.add(key(day, level));
      trackReset(mode, day, level, progressSnapshot());
    }
    history.length = 0;
    redoHistory.length = 0;
    state = freshState();
    state.resetAt = Date.now();
    started = null;
    resume();
    draw();
    save();
    syncController?.schedulePush(true);
  } else {
    resume();
  }
};

$('#verify').onclick = () => {
  const result = activeGame().verify(grid, state);
  draw(result.message, result.hint ?? null);
};

$('#giveHint').onclick = () => {
  if (activeHint) {
    dismissHint();
    return;
  }
  const result = activeGame().hint(grid, state);
  if (result.isHint && !state.solved) {
    const ruleName = result.hint?.rule ?? result.rule ?? null;
    state.hintsUsed = (state.hintsUsed ?? 0) + 1;
    if (ruleName) state.lastHintRule = String(ruleName).slice(0, 80);
    if (day) {
      trackStart(mode, day, level);
      trackHint(mode, day, level, ruleName);
    }
    save();
  }
  draw(result.message, result.hint ?? null, { isHint: !!result.isHint });
};

const guideDialog = $('#guideDialog');
$('#rules').onclick = () => {
  pause();
  trackHelpOpen(mode, 'rules', day, level);
  const body = guideDialog.querySelector('.dialog-body');
  if (body) body.scrollTop = 0;
  guideDialog.showModal();
};
guideDialog.onclose = () => {
  if (isOverviewPath(location.pathname) || isStatsPath(location.pathname)) setOverviewGuide();
  resume();
};

$('#winNextGames')?.addEventListener('click', event => {
  const chip = event.target.closest('.win-game-chip[data-game]');
  if (!chip || !chip.dataset.game) return;
  trackNextGame(mode, chip.dataset.game, day);
});

$('#gameCards').addEventListener('click', async event => {
  const helpBtn = event.target.closest('.game-card-help');
  if (!helpBtn) return;
  event.preventDefault();
  event.stopPropagation();
  const gameId = helpBtn.dataset.helpGame;
  if (!gameId) return;
  trackHelpOpen(gameId, 'card');
  try {
    const game = await loadGameModule(gameId);
    setGameGuide(game);
    const body = guideDialog.querySelector('.dialog-body');
    if (body) body.scrollTop = 0;
    guideDialog.showModal();
  } catch (error) {
    console.error(error);
    if (recoverFromChunkError(error)) return;
    showLoadError('Die Spielanleitung konnte nicht geladen werden.', { showReload: true });
  }
});

document.addEventListener('keydown', event => {
  if (!day || state?.solved || anyDialogOpen()) return;
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const k = event.key.toLowerCase();
  if (k === 'z' && !event.shiftKey) {
    event.preventDefault();
    undoMove();
  } else if ((k === 'z' && event.shiftKey) || k === 'y') {
    event.preventDefault();
    redoMove();
  }
});

window.addEventListener('vite:preloadError', event => {
  if (isReloadingForChunk) {
    event.preventDefault();
    return;
  }
  if (shouldAttemptChunkReload(window.sessionStorage)) {
    isReloadingForChunk = true;
    trackChunkRecovery(location.pathname);
    event.preventDefault();
    location.reload();
  }
});
window.addEventListener('error', event => {
  if (!event?.message) return;
  reportClientError({ message: event.message, route: location.pathname, code: 'js_error' });
});
window.addEventListener('unhandledrejection', event => {
  const msg = event?.reason?.message ?? String(event?.reason ?? 'Unhandled rejection');
  reportClientError({ message: msg, route: location.pathname, code: 'unhandled_rejection' });
});
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.hasAttribute('download')) return;
  if (link.target && link.target !== '_self') return;
  const url = new URL(link.href, location.origin);
  if (url.origin !== location.origin) return;
  if (!parseAppRoute(url.pathname)) return;
  event.preventDefault();
  navigate(url.pathname);
});
window.addEventListener('popstate', route);
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', resume);
document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
setInterval(() => {
  if (!day && today !== dayKey()) route();
  if (started != null) timer();
}, 1000);

function renderSiteBanner() {
  const banner = $('#siteBanner');
  if (!banner) return;
  const info = getAnnouncement();
  if (!info || !info.enabled || !info.text) {
    banner.hidden = true;
    banner.innerHTML = '';
    return;
  }
  const tone = ['info', 'warning', 'celebration'].includes(info.tone) ? info.tone : 'info';
  banner.className = `site-banner tone-${tone}`;
  const textSpan = document.createElement('span');
  textSpan.textContent = info.text;
  if (info.link && /^(\/|#|https?:\/\/)/.test(info.link)) {
    const space = document.createTextNode(' ');
    const anchor = document.createElement('a');
    anchor.href = info.link;
    anchor.textContent = 'Mehr erfahren';
    if (/^https?:\/\//.test(info.link)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    textSpan.append(space, anchor);
  }
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'site-banner-close';
  closeBtn.setAttribute('aria-label', 'Hinweis schließen');
  closeBtn.textContent = '×';
  closeBtn.onclick = () => { banner.hidden = true; };
  banner.replaceChildren(textSpan, closeBtn);
  banner.hidden = false;
}

function applySyncedStates(changedKeys = []) {
  if (Array.isArray(changedKeys) && changedKeys.length) {
    for (const changedKey of changedKeys) memory.delete(changedKey);
  } else {
    memory.clear();
  }

  if (day && grid) {
    const currentKey = key(day, level);
    if (!changedKeys.includes(currentKey)) {
      if (state?.solved) renderWinNextGames(day);
      return;
    }
    const merged = load(currentKey);
    // Keep an actively played or freshly restarted local attempt intact instead of jumping back to an older remote solve.
    if (!state.solved && merged.solved && (played(state) || restartedKeys.has(currentKey))) {
      memory.set(currentKey, state);
      return;
    }
    state = merged;
    draw();
    if (!state.solved) resume();
    return;
  }

  route({ preserveScroll: true });
}

const syncController = createSyncController({
  dialog: $('#syncDialog'),
  triggerBtn: $('#syncBtn'),
  statsHintEl: $('#statsSyncHint'),
  statsBtnEl: $('#statsSyncBtn'),
  onStatesMerged: applySyncedStates,
  onPauseGame: () => pause(),
  onResumeGame: () => resume(),
});

route();
syncController.init();
loadSiteConfig().then((cfg) => {
  if (!cfg) return;
  renderSiteBanner();
  if (day && getPuzzleOverride(day, mode, level)) {
    route();
  }
});
