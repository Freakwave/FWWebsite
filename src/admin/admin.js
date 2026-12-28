const $ = (selector) => document.querySelector(selector);

const state = {
  authenticated: false,
  activeTab: 'dashboard',
  days: 14,
  dashboard: null,
  puzzles: null,
  selectedDate: null,
  overrideTarget: null,
  boxMode: 'games',
  boxGameFilter: '',
  hintGameFilter: '',
  hintSearch: '',
  popularityLevelGameFilter: '',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '–';
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatPercent(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value} %` : '–';
}

function formatUptime(seconds) {
  if (typeof seconds !== 'number') return '–';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${seconds % 60}s`;
}

function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return 'In-Memory';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function apiFetch(url, options = {}) {
  const headers = {
    'X-Requested-With': 'fetch',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers ?? {}),
  };
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (response.status === 401 && state.authenticated) {
    state.authenticated = false;
    showLogin({ configured: true, totpRequired: false });
  }
  return { ok: response.ok, status: response.status, data };
}

function showGlobalStatus(message) {
  const el = $('#globalStatus');
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = message;
  el.hidden = false;
}

function showLogin({ configured, totpRequired }) {
  $('#loginView').hidden = false;
  $('#adminApp').hidden = true;
  $('#logoutBtn').hidden = true;
  $('#unconfiguredNotice').hidden = configured;
  $('#loginSubmit').disabled = !configured;
  $('#totpField').hidden = !totpRequired;
  $('#loginError').hidden = true;
}

function showApp() {
  $('#loginView').hidden = true;
  $('#adminApp').hidden = false;
  $('#logoutBtn').hidden = false;
}

async function checkSession() {
  const { ok, data } = await apiFetch('/api/admin/session');
  if (!ok || !data) {
    showLogin({ configured: false, totpRequired: false });
    return;
  }
  if (data.authenticated) {
    state.authenticated = true;
    showApp();
    await loadTab(state.activeTab);
  } else {
    state.authenticated = false;
    showLogin({ configured: Boolean(data.configured), totpRequired: Boolean(data.totpRequired) });
  }
}

function populateGameFilterSelects(perGame) {
  const options = ['<option value="">Alle Spiele</option>']
    .concat(perGame.map((g) => `<option value="${escapeHtml(g.gameId)}">${escapeHtml(g.title)}</option>`))
    .join('');

  const boxSel = $('#boxGameFilter');
  if (boxSel) {
    boxSel.innerHTML = options;
    boxSel.value = state.boxGameFilter;
  }
  const hintSel = $('#hintGameFilter');
  if (hintSel) {
    hintSel.innerHTML = options;
    hintSel.value = state.hintGameFilter;
  }
  const popLevelSel = $('#popularityLevelGameFilter');
  if (popLevelSel) {
    popLevelSel.innerHTML = options;
    popLevelSel.value = state.popularityLevelGameFilter;
  }
}

