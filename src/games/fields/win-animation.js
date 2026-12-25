import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

/**
 * Extracts solved Farbfelder regions, staggered wave order, inter-field shoreline
 * border path, and lists of green (wheat) and blue (water) cells.
 */
export function buildFieldsRegions(grid) {
  const { w, h, solution, clues = [] } = grid;
  const n = w * h;
  if (!solution?.length || solution.length !== n) return null;

  const clueCells = new Set(clues.map(c => c.cell));
  const visited = new Uint8Array(n);
  const regions = [];

  for (let i = 0; i < n; i++) {
    if (visited[i] || !solution[i]) continue;
    const color = solution[i];
    const queue = [i];
    visited[i] = 1;
    const cells = [];
    while (queue.length) {
      const cur = queue.pop();
      cells.push(cur);
      const x = cur % w;
      const y = Math.floor(cur / w);
      if (y > 0 && !visited[cur - w] && solution[cur - w] === color) { visited[cur - w] = 1; queue.push(cur - w); }
      if (x < w - 1 && !visited[cur + 1] && solution[cur + 1] === color) { visited[cur + 1] = 1; queue.push(cur + 1); }
      if (y < h - 1 && !visited[cur + w] && solution[cur + w] === color) { visited[cur + w] = 1; queue.push(cur + w); }
      if (x > 0 && !visited[cur - 1] && solution[cur - 1] === color) { visited[cur - 1] = 1; queue.push(cur - 1); }
    }
    const sx = cells.reduce((sum, c) => sum + (c % w), 0) / cells.length;
    const sy = cells.reduce((sum, c) => sum + Math.floor(c / w), 0) / cells.length;
    regions.push({
      color,
      cells,
      score: sx + sy,
      centroid: [(sx + 0.5) * 48, (sy + 0.5) * 48],
    });
  }

  if (!regions.length) return null;

  regions.sort((a, b) => a.score - b.score || a.cells[0] - b.cells[0]);
  const cellStep = new Map();
  regions.forEach((region, idx) => {
    for (const cell of region.cells) cellStep.set(cell, idx);
  });

  // Build shoreline border segments between orthogonally adjacent cells of different colors.
  const borderSegs = [];
  const wheatCells = [];
  const waterCells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const step = cellStep.get(i) ?? 0;
      if (solution[i] === 'G') {
        wheatCells.push({ cell: i, x, y, step, isClue: clueCells.has(i) });
      } else if (solution[i] === 'B') {
        waterCells.push({ cell: i, x, y, step });
      }
      if (x + 1 < w && solution[i] !== solution[i + 1]) {
        borderSegs.push(`M${(x + 1) * 48} ${y * 48}V${(y + 1) * 48}`);
      }
      if (y + 1 < h && solution[i] !== solution[i + w]) {
        borderSegs.push(`M${x * 48} ${(y + 1) * 48}H${(x + 1) * 48}`);
      }
    }
  }

  return {
    regions,
    cellStep,
    borderPathD: borderSegs.join(' '),
    wheatCells,
    waterCells,
  };
}

function createWheatStalkMarkup(scale = 1, lean = 0) {
  return `
    <g transform="scale(${scale.toFixed(2)}) rotate(${lean})">
      <path d="M0 0 Q1.5 -10 0 -22" stroke="#c8d964" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      <path d="M0 -8 Q-4.5 -12 -5.5 -16" stroke="#8fd472" stroke-width="1.3" stroke-linecap="round" fill="none"/>
      <path d="M0 -11 Q4.5 -15 5 -18.5" stroke="#8fd472" stroke-width="1.3" stroke-linecap="round" fill="none"/>
      <ellipse cx="-2.4" cy="-19" rx="2" ry="3.4" transform="rotate(-24 -2.4 -19)" fill="#f3be42"/>
      <ellipse cx="2.4" cy="-20.5" rx="2" ry="3.4" transform="rotate(24 2.4 -20.5)" fill="#f9d25c"/>
      <ellipse cx="-2.3" cy="-24" rx="1.9" ry="3.3" transform="rotate(-22 -2.3 -24)" fill="#fad96e"/>
      <ellipse cx="2.3" cy="-25.5" rx="1.9" ry="3.3" transform="rotate(22 2.3 -25.5)" fill="#ffe484"/>
      <ellipse cx="0" cy="-29.5" rx="1.7" ry="3.4" fill="#ffeb99"/>
      <path d="M-1.5 -31 L-3.5 -36 M0 -32.5 L0 -37.5 M1.5 -31 L3.5 -36" stroke="#fff3be" stroke-width=".9" stroke-linecap="round" opacity=".85"/>
    </g>
  `;
}

/**
 * Starts the Farbfelder win animation: golden wheat sprouts out of every green
 * field and sways gently in the wind while blue fields become gently moving water.
 */
