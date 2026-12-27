import { formatDuration } from './stats.js';

const GAME_EMOJI = {
  river: '🌊',
  tracks: '🚂',
  fields: '🌾',
  snake: '🐍',
  zoodoku: '🐾',
  aquarium: '🐠',
  sunpath: '🌈',
  bridges: '🌉',
  tents: '⛺',
  akari: '🏮',
  shikaku: '🌻',
  kuromasu: '🐑',
};

/**
 * Formats a compact, spoiler-free German share card for a solved puzzle.
 */
export function buildShareText({
  gameId,
  gameTitle,
  date,
  levelName,
  seconds,
  hintsUsed = 0,
  streakDays = 0,
  levelSolvedFlags = [],
}) {
  const emoji = GAME_EMOJI[gameId] ?? '🧩';
  const formattedDate = new Date(`${date}T00:00:00Z`).toLocaleDateString('de-DE', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = formatDuration(seconds);
  const hintStr = hintsUsed === 0
    ? '✨ ohne Tipps'
    : `💡 ${hintsUsed} ${hintsUsed === 1 ? 'Tipp' : 'Tipps'}`;

  const metaParts = [`⏱️ ${timeStr}`, hintStr];
  if (streakDays > 0) {
    metaParts.push(`🔥 ${streakDays} ${streakDays === 1 ? 'Tag' : 'Tage'}`);
  }

  const lines = [
    `Giemsa · ${formattedDate}`,
    `${emoji} ${gameTitle} · ${levelName}`,
    metaParts.join(' · '),
  ];

  if (levelSolvedFlags.length > 0) {
    const solvedCount = levelSolvedFlags.filter(Boolean).length;
    const pills = levelSolvedFlags.map(done => (done ? '🟢' : '⚪')).join('');
    lines.push(`${pills} (${solvedCount}/${levelSolvedFlags.length} Stufen)`);
  }

  return lines.join('\n');
}

/**
 * Copies text to clipboard with a graceful textarea fallback.
 */
export async function copyShareText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand?.('copy') ?? false;
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
