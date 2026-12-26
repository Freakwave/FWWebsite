import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

const CELL = 100;
const BED_KIND_COUNT = 6; // Matches BED_PALETTE in board.js: 0 daisy/herb, 1 lavender, 2 sunflower, 3 strawberry, 4 blueberry/mint, 5 marigold

function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function buildShikakuBloomCenters(grid) {
  const clueAt = new Int16Array(grid.n ?? grid.w * grid.h).fill(-1);
  (grid.clues ?? []).forEach((c, i) => { clueAt[c.cell] = i; });

  return grid.solution.map((r, idx) => {
    let clueIdx = -1;
    let clueCell = -1;
    for (let y = r.y1; y <= r.y2; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        const ci = clueAt[y * grid.w + x];
        if (ci !== -1) {
          clueIdx = ci;
          clueCell = y * grid.w + x;
        }
      }
    }
    const kind = (clueIdx !== -1 ? clueIdx : idx) % BED_KIND_COUNT;
    return {
      id: r.id ?? idx,
      x1: r.x1,
      y1: r.y1,
      x2: r.x2,
      y2: r.y2,
      cx: (r.x1 + r.x2 + 1) / 2,
      cy: (r.y1 + r.y2 + 1) / 2,
      w: r.x2 - r.x1 + 1,
      h: r.y2 - r.y1 + 1,
      clueCell,
      clueX: clueCell !== -1 ? clueCell % grid.w : -1,
      clueY: clueCell !== -1 ? Math.floor(clueCell / grid.w) : -1,
      kind,
    };
  });
}

const BED_THEMES = [
  // 0: Sage / Herb & Daisy meadow
  { base: '#4a8d42', dark: '#387431', mid: '#5ca34e', light: '#79be63' },
  // 1: Lavender field
  { base: '#4f7b52', dark: '#3c633f', mid: '#629064', light: '#7ca87c' },
  // 2: Sunflower field
  { base: '#42803a', dark: '#31662b', mid: '#549646', light: '#70b25a' },
  // 3: Strawberry patch
  { base: '#387836', dark: '#285e27', mid: '#488f42', light: '#63ab55' },
  // 4: Mint & Blueberry patch
  { base: '#317669', dark: '#225d52', mid: '#408f80', light: '#5cae9d' },
  // 5: Marigold field
  { base: '#467e3a', dark: '#35662b', mid: '#589447', light: '#72b05a' },
];

function appendFoliageBase(group, bed, theme, rand) {
  const bx = bed.x1 * CELL;
  const by = bed.y1 * CELL;
  const bw = bed.w * CELL;
  const bh = bed.h * CELL;

  // Solid lush canopy ground so no empty pastel patches show through
  group.appendChild(svgEl('rect', {
    x: bx,
    y: by,
    width: bw,
    height: bh,
    fill: theme.base,
  }));

  // Dense overlapping leaf mounds across every cell
  const shades = [theme.dark, theme.mid, theme.light];
  const foliage = svgEl('g', { class: 'shikaku-win-foliage' });
  for (let y = bed.y1; y <= bed.y2; y++) {
    for (let x = bed.x1; x <= bed.x2; x++) {
      for (let k = 0; k < 10; k++) {
        const px = x * CELL + (k % 3) * 34 + (rand() - 0.5) * 28;
        const py = y * CELL + Math.floor(k / 3) * 34 + (rand() - 0.5) * 28;
        const r = 20 + rand() * 16;
        foliage.appendChild(svgEl('circle', {
          cx: px.toFixed(1),
          cy: py.toFixed(1),
          r: r.toFixed(1),
          fill: shades[Math.floor(rand() * shades.length)],
          opacity: (0.55 + rand() * 0.35).toFixed(2),
        }));
      }
    }
  }
  // Subtle darker inner edge shadow for raised garden-bed depth
  foliage.appendChild(svgEl('rect', {
    x: bx + 2,
    y: by + 2,
    width: bw - 4,
    height: bh - 4,
    rx: 8,
    fill: 'none',
    stroke: '#1e3a1a',
    'stroke-width': 4,
    'stroke-opacity': 0.16,
  }));
  group.appendChild(foliage);
}

function isNearClue(px, py, bed, margin = 35) {
  if (bed.clueCell === -1) return false;
  const cx = bed.clueX * CELL + CELL / 2;
  const cy = bed.clueY * CELL + CELL / 2;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy < margin * margin;
}

