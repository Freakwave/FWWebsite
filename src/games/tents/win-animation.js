import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

export function buildTentGlowPoints(grid) {
  const tents = [];
  for (let i = 0; i < grid.n; i++) {
    if (grid.solution[i] === 1) {
      tents.push({
        cell: i,
        x: (i % grid.w) + 0.5,
        y: Math.floor(i / grid.w) + 0.5,
      });
    }
  }
  return tents;
}

export function startTentsWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const CELL = 100;
  const vbW = grid.w * CELL;
  const vbH = grid.h * CELL;

  const overlay = svgEl('svg', {
    class: 'win-overlay tents-win-overlay',
    viewBox: `0 0 ${vbW} ${vbH}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const defs = svgEl('defs');
  const grad = svgEl('radialGradient', { id: 'tentLanternGlow' });
  grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#fff4b8', 'stop-opacity': '0.95' }));
  grad.appendChild(svgEl('stop', { offset: '45%', 'stop-color': '#ffb648', 'stop-opacity': '0.52' }));
  grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#ff8b2b', 'stop-opacity': '0' }));
  defs.appendChild(grad);
  overlay.appendChild(defs);

  const tents = buildTentGlowPoints(grid);
  const glowGroup = svgEl('g', { class: 'tents-win-glows' });
  tents.forEach((t, idx) => {
    const cx = t.x * CELL;
    const cy = t.y * CELL + 6;
    const halo = svgEl('circle', {
      class: 'tents-win-halo',
      cx,
      cy,
      r: 44,
      fill: 'url(#tentLanternGlow)',
    });
    halo.style.animationDelay = `${(idx % 6) * 140}ms`;
    glowGroup.appendChild(halo);

    // Warm glowing doorway lantern triangle inside each tent
    const door = svgEl('polygon', {
      class: 'tents-win-door',
      points: `${cx},${cy - 8} ${cx - 11},${cy + 22} ${cx + 11},${cy + 22}`,
      fill: '#ffe999',
    });
    door.style.animationDelay = `${(idx % 6) * 140}ms`;
    glowGroup.appendChild(door);
  });
  overlay.appendChild(glowGroup);

  // Drifting fireflies across the pine clearing
  const fireflyCount = Math.min(14, Math.max(6, tents.length));
  const fireflies = [];
  const flyLayer = svgEl('g', { class: 'tents-win-fireflies' });
  for (let i = 0; i < fireflyCount; i++) {
    const base = tents[i % tents.length] ?? { x: grid.w / 2, y: grid.h / 2 };
    const g = svgEl('g', { class: 'tents-win-firefly' });
    g.appendChild(svgEl('circle', { r: 9, fill: 'url(#tentLanternGlow)' }));
    g.appendChild(svgEl('circle', { r: 3.4, fill: '#fff8c7' }));
    flyLayer.appendChild(g);
    fireflies.push({
      el: g,
      bx: base.x * CELL,
      by: base.y * CELL,
      rx: 28 + ((i * 19) % 42),
      ry: 24 + ((i * 13) % 34),
      phase: i * 1.15,
      speed: (reduced ? 0.25 : 0.75) + (i % 4) * (reduced ? 0.04 : 0.14),
    });
  }
  overlay.appendChild(flyLayer);

  boardEl.appendChild(overlay);

  let raf = 0;
  let stopped = false;
  const start = performance.now();

  const tick = now => {
    if (stopped) return;
    const t = (now - start) / 1000;
    for (const f of fireflies) {
      const x = Math.max(12, Math.min(vbW - 12, f.bx + Math.sin(t * f.speed + f.phase) * f.rx));
      const y = Math.max(12, Math.min(vbH - 12, f.by + Math.cos(t * f.speed * 0.8 + f.phase) * f.ry));
      const op = reduced ? 0.78 : (0.45 + 0.55 * Math.sin(t * 2.4 + f.phase));
      f.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      f.el.setAttribute('opacity', op.toFixed(2));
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
