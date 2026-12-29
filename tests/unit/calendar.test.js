import { expect, it } from 'vitest';
import dailyPuzzles from '../../src/shared/daily-puzzles.json' with { type: 'json' };
import { dailyRecipe, firstGeneratedDay } from '../../src/shared/calendar.js';
import { levels } from '../../src/shared/levels.js';
import { GAME_MANIFEST } from '../../src/shell/manifest.js';

it('keeps a complete, date-keyed recipe for every registered game and level', () => {
  const dates = Object.keys(dailyPuzzles).sort();
  expect(dates.length).toBeGreaterThanOrEqual(7);
  expect(firstGeneratedDay).toBe(dates[0]);

  const gameIds = GAME_MANIFEST.map(g => g.id);
  expect(gameIds).toHaveLength(12);

  for (const date of dates) {
    for (const game of gameIds) {
      expect(dailyPuzzles[date][game], `${date} missing ${game}`).toHaveLength(levels.length);
      for (let level = 0; level < levels.length; level++) {
        const recipe = dailyPuzzles[date][game][level];
        const selected = dailyRecipe(game, date, level);
        expect(selected, `${date} ${game} level ${level}`).toBeTruthy();
        expect(selected.seed).toBe(recipe[0]);
        expect(selected.clues).toEqual(recipe.slice(1));
        expect(Array.from({ length: levels[level].w * levels[level].h }, (_, cell) =>
          selected.flip(cell))).toEqual(Array.from({ length: levels[level].w * levels[level].h },
          (_, cell) => cell));
      }
    }
  }
  for (const game of gameIds) {
    expect(dailyRecipe(game, '2020-01-01', 0)).toBeNull();
  }
});