function appendDaisyPlant(parent, x, y, scale, rot, rand) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(2)})`,
  });
  // Small leaf pair beneath flower
  g.appendChild(svgEl('ellipse', { cx: -7, cy: 5, rx: 7, ry: 3.4, fill: '#3f8a3c', transform: 'rotate(-28 -7 5)' }));
  g.appendChild(svgEl('ellipse', { cx: 7, cy: 4, rx: 6.5, ry: 3.2, fill: '#57a64d', transform: 'rotate(24 7 4)' }));
  const petals = rand() > 0.35 ? 6 : 7;
  const cream = rand() > 0.72 ? '#fff8de' : '#ffffff';
  for (let a = 0; a < petals; a++) {
    const ang = (a * Math.PI * 2) / petals;
    const px = Math.cos(ang) * 7.8;
    const py = Math.sin(ang) * 7.8;
    g.appendChild(svgEl('ellipse', {
      cx: px.toFixed(1),
      cy: py.toFixed(1),
      rx: 5.2,
      ry: 2.9,
      fill: cream,
      stroke: '#dce6cf',
      'stroke-width': 0.6,
      transform: `rotate(${((ang * 180) / Math.PI).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})`,
    }));
  }
  g.appendChild(svgEl('circle', { r: 4.3, fill: '#f6b93b' }));
  g.appendChild(svgEl('circle', { cx: -1, cy: -1, r: 1.5, fill: '#ffe17d' }));
  parent.appendChild(g);
}

function appendLavenderSpike(parent, x, y, scale, tilt, rand) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${scale.toFixed(2)})`,
  });
  // Silvery-green stem & side leaves
  g.appendChild(svgEl('line', {
    x1: 0, y1: 18, x2: 0, y2: -13,
    stroke: '#3f7644', 'stroke-width': 2.6, 'stroke-linecap': 'round',
  }));
  g.appendChild(svgEl('path', {
    d: 'M0 14 Q-7 8 -9 2 M0 12 Q7 6 9 1',
    stroke: '#7db07b', 'stroke-width': 2.1, 'stroke-linecap': 'round', fill: 'none',
  }));
  const purples = ['#7b4db8', '#9466cc', '#ae82e0', '#c7a4f0'];
  const buds = [
    [-4.2, -1], [4.2, 0.5],
    [-4.0, -6.5], [4.0, -5.2],
    [-3.4, -11.5], [3.4, -10.5],
    [0, -16],
  ];
  for (const [dx, dy] of buds) {
    const col = purples[Math.floor(rand() * purples.length)];
    g.appendChild(svgEl('ellipse', {
      cx: dx,
      cy: dy,
      rx: 3.4,
      ry: 4.0,
      fill: col,
    }));
  }
  parent.appendChild(g);
}