function renderDashboard(data) {
  state.dashboard = data;
  const {
    today,
    periodTotals,
    visitors,
    dailySeries,
    perGame,
    lowestSolveRatePuzzles,
    dropoffAnalysis,
  } = data;

  populateGameFilterSelects(perGame);

  const vToday = visitors?.today ?? { uniqueVisitors: 0, startedAtLeastOne: 0, activationRate: null };
  const vPeriod = visitors?.period ?? { uniqueVisitors: 0, startedAtLeastOne: 0, activationRate: null };
  const dropoff = dropoffAnalysis ?? { totalAbandoned: 0, totalStartedAttempts: 0, totalResets: 0 };

  const kpis = [
    {
      label: 'Unique User heute',
      value: vToday.uniqueVisitors,
      sub: `Zeitraum (${data.days}T): ${vPeriod.uniqueVisitors} Unique User`,
    },
    {
      label: 'Mind. 1 Rätsel gestartet',
      value: `${vPeriod.startedAtLeastOne} (${formatPercent(vPeriod.activationRate)})`,
      sub: `Heute: ${vToday.startedAtLeastOne} (${formatPercent(vToday.activationRate)})`,
    },
    { label: 'Starts heute', value: today.starts, sub: `Zeitraum (${data.days}T): ${periodTotals.starts}` },
    { label: 'Gelöst heute', value: today.solves, sub: `Zeitraum (${data.days}T): ${periodTotals.solves}` },
    { label: 'Lösungsquote heute', value: formatPercent(today.solveRate), sub: `Stand: ${today.date}` },
    { label: 'Tipps heute', value: today.hints, sub: `Zeitraum (${data.days}T): ${periodTotals.hints}` },
    {
      label: 'Unbeendet / abgebrochen',
      value: dropoff.totalAbandoned,
      sub: `${dropoff.totalResets} Resets im Zeitraum`,
    },
    { label: 'Archiv-Lösungen heute', value: today.archiveSolves, sub: `Zeitraum (${data.days}T): ${periodTotals.archiveSolves}` },
  ];

  $('#todayKpis').innerHTML = kpis.map((k) => `
    <div class="kpi-card">
      <span class="kpi-label">${escapeHtml(k.label)}</span>
      <strong class="kpi-value">${escapeHtml(k.value)}</strong>
      <span class="kpi-sub">${escapeHtml(k.sub)}</span>
    </div>
  `).join('');

  const maxVal = Math.max(1, ...dailySeries.flatMap((d) => [d.starts, d.solves]));
  $('#dailyChart').innerHTML = dailySeries.map((day) => {
    const startH = Math.round((day.starts / maxVal) * 108);
    const solveH = Math.round((day.solves / maxVal) * 108);
    const label = day.date.slice(5);
    const visitorNote = typeof day.uniqueVisitors === 'number'
      ? `, ${day.uniqueVisitors} Unique User (${day.activeStarters ?? 0} aktiv)`
      : '';
    return `
      <div class="bar-col" title="${escapeHtml(day.date)}: ${day.starts} Starts, ${day.solves} gelöst, ${day.hints} Tipps${escapeHtml(visitorNote)}">
        <div class="bar-pair">
          <div class="bar starts" style="height:${startH}px"></div>
          <div class="bar solves" style="height:${solveH}px"></div>
        </div>
        <span class="bar-label">${escapeHtml(label)}</span>
      </div>
    `;
  }).join('');

  renderPopularityCharts();
  renderBoxPlots();
  renderGamesTable();
  renderHintRules();
  renderDropoffAnalysis();

  $('#hardPuzzlesList').innerHTML = lowestSolveRatePuzzles.length
    ? lowestSolveRatePuzzles.map((item) => `
      <div class="compact-item">
        <div>
          <strong>${escapeHtml(item.title)} · ${escapeHtml(item.levelName)}</strong>
          <div class="muted">${escapeHtml(item.puzzleDate)} · ${item.solves}/${item.starts} gelöst · Median ${formatDuration(item.medianSeconds)}</div>
        </div>
        <span class="badge-soft ${item.solveRate < 40 ? 'danger' : 'warn'}">${item.solveRate} %</span>
      </div>
    `).join('')
    : '<p class="muted">Keine auffälligen Rätsel (mind. 3 Starts erforderlich).</p>';
}

function renderGroupedBarChart(host, items, emptyMessage) {
  if (!host) return;
  if (!items.length) {
    host.innerHTML = `<p class="muted">${escapeHtml(emptyMessage)}</p>`;
    return;
  }
  const maxVal = Math.max(1, ...items.flatMap((item) => [item.starts, item.solves]));
  host.innerHTML = items.map((item) => {
    const startH = item.starts > 0 ? Math.max(3, Math.round((item.starts / maxVal) * 98)) : 2;
    const solveH = item.solves > 0 ? Math.max(3, Math.round((item.solves / maxVal) * 98)) : 2;
    const rateText = item.starts > 0
      ? `${Math.min(100, Math.round((item.solves / item.starts) * 100))} %`
      : '–';
    const tooltip = `${item.label}: ${item.starts} Starts, ${item.solves} Abschlüsse (${rateText})`;
    return `
      <div class="bar-col" title="${escapeHtml(tooltip)}">
        <div class="bar-values">
          <span class="bar-val-starts">${item.starts}</span>
          <span class="bar-val-solves">${item.solves}</span>
        </div>
        <div class="bar-pair">
          <div class="bar starts" style="height:${startH}px"></div>
          <div class="bar solves" style="height:${solveH}px"></div>
        </div>
        <span class="bar-label">${escapeHtml(item.label)}</span>
        <span class="bar-sub">${escapeHtml(rateText)}</span>
      </div>
    `;
  }).join('');
}

