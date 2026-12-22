import '@fontsource-variable/nunito';
import { levels } from './levels.js';
import { dailyRecipe, firstGeneratedDay } from './calendar.js';
import { dayKey, edge, puzzle, suggestEdge } from './river.js';
import { pieces, trackPuzzle, trackHint } from './tracks.js';
import { drawTracks, setupTracks, trackError } from './track-board.js';
import { startRiverWinAnimation, startTrackWinAnimation, stopWinAnimation } from './win-animation.js';

const $ = selector => document.querySelector(selector);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const memory = new Map();
let railway = false, level = 0;
const gameName = () => railway ? 'gleiswechsel' : 'flussschleife';
const saveVersion = 5;
const key = (date, index, version = saveVersion) => `${gameName()}:${version}:${date}:${index}`;
const playLink = (date, index) => `#${railway ? 'gleis' : 'spiel'}/${date}${index ? `/${index}` : ''}`;
const freshState = () => ({
  ...(railway ? { tiles: {} } : { paths: [], marks: [] }), seconds: 0, solved: false,
});
const played = saved => railway ? Object.keys(saved.tiles).length : saved.paths.length || saved.marks.length;
const displayDate = (day, year = false) => new Date(day).toLocaleDateString('de-DE', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...(year && { year: 'numeric' }),
});