function appendSunflowerBloom(parent, x, y, scale, rot) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(2)})`,
  });
  // Broad green base leaves
  g.appendChild(svgEl('ellipse', { cx: -12, cy: 8, rx: 9.5, ry: 5.2, fill: '#2f6b29', transform: 'rotate(-30 -12 8)' }));
  g.appendChild(svgEl('ellipse', { cx: 12, cy: 7, rx: 9, ry: 5, fill: '#478f3e', transform: 'rotate(28 12 7)' }));
  // Outer deeper-amber petal ring
  for (let a = 0; a < 10; a++) {
    const ang = (a * Math.PI * 2) / 10;
    const px = Math.cos(ang) * 14;
    const py = Math.sin(ang) * 14;
    g.appendChild(svgEl('ellipse', {
      cx: px.toFixed(1),
      cy: py.toFixed(1),
      rx: 6.4,
      ry: 3.3,
      fill: '#f5a623',
      transform: `rotate(${((ang * 180) / Math.PI).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})`,
    }));
  }
  // Inner bright golden petal ring offset by half step
  for (let a = 0; a < 10; a++) {
    const ang = ((a + 0.5) * Math.PI * 2) / 10;
    const px = Math.cos(ang) * 11.8;
    const py = Math.sin(ang) * 11.8;
    g.appendChild(svgEl('ellipse', {
      cx: px.toFixed(1),
      cy: py.toFixed(1),
      rx: 5.6,
      ry: 2.9,
      fill: '#ffdc4d',
      transform: `rotate(${((ang * 180) / Math.PI).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})`,
    }));
  }
  // Seed center with textured ring
  g.appendChild(svgEl('circle', { r: 7.8, fill: '#6b3e17' }));
  g.appendChild(svgEl('circle', { r: 5.6, fill: '#8a5221', opacity: 0.72 }));
  g.appendChild(svgEl('circle', { cx: -2.2, cy: -1.8, r: 1.1, fill: '#d69748' }));
  g.appendChild(svgEl('circle', { cx: 2.0, cy: -1.4, r: 1.0, fill: '#d69748' }));
  g.appendChild(svgEl('circle', { cx: 0.4, cy: 2.2, r: 1.0, fill: '#d69748' }));
  parent.appendChild(g);
}

function appendStrawberryPlant(parent, x, y, scale, rot, withBlossom) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(2)})`,
  });
  // Triple leafy rosette behind berry
  g.appendChild(svgEl('ellipse', { cx: -8, cy: -4, rx: 8.5, ry: 5, fill: '#2e6e2b', transform: 'rotate(-24 -8 -4)' }));
  g.appendChild(svgEl('ellipse', { cx: 8, cy: -3, rx: 8.5, ry: 5, fill: '#479440', transform: 'rotate(24 8 -3)' }));
  g.appendChild(svgEl('ellipse', { cx: 0, cy: 6, rx: 7.5, ry: 4.5, fill: '#3a8235' }));
  // Plump ripe red berry
  g.appendChild(svgEl('path', {
    d: 'M0 -6.5 C9.5 -6.5 10.5 4.8 0 13.2 C-10.5 4.8 -9.5 -6.5 0 -6.5 Z',
    fill: '#ef3f3f',
  }));
  // Glossy berry highlight
  g.appendChild(svgEl('ellipse', { cx: -3.2, cy: 0.2, rx: 2.2, ry: 3.7, fill: '#ff8a8a', opacity: 0.6, transform: 'rotate(-16 -3.2 0.2)' }));
  // Golden seeds
  for (const [sx, sy] of [[-3.5, -1.5], [3.5, -1], [-2.5, 4], [2.8, 4.5], [0, 1.5], [0, 8]]) {
    g.appendChild(svgEl('circle', { cx: sx, cy: sy, r: 1.05, fill: '#ffeb9e' }));
  }
  // Leafy green calyx cap
  g.appendChild(svgEl('path', {
    d: 'M-7 -5.5 L-2.5 -10 L0 -6.8 L2.5 -10 L7 -5.5 L2.5 -3.6 L-2.5 -3.6 Z',
    fill: '#4da844',
  }));
  // Optional tiny white strawberry blossom peeking beside the berry
  if (withBlossom) {
    const bx = 9.5;
    const by = 4.5;
    for (let a = 0; a < 5; a++) {
      const ang = (a * Math.PI * 2) / 5;
      g.appendChild(svgEl('circle', {
        cx: (bx + Math.cos(ang) * 3.4).toFixed(1),
        cy: (by + Math.sin(ang) * 3.4).toFixed(1),
        r: 2.5,
        fill: '#ffffff',
      }));
    }
    g.appendChild(svgEl('circle', { cx: bx, cy: by, r: 2.0, fill: '#f9ca24' }));
  }
  parent.appendChild(g);
}

function appendBlueberryCluster(parent, x, y, scale, rot, rand) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(2)})`,
  });
  // Mint/berry foliage leaves
  g.appendChild(svgEl('ellipse', { cx: -9, cy: -3, rx: 9, ry: 5, fill: '#2a7866', transform: 'rotate(-26 -9 -3)' }));
  g.appendChild(svgEl('ellipse', { cx: 9, cy: -1, rx: 9, ry: 5, fill: '#4db397', transform: 'rotate(24 9 -1)' }));
  g.appendChild(svgEl('ellipse', { cx: 0, cy: 8, rx: 8.5, ry: 4.6, fill: '#3c9982' }));
  // Plump blueberry cluster
  const berries = [
    [-4.8, 1.5, 5.2, '#35599e'],
    [4.6, 2.2, 5.0, '#4670bd'],
    [0.2, -3.5, 5.3, '#5882d1'],
    [-0.5, 6.2, 4.6, '#2d4d8c'],
  ];
  for (const [bx, by, r, col] of berries) {
    g.appendChild(svgEl('circle', { cx: bx, cy: by, r, fill: col }));
    g.appendChild(svgEl('circle', { cx: (bx - 1.5).toFixed(1), cy: (by - 1.6).toFixed(1), r: 1.5, fill: '#9bc0ff', opacity: 0.72 }));
  }
  if (rand() > 0.52) {
    // Delicate pale blue blossom accent
    const fx = 10;
    const fy = -8;
    for (let a = 0; a < 5; a++) {
      const ang = (a * Math.PI * 2) / 5;
      g.appendChild(svgEl('circle', {
        cx: (fx + Math.cos(ang) * 2.8).toFixed(1),
        cy: (fy + Math.sin(ang) * 2.8).toFixed(1),
        r: 2.1,
        fill: '#d9f2ff',
      }));
    }
    g.appendChild(svgEl('circle', { cx: fx, cy: fy, r: 1.7, fill: '#ffe066' }));
  }
  parent.appendChild(g);
}

function appendMarigoldBloom(parent, x, y, scale, rot) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(2)})`,
  });
  // Warm green base leaves
  g.appendChild(svgEl('ellipse', { cx: -9, cy: 6, rx: 7.5, ry: 3.8, fill: '#356b2b', transform: 'rotate(-28 -9 6)' }));
  g.appendChild(svgEl('ellipse', { cx: 9, cy: 5, rx: 7.5, ry: 3.8, fill: '#529642', transform: 'rotate(24 9 5)' }));
  // Fluffy outer burnt-orange petals
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI * 2) / 8;
    g.appendChild(svgEl('circle', {
      cx: (Math.cos(ang) * 7.8).toFixed(1),
      cy: (Math.sin(ang) * 7.8).toFixed(1),
      r: 4.5,
      fill: '#e66e22',
    }));
  }
  // Inner warm amber petals
  for (let a = 0; a < 8; a++) {
    const ang = ((a + 0.5) * Math.PI * 2) / 8;
    g.appendChild(svgEl('circle', {
      cx: (Math.cos(ang) * 5.0).toFixed(1),
      cy: (Math.sin(ang) * 5.0).toFixed(1),
      r: 3.7,
      fill: '#ffa630',
    }));
  }
  g.appendChild(svgEl('circle', { r: 4.0, fill: '#ffd14a' }));
  g.appendChild(svgEl('circle', { r: 2.0, fill: '#b84214', opacity: 0.78 }));
  parent.appendChild(g);
}

