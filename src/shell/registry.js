import river from '../games/river/index.js';
import tracks from '../games/tracks/index.js';
import fields from '../games/fields/index.js';
import snake from '../games/snake/index.js';
import zoodoku from '../games/zoodoku/index.js';
import aquarium from '../games/aquarium/index.js';
import sunpath from '../games/sunpath/index.js';
import bridges from '../games/bridges/index.js';
import tents from '../games/tents/index.js';
import akari from '../games/akari/index.js';
import shikaku from '../games/shikaku/index.js';
import kuromasu from '../games/kuromasu/index.js';

export const GAMES = [
  river,
  tracks,
  fields,
  snake,
  zoodoku,
  aquarium,
  sunpath,
  bridges,
  tents,
  akari,
  shikaku,
  kuromasu,
];

export const GAME_ORDER = GAMES.map(game => game.id);
export const GAME_BY_ID = Object.fromEntries(GAMES.map(game => [game.id, game]));

export function detectGameId(hash) {
  for (const game of GAMES) {
    if (game.id === 'river') continue;
    if (game.hashPrefixes.some(prefix => hash.startsWith(prefix))) return game.id;
  }
  return 'river';
}
