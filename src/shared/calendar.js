import { levels } from './levels.js';
import dailyPuzzles from './daily-puzzles.json' with { type: 'json' };

export function dailyRecipe(game, day, level) {
  const datedRecipe = dailyPuzzles[day]?.[game]?.[level];
  return datedRecipe ? orient(datedRecipe, level, 0) : null;
}

export const firstGeneratedDay = Object.keys(dailyPuzzles).sort()[0];

export function dayKey(offset = 0, now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offset))
    .toISOString().slice(0, 10);
}

export function orient([seed, ...clues], level, cycle) {
  const { w, h } = levels[level];
  const horizontal = cycle & 1;
  const vertical = cycle & 2;
  const flip = cell => {
    const x = cell % w, y = Math.floor(cell / w);
    return (vertical ? h - 1 - y : y) * w + (horizontal ? w - 1 - x : x);
  };
  const direction = d => (d % 2 ? horizontal : vertical) ? d ^ 2 : d;
  return { seed, clues, flip, direction };
}