function populateBedCrops(parent, bed, rand) {
  const swayGroup = svgEl('g', {
    class: 'shikaku-win-sway',
    style: `--sway-delay:${-Math.round(rand() * 3400)}ms`,
  });

  // Choose dense sub-grid per cell based on crop type
  const configs = {
    0: { cols: 3, rows: 3, jitter: 12, margin: 38 }, // Daisy & herb meadow: very dense
    1: { cols: 3, rows: 3, jitter: 10, margin: 37 }, // Lavender: dense rows of spikes
    2: { cols: 2, rows: 2, jitter: 14, margin: 40 }, // Sunflower: big lush overlapping heads
    3: { cols: 3, rows: 2, jitter: 13, margin: 38 }, // Strawberry: packed berries + blossoms
    4: { cols: 3, rows: 2, jitter: 13, margin: 38 }, // Blueberry & mint: abundant clusters
    5: { cols: 3, rows: 2, jitter: 13, margin: 38 }, // Marigold: full warm carpet
  };
  const cfg = configs[bed.kind] ?? configs[0];

  const stepX = CELL / cfg.cols;
  const stepY = CELL / cfg.rows;

  const totalCols = bed.w * cfg.cols;
  const totalRows = bed.h * cfg.rows;
  const bx = bed.x1 * CELL;
  const by = bed.y1 * CELL;

  const items = [];
  for (let ry = 0; ry < totalRows; ry++) {
    for (let rx = 0; rx < totalCols; rx++) {
      // Stagger alternate rows for organic dense coverage
      const stagger = (ry % 2) * (stepX * 0.22) - stepX * 0.11;
      const px = bx + (rx + 0.5) * stepX + stagger + (rand() - 0.5) * cfg.jitter;
      const py = by + (ry + 0.5) * stepY + (rand() - 0.5) * cfg.jitter;
      if (isNearClue(px, py, bed, cfg.margin)) continue;
      items.push({ px, py, r: rand() });
    }
  }

  // Fill extra edge accents on the clue cell so even small 1x2 / 2x1 beds look overflowing
  if (bed.clueCell !== -1) {
    const cx = bed.clueX * CELL + CELL / 2;
    const cy = bed.clueY * CELL + CELL / 2;
    const corners = [
      [cx - 35, cy - 34],
      [cx + 35, cy - 34],
      [cx - 35, cy + 34],
      [cx + 35, cy + 34],
    ];
    for (const [qx, qy] of corners) {
      if (rand() > 0.25) {
        items.push({ px: qx + (rand() - 0.5) * 6, py: qy + (rand() - 0.5) * 6, r: rand(), corner: true });
      }
    }
  }

  // Render back-to-front by Y so overlapping blooms look naturally layered
  items.sort((a, b) => a.py - b.py);

  for (const item of items) {
    const scaleBoost = item.corner ? 0.68 : 1;
    if (bed.kind === 0) {
      appendDaisyPlant(swayGroup, item.px, item.py, (0.88 + item.r * 0.42) * scaleBoost, (rand() - 0.5) * 50, rand);
    } else if (bed.kind === 1) {
      appendLavenderSpike(swayGroup, item.px, item.py, (0.9 + item.r * 0.32) * scaleBoost, (rand() - 0.5) * 26, rand);
    } else if (bed.kind === 2) {
      appendSunflowerBloom(swayGroup, item.px, item.py, (0.92 + item.r * 0.32) * scaleBoost, (rand() - 0.5) * 35);
    } else if (bed.kind === 3) {
      appendStrawberryPlant(swayGroup, item.px, item.py, (0.92 + item.r * 0.32) * scaleBoost, (rand() - 0.5) * 28, rand() > 0.58);
    } else if (bed.kind === 4) {
      appendBlueberryCluster(swayGroup, item.px, item.py, (0.92 + item.r * 0.3) * scaleBoost, (rand() - 0.5) * 34, rand);
    } else {
      appendMarigoldBloom(swayGroup, item.px, item.py, (0.95 + item.r * 0.36) * scaleBoost, (rand() - 0.5) * 45);
    }
  }

  parent.appendChild(swayGroup);
}

