import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

export function buildShikakuBloomCenters(grid) {
  return grid.solution.map((r, idx) => ({
    id: r.id ?? idx,
    cx: (r.x1 + r.x2 + 1) / 2,
    cy: (r.y1 + r.y2 + 1) / 2,
    w: r.x2 - r.x1 + 1,
    h: r.y2 - r.y1 + 1,
    kind: idx % 4, // 0: sunflower, 1: lavender, 2: strawberry, 3: daisy
  }));
}

function createFlowerMotif(kind, cx, cy) {
  const g = svgEl('g', { class: 'shikaku-win-bloom', transform: `translate(${cx} ${cy})` });
  if (kind === 0) {
    // Sunflower
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      g.appendChild(svgEl('ellipse', {
        cx: (Math.cos(ang) * 11).toFixed(1),
        cy: (Math.sin(ang) * 11).toFixed(1),
        rx: 5.5,
        ry: 3.2,
        fill: '#ffca3a',
        transform: `rotate(${a * 45} ${(Math.cos(ang) * 11).toFixed(1)} ${(Math.sin(ang) * 11).toFixed(1)})`,
      }));
    }
    g.appendChild(svgEl('circle', { r: 7, fill: '#7c4a1d' }));
  } else if (kind === 1) {
    // Lavender sprig
    g.appendChild(svgEl('line', { x1: 0, y1: 14, x2: 0, y2: -10, stroke: '#4d8a4b', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
    for (const [dx, dy] of [[-4, -8], [4, -6], [-4, -2], [4, 0], [0, -13]]) {
      g.appendChild(svgEl('circle', { cx: dx, cy: dy, r: 3.6, fill: '#9466cc' }));
    }
  } else if (kind === 2) {
    // Strawberry
    g.appendChild(svgEl('path', { d: 'M0 -8 C9 -8 10 4 0 12 C-10 4 -9 -8 0 -8 Z', fill: '#e04f4f' }));
    g.appendChild(svgEl('path', { d: 'M-6 -7 L0 -12 L6 -7 L2 -5 L-2 -5 Z', fill: '#3f8a42' }));
    g.appendChild(svgEl('circle', { cx: -3, cy: -1, r: 1.1, fill: '#ffe79e' }));
    g.appendChild(svgEl('circle', { cx: 3, cy: 1, r: 1.1, fill: '#ffe79e' }));
    g.appendChild(svgEl('circle', { cx: 0, cy: 5, r: 1.1, fill: '#ffe79e' }));
  } else {
    // Daisy
    for (let a = 0; a < 6; a++) {
      const ang = (a * Math.PI) / 3;
      g.appendChild(svgEl('ellipse', {
        cx: (Math.cos(ang) * 9).toFixed(1),
        cy: (Math.sin(ang) * 9).toFixed(1),
        rx: 5,
        ry: 3,
        fill: '#ffffff',
        stroke: '#d8e3cf',
        'stroke-width': 0.8,
        transform: `rotate(${a * 60} ${(Math.cos(ang) * 9).toFixed(1)} ${(Math.sin(ang) * 9).toFixed(1)})`,
      }));
    }
    g.appendChild(svgEl('circle', { r: 4.5, fill: '#f6b93b' }));
  }
  return g;
}

export function startShikakuWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const CELL = 100;
  const vbW = grid.w * CELL;
  const vbH = grid.h * CELL;

  const overlay = svgEl('svg', {
    class: 'shikaku-win-overlay',
    viewBox: `0 0 ${vbW} ${vbH}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const blooms = buildShikakuBloomCenters(grid);
  const bloomLayer = svgEl('g', { class: 'shikaku-win-blooms' });
  blooms.forEach((b, idx) => {
    // Offset bloom slightly toward corner of bed so it doesn't obscure the number clue
    const cx = b.cx * CELL + (b.w > 1 ? 18 : 0);
    const cy = b.cy * CELL - (b.h > 1 ? 14 : 0);
    const flower = createFlowerMotif(b.kind, cx, cy);
    flower.style.animationDelay = `${Math.min(idx * 55, 650)}ms`;
    bloomLayer.appendChild(flower);
  });
  overlay.appendChild(bloomLayer);

  // Drifting garden butterflies
  const butterflyLayer = svgEl('g', { class: 'shikaku-win-butterflies' });
  const butterflies = [];
  const colors = ['#ffae42', '#7cc6fe', '#f78fb3'];
  for (let i = 0; i < 3; i++) {
    const g = svgEl('g', { class: 'shikaku-win-butterfly' });
    const col = colors[i % colors.length];
    g.appendChild(svgEl('ellipse', { cx: -6, cy: -3, rx: 7, ry: 5, fill: col, opacity: '0.9' }));
    g.appendChild(svgEl('ellipse', { cx: 6, cy: -3, rx: 7, ry: 5, fill: col, opacity: '0.9' }));
    g.appendChild(svgEl('ellipse', { cx: -5, cy: 4, rx: 4.5, ry: 3.5, fill: col, opacity: '0.78' }));
    g.appendChild(svgEl('ellipse', { cx: 5, cy: 4, rx: 4.5, ry: 3.5, fill: col, opacity: '0.78' }));
    g.appendChild(svgEl('rect', { x: -1.2, y: -6, width: 2.4, height: 12, rx: 1, fill: '#4a3728' }));
    butterflyLayer.appendChild(g);
    butterflies.push({
      el: g,
      cx: vbW * (0.25 + i * 0.25),
      cy: vbH * (0.3 + (i % 2) * 0.32),
      rx: vbW * 0.22,
      ry: vbH * 0.2,
      phase: i * 2.1,
      speed: reduced ? 0.22 : 0.65 + i * 0.12,
    });
  }
  overlay.appendChild(butterflyLayer);

  boardEl.appendChild(overlay);

  let raf = 0;
  let stopped = false;
  const start = performance.now();

  const tick = now => {
    if (stopped) return;
    const t = (now - start) / 1000;
    for (const b of butterflies) {
      const x = Math.max(24, Math.min(vbW - 24, b.cx + Math.sin(t * b.speed + b.phase) * b.rx));
      const y = Math.max(24, Math.min(vbH - 24, b.cy + Math.sin(t * b.speed * 1.4 + b.phase) * b.ry));
      const tilt = Math.cos(t * b.speed + b.phase) * 16;
      const flap = reduced ? 1 : 0.78 + 0.22 * Math.abs(Math.sin(t * 7 + b.phase));
      b.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${flap.toFixed(2)} 1)`);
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
