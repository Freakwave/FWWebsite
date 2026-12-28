import { describe, expect, it } from 'vitest';
import {
  GAME_ROUTE_SLUGS,
  gameArchivePath,
  gameHomePath,
  gamePlayPath,
  parseAppRoute,
} from '../../src/shared/routes.js';

describe('shared path routes', () => {
  it('parses overview and stats routes', () => {
    expect(parseAppRoute('/')).toEqual({ type: 'overview' });
    expect(parseAppRoute('')).toEqual({ type: 'overview' });
    expect(parseAppRoute('/statistik')).toEqual({ type: 'stats' });
    expect(parseAppRoute('/statistik/')).toEqual({ type: 'stats' });
  });

  it('parses home, archive, and play routes for every game', () => {
    for (const [id, slug] of Object.entries(GAME_ROUTE_SLUGS)) {
      expect(gameHomePath(id)).toBe(`/${slug}`);
      expect(gameArchivePath(id)).toBe(`/${slug}/archiv`);
      expect(gamePlayPath(id, '2026-12-28', 0)).toBe(`/${slug}/2026-12-28`);
      expect(gamePlayPath(id, '2026-12-28', 2)).toBe(`/${slug}/2026-12-28/2`);

      expect(parseAppRoute(`/${slug}`)).toEqual({ type: 'home', gameId: id });
      expect(parseAppRoute(`/${slug}/`)).toEqual({ type: 'home', gameId: id });
      expect(parseAppRoute(`/${slug}/archiv`)).toEqual({ type: 'archive', gameId: id });
      expect(parseAppRoute(`/${slug}/2026-12-28`)).toEqual({
        type: 'play',
        gameId: id,
        date: '2026-12-28',
        level: 0,
      });
      expect(parseAppRoute(`/${slug}/2026-12-28/1`)).toEqual({
        type: 'play',
        gameId: id,
        date: '2026-12-28',
        level: 1,
      });
    }
  });

  it('returns null for unknown or malformed paths', () => {
    expect(parseAppRoute('/does-not-exist')).toBeNull();
    expect(parseAppRoute('/schlangenring/foo')).toBeNull();
    expect(parseAppRoute('/schlangenring/2026-12-28/3')).toBeNull();
    expect(parseAppRoute('/schlangenring/2026-12-28/0/extra')).toBeNull();
    expect(parseAppRoute('/admin')).toBeNull();
    expect(parseAppRoute('/api/telemetry')).toBeNull();
  });
});