function createLushBed(bed, clipId, seed) {
  const rand = seededRandom(seed);
  const theme = BED_THEMES[bed.kind % BED_THEMES.length];
  const g = svgEl('g', {
    class: 'shikaku-win-bloom',
    'clip-path': `url(#${clipId})`,
  });

  appendFoliageBase(g, bed, theme, rand);
  populateBedCrops(g, bed, rand);
  return g;
}

export function startShikakuWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  boardEl.querySelector('.shikaku-win-overlay')?.remove();

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const vbW = grid.w * CELL;
  const vbH = grid.h * CELL;

  const overlay = svgEl('svg', {
    class: `win-overlay shikaku-win-overlay${reduced ? ' reduced-motion' : ''}`,
    viewBox: `0 0 ${vbW} ${vbH}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  const defs = svgEl('defs');
  const blooms = buildShikakuBloomCenters(grid);
  const bloomLayer = svgEl('g', { class: 'shikaku-win-blooms' });

  blooms.forEach((bed, idx) => {
    const clipId = `shikakuBedClip${idx}`;
    const clip = svgEl('clipPath', { id: clipId });
    const inset = 5;
    clip.appendChild(svgEl('rect', {
      x: bed.x1 * CELL + inset,
      y: bed.y1 * CELL + inset,
      width: Math.max(0, bed.w * CELL - inset * 2),
      height: Math.max(0, bed.h * CELL - inset * 2),
      rx: 9,
    }));
    defs.appendChild(clip);

    const seed = 7919 + bed.x1 * 131 + bed.y1 * 977 + idx * 353 + bed.kind * 41;
    const lushBed = createLushBed(bed, clipId, seed);
    lushBed.style.animationDelay = `${Math.min(idx * 55, 650)}ms`;
    bloomLayer.appendChild(lushBed);
  });

  overlay.appendChild(defs);
  overlay.appendChild(bloomLayer);

  // Drifting garden butterflies
  const butterflyLayer = svgEl('g', { class: 'shikaku-win-butterflies' });
  const butterflies = [];
  const colors = ['#ffae42', '#7cc6fe', '#f78fb3'];
  for (let i = 0; i < 3; i++) {
    const g = svgEl('g', { class: 'shikaku-win-butterfly' });
    const col = colors[i % colors.length];
    g.appendChild(svgEl('ellipse', { cx: -7, cy: -3.5, rx: 8, ry: 5.5, fill: col, opacity: '0.94' }));
    g.appendChild(svgEl('ellipse', { cx: 7, cy: -3.5, rx: 8, ry: 5.5, fill: col, opacity: '0.94' }));
    g.appendChild(svgEl('ellipse', { cx: -5.5, cy: 4.5, rx: 5.2, ry: 3.8, fill: col, opacity: '0.82' }));
    g.appendChild(svgEl('ellipse', { cx: 5.5, cy: 4.5, rx: 5.2, ry: 3.8, fill: col, opacity: '0.82' }));
    g.appendChild(svgEl('circle', { cx: -7, cy: -4, r: 1.7, fill: '#fff8de', opacity: '0.7' }));
    g.appendChild(svgEl('circle', { cx: 7, cy: -4, r: 1.7, fill: '#fff8de', opacity: '0.7' }));
    g.appendChild(svgEl('rect', { x: -1.3, y: -6.5, width: 2.6, height: 13, rx: 1.2, fill: '#4a3728' }));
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
