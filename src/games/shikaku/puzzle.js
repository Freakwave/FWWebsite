import { dailyRecipe } from '../../shared/calendar.js';
import { levels } from '../../shared/levels.js';
import { makeRng } from '../../shared/prng.js';
import { deduceShikaku, rectKey, rectsOverlap, shikakuHint, shikakuModel } from './deductions.js';

export { shikakuHint };

/**
 * Generates a random rectangle tiling of `w x h` by recursive splitting, avoiding 1×1 slivers.
 */
function generateTiling(w, h, rand, maxArea) {
  const rects = [{ x1: 0, y1: 0, x2: w - 1, y2: h - 1 }];

  while (true) {
    // Pick splittable rectangles: always split those > maxArea, sometimes split medium ones
    const splittable = [];
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const rw = r.x2 - r.x1 + 1;
      const rh = r.y2 - r.y1 + 1;
      const area = rw * rh;
      if (area > maxArea) {
        splittable.push({ idx: i, must: true });
      } else if (area >= 6 && rand.next() < 0.45) {
        splittable.push({ idx: i, must: false });
      }
    }
    const mustList = splittable.filter(s => s.must);
    const chosen = mustList.length ? rand.pick(mustList) : (splittable.length ? rand.pick(splittable) : null);
    if (!chosen) break;

    const r = rects[chosen.idx];
    const rw = r.x2 - r.x1 + 1;
    const rh = r.y2 - r.y1 + 1;

    // Collect valid cuts that don't leave a 1x1 rectangle
    const cuts = [];
    for (let cx = r.x1; cx < r.x2; cx++) {
      const leftArea = (cx - r.x1 + 1) * rh;
      const rightArea = (r.x2 - cx) * rh;
      if (leftArea >= 2 && rightArea >= 2) {
        cuts.push({ axis: 'x', pos: cx, weight: rw >= rh ? 2 : 1 });
      }
    }
    for (let cy = r.y1; cy < r.y2; cy++) {
      const topArea = rw * (cy - r.y1 + 1);
      const botArea = rw * (r.y2 - cy);
      if (topArea >= 2 && botArea >= 2) {
        cuts.push({ axis: 'y', pos: cy, weight: rh >= rw ? 2 : 1 });
      }
    }
    if (cuts.length === 0) break;

    const totalW = cuts.reduce((s, c) => s + c.weight, 0);
    let pick = rand.next() * totalW;
    let cut = cuts[0];
    for (const c of cuts) {
      pick -= c.weight;
      if (pick <= 0) { cut = c; break; }
    }

    let a, b;
    if (cut.axis === 'x') {
      a = { x1: r.x1, y1: r.y1, x2: cut.pos, y2: r.y2 };
      b = { x1: cut.pos + 1, y1: r.y1, x2: r.x2, y2: r.y2 };
    } else {
      a = { x1: r.x1, y1: r.y1, x2: r.x2, y2: cut.pos };
      b = { x1: r.x1, y1: cut.pos + 1, x2: r.x2, y2: r.y2 };
    }
    rects.splice(chosen.idx, 1, a, b);
  }

  return rects;
}

/**
 * Deterministically generates a candidate Gartenbeete (Shikaku) puzzle for `seed` and `level`.
 * Uses standard grid dimensions from `levels.js`: 6×8, 8×10, 12×14.
 */
export function shikakuCandidate(seed, level = 0) {
  const { w, h } = levels[level];
  const n = w * h;
  const rand = makeRng(seed);
  const maxArea = level === 0 ? 8 : level === 1 ? 10 : 12;

  const tiling = generateTiling(w, h, rand, maxArea);
  if (tiling.length < 4) return null;

  // Pick one clue cell inside each rectangle, refining clues in stuck rectangles to avoid local symmetry
  const clues = tiling.map((r, id) => {
    const x = rand.int(r.x1, r.x2);
    const y = rand.int(r.y1, r.y2);
    const area = (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1);
    return { id, cell: y * w + x, x, y, area };
  });

  const solution = tiling.map((r, id) => ({ id, x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 }));
  const grid = { w, h, n, clues, solution };

  let res = null;
  for (let pass = 0; pass < 10; pass++) {
    const board = shikakuModel(grid);
    res = deduceShikaku(board);
    if (!res.contradiction && !res.stuck) {
      let matches = true;
      for (let k = 0; k < clues.length; k++) {
        if (!board.placed[k] || rectKey(board.placed[k]) !== rectKey(solution[k])) {
          matches = false;
          break;
        }
      }
      if (matches) break;
    }
    if (pass === 9) return null;
    // Relocate clues inside unplaced rectangles to break local tiling symmetries
    for (let k = 0; k < clues.length; k++) {
      if (board.placed[k]) continue;
      const r = tiling[k];
      const x = rand.int(r.x1, r.x2);
      const y = rand.int(r.y1, r.y2);
      clues[k].x = x;
      clues[k].y = y;
      clues[k].cell = y * w + x;
    }
  }

  const deep = (res.rules.clue_forced_cells ?? 0) + (res.rules.candidate_orphan_prune ?? 0);
  const advanced = (res.rules.cell_single_clue_narrow ?? 0) + deep;
  if (level === 0 && deep > 0) return null;
  if (level === 1 && ((res.rules.cell_single_clue ?? 0) < 2 || advanced < 1)) return null;
  if (level === 2 && (advanced < 3 || deep < 1)) return null;

  return grid;
}

