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

const TAB_IDS = new Set(['dashboard', 'games', 'difficulty', 'users', 'puzzles', 'settings', 'system']);

function getTabFromHash() {
  const hash = window.location.hash.replace(/^#/, '').trim();
  return TAB_IDS.has(hash) ? hash : null;
}

function syncHashFromTab(tab) {
  const target = tab && tab !== 'dashboard' ? `#${tab}` : '';
  if (window.location.hash === target) return;
  const nextUrl = `${window.location.pathname}${window.location.search}${target}`;
  window.history.replaceState(null, '', nextUrl);
}

function syncFilterStateFromDom() {
  const hashTab = getTabFromHash();
  if (hashTab) state.activeTab = hashTab;
  const daysEl = $('#daysSelect');
  if (daysEl) state.days = Number(daysEl.value) || 14;
  const boxModeEl = $('#boxModeSelect');
  if (boxModeEl?.value) state.boxMode = boxModeEl.value;
  const hintSearchEl = $('#hintSearchInput');
  if (hintSearchEl) state.hintSearch = hintSearchEl.value || '';
}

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

function isPasskeySupported() {
  return Boolean(window.PublicKeyCredential && navigator.credentials?.create && navigator.credentials?.get);
}

function base64urlToUint8Array(base64url) {
  const padded = String(base64url ?? '').replaceAll('-', '+').replaceAll('_', '/');
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  const binary = atob(full);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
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
    showLogin({ configured: true, totpRequired: false, passkeysAvailable: false });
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

function showLogin({ configured, totpRequired, passkeysAvailable = false }) {
  $('#loginView').hidden = false;
  $('#adminApp').hidden = true;
  $('#logoutBtn').hidden = true;
  $('#unconfiguredNotice').hidden = configured;
  $('#loginSubmit').disabled = !configured;
  $('#totpField').hidden = !totpRequired;
  const passkeyWrap = $('#passkeyLoginWrap');
  if (passkeyWrap) {
    passkeyWrap.hidden = !(configured && passkeysAvailable && isPasskeySupported());
  }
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
    showLogin({ configured: false, totpRequired: false, passkeysAvailable: false });
    return;
  }
  if (data.authenticated) {
    state.authenticated = true;
    showApp();
    await loadTab(state.activeTab);
  } else {
    state.authenticated = false;
    showLogin({
      configured: Boolean(data.configured),
      totpRequired: Boolean(data.totpRequired),
      passkeysAvailable: Boolean(data.passkeysAvailable),
    });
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
    syncAccounts,
    dailySeries,
    perGame,
    lowestSolveRatePuzzles,
    dropoffAnalysis,
  } = data;

  populateGameFilterSelects(perGame);

  const vToday = visitors?.today ?? { uniqueVisitors: 0, startedAtLeastOne: 0, activationRate: null };
  const vPeriod = visitors?.period ?? { uniqueVisitors: 0, startedAtLeastOne: 0, activationRate: null };
  const dropoff = dropoffAnalysis ?? { totalAbandoned: 0, totalStartedAttempts: 0, totalResets: 0 };
  const sync = syncAccounts ?? {
    totalProfiles: 0,
    newInPeriod: 0,
    activeInPeriod: 0,
    withPasskey: 0,
    totalPasskeys: 0,
    totalSavedStates: 0,
    activeSessions: 0,
  };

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
    {
      label: 'Sync-Profile',
      value: sync.totalProfiles,
      sub: `+${sync.newInPeriod} neu (${data.days}T) · ${sync.activeInPeriod} aktiv · ${sync.withPasskey} Passkey · ${sync.totalSavedStates} Stände`,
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
  renderHintDepth();
  renderDeviceStats();
  renderCalibration();
  renderRetention();
  renderCrossGameFlow();
  renderHeatmap();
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

function renderHintDepth() {
  const host = $('#hintDepthChart');
  if (!host || !state.dashboard) return;
  const items = state.dashboard.hintDepth ?? [];
  if (!items.length || items.every((i) => i.count === 0)) {
    host.innerHTML = '<p class="muted">Noch keine gelösten Rätsel im Zeitraum.</p>';
    return;
  }
  const maxVal = Math.max(1, ...items.map((i) => i.count));
  host.innerHTML = items.map((item) => {
    const pct = item.count > 0 ? Math.max(4, Math.round((item.count / maxVal) * 100)) : 0;
    return `
      <div class="bucket-row">
        <span class="bucket-label">${escapeHtml(item.label)}</span>
        <div class="bucket-track"><div class="bucket-fill" style="width:${pct}%"></div></div>
        <span class="bucket-count">${item.count}</span>
      </div>
    `;
  }).join('');
}

function renderDeviceStats() {
  const body = $('#deviceStatsBody');
  if (!body || !state.dashboard) return;
  const devices = state.dashboard.deviceStats ?? [];
  if (!devices.some((d) => d.uniqueVisitors > 0 || d.starts > 0)) {
    body.innerHTML = '<tr><td colspan="6" class="muted">Noch keine Gerätedaten erfasst.</td></tr>';
    return;
  }
  body.innerHTML = devices.map((d) => `
    <tr>
      <td><strong>${escapeHtml(d.label)}</strong></td>
      <td class="num">${d.uniqueVisitors}</td>
      <td class="num">${d.starts}</td>
      <td class="num">${formatPercent(d.solveRate)}</td>
      <td class="num">${formatDuration(d.medianSeconds)}</td>
      <td class="num">${d.abandoned}</td>
    </tr>
  `).join('');
}

function renderCalibration() {
  const host = $('#calibrationList');
  if (!host || !state.dashboard) return;
  const items = state.dashboard.difficultyCalibration ?? [];
  if (!items.length) {
    host.innerHTML = '<p class="muted">Noch keine Stufendaten für eine Kalibrierung vorhanden.</p>';
    return;
  }
  host.innerHTML = items.map((item) => {
    const hasInv = item.inversions?.length > 0;
    const badge = hasInv
      ? `<span class="badge-soft warn">Inversion</span>`
      : `<span class="badge-soft">OK</span>`;
    const lvlLine = item.levels.map((l) => `<span>${escapeHtml(l.name)}: <b>${formatDuration(l.medianSeconds)}</b> (${formatPercent(l.solveRate)}, Ø ${l.avgHintsPerSolve ?? '–'} Tipps)</span>`).join('');
    return `
      <div class="calib-item ${hasInv ? 'has-inversion' : ''}">
        <div class="calib-head">
          <strong>${escapeHtml(item.title)}</strong>
          ${badge}
        </div>
        <div class="calib-levels">${lvlLine}</div>
        ${hasInv ? `<div class="muted">${escapeHtml(item.inversions.join(' · '))}</div>` : ''}
      </div>
    `;
  }).join('');
}

function renderRetention() {
  const host = $('#retentionCards');
  if (!host || !state.dashboard) return;
  const r = state.dashboard.retention ?? {};
  const eng = state.dashboard.engagement ?? {};
  const cards = [
    { label: 'D1-Retention', value: formatPercent(r.d1Rate), sub: `${r.d1Returned ?? 0} / ${r.d1Eligible ?? 0}` },
    { label: 'D7-Retention', value: formatPercent(r.d7Rate), sub: `${r.d7Returned ?? 0} / ${r.d7Eligible ?? 0}` },
    { label: 'Wiederkehrer', value: r.returningVisitors ?? 0, sub: 'an >= 2 Tagen aktiv' },
    { label: 'Clean-Solve', value: formatPercent(eng.cleanSolveRate), sub: '0 Tipps & 0 Resets' },
    { label: 'Undo-Quote', value: formatPercent(eng.undoRate), sub: `${eng.totalUndos ?? 0} Undos` },
    { label: 'Hilfe / Lexikon', value: eng.helpOpens?.total ?? 0, sub: `${eng.helpOpens?.rules ?? 0} Regeln · ${eng.helpOpens?.card ?? 0} Karte` },
    { label: 'Teilen-Klicks', value: eng.totalShares ?? 0, sub: 'spoilerfrei kopiert' },
    { label: 'Chunk-Recovery', value: eng.chunkRecoveries ?? 0, sub: 'Auto-Reloads' },
  ];
  host.innerHTML = cards.map((c) => `
    <div class="mini-kpi">
      <span class="mini-kpi-label">${escapeHtml(c.label)}</span>
      <strong class="mini-kpi-value">${escapeHtml(c.value)}</strong>
      <span class="mini-kpi-sub">${escapeHtml(c.sub)}</span>
    </div>
  `).join('');
}

function renderCrossGameFlow() {
  const avgEl = $('#sessionAvgLine');
  const host = $('#crossGameList');
  if (!host || !state.dashboard) return;
  const flow = state.dashboard.crossGameFlow ?? {};
  if (avgEl) {
    avgEl.textContent = flow.sessionsCount > 0
      ? `Ø ${flow.avgPuzzlesPerSession ?? '–'} Spiele pro Besucher-Tag (${flow.sessionsCount} Sitzungen)`
      : 'Noch keine Mehrfach-Sitzungen erfasst.';
  }
  const transitions = flow.transitions ?? [];
  host.innerHTML = transitions.length
    ? transitions.map((t) => `
      <div class="compact-item">
        <span><strong>${escapeHtml(t.fromTitle)}</strong> → <strong>${escapeHtml(t.toTitle)}</strong></span>
        <span class="badge-soft">${t.count}×</span>
      </div>
    `).join('')
    : '<p class="muted">Noch keine Spielwechsel erfasst.</p>';
}

function renderHeatmap() {
  const host = $('#activityHeatmap');
  if (!host || !state.dashboard) return;
  const hm = state.dashboard.heatmap;
  if (!hm || !hm.matrix?.length) {
    host.innerHTML = '<p class="muted">Noch keine Aktivitätsdaten.</p>';
    return;
  }
  const max = Math.max(1, hm.max || 0);
  const hourHeaders = Array.from({ length: 24 }, (_, h) => `<th>${String(h).padStart(2, '0')}</th>`).join('');
  const rows = hm.matrix.map((row, dayIdx) => {
    const dayLabel = hm.labels?.[dayIdx] ?? String(dayIdx);
    const cells = row.map((val, h) => {
      const ratio = hm.max > 0 ? val / max : 0;
      const cls = val === 0 ? '' : ratio <= 0.25 ? 'l1' : ratio <= 0.5 ? 'l2' : ratio <= 0.75 ? 'l3' : 'l4';
      return `<td class="hm-cell ${cls}" title="${escapeHtml(dayLabel)} ${String(h).padStart(2, '0')}:00 UTC · ${val} Ereignisse"></td>`;
    }).join('');
    return `<tr><th class="hm-day">${escapeHtml(dayLabel)}</th>${cells}</tr>`;
  }).join('');
  host.innerHTML = `<table class="heatmap-table"><thead><tr><th class="hm-day"></th>${hourHeaders}</tr></thead><tbody>${rows}</tbody></table>`;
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

  const { perGame = [], perLevel = [], puzzleDurations = [] } = state.dashboard;
  const gameFilter = state.boxGameFilter;
  const boxModeEl = $('#boxModeSelect');
  if (boxModeEl?.value) state.boxMode = boxModeEl.value;
  const mode = state.boxMode;

  const gameFilterEl = $('#boxGameFilter');
  if (gameFilterEl) {
    gameFilterEl.hidden = mode === 'difficulty';
  }

  let items = [];
  if (mode === 'games') {
    items = perGame
      .filter((g) => (!gameFilter || g.gameId === gameFilter) && g.durationStats)
      .map((g) => ({
        title: g.title,
        subtitle: `n = ${g.durationStats.count}`,
        stats: g.durationStats,
      }));
  } else if (mode === 'difficulty') {
    items = perLevel
      .filter((lvl) => lvl.durationStats)
      .map((lvl) => ({
        title: lvl.name,
        subtitle: `n = ${lvl.durationStats.count} · alle Spiele`,
        stats: lvl.durationStats,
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
  const viewW = 600;
  const viewH = 32;
  const padX = 12;
  const midY = 16;
  const scaleX = (sec) => padX + ((Math.max(0, Math.min(axisMax, sec)) / axisMax) * (viewW - padX * 2));

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => formatDuration(Math.round(axisMax * f)));

  const rowsHtml = items.map(({ title, subtitle, stats }, idx) => {
    const xMin = scaleX(stats.min);
    const xQ1 = scaleX(stats.q1);
    const xMed = scaleX(stats.median);
    const xMean = scaleX(stats.mean);
    const xQ3 = scaleX(stats.q3);
    const xP95 = scaleX(stats.p95);
    const xMax = scaleX(stats.max);
    const boxW = Math.max(3, xQ3 - xQ1);
    const tooltip = `${title} (${subtitle})\nMin: ${formatDuration(stats.min)}\nQ1: ${formatDuration(stats.q1)}\nMedian: ${formatDuration(stats.median)}\nØ: ${formatDuration(stats.mean)}\nQ3: ${formatDuration(stats.q3)}\nP95: ${formatDuration(stats.p95)}\nMax: ${formatDuration(stats.max)}`;
    const detailsId = `boxplot-details-${idx}`;

    return `
      <div class="boxplot-row">
        <button type="button" class="boxplot-toggle" aria-expanded="false" aria-controls="${detailsId}" title="${escapeHtml(tooltip)}">
          <span class="boxplot-label">
            <span class="boxplot-label-text">
              <strong>${escapeHtml(title)}</strong>
              <small>${escapeHtml(subtitle)}</small>
            </span>
            <span class="boxplot-chevron" aria-hidden="true">▾</span>
          </span>
          <svg class="boxplot-svg" viewBox="0 0 ${viewW} ${viewH}" role="img" aria-label="${escapeHtml(tooltip)}">
            <line x1="${padX}" y1="${midY}" x2="${viewW - padX}" y2="${midY}" stroke="#e4ebe8" stroke-width="1.5"/>
            <line x1="${xMin}" y1="${midY}" x2="${xMax}" y2="${midY}" stroke="#4b6577" stroke-width="2.4" stroke-linecap="round"/>
            <line x1="${xMin}" y1="9" x2="${xMin}" y2="23" stroke="#4b6577" stroke-width="2.4" stroke-linecap="round"/>
            <line x1="${xMax}" y1="9" x2="${xMax}" y2="23" stroke="#4b6577" stroke-width="2.4" stroke-linecap="round"/>
            <rect x="${xQ1}" y="6" width="${boxW}" height="20" rx="3" fill="#e6f6f4" stroke="#00776d" stroke-width="2"/>
            <line x1="${xMed}" y1="5" x2="${xMed}" y2="27" stroke="#123450" stroke-width="3" stroke-linecap="round"/>
            <line x1="${xP95}" y1="3" x2="${xP95}" y2="29" stroke="#b42318" stroke-width="2" stroke-dasharray="4 3"/>
            <polygon points="${xMean},9 ${xMean + 6},16 ${xMean},23 ${xMean - 6},16" fill="#f59824" stroke="#ffffff" stroke-width="1.2"/>
          </svg>
        </button>
        <div id="${detailsId}" class="boxplot-stats" hidden>
          <span>Min <b>${formatDuration(stats.min)}</b></span>
          <span>Q1 <b>${formatDuration(stats.q1)}</b></span>
          <span>Med <b>${formatDuration(stats.median)}</b></span>
          <span>Ø <b>${formatDuration(stats.mean)}</b></span>
          <span>Q3 <b>${formatDuration(stats.q3)}</b></span>
          <span>P95 <b>${formatDuration(stats.p95)}</b></span>
          <span>Max <b>${formatDuration(stats.max)}</b></span>
        </div>
      </div>
    `;
  }).join('');

  host.innerHTML = `
    <div class="boxplot-axis">
      <span class="boxplot-axis-spacer" aria-hidden="true"></span>
      <div class="boxplot-axis-ticks">${ticks.map((t) => `<span>${t}</span>`).join('')}</div>
    </div>
    ${rowsHtml}
  `;
}

function renderHintRules() {
  const host = $('#hintRulesList');
  if (!host || !state.dashboard) return;
  const source = state.dashboard.allHintRules ?? state.dashboard.topHintRules ?? [];
  const gameFilter = state.hintGameFilter;
  const hintSearchEl = $('#hintSearchInput');
  if (hintSearchEl) state.hintSearch = hintSearchEl.value || '';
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
        <td class="num">${formatPercent(game.cleanSolveRate)}</td>
        <td class="num">${formatPercent(game.undoRate)}</td>
        <td class="num">${game.hints}</td>
        <td class="num">${game.helpOpens ?? 0}</td>
        <td class="num">${game.shares ?? 0}</td>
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
            <td class="num">–</td>
            <td class="num">–</td>
            <td class="num">${lvl.hints}</td>
            <td class="num">–</td>
            <td class="num">–</td>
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

function renderPasskeys(passkeys) {
  const host = $('#passkeysList');
  const unsupported = $('#passkeyUnsupportedNote');
  const addForm = $('#passkeyAddForm');
  const supported = isPasskeySupported();
  if (unsupported) unsupported.hidden = supported;
  if (addForm) addForm.hidden = !supported;
  if (!host) return;

  if (!passkeys.length) {
    host.innerHTML = '<p class="muted">Noch kein Passkey registriert.</p>';
    return;
  }

  host.innerHTML = passkeys.map((pk) => {
    const created = pk.createdAt ? pk.createdAt.slice(0, 10) : '–';
    const lastUsed = pk.lastUsedAt ? pk.lastUsedAt.replace('T', ' ').slice(0, 16) : 'noch nie genutzt';
    const badge = pk.backedUp ? '<span class="badge-soft">Synchronisiert</span>' : '<span class="badge-soft">Gerätegebunden</span>';
    return `
      <div class="passkey-item">
        <div class="passkey-item-meta">
          <div class="passkey-item-title">
            <strong>${escapeHtml(pk.name)}</strong>
            ${badge}
          </div>
          <small>Erstellt: ${escapeHtml(created)} · Zuletzt genutzt: ${escapeHtml(lastUsed)}</small>
        </div>
        <button type="button" class="mini-btn danger" data-delete-passkey="${escapeHtml(pk.credentialId)}" data-passkey-name="${escapeHtml(pk.name)}">
          Löschen
        </button>
      </div>
    `;
  }).join('');
}

async function loadPasskeys() {
  const { ok, data } = await apiFetch('/api/admin/passkeys');
  if (ok && data) {
    renderPasskeys(data.passkeys ?? []);
  } else {
    renderPasskeys([]);
  }
}

async function loadSystem() {
  const [sysRes, auditRes, passkeyRes] = await Promise.all([
    apiFetch('/api/admin/system'),
    apiFetch('/api/admin/audit?limit=50'),
    apiFetch('/api/admin/passkeys'),
  ]);

  if (passkeyRes.ok && passkeyRes.data) {
    renderPasskeys(passkeyRes.data.passkeys ?? []);
  } else {
    renderPasskeys([]);
  }

  if (sysRes.ok && sysRes.data) {
    const s = sysRes.data;
    const h = s.health;
    const runway = s.puzzles?.daysRemaining;
    const runwayStatus = s.puzzles?.runwayStatus ?? 'ok';
    const alertEl = $('#puzzleRunwayAlert');
    if (alertEl) {
      if (typeof runway === 'number') {
        alertEl.hidden = false;
        alertEl.className = `alert ${runwayStatus === 'danger' ? 'error' : runwayStatus === 'warn' ? 'warning' : 'success'}`;
        alertEl.textContent = runwayStatus === 'danger'
          ? `Achtung: Nur noch ${runway} Tag(e) Rätsel-Vorlauf (bis ${s.puzzles.lastDate || 'unbekannt'}). Bitte zeitnah neue Rätsel generieren.`
          : runwayStatus === 'warn'
            ? `Hinweis: Noch ${runway} Tage Rätsel-Vorlauf (bis ${s.puzzles.lastDate}).`
            : `Rätsel-Vorlauf OK: ${runway} Tage im Voraus generiert (bis ${s.puzzles.lastDate}).`;
      } else {
        alertEl.hidden = true;
      }
    }

    const walNote = s.database.walSizeBytes != null
      ? ` · WAL ${formatBytes(s.database.walSizeBytes)}`
      : '';
    const diskCard = h?.disk
      ? {
        label: 'Speicherplatz (Volume)',
        value: `${formatBytes(h.disk.freeBytes)} frei`,
        sub: `${h.disk.usedPct ?? '–'} % belegt von ${formatBytes(h.disk.totalBytes)}`,
      }
      : {
        label: 'Speicherplatz (Volume)',
        value: '–',
        sub: 'In-Memory / nicht verfügbar',
      };
    const lagText = h?.eventLoop?.p95Ms != null ? `${h.eventLoop.p95Ms} ms p95` : '–';
    const cpuText = typeof h?.cpuPercent === 'number' ? `${h.cpuPercent} % CPU` : 'CPU –';
    const passkeyCount = Number(s.auth?.passkeyCount) || 0;
    const securityValue = s.auth?.totpRequired && passkeyCount > 0
      ? 'Passkey + 2FA'
      : passkeyCount > 0
        ? 'Passkey aktiv'
        : s.auth?.totpRequired
          ? '2FA aktiv'
          : 'Nur Passwort';
    const securitySub = passkeyCount > 0
      ? `${passkeyCount} Passkey(s) · ${s.database.activeSessions} Sitzung(en)`
      : `${s.database.activeSessions} aktive Sitzung(en)`;

    const cards = [
      { label: 'App-Version', value: `v${s.version}`, sub: `${s.nodeVersion} · ${s.environment}` },
      { label: 'Uptime & Last', value: formatUptime(s.uptimeSeconds), sub: `${cpuText} · Loop ${lagText}` },
      { label: 'RAM (Node)', value: `${s.memory.rssMb} MB`, sub: `Heap ${s.memory.heapUsedMb} / ${s.memory.heapTotalMb} MB` },
      {
        label: 'Datenbank',
        value: formatBytes(s.database.fileSizeBytes),
        sub: `${s.database.telemetryEvents} Events · ${s.database.syncProfiles ?? 0} Sync-Profile${walNote}`,
      },
      diskCard,
      { label: 'Rätsel-Abdeckung', value: `${s.puzzles.totalDays} Tage`, sub: s.puzzles.firstDate ? `${s.puzzles.firstDate} bis ${s.puzzles.lastDate}` : 'Keine Daten' },
      { label: 'HTTP 5xx-Quote', value: h?.http ? `${h.http.errorRate5xx} %` : '–', sub: h?.http ? `${h.http.totalRequests} Anfragen (${h.http.total4xx} 4xx / ${h.http.total5xx} 5xx)` : 'Keine Daten' },
      { label: 'Sicherheit', value: securityValue, sub: securitySub },
    ];
    $('#systemCards').innerHTML = cards.map((c) => `
      <div class="kpi-card">
        <span class="kpi-label">${escapeHtml(c.label)}</span>
        <strong class="kpi-value">${escapeHtml(c.value)}</strong>
        <span class="kpi-sub">${escapeHtml(c.sub)}</span>
      </div>
    `).join('');

    const httpBody = $('#httpMetricsBody');
    if (httpBody) {
      const groups = h?.http?.groups ?? {};
      const rows = Object.entries(groups).map(([name, g]) => `
        <tr>
          <td><code>${escapeHtml(name)}</code></td>
          <td class="num">${g.total}</td>
          <td class="num">${g.errors4xx}</td>
          <td class="num">${g.errors5xx}</td>
          <td class="num">${g.p50Ms != null ? `${g.p50Ms} ms` : '–'}</td>
          <td class="num">${g.p95Ms != null ? `${g.p95Ms} ms` : '–'}</td>
        </tr>
      `).join('');
      httpBody.innerHTML = rows || '<tr><td colspan="6" class="muted">Noch keine HTTP-Metriken.</td></tr>';
    }

    const rateHost = $('#rateLimitCards');
    if (rateHost) {
      const rl = h?.rateLimits ?? {};
      rateHost.innerHTML = [
        { label: 'Telemetrie (429)', value: rl.telemetry ?? 0 },
        { label: 'Admin-Login (429)', value: rl.adminLogin ?? 0 },
        { label: 'Client-Fehler (429)', value: rl.clientError ?? 0 },
        { label: 'Kontakt (429)', value: rl.contact ?? 0 },
      ].map((item) => `
        <div class="mini-kpi">
          <span class="mini-kpi-label">${escapeHtml(item.label)}</span>
          <strong class="mini-kpi-value">${item.value}</strong>
        </div>
      `).join('');
    }

    const oldestNote = $('#oldestTelemetryNote');
    if (oldestNote) {
      oldestNote.textContent = s.database.oldestTelemetryAt
        ? `Ältester Telemetrie-Eintrag: ${s.database.oldestTelemetryAt.slice(0, 10)} (${s.database.oldestTelemetryAgeDays ?? 0} Tage alt)`
        : 'Noch keine Telemetrie-Einträge in der Datenbank.';
    }

    const errBody = $('#recentErrorsBody');
    if (errBody) {
      const errs = h?.recentErrors ?? [];
      errBody.innerHTML = errs.length
        ? errs.map((e) => `
          <tr>
            <td>${escapeHtml(e.at.replace('T', ' ').slice(0, 19))}</td>
            <td><span class="badge-soft ${e.source === 'server' ? 'danger' : 'warn'}">${escapeHtml(e.source)}</span></td>
            <td><code>${escapeHtml(e.route || '–')}</code></td>
            <td>${escapeHtml(e.code || '–')}</td>
            <td>${escapeHtml(e.message)}</td>
          </tr>
        `).join('')
        : '<tr><td colspan="5" class="muted">Keine Fehler im Ringbuffer.</td></tr>';
    }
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
  const nextTab = TAB_IDS.has(tab) ? tab : 'dashboard';
  tab = nextTab;
  state.activeTab = nextTab;
  syncHashFromTab(nextTab);
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.hidden = panel.id !== `tab-${tab}`;
  });
  showGlobalStatus('');

  const ANALYTICS_META = {
    dashboard: {
      heading: 'Übersicht & Beliebtheit',
      sub: 'Wichtigste Tages-Kennzahlen, Tagesverlauf sowie beliebteste Spiele und Schwierigkeitsstufen.',
    },
    games: {
      heading: 'Spielzeiten & Spiele',
      sub: 'Box-Diagramme (Min / Q1–Q3 / Median / Ø / P95 / Max), Detailtabelle je Spiel und Schwierigkeits-Kalibrierung.',
    },
    difficulty: {
      heading: 'Tipps & Abbrüche',
      sub: 'Tipp-Tiefe, sämtliche genutzten Tipp-Regeln, auffällige Rätsel sowie Abbruch-Muster und Fortschritte.',
    },
    users: {
      heading: 'Nutzer & Nutzung',
      sub: 'Retention (D1 / D7), anonyme Geräteklassen, Cross-Game-Flow und Uhrzeit-/Wochentags-Heatmap.',
    },
  };

  const toolbar = $('#analyticsToolbar');
  const meta = ANALYTICS_META[tab];
  if (toolbar) toolbar.hidden = !meta;
  if (meta) {
    const h = $('#analyticsHeading');
    const sub = $('#analyticsSubheading');
    if (h) h.textContent = meta.heading;
    if (sub) sub.textContent = meta.sub;
    if (!state.dashboard) await loadDashboard();
  } else if (tab === 'puzzles') {
    await loadPuzzles();
  } else if (tab === 'settings') {
    await loadSettings();
  } else if (tab === 'system') {
    await loadSystem();
  }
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
  await loadTab(state.activeTab);
});

$('#logoutBtn').addEventListener('click', async () => {
  await apiFetch('/api/admin/logout', { method: 'POST' });
  state.authenticated = false;
  state.dashboard = null;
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
$('#durationBoxplot')?.addEventListener('click', (event) => {
  const toggle = event.target.closest('.boxplot-toggle');
  if (!toggle) return;
  const row = toggle.closest('.boxplot-row');
  const details = row?.querySelector('.boxplot-stats');
  if (!row || !details) return;
  const nextOpen = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(nextOpen));
  row.classList.toggle('is-open', nextOpen);
  details.hidden = !nextOpen;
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
$('#pruneTelemetryBtn')?.addEventListener('click', async () => {
  const feedback = $('#pruneFeedback');
  if (feedback) feedback.textContent = 'Bereinige …';
  const { ok, data } = await apiFetch('/api/admin/maintenance/prune', {
    method: 'POST',
    body: JSON.stringify({ days: 90 }),
  });
  if (ok && data) {
    if (feedback) feedback.textContent = `${data.deletedCount} alte Einträge gelöscht (älter als ${data.cutoffDate}).`;
    await loadSystem();
  } else if (feedback) {
    feedback.textContent = data?.error ?? 'Bereinigung fehlgeschlagen.';
  }
});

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

$('#passkeyLoginBtn')?.addEventListener('click', async () => {
  const errorEl = $('#loginError');
  const btn = $('#passkeyLoginBtn');
  errorEl.hidden = true;
  btn.disabled = true;

  try {
    const optRes = await apiFetch('/api/admin/passkey/login/options', { method: 'POST' });
    if (!optRes.ok || !optRes.data?.options) {
      throw new Error(optRes.data?.error ?? 'Passkey-Anmeldung konnte nicht gestartet werden.');
    }

    const opts = optRes.data.options;
    const assertion = await navigator.credentials.get({
      publicKey: {
        ...opts,
        challenge: base64urlToUint8Array(opts.challenge),
        allowCredentials: (opts.allowCredentials ?? []).map((cred) => ({
          ...cred,
          id: base64urlToUint8Array(cred.id),
        })),
      },
    });
    if (!assertion) {
      throw new Error('Passkey-Anmeldung wurde abgebrochen.');
    }

    const credentialPayload = {
      id: assertion.id,
      rawId: arrayBufferToBase64url(assertion.rawId),
      type: assertion.type,
      response: {
        clientDataJSON: arrayBufferToBase64url(assertion.response.clientDataJSON),
        authenticatorData: arrayBufferToBase64url(assertion.response.authenticatorData),
        signature: arrayBufferToBase64url(assertion.response.signature),
        ...(assertion.response.userHandle
          ? { userHandle: arrayBufferToBase64url(assertion.response.userHandle) }
          : {}),
      },
    };

    const verifyRes = await apiFetch('/api/admin/passkey/login/verify', {
      method: 'POST',
      body: JSON.stringify({ challenge: opts.challenge, credential: credentialPayload }),
    });
    if (!verifyRes.ok) {
      throw new Error(verifyRes.data?.error ?? 'Passkey-Anmeldung fehlgeschlagen.');
    }

    state.authenticated = true;
    showApp();
    await loadTab(state.activeTab);
  } catch (error) {
    const message = error?.name === 'NotAllowedError'
      ? 'Passkey-Anmeldung wurde abgebrochen oder nicht freigegeben.'
      : (error?.message ?? 'Passkey-Anmeldung fehlgeschlagen.');
    errorEl.textContent = message;
    errorEl.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

$('#passkeyAddForm')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const feedback = $('#passkeyFeedback');
  const btn = $('#passkeyAddBtn');
  const nameInput = $('#passkeyNameInput');
  const showFeedback = (text) => {
    if (!feedback) return;
    feedback.textContent = text;
    feedback.hidden = !text;
  };

  showFeedback('Passkey wird erstellt …');
  btn.disabled = true;

  try {
    const optRes = await apiFetch('/api/admin/passkey/register/options', { method: 'POST' });
    if (!optRes.ok || !optRes.data?.options) {
      throw new Error(optRes.data?.error ?? 'Passkey-Registrierung konnte nicht gestartet werden.');
    }

    const opts = optRes.data.options;
    const attestation = await navigator.credentials.create({
      publicKey: {
        ...opts,
        challenge: base64urlToUint8Array(opts.challenge),
        user: {
          ...opts.user,
          id: base64urlToUint8Array(opts.user.id),
        },
        excludeCredentials: (opts.excludeCredentials ?? []).map((cred) => ({
          ...cred,
          id: base64urlToUint8Array(cred.id),
        })),
      },
    });
    if (!attestation) {
      throw new Error('Passkey-Erstellung wurde abgebrochen.');
    }

    const transports = typeof attestation.response.getTransports === 'function'
      ? attestation.response.getTransports()
      : [];
    const credentialPayload = {
      id: attestation.id,
      rawId: arrayBufferToBase64url(attestation.rawId),
      type: attestation.type,
      response: {
        clientDataJSON: arrayBufferToBase64url(attestation.response.clientDataJSON),
        attestationObject: arrayBufferToBase64url(attestation.response.attestationObject),
        transports,
      },
    };

    const verifyRes = await apiFetch('/api/admin/passkey/register/verify', {
      method: 'POST',
      body: JSON.stringify({
        challenge: opts.challenge,
        name: nameInput?.value.trim() ?? '',
        credential: credentialPayload,
      }),
    });
    if (!verifyRes.ok) {
      throw new Error(verifyRes.data?.error ?? 'Passkey konnte nicht gespeichert werden.');
    }

    if (nameInput) nameInput.value = '';
    showFeedback(`Passkey „${verifyRes.data?.passkey?.name ?? 'Passkey'}“ wurde hinzugefügt.`);
    await loadSystem();
  } catch (error) {
    const message = error?.name === 'NotAllowedError'
      ? 'Passkey-Erstellung wurde abgebrochen.'
      : (error?.message ?? 'Passkey konnte nicht erstellt werden.');
    showFeedback(message);
  } finally {
    btn.disabled = false;
  }
});

$('#passkeysList')?.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-delete-passkey]');
  if (!btn) return;
  const credentialId = btn.dataset.deletePasskey;
  const passkeyName = btn.dataset.passkeyName || 'diesen Passkey';
  if (!window.confirm(`Passkey „${passkeyName}“ wirklich löschen?`)) return;

  btn.disabled = true;
  const { ok, data } = await apiFetch(`/api/admin/passkeys/${encodeURIComponent(credentialId)}`, {
    method: 'DELETE',
  });
  const feedback = $('#passkeyFeedback');
  if (ok) {
    if (feedback) {
      feedback.textContent = `Passkey „${passkeyName}“ wurde entfernt.`;
      feedback.hidden = false;
    }
    await loadSystem();
  } else {
    btn.disabled = false;
    if (feedback) {
      feedback.textContent = data?.error ?? 'Passkey konnte nicht gelöscht werden.';
      feedback.hidden = false;
    }
  }
});

syncFilterStateFromDom();
window.addEventListener('hashchange', () => {
  const nextTab = getTabFromHash() ?? 'dashboard';
  if (state.authenticated && nextTab !== state.activeTab) {
    loadTab(nextTab);
  } else {
    state.activeTab = nextTab;
  }
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  syncFilterStateFromDom();
  if (state.dashboard) {
    renderBoxPlots();
    renderHintRules();
    renderGamesTable();
  }
});
checkSession();
