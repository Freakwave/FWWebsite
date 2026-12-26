import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

export function buildAkariLanternBeams(grid) {
  const { w, h, n, walls, solution } = grid;
  const lanterns = [];
  for (let i = 0; i < n; i++) {
    if (walls[i] !== -2 || solution[i] !== 1) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    let xMin = x, xMax = x, yMin = y, yMax = y;
    while (xMin > 0 && walls[y * w + (xMin - 1)] === -2) xMin--;
    while (xMax < w - 1 && walls[y * w + (xMax + 1)] === -2) xMax++;
    while (yMin > 0 && walls[(yMin - 1) * w + x] === -2) yMin--;
    while (yMax < h - 1 && walls[(yMax + 1) * w + x] === -2) yMax++;
    lanterns.push({ cell: i, x, y, xMin, xMax, yMin, yMax });
  }
  return lanterns;
}

export function startAkariWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const CELL = 100;
  const vbW = grid.w * CELL;
  const vbH = grid.h * CELL;

  const overlay = svgEl('svg', {
    class: 'akari-win-overlay',
    viewBox: `0 0 ${vbW} ${vbH}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const defs = svgEl('defs');
  const haloGrad = svgEl('radialGradient', { id: 'akariWinGlow' });
  haloGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#fff9d1', 'stop-opacity': '0.95' }));
  haloGrad.appendChild(svgEl('stop', { offset: '50%', 'stop-color': '#ffcf5c', 'stop-opacity': '0.45' }));
  haloGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#f39c2b', 'stop-opacity': '0' }));
  defs.appendChild(haloGrad);
  overlay.appendChild(defs);

  const lanterns = buildAkariLanternBeams(grid);

  // Soft golden cross-beams for every lantern
  const beamLayer = svgEl('g', { class: 'akari-win-beams' });
  lanterns.forEach((l, idx) => {
    const cx = (l.x + 0.5) * CELL;
    const cy = (l.y + 0.5) * CELL;
    const delay = `${Math.min(idx * 65, 600)}ms`;
    if (l.xMax > l.xMin) {
      const hBeam = svgEl('line', {
        class: 'akari-win-beam',
        x1: l.xMin * CELL + 16,
        y1: cy,
        x2: (l.xMax + 1) * CELL - 16,
        y2: cy,
      });
      hBeam.style.animationDelay = delay;
      beamLayer.appendChild(hBeam);
    }
    if (l.yMax > l.yMin) {
      const vBeam = svgEl('line', {
        class: 'akari-win-beam',
        x1: cx,
        y1: l.yMin * CELL + 16,
        x2: cx,
        y2: (l.yMax + 1) * CELL - 16,
      });
      vBeam.style.animationDelay = delay;
      beamLayer.appendChild(vBeam);
    }
  });
  overlay.appendChild(beamLayer);

  // Warm flickering lantern halos
  const haloLayer = svgEl('g', { class: 'akari-win-halos' });
  const halos = [];
  lanterns.forEach((l, idx) => {
    const cx = (l.x + 0.5) * CELL;
    const cy = (l.y + 0.5) * CELL;
    const g = svgEl('g', { class: 'akari-win-halo', transform: `translate(${cx} ${cy})` });
    g.appendChild(svgEl('circle', { r: 46, fill: 'url(#akariWinGlow)' }));
    g.appendChild(svgEl('circle', { r: 10, fill: '#fffdf0', opacity: '0.78' }));
    haloLayer.appendChild(g);
    halos.push({ el: g, cx, cy, phase: idx * 0.9 });
  });
  overlay.appendChild(haloLayer);

  // Floating warm light motes
  const moteLayer = svgEl('g', { class: 'akari-win-motes' });
  const motes = [];
  const moteCount = Math.min(12, Math.max(5, lanterns.length));
  for (let i = 0; i < moteCount; i++) {
    const l = lanterns[i % lanterns.length];
    if (!l) break;
    const dot = svgEl('circle', { class: 'akari-win-mote', r: 3.5, fill: '#fff8c7' });
    moteLayer.appendChild(dot);
    motes.push({
      el: dot,
      bx: (l.x + 0.5) * CELL,
      by: (l.y + 0.5) * CELL,
      phase: i * 1.3,
      speed: reduced ? 0.25 : 0.75 + (i % 3) * 0.15,
    });
  }
  overlay.appendChild(moteLayer);

  boardEl.appendChild(overlay);

  let raf = 0;
  let stopped = false;
  const start = performance.now();

  const tick = now => {
    if (stopped) return;
    const t = (now - start) / 1000;
    for (const hItem of halos) {
      const s = reduced
        ? 0.97 + 0.04 * Math.sin(t * 0.9 + hItem.phase)
        : 0.92 + 0.12 * Math.sin(t * 2.4 + hItem.phase);
      hItem.el.setAttribute('transform', `translate(${hItem.cx} ${hItem.cy}) scale(${s.toFixed(3)})`);
    }
    for (const m of motes) {
      const x = m.bx + Math.sin(t * m.speed + m.phase) * 20;
      const y = m.by - ((t * (reduced ? 10 : 28) + m.phase * 15) % 68) + 22;
      const op = reduced ? 0.72 : (0.35 + 0.65 * Math.abs(Math.sin(t * 1.8 + m.phase)));
      m.el.setAttribute('cx', x.toFixed(1));
      m.el.setAttribute('cy', y.toFixed(1));
      m.el.setAttribute('opacity', op.toFixed(2));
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