export function shikakuFromRecipe(layout, level = 0, cycle = 0) {
  const base = shikakuCandidate(layout.seed, level);
  if (!base) return null;
  const { w, h, n } = base;
  const horizontal = cycle & 1;
  const vertical = cycle & 2;
  const mapX = x => (horizontal ? w - 1 - x : x);
  const mapY = y => (vertical ? h - 1 - y : y);

  const clues = base.clues.map(c => {
    const x = mapX(c.x);
    const y = mapY(c.y);
    return { id: c.id, cell: y * w + x, x, y, area: c.area };
  });
  const solution = base.solution.map(r => {
    const xa = mapX(r.x1), xb = mapX(r.x2);
    const ya = mapY(r.y1), yb = mapY(r.y2);
    return {
      id: r.id,
      x1: Math.min(xa, xb),
      y1: Math.min(ya, yb),
      x2: Math.max(xa, xb),
      y2: Math.max(ya, yb),
    };
  });
  return { w, h, n, clues, solution };
}

export function shikakuPuzzle(day, level = 0) {
  const layout = dailyRecipe('shikaku', day, level);
  return layout ? shikakuFromRecipe(layout, level, 0) : null;
}

export function shikakuError(grid, playerRects) {
  const { w, h, clues, solution } = grid;
  const clueAt = new Int16Array(w * h).fill(-1);
  clues.forEach((c, i) => { clueAt[c.cell] = i; });

  // 1. Check overlapping rectangles
  for (let i = 0; i < playerRects.length; i++) {
    for (let j = i + 1; j < playerRects.length; j++) {
      if (rectsOverlap(playerRects[i], playerRects[j])) {
        return {
          rect: playerRects[i],
          message: 'Zwei Gartenbeete dürfen sich nicht überlappen.',
        };
      }
    }
  }

  // 2. Check each rectangle's clue count and area
  for (const r of playerRects) {
    const inside = [];
    for (let y = r.y1; y <= r.y2; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        const ci = clueAt[y * w + x];
        if (ci !== -1) inside.push(ci);
      }
    }
    const area = (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1);
    if (inside.length === 0) {
      return { rect: r, message: 'Jedes Beet muss genau eine Zahl enthalten.' };
    }
    if (inside.length > 1) {
      return { rect: r, message: 'Ein Beet darf nur eine einzige Zahl enthalten.' };
    }
    const clue = clues[inside[0]];
    if (area !== clue.area) {
      return {
        rect: r,
        message: `Dieses Beet hat die Fläche ${area}, braucht aber genau ${clue.area} Felder.`,
      };
    }
    if (rectKey(r) !== rectKey(solution[inside[0]])) {
      return {
        rect: r,
        message: `Das Beet mit der Zahl ${clue.area} führt an dieser Stelle zu einem Widerspruch.`,
      };
    }
  }

  return null;
}

export function isShikakuSolved(grid, playerRects) {
  const { w, h, n, clues } = grid;
  if (playerRects.length !== clues.length) return false;
  const covered = new Int16Array(n).fill(-1);
  const clueAt = new Int16Array(n).fill(-1);
  clues.forEach((c, i) => { clueAt[c.cell] = i; });

  for (let i = 0; i < playerRects.length; i++) {
    const r = playerRects[i];
    if (r.x1 < 0 || r.y1 < 0 || r.x2 >= w || r.y2 >= h || r.x1 > r.x2 || r.y1 > r.y2) return false;
    let foundClue = -1;
    const area = (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1);
    for (let y = r.y1; y <= r.y2; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        const idx = y * w + x;
        if (covered[idx] !== -1) return false;
        covered[idx] = i;
        if (clueAt[idx] !== -1) {
          if (foundClue !== -1) return false;
          foundClue = clueAt[idx];
        }
      }
    }
    if (foundClue === -1 || clues[foundClue].area !== area) return false;
  }

  for (let i = 0; i < n; i++) {
    if (covered[i] === -1) return false;
  }
  return true;
}
