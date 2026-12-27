// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GAME_BY_ID, GAME_ORDER, GAMES, detectGameId } from '../../src/shell/registry.js';
import { levels } from '../../src/shared/levels.js';

describe('game-registry contract', () => {
  it('registers all 12 games with unique ids, storage keys, and routes', () => {
    expect(GAMES).toHaveLength(12);
    expect(GAME_ORDER).toEqual([
      'river', 'tracks', 'fields', 'snake', 'zoodoku', 'aquarium', 'sunpath', 'bridges',
      'tents', 'akari', 'shikaku', 'kuromasu',
    ]);

    const storages = new Set(GAMES.map(g => g.storage));
    const homes = new Set(GAMES.map(g => g.home));
    const archives = new Set(GAMES.map(g => g.archive));
    const plays = new Set(GAMES.map(g => g.play));
    expect(storages.size).toBe(GAMES.length);
    expect(homes.size).toBe(GAMES.length);
    expect(archives.size).toBe(GAMES.length);
    expect(plays.size).toBe(GAMES.length);
  });

  it('provides consistent state, label, thumbnail, and hook methods for every game', () => {
    for (const game of GAMES) {
      expect(GAME_BY_ID[game.id]).toBe(game);
      const fresh = game.createState();
      expect(fresh.solved).toBe(false);
      expect(fresh.seconds).toBe(0);
      expect(game.isStarted(fresh)).toBeFalsy();

      for (let i = 0; i < levels.length; i++) {
        expect(game.levelLabel(i)).toContain(levels[i].name);
      }

      const thumb = game.thumbnail('2026-04-12');
      expect(thumb).toContain('<svg class="thumb');
      if (game.id === 'bridges') {
        // Bridges archive thumbnails should not overlay river trees/waves.
        expect(thumb).not.toContain('var(--tree)');
      }

      expect(typeof game.loadPuzzle).toBe('function');
      expect(typeof game.setup).toBe('function');
      expect(typeof game.draw).toBe('function');
      expect(typeof game.applyAction).toBe('function');
      expect(typeof game.verify).toBe('function');
      expect(typeof game.hint).toBe('function');
      expect(typeof game.startWinAnimation).toBe('function');
    }
  });

  it('detects every game from its home, archive, and play hash routes', () => {
    for (const game of GAMES) {
      expect(detectGameId(game.home)).toBe(game.id);
      expect(detectGameId(game.archive)).toBe(game.id);
      expect(detectGameId(`${game.play}/2026-04-12/1`)).toBe(game.id);
    }
    expect(detectGameId('#unknown')).toBe('river');
  });

  it('requires every registered game to provide an illustrated deduction school lexicon', () => {
    const validLevels = new Set(['Grundregel', 'Fortgeschritten', 'Profi']);
    for (const game of GAMES) {
      expect(game.lexicon, `${game.id} is missing lexicon`).toBeTruthy();
      expect(typeof game.lexicon.intro).toBe('string');
      expect(game.lexicon.intro.length).toBeGreaterThan(20);
      expect(Array.isArray(game.lexicon.techniques)).toBe(true);
      expect(game.lexicon.techniques.length).toBeGreaterThanOrEqual(3);
      for (const tech of game.lexicon.techniques) {
        expect(typeof tech.id).toBe('string');
        expect(typeof tech.title).toBe('string');
        expect(validLevels.has(tech.level)).toBe(true);
        expect(typeof tech.summary).toBe('string');
        expect(typeof tech.tip).toBe('string');
        expect(tech.diagram).toContain('<svg');
      }
    }
  });
});
