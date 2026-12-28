const $ = (selector) => document.querySelector(selector);

const state = {
  authenticated: false,
  activeTab: 'dashboard',
  days: 14,
  dashboard: null,
  puzzles: null,
  selectedDate: null,
  overrideTarget: null,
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

function renderDashboard(data) {
  state.dashboard = data;
  const { today, periodTotals, dailySeries, perGame, topHintRules, lowestSolveRatePuzzles } = data;

  const kpis = [
    { label: 'Starts heute', value: today.starts, sub: `Zeitraum (${data.days}T): ${periodTotals.starts}` },
    { label: 'Gelöst heute', value: today.solves, sub: `Zeitraum (${data.days}T): ${periodTotals.solves}` },
    { label: 'Lösungsquote heute', value: formatPercent(today.solveRate), sub: `Stand: ${today.date}` },
    { label: 'Tipps heute', value: today.hints, sub: `Zeitraum (${data.days}T): ${periodTotals.hints}` },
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
    return `
      <div class="bar-col" title="${escapeHtml(day.date)}: ${day.starts} Starts, ${day.solves} gelöst, ${day.hints} Tipps">
        <div class="bar-pair">
          <div class="bar starts" style="height:${startH}px"></div>
          <div class="bar solves" style="height:${solveH}px"></div>
        </div>
        <span class="bar-label">${escapeHtml(label)}</span>
      </div>
    `;
  }).join('');

  renderGamesTable();

  $('#hintRulesList').innerHTML = topHintRules.length
    ? topHintRules.map((item) => `
      <div class="compact-item">
        <div>
          <strong>${escapeHtml(item.rule)}</strong>
          <div class="muted">${escapeHtml(item.title)}</div>
        </div>
        <span class="badge-soft">${item.count}×</span>
      </div>
    `).join('')
    : '<p class="muted">Noch keine Tipp-Regeln im gewählten Zeitraum erfasst.</p>';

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

function renderGamesTable() {
  if (!state.dashboard) return;
  const showLevels = $('#showLevelsToggle').checked;
  const rows = [];
  for (const game of state.dashboard.perGame) {
    rows.push(`
      <tr>
        <td><strong>${escapeHtml(game.title)}</strong></td>
        <td class="num">${game.starts}</td>
        <td class="num">${game.solves}</td>
        <td class="num">${formatPercent(game.solveRate)}</td>
        <td class="num">${formatDuration(game.medianSeconds)}</td>
        <td class="num">${formatPercent(game.noHintRate)}</td>
        <td class="num">${game.hints}</td>
        <td class="num">${game.archiveSolves}</td>
      </tr>
    `);
    if (showLevels) {
      for (const lvl of game.levels) {
        rows.push(`
          <tr class="level-row">
            <td>↳ ${escapeHtml(lvl.name)}</td>
            <td class="num">${lvl.starts}</td>
            <td class="num">${lvl.solves}</td>
            <td class="num">${formatPercent(lvl.solveRate)}</td>
            <td class="num">${formatDuration(lvl.medianSeconds)}</td>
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