function renderPopularGamesChart() {
  const host = $('#popularGamesChart');
  if (!host || !state.dashboard) return;
  const items = (state.dashboard.perGame ?? [])
    .filter((g) => g.starts > 0 || g.solves > 0)
    .sort((a, b) => b.starts - a.starts || b.solves - a.solves || a.title.localeCompare(b.title))
    .map((g) => ({
      label: g.title,
      starts: g.starts,
      solves: g.solves,
    }));
  renderGroupedBarChart(host, items, 'Noch keine Spiel-Starts oder Abschlüsse im gewählten Zeitraum.');
}

function renderPopularLevelsChart() {
  const host = $('#popularLevelsChart');
  if (!host || !state.dashboard) return;
  const gameFilter = state.popularityLevelGameFilter;
  const totals = new Map([
    [0, { label: 'Leicht', starts: 0, solves: 0 }],
    [1, { label: 'Mittel', starts: 0, solves: 0 }],
    [2, { label: 'Knifflig', starts: 0, solves: 0 }],
  ]);

  for (const game of state.dashboard.perGame ?? []) {
    if (gameFilter && game.gameId !== gameFilter) continue;
    for (const lvl of game.levels ?? []) {
      const entry = totals.get(lvl.level);
      if (!entry) continue;
      entry.label = lvl.name || entry.label;
      entry.starts += lvl.starts ?? 0;
      entry.solves += lvl.solves ?? 0;
    }
  }

  const items = [...totals.values()];
  const hasAny = items.some((i) => i.starts > 0 || i.solves > 0);
  renderGroupedBarChart(
    host,
    hasAny ? items : [],
    'Noch keine Stufen-Daten für diese Auswahl im gewählten Zeitraum.',
  );
}

function renderPopularityCharts() {
  renderPopularGamesChart();
  renderPopularLevelsChart();
}

function renderBoxPlots() {
  const host = $('#durationBoxplot');
  if (!host || !state.dashboard) return;

  const { perGame = [], puzzleDurations = [] } = state.dashboard;
  const gameFilter = state.boxGameFilter;
  const mode = state.boxMode;

  let items = [];
  if (mode === 'games') {
    items = perGame
      .filter((g) => (!gameFilter || g.gameId === gameFilter) && g.durationStats)
      .map((g) => ({
        title: g.title,
        subtitle: `n = ${g.durationStats.count}`,
        stats: g.durationStats,
      }));
  } else if (mode === 'levels') {
    for (const g of perGame) {
      if (gameFilter && g.gameId !== gameFilter) continue;
      for (const lvl of g.levels ?? []) {
        if (!lvl.durationStats) continue;
        items.push({
          title: `${g.title} · ${lvl.name}`,
          subtitle: `n = ${lvl.durationStats.count}`,
          stats: lvl.durationStats,
        });
      }
    }
  } else {
    items = puzzleDurations
      .filter((p) => (!gameFilter || p.gameId === gameFilter) && p.durationStats)
      .map((p) => ({
        title: `${p.title} · ${p.levelName}`,
        subtitle: `${p.puzzleDate} · n = ${p.durationStats.count}`,
        stats: p.durationStats,
      }));
  }

  if (!items.length) {
    host.innerHTML = '<p class="muted">Noch keine gelösten Rätsel mit Zeitdaten für diese Auswahl vorhanden.</p>';
    return;
  }

  const maxSec = Math.max(60, ...items.map((item) => item.stats.max));
  const axisMax = Math.ceil(maxSec / 30) * 30;
  const viewW = 360;
  const padX = 8;
  const scaleX = (sec) => padX + ((Math.max(0, Math.min(axisMax, sec)) / axisMax) * (viewW - padX * 2));

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => formatDuration(Math.round(axisMax * f)));

  const rowsHtml = items.map(({ title, subtitle, stats }) => {
    const xMin = scaleX(stats.min);
    const xQ1 = scaleX(stats.q1);
    const xMed = scaleX(stats.median);
    const xMean = scaleX(stats.mean);
    const xQ3 = scaleX(stats.q3);
    const xP95 = scaleX(stats.p95);
    const xMax = scaleX(stats.max);
    const boxW = Math.max(2, xQ3 - xQ1);
    const tooltip = `${title} (${subtitle})\nMin: ${formatDuration(stats.min)}\nQ1: ${formatDuration(stats.q1)}\nMedian: ${formatDuration(stats.median)}\nØ: ${formatDuration(stats.mean)}\nQ3: ${formatDuration(stats.q3)}\nP95: ${formatDuration(stats.p95)}\nMax: ${formatDuration(stats.max)}`;

    return `
      <div class="boxplot-row" title="${escapeHtml(tooltip)}">
        <div class="boxplot-label">
          <strong>${escapeHtml(title)}</strong>
          <small>${escapeHtml(subtitle)}</small>
        </div>
        <svg class="boxplot-svg" viewBox="0 0 ${viewW} 28" role="img" aria-label="${escapeHtml(tooltip)}">
          <line x1="${padX}" y1="14" x2="${viewW - padX}" y2="14" stroke="#e4ebe8" stroke-width="1"/>
          <line x1="${xMin}" y1="14" x2="${xMax}" y2="14" stroke="#4b6577" stroke-width="2" stroke-linecap="round"/>
          <line x1="${xMin}" y1="8" x2="${xMin}" y2="20" stroke="#4b6577" stroke-width="2" stroke-linecap="round"/>
          <line x1="${xMax}" y1="8" x2="${xMax}" y2="20" stroke="#4b6577" stroke-width="2" stroke-linecap="round"/>
          <rect x="${xQ1}" y="6" width="${boxW}" height="16" rx="3" fill="#e6f6f4" stroke="#00776d" stroke-width="1.8"/>
          <line x1="${xMed}" y1="5" x2="${xMed}" y2="23" stroke="#123450" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="${xP95}" y1="3" x2="${xP95}" y2="25" stroke="#b42318" stroke-width="1.8" stroke-dasharray="3 2"/>
          <polygon points="${xMean},8 ${xMean + 5},14 ${xMean},20 ${xMean - 5},14" fill="#f59824" stroke="#ffffff" stroke-width="1"/>
        </svg>
        <div class="boxplot-stats">
          <span>Min <b>${formatDuration(stats.min)}</b></span>
          <span>Med <b>${formatDuration(stats.median)}</b></span>
          <span>Ø <b>${formatDuration(stats.mean)}</b></span>
          <span>P95 <b>${formatDuration(stats.p95)}</b></span>
          <span>Max <b>${formatDuration(stats.max)}</b></span>
        </div>
      </div>
    `;
  }).join('');

  host.innerHTML = `
    <div class="boxplot-axis">
      <span></span>
      <div class="boxplot-axis-ticks">${ticks.map((t) => `<span>${t}</span>`).join('')}</div>
      <span></span>
    </div>
    ${rowsHtml}
  `;
}

