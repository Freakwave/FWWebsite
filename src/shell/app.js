import '@fontsource-variable/nunito';
import { levels } from '../shared/levels.js';
import { dailyRecipe, dayKey, firstGeneratedDay } from '../shared/calendar.js';
import { stopWinAnimation } from '../shared/win-fx.js';
import {
  GAME_MANIFEST,
  GAME_META_BY_ID,
  GAME_ORDER,
  detectGameId,
  getLoadedGames,
  loadGameModule,
} from './manifest.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const memory = new Map();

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
const history = [];
const redoHistory = [];

const saveVersion = 5;
const activeGame = () => currentGame;
const activeMeta = () => GAME_META_BY_ID[mode];
const keyFor = (gameMode, date, index, version = saveVersion) =>
  `${GAME_META_BY_ID[gameMode].storage}:${version}:${date}:${index}`;
const key = (date, index, version = saveVersion) => keyFor(mode, date, index, version);
const playLinkFor = (gameMode, date, index) =>
  `${GAME_META_BY_ID[gameMode].play}/${date}${index ? `/${index}` : ''}`;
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

function isOverviewHash(hash) {
  return !hash || hash === '#' || hash === '#start';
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
  const status = completed
    ? `${completed} von ${levels.length} gelöst`
    : latest >= 0
      ? `${levels[index].name} begonnen`
      : `${levels.length} Stufen`;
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
    const ctaText = !hasToday
      ? 'Zum Archiv'
      : prog.complete
        ? 'Ansehen'
        : prog.started || prog.completed > 0
          ? 'Weiterspielen'
          : 'Zum Spiel';
    const levelDots = levels.map((lvl, i) => {
      const saved = prog.saves[i];
      const cls = saved.solved ? 'is-solved' : playedFor(game.id, saved) ? 'is-started' : '';
      return `<span class="level-pill ${cls}" title="${lvl.name}">${lvl.name}</span>`;
    }).join('');
    return `<a class="game-card${prog.complete ? ' is-complete' : ''}" href="${game.home}" data-game="${game.id}">
      <div class="game-card-art" style="--card-tint:${game.tint}">
        <img src="${game.art}" alt="" loading="lazy">
        ${statusLabel ? `<span class="game-card-status ${statusClass}">${statusLabel}</span>` : ''}
      </div>
      <div class="game-card-body">
        <div class="game-card-title">${game.icon}<h2>${game.title}</h2></div>
        <p>${game.summary}</p>
        <div class="game-card-foot">
          <div class="level-dots" aria-hidden="true">${levelDots}</div>
          <span class="game-card-cta">${ctaText}${icon('arrow')}</span>
        </div>
      </div>
    </a>`;
  });
  $('#dailySummary').innerHTML = `<div class="summary-label">Heute gelöst: <b>${solvedGames} / ${GAME_MANIFEST.length}</b></div><div class="summary-dots" aria-hidden="true">${dots.join('')}</div>`;
  $('#gameCards').innerHTML = cards.join('');
}

function renderArchivePage(dates, isFullArchive) {
  const pastDates = dates.slice(1);
  if (!isFullArchive) {
    $('#days').innerHTML = pastDates.slice(0, 6).map(archiveCard).join('');
    $('#archiveMore').hidden = true;
    return;
  }
  archiveDatesCache = pastDates;
  const shown = pastDates.slice(0, archiveVisibleCount);
  $('#days').innerHTML = shown.map(archiveCard).join('');
  $('#archiveMore').hidden = shown.length >= pastDates.length;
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
selector.onchange = () => { location.hash = playLink(day, Number(selector.value)); };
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
  draw();
  save();
  if (state.solved) streak();
  return outcome.result ?? null;
}

