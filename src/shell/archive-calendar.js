const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * Returns YYYY-MM string from YYYY-MM-DD.
 */
export function monthKey(dateStr) {
  return dateStr.slice(0, 7);
}

/**
 * Shifts a YYYY-MM month key by `delta` months.
 */
export function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Builds calendar grid cells for a given YYYY-MM month.
 * Leading/trailing null entries pad the grid so Monday is column 0.
 */
export function buildMonthGrid(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7; // 0 = Mon .. 6 = Sun

  const cells = [];
  for (let i = 0; i < leading; i++) cells.push(null);
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const date = `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    cells.push({ dayNum, date });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const label = first.toLocaleDateString('de-DE', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
  return { ym, label, weekdays: WEEKDAYS, cells };
}

/**
 * Renders the interactive archive month calendar HTML.
 */
export function renderArchiveCalendarHtml({
  ym,
  today,
  minMonth,
  maxMonth,
  availableSet,
  progressFn,
  levelCount,
}) {
  const { label, weekdays, cells } = buildMonthGrid(ym);
  const prevDisabled = ym <= minMonth;
  const nextDisabled = ym >= maxMonth;

  const head = `
    <div class="cal-head">
      <button type="button" class="cal-nav" data-cal-shift="-1" aria-label="Vorheriger Monat"${prevDisabled ? ' disabled' : ''}>‹</button>
      <strong class="cal-title">${label}</strong>
      <button type="button" class="cal-nav" data-cal-shift="1" aria-label="Nächster Monat"${nextDisabled ? ' disabled' : ''}>›</button>
    </div>
    <div class="cal-weekdays" aria-hidden="true">${weekdays.map(w => `<span>${w}</span>`).join('')}</div>
  `;

  const body = cells.map(cell => {
    if (!cell) return '<span class="cal-cell is-pad" aria-hidden="true"></span>';
    const isToday = cell.date === today;
    const available = availableSet.has(cell.date);
    if (!available) {
      return `<span class="cal-cell is-disabled${isToday ? ' is-today' : ''}">${cell.dayNum}</span>`;
    }
    const prog = progressFn(cell.date);
    const cls = prog.complete
      ? 'is-complete'
      : prog.completed > 0
        ? 'is-partial'
        : prog.started
          ? 'is-started'
          : 'is-open';
    const badge = prog.complete
      ? '✓'
      : prog.completed > 0
        ? `${prog.completed}/${levelCount}`
        : prog.started
          ? '•'
          : '';
    return `<a class="cal-cell is-day ${cls}${isToday ? ' is-today' : ''}" href="${prog.link}" data-date="${cell.date}" title="${cell.date}: ${prog.status}">
      <span class="cal-num">${cell.dayNum}</span>
      ${badge ? `<span class="cal-badge" aria-hidden="true">${badge}</span>` : ''}
    </a>`;
  }).join('');

  return `${head}<div class="cal-grid" role="grid" aria-label="${label}">${body}</div>`;
}