function renderHintRules() {
  const host = $('#hintRulesList');
  if (!host || !state.dashboard) return;
  const source = state.dashboard.allHintRules ?? state.dashboard.topHintRules ?? [];
  const gameFilter = state.hintGameFilter;
  const query = state.hintSearch.trim().toLowerCase();

  const filtered = source.filter((item) => {
    if (gameFilter && item.gameId !== gameFilter) return false;
    if (query) {
      const hay = `${item.rule} ${item.title}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    host.innerHTML = '<p class="muted">Keine Tipp-Regeln für diese Auswahl im gewählten Zeitraum erfasst.</p>';
    return;
  }

  const maxCount = Math.max(1, ...filtered.map((item) => item.count));
  host.innerHTML = filtered.map((item) => {
    const barPct = Math.max(4, Math.round((item.count / maxCount) * 100));
    const levelNote = Array.isArray(item.byLevel)
      ? `<span>L: ${item.byLevel[0]} · M: ${item.byLevel[1]} · K: ${item.byLevel[2]}</span>`
      : '';
    const shareText = typeof item.sharePct === 'number' ? `${item.sharePct} %` : '';
    return `
      <div class="hint-item">
        <div>
          <strong>${escapeHtml(item.rule)}</strong>
          <div class="hint-meta">
            <span>${escapeHtml(item.title)}</span>
            ${levelNote}
          </div>
          <div class="hint-bar-track"><div class="hint-bar-fill" style="width:${barPct}%"></div></div>
        </div>
        <div class="hint-count-col">
          <span class="badge-soft">${item.count}×</span>
          ${shareText ? `<span class="hint-share">${escapeHtml(shareText)}</span>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function renderDropoffAnalysis() {
  const dropoff = state.dashboard?.dropoffAnalysis;
  const summaryBadge = $('#dropoffSummaryBadge');
  const patternsHost = $('#dropoffPatterns');
  const bucketsHost = $('#moveBucketsChart');
  const gamesBody = $('#dropoffGamesBody');
  const recentBody = $('#recentAbandonedBody');

  if (!dropoff) {
    if (summaryBadge) summaryBadge.textContent = '0 offen';
    if (patternsHost) patternsHost.innerHTML = '<p class="muted">Noch keine Abbruch-Daten vorhanden.</p>';
    if (bucketsHost) bucketsHost.innerHTML = '<p class="muted">Noch keine Daten.</p>';
    if (gamesBody) gamesBody.innerHTML = '<tr><td colspan="6" class="muted">Keine offenen Versuche erfasst.</td></tr>';
    if (recentBody) recentBody.innerHTML = '<tr><td colspan="7" class="muted">Keine offenen Versuche erfasst.</td></tr>';
    return;
  }

  if (summaryBadge) {
    summaryBadge.textContent = `${dropoff.totalAbandoned} offen · ${dropoff.totalResets} Resets`;
  }

  if (patternsHost) {
    const patterns = dropoff.commonPatterns ?? [];
    patternsHost.innerHTML = patterns.length
      ? patterns.map((p) => `
        <div class="pattern-item is-${escapeHtml(p.severity || 'info')}">
          <div>
            <strong>${escapeHtml(p.title)}</strong>
            <div class="muted">${escapeHtml(p.text)}</div>
          </div>
        </div>
      `).join('')
      : '<p class="muted">Noch keine auffälligen Abbruch-Muster erkannt.</p>';
  }

  if (bucketsHost) {
    const buckets = dropoff.moveBuckets ?? [];
    const maxBucket = Math.max(1, ...buckets.map((b) => b.count));
    bucketsHost.innerHTML = buckets.map((b) => {
      const pct = b.count > 0 ? Math.max(4, Math.round((b.count / maxBucket) * 100)) : 0;
      return `
        <div class="bucket-row">
          <span class="bucket-label">${escapeHtml(b.label)}</span>
          <div class="bucket-track"><div class="bucket-fill" style="width:${pct}%"></div></div>
          <span class="bucket-count">${b.count}</span>
        </div>
      `;
    }).join('');
  }

  if (gamesBody) {
    const perGame = dropoff.perGame ?? [];
    gamesBody.innerHTML = perGame.length
      ? perGame.map((g) => `
        <tr>
          <td><strong>${escapeHtml(g.title)}</strong></td>
          <td class="num">${g.abandonedCount}</td>
          <td class="num">${g.resetCount}</td>
          <td class="num">${formatPercent(g.zeroMoveRate)}</td>
          <td class="num">${g.avgMoves}</td>
          <td>${g.topLastHintRule ? `${escapeHtml(g.topLastHintRule.rule)} (${g.topLastHintRule.count}×)` : '–'}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="6" class="muted">Keine offenen oder abgebrochenen Versuche im Zeitraum.</td></tr>';
  }

  if (recentBody) {
    const recent = dropoff.recentAbandoned ?? [];
    recentBody.innerHTML = recent.length
      ? recent.map((r) => {
        const badgeCls = r.status === 'zurückgesetzt' ? 'danger' : (r.status === 'in Bearbeitung' ? 'warn' : '');
        return `
          <tr>
            <td><span class="badge-soft ${badgeCls}">${escapeHtml(r.status)}</span></td>
            <td><strong>${escapeHtml(r.title)}</strong> · ${escapeHtml(r.levelName)} <span class="muted">(${escapeHtml(r.puzzleDate)})</span></td>
            <td class="num">${r.movesCount}</td>
            <td class="num">${r.filledCount}</td>
            <td class="num">${formatDuration(r.durationSec)}</td>
            <td class="num">${r.hintsUsed}</td>
            <td>${r.lastHintRule ? escapeHtml(r.lastHintRule) : '–'}</td>
          </tr>
        `;
      }).join('')
      : '<tr><td colspan="7" class="muted">Keine offenen Versuche erfasst.</td></tr>';
  }
}

function renderGamesTable() {
  if (!state.dashboard) return;
  const showLevels = $('#showLevelsToggle').checked;
  const rows = [];
  for (const game of state.dashboard.perGame) {
    const ds = game.durationStats;
    rows.push(`
      <tr>
        <td><strong>${escapeHtml(game.title)}</strong></td>
        <td class="num">${game.starts}</td>
        <td class="num">${game.solves}</td>
        <td class="num">${formatPercent(game.solveRate)}</td>
        <td class="num">${formatDuration(ds?.min)}</td>
        <td class="num">${formatDuration(game.medianSeconds)}</td>
        <td class="num">${formatDuration(ds?.mean)}</td>
        <td class="num">${formatDuration(ds?.p95)}</td>
        <td class="num">${formatDuration(ds?.max)}</td>
        <td class="num">${formatPercent(game.noHintRate)}</td>
        <td class="num">${game.hints}</td>
        <td class="num">${game.archiveSolves}</td>
      </tr>
    `);
    if (showLevels) {
      for (const lvl of game.levels) {
        const lds = lvl.durationStats;
        rows.push(`
          <tr class="level-row">
            <td>↳ ${escapeHtml(lvl.name)}</td>
            <td class="num">${lvl.starts}</td>
            <td class="num">${lvl.solves}</td>
            <td class="num">${formatPercent(lvl.solveRate)}</td>
            <td class="num">${formatDuration(lds?.min)}</td>
            <td class="num">${formatDuration(lvl.medianSeconds)}</td>
            <td class="num">${formatDuration(lds?.mean)}</td>
            <td class="num">${formatDuration(lds?.p95)}</td>
            <td class="num">${formatDuration(lds?.max)}</td>
            <td class="num">${formatPercent(lvl.noHintRate)}</td>
            <td class="num">${lvl.hints}</td>
            <td class="num">–</td>
          </tr>
        `);
      }
    }
  }
  $('#gamesTableBody').innerHTML = rows.join('');
}

async function loadDashboard() {
  const { ok, data } = await apiFetch(`/api/admin/dashboard?days=${state.days}`);
  if (ok && data) renderDashboard(data);
}

function renderPuzzles(data) {
  state.puzzles = data;
  state.selectedDate = data.selectedDate;

  const select = $('#puzzleDateSelect');
  select.innerHTML = data.dates.map((d) => `
    <option value="${escapeHtml(d.date)}" ${d.date === data.selectedDate ? 'selected' : ''}>
      ${escapeHtml(d.date)} (${d.solves} gelöst${d.overridesCount ? ` · ${d.overridesCount} Override` : ''})
    </option>
  `).join('');

  $('#puzzleDateStrip').innerHTML = data.dates.slice(0, 14).map((d) => `
    <button type="button" class="date-chip ${d.date === data.selectedDate ? 'is-selected' : ''}" data-pick-date="${escapeHtml(d.date)}">
      <strong>${escapeHtml(d.date)}</strong>
      <small>${d.solves} gelöst · ${d.gamesCount} Spiele${d.overridesCount ? ` · ${d.overridesCount} aktiv` : ''}</small>
    </button>
  `).join('');

  $('#puzzleCalendarGrid').innerHTML = data.games.map((game) => `
    <article class="puzzle-card">
      <div class="puzzle-card-head">
        <h3>${escapeHtml(game.title)}</h3>
        <span class="muted">${escapeHtml(game.gameId)}</span>
      </div>
      <div class="level-list">
        ${game.levels.map((lvl) => {
          const ov = lvl.override;
          const statusClass = ov ? (ov.status === 'disabled' ? 'is-disabled' : 'is-notice') : '';
          const badge = ov
            ? `<span class="badge-soft ${ov.status === 'disabled' ? 'danger' : 'warn'}">${ov.status === 'disabled' ? 'Gesperrt' : 'Hinweis'}</span>`
            : (lvl.available ? '' : '<span class="badge-soft warn">Fehlt</span>');
          const dims = lvl.summary?.dimensions ? `${lvl.summary.dimensions}` : '–';
          const statsLine = `${lvl.stats.starts} Starts · ${lvl.stats.solves} gelöst · Median ${formatDuration(lvl.stats.medianSeconds)}`;
          return `
            <div class="level-item ${statusClass}">
              <div class="level-meta">
                <div><strong>${escapeHtml(lvl.name)}</strong> ${badge}</div>
                <small>Raster: ${escapeHtml(dims)} · ${escapeHtml(statsLine)}</small>
                ${ov?.reason ? `<small><em>„${escapeHtml(ov.reason)}“</em></small>` : ''}
              </div>
              <button type="button" class="mini-btn"
                data-override-game="${escapeHtml(game.gameId)}"
                data-override-title="${escapeHtml(game.title)}"
                data-override-level="${lvl.level}"
                data-override-level-name="${escapeHtml(lvl.name)}">
                ${ov ? 'Bearbeiten' : 'Steuern'}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    </article>
  `).join('');
}

async function loadPuzzles(date = state.selectedDate) {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  const { ok, data } = await apiFetch(`/api/admin/puzzles${query}`);
  if (ok && data) renderPuzzles(data);
}

function updateBannerPreview() {
  const enabled = $('#bannerEnabled').checked;
  const text = $('#bannerText').value.trim();
  const tone = $('#bannerTone').value;
  const wrap = $('#bannerPreviewWrap');
  const preview = $('#bannerPreview');
  if (!enabled || !text) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  preview.className = `site-banner tone-${tone}`;
  preview.textContent = text;
}

async function loadSettings() {
  const { ok, data } = await apiFetch('/api/admin/settings');
  if (!ok || !data) return;
  $('#bannerEnabled').checked = Boolean(data.announcement?.enabled);
  $('#bannerTone').value = data.announcement?.tone ?? 'info';
  $('#bannerText').value = data.announcement?.text ?? '';
  $('#bannerLink').value = data.announcement?.link ?? '';
  $('#flagTelemetry').checked = Boolean(data.featureFlags?.telemetryEnabled ?? true);
  updateBannerPreview();
}

async function loadSystem() {
  const [sysRes, auditRes] = await Promise.all([
    apiFetch('/api/admin/system'),
    apiFetch('/api/admin/audit?limit=50'),
  ]);

  if (sysRes.ok && sysRes.data) {
    const s = sysRes.data;
    const cards = [
      { label: 'App-Version', value: `v${s.version}`, sub: `${s.nodeVersion} · ${s.environment}` },
      { label: 'Uptime', value: formatUptime(s.uptimeSeconds), sub: `RAM: ${s.memory.rssMb} MB (Heap ${s.memory.heapUsedMb} MB)` },
      { label: 'Datenbank', value: formatBytes(s.database.fileSizeBytes), sub: `${s.database.telemetryEvents} Events · ${s.database.puzzleOverrides} Overrides` },
      { label: 'Rätsel-Abdeckung', value: `${s.puzzles.totalDays} Tage`, sub: s.puzzles.firstDate ? `${s.puzzles.firstDate} bis ${s.puzzles.lastDate}` : 'Keine Daten' },
      { label: 'Sicherheit', value: s.auth.totpRequired ? '2FA aktiv' : 'Nur Passwort', sub: `${s.database.activeSessions} aktive Sitzung(en)` },
    ];
    $('#systemCards').innerHTML = cards.map((c) => `
      <div class="kpi-card">
        <span class="kpi-label">${escapeHtml(c.label)}</span>
        <strong class="kpi-value">${escapeHtml(c.value)}</strong>
        <span class="kpi-sub">${escapeHtml(c.sub)}</span>
      </div>
    `).join('');
  }

  if (auditRes.ok && auditRes.data) {
    const entries = auditRes.data.entries ?? [];
    $('#auditTableBody').innerHTML = entries.length
      ? entries.map((e) => `
        <tr>
          <td>${escapeHtml(e.createdAt.replace('T', ' ').slice(0, 19))}</td>
          <td><code>${escapeHtml(e.action)}</code></td>
          <td>${escapeHtml(e.actor)}</td>
          <td>${escapeHtml(e.target || '–')}</td>
          <td>${escapeHtml(JSON.stringify(e.details))}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="5" class="muted">Keine Einträge vorhanden.</td></tr>';
  }
}

async function loadTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.hidden = panel.id !== `tab-${tab}`;
  });
  showGlobalStatus('');

  if (tab === 'dashboard') await loadDashboard();
  else if (tab === 'puzzles') await loadPuzzles();
  else if (tab === 'settings') await loadSettings();
  else if (tab === 'system') await loadSystem();
}

