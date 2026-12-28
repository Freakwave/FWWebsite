export const GAME_ROUTE_SLUGS = {
  river: 'flussschleife',
  tracks: 'gleiswechsel',
  fields: 'farbfelder',
  snake: 'schlangenring',
  zoodoku: 'zoodoku',
  aquarium: 'aquarium',
  sunpath: 'sonnenpfad',
  bridges: 'inselbruecken',
  tents: 'zeltplatz',
  akari: 'laternenhof',
  shikaku: 'gartenbeete',
  kuromasu: 'schaefchenblick',
};

export const GAME_ID_BY_SLUG = Object.fromEntries(
  Object.entries(GAME_ROUTE_SLUGS).map(([id, slug]) => [slug, id]),
);

export const gameHomePath = id => `/${GAME_ROUTE_SLUGS[id]}`;
export const gameArchivePath = id => `/${GAME_ROUTE_SLUGS[id]}/archiv`;
export const gamePlayPath = (id, date, level = 0) =>
  `/${GAME_ROUTE_SLUGS[id]}/${date}${level ? `/${level}` : ''}`;

const DATE_SEGMENT_RE = /^\d{4}-\d{2}-\d{2}$/;
const LEVEL_SEGMENT_RE = /^[0-2]$/;

/**
 * Parses a URL pathname into a structured app route, or returns null for unknown paths.
 */
export function parseAppRoute(pathname) {
  const raw = String(pathname ?? '/').split('?')[0].split('#')[0];
  const normalized = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;

  if (normalized === '/' || normalized === '') return { type: 'overview' };
  if (normalized === '/statistik') return { type: 'stats' };

  const segments = normalized.slice(1).split('/');
  const [slug, second, third] = segments;
  const gameId = GAME_ID_BY_SLUG[slug];
  if (!gameId) return null;

  if (segments.length === 1) return { type: 'home', gameId };
  if (segments.length === 2 && second === 'archiv') return { type: 'archive', gameId };
  if (segments.length === 2 && DATE_SEGMENT_RE.test(second)) {
    return { type: 'play', gameId, date: second, level: 0 };
  }
  if (segments.length === 3 && DATE_SEGMENT_RE.test(second) && LEVEL_SEGMENT_RE.test(third)) {
    return { type: 'play', gameId, date: second, level: Number(third) };
  }
  return null;
}