async function route() {
  const token = ++routeToken;
  pause();
  stopWinAnimation();
  for (const loaded of getLoadedGames()) loaded.cleanup?.();
  activeHint = null;
  $('#warning').textContent = '';
  $('#boardHost').replaceChildren();
  $('#game').classList.remove('solved', ...getLoadedGames().map(g => g.gameClass).filter(Boolean));
  today = dayKey();

  if (isOverviewHash(location.hash)) {
    day = null;
    document.title = 'Giemsa – Deine tägliche Spielpause';
    $('#overview').hidden = false;
    $('#games').hidden = true;
    $('#home').hidden = true;
    $('#archive').hidden = true;
    $('#game').hidden = true;
    $('nav').hidden = true;
    $('#guideTitle').textContent = 'So funktioniert Giemsa';
    $('#guideBody').innerHTML = overviewGuideHtml();
    streak(true);
    renderOverview(today);
    window.scrollTo(0, 0);
    focusHeading('#overview h1');
    hasRoutedOnce = true;
    return;
  }

  const archiveStart = firstGeneratedDay ?? today;
  const archiveLength = Math.max(0, Math.floor((Date.parse(today) - Date.parse(archiveStart)) / 86400000));
  const dates = Array.from({ length: archiveLength + 1 }, (_, i) => dayKey(i));
  mode = detectGameId(location.hash);
  let game;
  try {
    game = await loadGameModule(mode);
  } catch (error) {
    console.error(error);
    $('#warning').textContent = 'Das Spiel konnte nicht geladen werden. Bitte lade die Seite neu.';
    return;
  }
  if (token !== routeToken) return;
  currentGame = game;

  const archive = location.hash === game.archive;
  level = Number(location.hash.split('/')[2] ?? 0);
  day = levels[level] && dates.find(date => location.hash === playLink(date, level));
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
  $('#guideTitle').textContent = `So geht ${game.title}`;
  $('#guideBody').innerHTML = `<div id="${game.id}Guide">${game.guideHtml}</div>`;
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
  streak(false);

  if (day) {
    document.title = `${game.title} (${levels[level].name}) – Giemsa`;
    grid = game.loadPuzzle(day, level);
    selector.value = String(level);
    history.length = 0;
    redoHistory.length = 0;
    $('#back').href = past ? game.archive : game.home;
    $('#back span').textContent = past ? 'Archiv' : 'Heute';
    $('#date').textContent = displayDate(day, true);
    if (!grid) {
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
      focusHeading('#game h1');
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
    window.scrollTo(0, 0);
    focusHeading('#game h1');
  } else {
    document.title = archive ? `Archiv · ${game.title} – Giemsa` : `${game.title} – Giemsa`;
    archiveVisibleCount = ARCHIVE_PAGE_SIZE;
    const hasToday = !!dailyRecipe(mode, today, 0);
    if (hasToday) {
      const { link, saved, status } = progress(today);
      $('#play').href = link;
      $('#play span').textContent = saved.solved
        ? 'Lösung ansehen'
        : played(saved)
          ? 'Weiterspielen'
          : 'Jetzt spielen';
      $('#difficulty').textContent = status;
    } else {
      $('#play').href = game.archive;
      $('#play span').textContent = 'Zum Archiv';
      $('#difficulty').textContent = 'Für heute wurde noch kein Spiel generiert.';
    }
    $('#archive h2').textContent = archive ? 'Archiv · Alle Rätsel' : 'Die letzten Tage';
    $('#archive .row a').hidden = archive;
    renderArchivePage(dates, archive);
    window.scrollTo(0, 0);
    if (!archive) focusHeading('#home h1');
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
  if (started != null) save();
  started = null;
}

function anyDialogOpen() {
  return Boolean($('#guideDialog')?.open || $('#confirmDialog')?.open);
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
  state.solved = game.draw(grid, state, hint);
  if (state.solved) activeHint = null;
  $('#giveHint').setAttribute('aria-pressed', String(!!activeHint));
  const paletteEl = $('#palette');
  if (paletteEl) paletteEl.hidden = state.solved;
  $('#game').classList.toggle('solved', state.solved);
  $('#winBadge').hidden = !state.solved;
  $('#winMeta').hidden = !state.solved;
  $('#winActions').hidden = !state.solved;
  $('#winNextGames').hidden = !state.solved;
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

const confirmDialog = $('#confirmDialog');
$('#restart').onclick = () => {
  pause();
  confirmDialog.returnValue = '';
  confirmDialog.showModal();
};
confirmDialog.onclose = () => {
  if (confirmDialog.returnValue === 'confirm') {
    history.length = 0;
    redoHistory.length = 0;
    state = freshState();
    started = null;
    resume();
    draw();
    save();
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
  draw(result.message, result.hint ?? null, { isHint: !!result.isHint });
};

const guideDialog = $('#guideDialog');
$('#rules').onclick = () => {
  pause();
  guideDialog.showModal();
};
guideDialog.onclose = resume;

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

window.addEventListener('hashchange', route);
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', resume);
document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
setInterval(() => {
  if (!day && today !== dayKey()) route();
  if (started != null) timer();
}, 1000);

route();
