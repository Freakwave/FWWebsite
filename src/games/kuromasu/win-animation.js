import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';
import { kuromasuOrtho } from './deductions.js';

/**
 * Finds shortest meadow paths between sheep clue cells along the connected
 * open meadow, plus coordinates of all hay bales for the win animation.
 */
export function buildKuromasuMeadowPaths(grid) {
  const { w, h, n, clues, solution } = grid;
  const bales = [];
  const clueCells = [];
  for (let i = 0; i < n; i++) {
    if (solution[i] === 1) bales.push({ cell: i, x: i % w, y: Math.floor(i / w) });
    else if (clues[i] > 0) clueCells.push(i);
  }

  const shortestPath = (start, goal) => {
    const prev = new Int32Array(n).fill(-1);
    const visited = new Uint8Array(n);
    const queue = [start];
    visited[start] = 1;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (cur === goal) break;
      for (const nb of kuromasuOrtho(w, h, cur)) {
        if (!visited[nb] && solution[nb] === 0) {
          visited[nb] = 1;
          prev[nb] = cur;
          queue.push(nb);
        }
      }
    }
    if (!visited[goal]) return null;
    const path = [];
    for (let cur = goal; cur !== -1; cur = prev[cur]) path.push(cur);
    path.reverse();
    return path;
  };

  const paths = [];
  if (clueCells.length >= 2) {
    const walkerCount = Math.min(4, Math.max(2, Math.floor(clueCells.length / 4)));
    for (let k = 0; k < walkerCount; k++) {
      const a = clueCells[Math.floor((k * clueCells.length) / walkerCount)];
      const b = clueCells[Math.floor(((k + 1) * clueCells.length) / walkerCount) % clueCells.length];
      if (a === b) continue;
      const p = shortestPath(a, b);
      if (p && p.length >= 2) {
        paths.push(p.map(idx => ({ x: idx % w, y: Math.floor(idx / w) })));
      }
    }
  }

  return { bales, paths };
}

function createMiniSheep() {
  const g = svgEl('g', { class: 'kuromasu-win-sheep' });
  g.appendChild(svgEl('ellipse', { cx: 0, cy: 13, rx: 14, ry: 4.5, fill: '#2c5b2a', opacity: '0.28' }));
  g.appendChild(svgEl('circle', { cx: -8, cy: 1, r: 9.5, fill: '#ffffff', stroke: '#556b4f', 'stroke-width': 2 }));
  g.appendChild(svgEl('circle', { cx: 6, cy: 1, r: 9.5, fill: '#ffffff', stroke: '#556b4f', 'stroke-width': 2 }));
  g.appendChild(svgEl('circle', { cx: -1, cy: -5, r: 10, fill: '#ffffff', stroke: '#556b4f', 'stroke-width': 2 }));
  g.appendChild(svgEl('circle', { cx: -1, cy: 1, r: 10, fill: '#ffffff' }));
  g.appendChild(svgEl('ellipse', { cx: 12, cy: -2, rx: 6.5, ry: 5.5, fill: '#3a332d' }));
  g.appendChild(svgEl('ellipse', { cx: 9, cy: -8, rx: 3.6, ry: 2, transform: 'rotate(-25 9 -8)', fill: '#3a332d' }));
  g.appendChild(svgEl('circle', { cx: 14, cy: -3.2, r: 1.4, fill: '#ffffff' }));
  g.appendChild(svgEl('circle', { cx: 14.4, cy: -3.2, r: 0.7, fill: '#1f1b18' }));
  return g;
}

export function startKuromasuWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const CELL = 100;
  const vbW = grid.w * CELL;
  const vbH = grid.h * CELL;

  const overlay = svgEl('svg', {
    class: 'kuromasu-win-overlay',
    viewBox: `0 0 ${vbW} ${vbH}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const { bales, paths } = buildKuromasuMeadowPaths(grid);

  // Soft golden straw wisps floating gently over the hay bales
  const wispLayer = svgEl('g', { class: 'kuromasu-win-wisps' });
  const wisps = [];
  const wispCount = Math.min(12, Math.max(4, bales.length));
  for (let i = 0; i < wispCount; i++) {
    const b = bales[i % bales.length];
    if (!b) break;
    const straw = svgEl('rect', {
      class: 'kuromasu-win-wisp',
      width: 12,
      height: 3.4,
      rx: 1.7,
      fill: '#f7cf54',
      stroke: '#b87c18',
      'stroke-width': 0.8,
    });
    wispLayer.appendChild(straw);
    wisps.push({
      el: straw,
      bx: (b.x + 0.5) * CELL,
      by: (b.y + 0.5) * CELL,
      phase: i * 1.15,
      speed: reduced ? 0.28 : 0.85 + (i % 3) * 0.18,
    });
  }
  overlay.appendChild(wispLayer);

  // Cheerful sheep hopping back and forth along the connected meadow paths
  const sheepLayer = svgEl('g', { class: 'kuromasu-win-flock' });
  const walkers = paths.map((pts, idx) => {
    const el = createMiniSheep();
    sheepLayer.appendChild(el);
    return {
      el,
      pts,
      phase: idx * 0.7,
      speed: reduced ? 0.55 : 1.55 + (idx % 2) * 0.25,
    };
  });
  overlay.appendChild(sheepLayer);

  boardEl.appendChild(overlay);

  let raf = 0;
  let stopped = false;
  const start = performance.now();

  const tick = now => {
    if (stopped) return;
    const t = Math.max(0, (now - start) / 1000);

    for (const wItem of wisps) {
      const x = wItem.bx + Math.sin(t * wItem.speed + wItem.phase) * 26;
      const y = wItem.by - ((t * (reduced ? 10 : 28) + wItem.phase * 14) % 62) + 18;
      const rot = Math.sin(t * (reduced ? 0.9 : 2.6) + wItem.phase) * 28;
      const op = reduced ? 0.7 : 0.4 + 0.55 * Math.abs(Math.sin(t * 1.7 + wItem.phase));
      wItem.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
      wItem.el.setAttribute('opacity', op.toFixed(2));
    }

    for (const walker of walkers) {
      const segs = walker.pts.length - 1;
      if (segs <= 0) continue;
      const span = segs * 2;
      const cycle = ((t * walker.speed + walker.phase) % span + span) % span;
      const forward = cycle <= segs;
      const dist = forward ? cycle : span - cycle;
      const segIdx = Math.max(0, Math.min(segs - 1, Math.floor(dist)));
      const frac = dist - segIdx;
      const p0 = walker.pts[segIdx];
      const p1 = walker.pts[segIdx + 1];
      const x = (p0.x + (p1.x - p0.x) * frac + 0.5) * CELL;
      const hop = reduced ? Math.sin(frac * Math.PI) * 5 : Math.sin(frac * Math.PI) * 16;
      const y = (p0.y + (p1.y - p0.y) * frac + 0.5) * CELL - hop;
      const dir = p1.x < p0.x ? -1 : 1;
      walker.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${dir} 1)`);
    }

    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(raf);
    overlay.remove();
  });
}