$('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const errorEl = $('#loginError');
  errorEl.hidden = true;
  const password = $('#adminPassword').value;
  const totpCode = $('#adminTotp').value.trim();

  const { ok, data } = await apiFetch('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password, totpCode }),
  });

  if (!ok) {
    errorEl.textContent = data?.error ?? 'Anmeldung fehlgeschlagen.';
    errorEl.hidden = false;
    return;
  }

  $('#adminPassword').value = '';
  $('#adminTotp').value = '';
  state.authenticated = true;
  showApp();
  await loadTab('dashboard');
});

$('#logoutBtn').addEventListener('click', async () => {
  await apiFetch('/api/admin/logout', { method: 'POST' });
  state.authenticated = false;
  await checkSession();
});

document.querySelector('.tab-bar').addEventListener('click', (event) => {
  const btn = event.target.closest('.tab-btn');
  if (!btn) return;
  loadTab(btn.dataset.tab);
});

$('#daysSelect').addEventListener('change', (event) => {
  state.days = Number(event.target.value) || 14;
  loadDashboard();
});

$('#refreshDashboard').addEventListener('click', loadDashboard);
$('#showLevelsToggle').addEventListener('change', renderGamesTable);
$('#boxModeSelect').addEventListener('change', (event) => {
  state.boxMode = event.target.value || 'games';
  renderBoxPlots();
});
$('#boxGameFilter').addEventListener('change', (event) => {
  state.boxGameFilter = event.target.value || '';
  renderBoxPlots();
});
$('#hintGameFilter').addEventListener('change', (event) => {
  state.hintGameFilter = event.target.value || '';
  renderHintRules();
});
$('#hintSearchInput').addEventListener('input', (event) => {
  state.hintSearch = event.target.value || '';
  renderHintRules();
});
$('#popularityLevelGameFilter').addEventListener('change', (event) => {
  state.popularityLevelGameFilter = event.target.value || '';
  renderPopularLevelsChart();
});
$('#refreshSystem').addEventListener('click', loadSystem);