export function startFieldsWinAnimation(gridEl, grid) {
  stopWinAnimation();
  const data = buildFieldsRegions(grid);
  if (!data || !gridEl) return;

  const { w, h } = grid;
  const W = w * 48;
  const H = h * 48;
  gridEl.querySelector('.win-overlay')?.remove();

  const overlay = svgEl('svg', {
    class: 'win-overlay fields-win-overlay',
    viewBox: `0 0 ${W} ${H}`,
    'aria-hidden': 'true',
  });

  // Clip path covering all blue (water) cells so wave motion stays cleanly inside water fields.
  const defs = svgEl('defs');
  const waterClip = svgEl('clipPath', { id: 'fieldsWaterClip' });
  for (const { x, y } of data.waterCells) {
    waterClip.append(svgEl('rect', { x: x * 48, y: y * 48, width: 48, height: 48 }));
  }
  defs.innerHTML = `
    <linearGradient id="fieldsWaterTint" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8be9ff" stop-opacity=".34"/>
      <stop offset="55%" stop-color="#38b6e6" stop-opacity=".18"/>
      <stop offset="100%" stop-color="#198ec8" stop-opacity=".3"/>
    </linearGradient>
  `;
  defs.append(waterClip);

  // Layer 1: Gentle moving water waves clipped to blue fields.
  const waterLayer = svgEl('g', {
    class: 'fields-water-layer',
    'clip-path': 'url(#fieldsWaterClip)',
  });
  waterLayer.append(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#fieldsWaterTint)' }));

  const buildWaveStrip = (yOffset, stepY, amp, wavelength) => {
    const segs = [];
    for (let y = yOffset; y < H + stepY; y += stepY) {
      let d = `M${-wavelength} ${y}`;
      for (let x = -wavelength; x < W + wavelength * 2; x += wavelength) {
        const mid = x + wavelength / 2;
        const end = x + wavelength;
        d += ` Q${(x + wavelength * 0.25).toFixed(1)} ${(y - amp).toFixed(1)} ${mid.toFixed(1)} ${y}`;
        d += ` Q${(x + wavelength * 0.75).toFixed(1)} ${(y + amp).toFixed(1)} ${end.toFixed(1)} ${y}`;
      }
      segs.push(d);
    }
    return segs.join(' ');
  };

  const waveSlow = svgEl('path', {
    class: 'fields-water-wave wave-a',
    d: buildWaveStrip(13, 24, 3.2, 48),
  });
  const waveFast = svgEl('path', {
    class: 'fields-water-wave wave-b',
    d: buildWaveStrip(25, 24, 2.4, 48),
  });
  const waterGlints = svgEl('g', { class: 'fields-water-glints' });
  for (const { x, y, step } of data.waterCells) {
    if ((x + y) % 2 === 0) {
      const glint = svgEl('path', {
        class: 'fields-water-glint',
        d: `M${x * 48 + 11} ${y * 48 + 18} q7 -2.5 14 0`,
      });
      glint.style.setProperty('--glint-delay', `${((x * 310 + y * 190 + step * 70) % 2600)}ms`);
      waterGlints.append(glint);
    }
  }
  waterLayer.append(waveSlow, waveFast, waterGlints);

  // Layer 2: Crisp shoreline borders separating green wheat fields and blue water.
  const borderPath = svgEl('path', {
    class: 'fields-win-borders',
    d: data.borderPathD,
  });

  // Layer 3: Sprouting wheat stalks swaying gently in the wind on every green cell.
  const wheatLayer = svgEl('g', { class: 'fields-wheat-layer' });
  const wheatParts = [];
  for (const { x, y, step, isClue } of data.wheatCells) {
    const cx = x * 48;
    const cy = y * 48;
    // On clue cells, place flanking stalks on the left/right edges so the clue number stays crisp.
    const stalks = isClue
      ? [
          { dx: 9, dy: 45, scale: 0.76, lean: -8 },
          { dx: 39, dy: 45, scale: 0.76, lean: 8 },
        ]
      : [
          { dx: 12, dy: 45, scale: 0.88, lean: -6 },
          { dx: 24, dy: 46, scale: 1.0, lean: 0 },
          { dx: 36, dy: 45, scale: 0.86, lean: 6 },
        ];
    for (let s = 0; s < stalks.length; s++) {
      const { dx, dy, scale, lean } = stalks[s];
      const growDelay = step * 55 + s * 65;
      const windDelay = -((x * 210 + y * 130 + s * 110) % 3200);
      wheatParts.push(
        `<g transform="translate(${cx + dx} ${cy + dy})">` +
          `<g class="wheat-sprout" style="--grow-delay:${growDelay}ms">` +
            `<g class="wheat-sway" style="--wind-delay:${windDelay}ms">` +
              createWheatStalkMarkup(scale, lean) +
            `</g>` +
          `</g>` +
        `</g>`
      );
    }
  }
  wheatLayer.innerHTML = wheatParts.join('');

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (reduced) overlay.classList.add('reduced-motion');
  overlay.append(defs, waterLayer, borderPath, wheatLayer);
  gridEl.append(overlay);

  // Clean up overlay cleanly if animation is stopped.
  setActiveStop(() => {
    overlay.classList.add('paused');
  });
}