function load(id) {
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
  return freshState();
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

function streak() {
  const solved = date => levels.some((_, i) => load(key(date, i)).solved);
  let days = 0;
  const start = solved(dayKey()) ? 0 : 1;
  while (solved(dayKey(start + days))) days++;
  $('#streak b').textContent = `${days} ${days === 1 ? 'Tag' : 'Tage'}`;
}

function progress(date) {
  const saves = levels.map((_, i) => load(key(date, i)));
  const completed = saves.filter(saved => saved.solved).length;
  const latest = saves.reduce((best, saved, i) =>
    !saved.solved && played(saved) && saved.updated > (saves[best]?.updated ?? 0) ? i : best, -1);
  const index = latest >= 0 ? latest : Math.max(0, saves.findIndex(saved => !saved.solved));
  const status = completed ? `${completed} von ${levels.length} gelöst` :
    latest >= 0 ? `${levels[index].name} begonnen` : `${levels.length} Stufen`;
  return { link: playLink(date, index), saved: saves[index], status, complete: completed === levels.length };
}

function thumbnail(date) {
  const n = Date.parse(date) / 86400000;
  const bend = 12 + n % 19;
  return `<svg class="thumb t${n % 6}" viewBox="0 0 80 80" aria-hidden="true">
    <g transform="${n % 2 ? 'translate(80 0) scale(-1 1)' : ''}">
      <circle cx="54" cy="20" r="10" fill="var(--sun)"/>
      <path fill="currentColor" opacity=".45" d="M0 33 19 10 43 35 61 23 80 39V80H0Z"/>
      <path fill="currentColor" d="M0 30Q35 48 80 30V80H0Z"/>
      ${railway ? `<path fill="none" stroke="var(--tree)" stroke-width="4" d="M40 36 21 80M45 36 60 80M34 45h17M29 55h26M23 69h37"/>`
        : `<path fill="var(--stream)" d="M42 36Q${-bend} 45 37 54T20 80H60Q83 56 44 50T48 36Z"/>`}
      <path fill="var(--tree)" d="M11 52h18l-5-9h3l-7-15-7 15h3ZM56 50h12l-6-17Z"/>
      <path stroke="white" opacity=".8" stroke-width="2" stroke-linecap="round" d="M39 70h9m-6-5h4M29 47h5"/>
    </g></svg>`;
}

function archiveCard(date) {
  const { link, status, complete } = progress(date);
  return `<a class="card" href="${link}">${thumbnail(date)}
    <div><strong>${displayDate(date)}</strong>
    <small>${status}</small></div>${icon(complete ? 'check' : 'arrow')}</a>`;
}

const board = $('#board');
let today, day, grid, state, started, gesture, cursor;
const history = [];
const selector = $('#level');
levels.forEach(({ name, w, h }, i) => selector.add(new Option(`${name} · ${w} × ${h}`, i)));
selector.onchange = () => { location.hash = playLink(day, Number(selector.value)); };

function route() {
  pause();
  stopWinAnimation();
  $('#game').classList.remove('solved');
  board.classList.remove('solved');
  today = dayKey();
  const archiveStart = firstGeneratedDay ?? today;
  const archiveLength = Math.max(0, Math.floor((Date.parse(today) - Date.parse(archiveStart)) / 86400000));
  const dates = Array.from({ length: archiveLength + 1 }, (_, i) => dayKey(i));
  railway = location.hash.startsWith('#gleis');
  const homeLink = railway ? '#gleiswechsel' : '#heute';
  const archiveLink = railway ? '#gleisarchiv' : '#archiv';
  const archive = location.hash === archiveLink;
  level = Number(location.hash.split('/')[2] ?? 0);
  day = levels[level] && dates.find(date => location.hash === playLink(date, level));
  const title = railway ? 'Gleiswechsel' : 'Flussschleife';
  $('#game h1').textContent = $('.copy h1').textContent = title;
  $('#guideTitle').textContent = `So geht ${title}`;
  $('#riverGuide').hidden = $('.copy p:first-of-type').hidden = $('.hero img:first-of-type').hidden = railway;
  $('#trackGuide').hidden = $('.copy p:last-of-type').hidden = $('.hero img:last-of-type').hidden = !railway;
  $('nav a:first-child').href = homeLink;
  $('nav a:last-child').href = $('#archive .row a').href = $('#more').href = archiveLink;
  $('#games').hidden = !!day;
  $('#games a:first-child').href = archive ? '#archiv' : '#heute';
  $('#games a:last-child').href = archive ? '#gleisarchiv' : '#gleiswechsel';
  $('#games [aria-current]')?.removeAttribute('aria-current');
  $(railway ? '#games a:last-child' : '#games a:first-child').setAttribute('aria-current', 'page');
  $('#home').hidden = archive || !!day;
  $('#archive').hidden = !!day;
  $('#game').hidden = !day;
  const past = archive || (!!day && day !== today);
  $('nav [aria-current]')?.removeAttribute('aria-current');
  $(past ? 'nav a:last-child' : 'nav a:first-child').setAttribute('aria-current', 'page');
  streak();
  if (day) {
    grid = railway ? trackPuzzle(day, level) : puzzle(day, level);
    selector.value = String(level);
    history.length = 0;
    gesture = null;
    $('#back').href = past ? archiveLink : homeLink;
    $('#back span').textContent = past ? 'Archiv' : 'Heute';
    $('#date').textContent = displayDate(day, true);
    if (!grid) {
      board.setAttribute('hidden', '');
      $('#tracks').hidden = true;
      $('#controls').hidden = true;
      $('#restart').hidden = true;
      $('#proof').hidden = true;
      $('#timer').hidden = true;
      $('#winBadge').hidden = true;
      $('#winMeta').hidden = true;
      $('#winActions').hidden = false;
      $('#nextLevel').hidden = true;
      $('#replayWin').hidden = true;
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
    board.toggleAttribute('hidden', railway);
    $('#tracks').hidden = !railway;
    if (railway) setupTracks(grid, placeTrack);
    else {
      cursor = grid.cells.find(i => !grid.islands.has(i));
      board.style.setProperty('--ratio', grid.w / grid.h);
      board.setAttribute('viewBox', `0 0 ${grid.w * 50} ${grid.h * 50}`);
    }
    draw();
    resume();
  } else {
    const hasToday = !!dailyRecipe(railway ? 'tracks' : 'river', today, 0);
    if (hasToday) {
      const { link, saved, status } = progress(today);
      $('#play').href = link;
      $('#play span').textContent = saved.solved ? 'Lösung ansehen' :
        played(saved) ? 'Weiterspielen' : 'Jetzt spielen';
      $('#difficulty').textContent = status;
    } else {
      $('#play').href = archiveLink;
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

function drawRiver(hint) {
  const { w, h, cells, edges, walls, islands, solution } = grid;
  const x = i => (i % w) * 50 + 25;
  const y = i => Math.floor(i / w) * 50 + 25;
  const line = (a, b, kind) => `<path class="${kind}" d="M${x(a)} ${y(a)}L${x(b)} ${y(b)}"/>`;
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
    if (state.paths.includes(id)) parts.push(line(a, b, 'stream'));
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

const winBadgeMarkup = () => railway
  ? `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><rect x="4" y="8" width="17" height="10" rx="4" fill="#e45132"/><rect x="15" y="4" width="11" height="14" rx="2.5" fill="#119a90"/><rect x="14" y="2.5" width="13" height="3" rx="1.5" fill="#214460"/><rect x="7" y="4" width="4" height="5" rx="1" fill="#153651"/><circle cx="9" cy="19" r="3" fill="#153651"/><circle cx="16" cy="19" r="3" fill="#153651"/><circle cx="23" cy="19" r="3" fill="#153651"/><circle cx="9" cy="19" r="1.3" fill="#ffcf64"/><circle cx="16" cy="19" r="1.3" fill="#ffcf64"/><circle cx="23" cy="19" r="1.3" fill="#ffcf64"/></svg><span>Freie Fahrt!</span>`
  : `<svg class="win-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M27 12c-3-5.5-9.5-7.5-15.5-4.2L5 4.5 7.5 12 5 19.5l6.5-3.3C17.5 19.5 24 17.5 27 12Z" fill="#ff7338"/><path d="M22 8.8c-3-1.2-6-.6-7.5 1.2 1.8 1.5 4.8 1.5 7.5-1.2Z" fill="#fff7dc"/><circle cx="22.2" cy="10.8" r="1.4" fill="#123450"/></svg><span>Im Fluss!</span>`;

function playWinAnimation() {
  if (!state?.solved || !grid) return;
  if (railway) startTrackWinAnimation($('#railway'), grid);
  else startRiverWinAnimation(board, grid);
}

function draw(message = '', hint = null) {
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
  state.solved = railway ? drawTracks(grid, state.tiles, hint) : drawRiver(hint);
  $('#palette').hidden = state.solved;
  $('#game').classList.toggle('solved', state.solved);
  $('#winBadge').hidden = !state.solved;
  $('#winMeta').hidden = !state.solved;
  $('#winActions').hidden = !state.solved;
  $('#replayWin').hidden = !state.solved;
  if (state.solved) {
    pause();
    timer();
    message = railway ? 'Geschafft! Die Strecke ist frei.' : 'Geschafft! Dein Fluss fließt im Kreis.';
    $('#winBadge').innerHTML = winBadgeMarkup();
    $('#winTime b').textContent = $('#timer').textContent;
    $('#winLevel').textContent = `${levels[level].name} · ${levels[level].w} × ${levels[level].h}`;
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
    playWinAnimation();
  } else {
    stopWinAnimation();
    $('#nextLevel').hidden = true;
    $('#more').className = 'primary';
  }
  $('#feedback').textContent = message || (railway ? 'Wähle ein Werkzeug und tippe auf ein Feld.' :
    'Ziehe von Feld zu Feld. Tippe auf eine Grenze für ×.');
  $('#controls').hidden = state.solved;
  $('#more').hidden = !state.solved;
  $('#restart').hidden = state.solved;
  $('#undoMove').disabled = !history.length;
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

board.onpointerdown = event => {
  const point = position(event);
  if (!point || gesture || state.solved || event.button !== 0) return;
  board.setPointerCapture(event.pointerId);
  gesture = { ...point, pointer: event.pointerId, moved: false };
  cursor = point.cell;
};

board.onpointermove = event => {
  if (gesture?.pointer !== event.pointerId || state.solved) return;
  const point = position(event);
  if (!point || point.cell === gesture.cell) return;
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
board.onlostpointercapture = event => {
  if (gesture?.pointer === event.pointerId) gesture = null;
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
  if (railway) {
    const conflict = trackError(grid, state.tiles);
    return draw(conflict?.message || 'Bisher stimmt alles!', conflict);
  }
  const id = error();
  if (!id) return draw('Bisher stimmt alles!');
  const a = Number(id.split(':')[0]);
  draw(`Prüfe ${state.paths.includes(id) ? 'die Linie' : 'das ×'} bei Zeile ${Math.floor(a/grid.w)+1}, Spalte ${a%grid.w+1}.`);
}
$('#verify').onclick = verify;
$('#giveHint').onclick = () => {
  if (railway) {
    const conflict = trackError(grid, state.tiles);
    if (conflict) return draw(conflict.message, conflict);
    const hint = trackHint(grid, Object.assign(grid.given.slice(), state.tiles));
    if (!hint) return draw('Derzeit lässt sich kein rein deduktiver nächster Schritt ableiten.');
    return draw(`${hint.reason} Vorschlag: ${pieces[hint.piece]}${hint.piece.length === 1 ? ` (${hint.piece})` : ''}.`, hint);
  }
  if (error()) return verify();
  const hint = suggestEdge(grid, state);
  if (!hint) return draw('Derzeit lässt sich keine Kante rein deduktiv ableiten.');
  draw(hint.message, hint);
};
$('#replayWin').onclick = () => {
  if (!state?.solved || !grid) return;
  if (railway) {
    const el = $('#railway');
    el.classList.remove('solved');
    void el.offsetWidth;
    el.classList.add('solved');
  }
  playWinAnimation();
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