$('#puzzleDateSelect').addEventListener('change', (event) => {
  loadPuzzles(event.target.value);
});

$('#puzzleDateStrip').addEventListener('click', (event) => {
  const chip = event.target.closest('[data-pick-date]');
  if (!chip) return;
  loadPuzzles(chip.dataset.pickDate);
});

const overrideDialog = $('#overrideDialog');

$('#puzzleCalendarGrid').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-override-game]');
  if (!btn || !state.puzzles) return;
  const gameId = btn.dataset.overrideGame;
  const level = Number(btn.dataset.overrideLevel);
  const game = state.puzzles.games.find((g) => g.gameId === gameId);
  const lvl = game?.levels[level];
  const existing = lvl?.override ?? null;

  state.overrideTarget = {
    puzzleDate: state.selectedDate,
    gameId,
    level,
  };

  $('#overrideTitle').textContent = `${btn.dataset.overrideTitle} · ${btn.dataset.overrideLevelName}`;
  $('#overrideSubtitle').textContent = `Datum: ${state.selectedDate}`;
  $('#overrideStatus').value = existing?.status ?? 'notice';
  $('#overrideReason').value = existing?.reason ?? '';
  $('#overrideDeleteBtn').hidden = !existing;
  overrideDialog.showModal();
});

$('#overrideCancelBtn').addEventListener('click', () => overrideDialog.close());

$('#overrideForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.overrideTarget) return;
  const payload = {
    ...state.overrideTarget,
    status: $('#overrideStatus').value,
    reason: $('#overrideReason').value.trim(),
  };
  const { ok, data } = await apiFetch('/api/admin/puzzles/override', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (ok) {
    overrideDialog.close();
    showGlobalStatus('Rätsel-Steuerung gespeichert.');
    await loadPuzzles(state.selectedDate);
  } else {
    showGlobalStatus(data?.error ?? 'Speichern fehlgeschlagen.');
  }
});

$('#overrideDeleteBtn').addEventListener('click', async () => {
  if (!state.overrideTarget) return;
  const { ok } = await apiFetch('/api/admin/puzzles/override', {
    method: 'DELETE',
    body: JSON.stringify(state.overrideTarget),
  });
  if (ok) {
    overrideDialog.close();
    showGlobalStatus('Sperre/Hinweis entfernt.');
    await loadPuzzles(state.selectedDate);
  }
});

$('#bannerEnabled').addEventListener('change', updateBannerPreview);
$('#bannerTone').addEventListener('change', updateBannerPreview);
$('#bannerText').addEventListener('input', updateBannerPreview);

$('#settingsForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const feedback = $('#settingsFeedback');
  feedback.textContent = 'Speichere …';
  const payload = {
    announcement: {
      enabled: $('#bannerEnabled').checked,
      tone: $('#bannerTone').value,
      text: $('#bannerText').value.trim(),
      link: $('#bannerLink').value.trim(),
    },
    featureFlags: {
      telemetryEnabled: $('#flagTelemetry').checked,
    },
  };
  const { ok, data } = await apiFetch('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  feedback.textContent = ok
    ? 'Gespeichert.'
    : (data?.error ?? 'Speichern fehlgeschlagen.');
});

checkSession();
