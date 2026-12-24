const SVG_NS = 'http://www.w3.org/2000/svg';

const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
const DIR_VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/**
 * Extracts the ordered track route from one boundary exit to the other.
 * Returns { route: Array<{ cell, from, to, piece }>, cells: number[], pathD: string, motionD: string }.
 */
export function buildTrackRoute(grid) {
  const { w, h, solution } = grid;
  const exits = [];
  for (let i = 0; i < solution.length; i++) {
    const piece = solution[i];
    if (!piece) continue;
    const cx = i % w;
    const cy = Math.floor(i / w);
    for (const dir of piece) {
      const [dx, dy] = DIR_VEC[dir];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) {
        exits.push({ cell: i, dir, score: cx + cy });
      }
    }
  }
  if (exits.length < 2) return null;

  // Prefer starting at the top-left-most exit so the train travels naturally across the board.
  exits.sort((a, b) => a.score - b.score || a.cell - b.cell);
  const start = exits[0];

  const route = [];
  const visited = new Set();
  let cell = start.cell;
  let from = start.dir;

  while (cell !== undefined && !visited.has(cell)) {
    const piece = solution[cell];
    if (!piece) break;
    visited.add(cell);
    const to = piece[0] === from ? piece[1] : piece[0];
    route.push({ cell, from, to, piece });
    const cx = cell % w;
    const cy = Math.floor(cell / w);
    const [dx, dy] = DIR_VEC[to];
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || nx >= w || ny < 0 || ny >= h) break;
    cell = ny * w + nx;
    from = OPPOSITE[to];
  }

  if (!route.length) return null;

  const portPoint = (idx, dir) => {
    const x0 = (idx % w) * 48;
    const y0 = Math.floor(idx / w) * 48;
    switch (dir) {
      case 'N': return [x0 + 24, y0];
      case 'E': return [x0 + 48, y0 + 24];
      case 'S': return [x0 + 24, y0 + 48];
      case 'W': return [x0, y0 + 24];
    }
  };

  const [sx, sy] = portPoint(route[0].cell, route[0].from);
  const segments = [`M${sx} ${sy}`];

  for (const step of route) {
    const [ex, ey] = portPoint(step.cell, step.to);
    if (OPPOSITE[step.from] === step.to) {
      segments.push(`L${ex} ${ey}`);
    } else {
      const [fx, fy] = DIR_VEC[step.from];
      const inX = -fx, inY = -fy;
      const [outX, outY] = DIR_VEC[step.to];
      const cross = inX * outY - inY * outX;
      const sweep = cross > 0 ? 1 : 0;
      segments.push(`A24 24 0 0 ${sweep} ${ex} ${ey}`);
    }
  }

  const pathD = segments.join(' ');

  // Extend the motion path slightly past both board edges so the locomotive enters and exits smoothly.
  const lead = 26;
  const [inDx, inDy] = DIR_VEC[route[0].from];
  const [exStart, eyStart] = [sx + inDx * lead, sy + inDy * lead];
  const last = route.at(-1);
  const [lx, ly] = portPoint(last.cell, last.to);
  const [outDx, outDy] = DIR_VEC[last.to];
  const [exEnd, eyEnd] = [lx + outDx * lead, ly + outDy * lead];
  const motionD = `M${exStart} ${eyStart} L${sx} ${sy} ${segments.slice(1).join(' ')} L${exEnd} ${eyEnd}`;

  return {
    route,
    cells: route.map(step => step.cell),
    pathD,
    motionD,
  };
}

/**
 * Extracts the ordered closed cycle of cells for the river puzzle and builds
 * a smooth rounded-corner SVG path for the highlight flow and swimming fish.
 */
export function buildRiverCycle(grid) {
  const { w, cells, islands, solution } = grid;
  const active = cells.filter(i => !islands.has(i));
  if (!active.length || !solution?.size) return null;

  const adj = new Map();
  for (const id of solution) {
    const [a, b] = id.split(':').map(Number);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b);
    adj.get(b).push(a);
  }

  const start = active[0];
  const startNeighbors = adj.get(start);
  if (!startNeighbors?.length) return null;

  // Prefer moving East first for a natural clockwise flow from the top-left cell.
  const firstNext = startNeighbors.includes(start + 1) ? start + 1 : startNeighbors[0];
  const order = [start];
  let prev = start;
  let cur = firstNext;
  while (cur !== undefined && cur !== start && order.length <= active.length) {
    order.push(cur);
    const next = adj.get(cur)?.find(n => n !== prev);
    prev = cur;
    cur = next;
  }

  if (order.length < 4) return null;

  const center = idx => [(idx % w) * 50 + 25, Math.floor(idx / w) * 50 + 25];
  const pts = order.map(center);
  const n = pts.length;
  const radius = 16;

  // Build a closed path with smooth quadratic Bezier corners at every 90-degree turn.
  const cmds = [];
  for (let i = 0; i < n; i++) {
    const pPrev = pts[(i - 1 + n) % n];
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % n];

    const d1x = Math.sign(pCurr[0] - pPrev[0]);
    const d1y = Math.sign(pCurr[1] - pPrev[1]);
    const d2x = Math.sign(pNext[0] - pCurr[0]);
    const d2y = Math.sign(pNext[1] - pCurr[1]);

    const isTurn = d1x !== d2x || d1y !== d2y;
    if (!isTurn) {
      if (i === 0) cmds.push(`M${pCurr[0]} ${pCurr[1]}`);
      else cmds.push(`L${pCurr[0]} ${pCurr[1]}`);
    } else {
      const inX = pCurr[0] - d1x * radius;
      const inY = pCurr[1] - d1y * radius;
      const outX = pCurr[0] + d2x * radius;
      const outY = pCurr[1] + d2y * radius;
      if (i === 0) {
        cmds.push(`M${inX} ${inY}`);
      } else {
        cmds.push(`L${inX} ${inY}`);
      }
      cmds.push(`Q${pCurr[0]} ${pCurr[1]} ${outX} ${outY}`);
    }
  }
  cmds.push('Z');

  return {
    order,
    pathD: cmds.join(' '),
  };
}

let activeStop = null;

export function stopWinAnimation() {
  if (activeStop) {
    activeStop();
    activeStop = null;
  }
}

function sampleTangent(pathEl, dist, total, closed = false) {
  const eps = 2;
  let d1 = dist - eps;
  let d2 = dist + eps;
  if (closed) {
    d1 = ((d1 % total) + total) % total;
    d2 = ((d2 % total) + total) % total;
  } else {
    d1 = Math.max(0, d1);
    d2 = Math.min(total, d2);
  }
  const p = pathEl.getPointAtLength(closed ? ((dist % total) + total) % total : Math.max(0, Math.min(total, dist)));
  const p1 = pathEl.getPointAtLength(d1);
  const p2 = pathEl.getPointAtLength(d2);
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI);
  return { x: p.x, y: p.y, angle };
}

function createLocomotiveMarkup() {
  // Top-down steam locomotive matching src/train.svg (pointed red-orange cowcatcher,
  // buffers, navy smokebox, cylindrical red-orange boiler, brass bands, amber steam dome,
  // round chimney, teal cab with overhanging navy roof & hatch).
  return `
    <g class="loco-body">
      <ellipse cx="0" cy="2.6" rx="22" ry="9.5" fill="#123450" opacity=".26"/>
      <!-- Warm headlight beam -->
      <path d="M18 -3.5 L48 -14 A30 30 0 0 1 48 14 L18 3.5 Z" fill="#ffdf7a" opacity=".28"/>
      <!-- Pointed red-orange cowcatcher (Schienenräumer) -->
      <path d="M14.5 -7.5 L24.5 0 L14.5 7.5 Z" fill="#c94326"/>
      <path d="M15 -6.5 L23.5 0 L15 6.5 Z" fill="#e85836"/>
      <path d="M15.5 -4.2 L20.5 0 M15.5 0 H23 M15.5 4.2 L20.5 0" stroke="#193954" stroke-width="1"/>
      <!-- Front buffer beam + round buffers -->
      <rect x="13.5" y="-9.2" width="2.8" height="18.4" rx="1" fill="#193954"/>
      <rect x="15.8" y="-8.2" width="2.6" height="2.6" rx="1" fill="#2c4e66"/>
      <rect x="15.8" y="5.6" width="2.6" height="2.6" rx="1" fill="#2c4e66"/>
      <!-- Rear coupler -->
      <rect x="-21.5" y="-2.2" width="3" height="4.4" rx="1" fill="#193954"/>
      <!-- Dark running boards / chassis frame -->
      <rect x="-19" y="-8.8" width="33.5" height="17.6" rx="2.8" fill="#193954"/>
      <!-- Cylindrical red-orange boiler with 3D top shading -->
      <rect x="-6.5" y="-7.4" width="20.5" height="14.8" rx="4.5" fill="#bf3b22"/>
      <rect x="-6.2" y="-6.6" width="19.8" height="13.2" rx="4" fill="#e65332"/>
      <rect x="-5.5" y="-4.6" width="18.4" height="5.4" rx="2.6" fill="#ff8947"/>
      <rect x="-4.5" y="-3.2" width="16.5" height="2.2" rx="1.1" fill="#ffb880" opacity=".7"/>
      <!-- Golden brass boiler bands -->
      <rect x="-1.2" y="-7.2" width="2" height="14.4" fill="#ffd06a"/>
      <rect x="5.4" y="-7.2" width="2" height="14.4" fill="#ffd06a"/>
      <!-- Navy smokebox nose -->
      <rect x="10.2" y="-7.4" width="5.2" height="14.8" rx="2" fill="#1d3c52"/>
      <rect x="10.8" y="-6.4" width="4" height="5" rx="1.4" fill="#355f7a" opacity=".7"/>
      <!-- Golden headlight -->
      <rect x="14.4" y="-2.6" width="2.6" height="5.2" rx="1.2" fill="#ffb845"/>
      <circle cx="16.2" cy="0" r="1.9" fill="#ffe785"/>
      <circle cx="16.6" cy="0" r="1" fill="#fffdf0"/>
      <!-- Side handrails -->
      <line x1="-5" y1="-7.6" x2="10" y2="-7.6" stroke="#ffd885" stroke-width=".9" stroke-linecap="round"/>
      <line x1="-5" y1="7.6" x2="10" y2="7.6" stroke="#ffd885" stroke-width=".9" stroke-linecap="round"/>
      <!-- Amber steam dome -->
      <circle cx="2.5" cy="0" r="3.4" fill="#d98c24"/>
      <circle cx="2.5" cy="-.2" r="2.9" fill="#ffbd4d"/>
      <ellipse cx="1.8" cy="-1.2" rx="1.3" ry=".8" fill="#fff0be" opacity=".85"/>
      <!-- Prominent round chimney / funnel -->
      <circle cx="11.2" cy="0" r="4.1" fill="#ef6536" stroke="#193954" stroke-width=".9"/>
      <circle cx="11.2" cy="0" r="2.7" fill="#193954"/>
      <circle cx="11.2" cy="0" r="1.6" fill="#0d2234"/>
      <!-- Teal driver's cab -->
      <rect x="-19.8" y="-9.6" width="14" height="19.2" rx="2.4" fill="#0e847b"/>
      <rect x="-19.2" y="-9" width="12.8" height="18" rx="2" fill="#14a499"/>
      <!-- Side cab window strips -->
      <rect x="-16" y="-9.6" width="6.2" height="1.8" rx=".6" fill="#fff2cc"/>
      <rect x="-16" y="7.8" width="6.2" height="1.8" rx=".6" fill="#fff2cc"/>
      <!-- Overhanging navy cab roof with ridge & vent hatch -->
      <rect x="-20.4" y="-8.2" width="14.4" height="16.4" rx="2" fill="#1f3f57"/>
      <rect x="-19.4" y="-6.8" width="12.4" height="13.6" rx="1.5" fill="#2c5470"/>
      <rect x="-18.6" y="-3" width="10.8" height="4.4" rx="1.2" fill="#447392" opacity=".65"/>
      <rect x="-14.8" y="-3.2" width="4.4" height="6.4" rx="1" fill="#19364a" stroke="#6d99b3" stroke-width=".6"/>
    </g>
  `;
}

function createTenderMarkup() {
  // Elongated golden-yellow passenger carriage matching src/train.svg (amber body,
  // 3 cream side-window strips per side, curved navy roof with 3 ventilators & end gangways).
  return `
    <g class="loco-tender">
      <rect x="-15" y="-6.8" width="30" height="17" rx="4" fill="#123450" opacity=".24"/>
      <!-- End gangway bellows & rear buffers -->
      <rect x="14.5" y="-4" width="2.4" height="8" rx="1" fill="#193954"/>
      <rect x="-16.9" y="-4" width="2.4" height="8" rx="1" fill="#193954"/>
      <rect x="-17.5" y="-7.2" width="2.5" height="2.4" rx="1" fill="#193954"/>
      <rect x="-17.5" y="4.8" width="2.5" height="2.4" rx="1" fill="#193954"/>
      <!-- Golden-amber carriage body -->
      <rect x="-15" y="-8.8" width="30" height="17.6" rx="2.6" fill="#f29f33"/>
      <rect x="-14.4" y="-8.2" width="28.8" height="16.4" rx="2.2" fill="#ffb84d"/>
      <!-- Crisp cream side window strips (3 per side) -->
      <rect x="-10.8" y="-8.8" width="5.4" height="1.9" rx=".6" fill="#fff6d6"/>
      <rect x="-2.7" y="-8.8" width="5.4" height="1.9" rx=".6" fill="#fff6d6"/>
      <rect x="5.4" y="-8.8" width="5.4" height="1.9" rx=".6" fill="#fff6d6"/>
      <rect x="-10.8" y="6.9" width="5.4" height="1.9" rx=".6" fill="#fff6d6"/>
      <rect x="-2.7" y="6.9" width="5.4" height="1.9" rx=".6" fill="#fff6d6"/>
      <rect x="5.4" y="6.9" width="5.4" height="1.9" rx=".6" fill="#fff6d6"/>
      <!-- Curved navy roof with longitudinal highlight & 3 vents -->
      <rect x="-14" y="-6.6" width="28" height="13.2" rx="2.2" fill="#21425b"/>
      <rect x="-13.2" y="-5.2" width="26.4" height="10.4" rx="1.8" fill="#2d5673"/>
      <rect x="-12.5" y="-2.8" width="25" height="4.2" rx="1.4" fill="#467594" opacity=".65"/>
      <line x1="-13" y1="0" x2="13" y2="0" stroke="#183247" stroke-width=".7" opacity=".45"/>
      <circle cx="-8.5" cy="0" r="1.7" fill="#1b374d" stroke="#6d99b3" stroke-width=".6"/>
      <circle cx="0" cy="0" r="1.7" fill="#1b374d" stroke="#6d99b3" stroke-width=".6"/>
      <circle cx="8.5" cy="0" r="1.7" fill="#1b374d" stroke="#6d99b3" stroke-width=".6"/>
    </g>
  `;
}

function createPaperBoatMarkup() {
  // Top-down origami paper boat matching src/river.svg: curved orange/amber hull,
  // hollow dark interior cavity, 3D shaded cream/gold central peak, and V-shaped bow wake.
  return `
    <g class="boat-sprite">
      <!-- Crisp V-shaped bow wake streaking behind the pointed prow -->
      <path d="M19 -1.5 Q4 -9.5 -24 -14" fill="none" stroke="#b6f7ff" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>
      <path d="M19 1.5 Q4 9.5 -24 14" fill="none" stroke="#b6f7ff" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>
      <path d="M18 -1 Q4 -8.2 -20 -12" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity=".9"/>
      <path d="M18 1 Q4 8.2 -20 12" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity=".9"/>
      <!-- Soft water shadow -->
      <ellipse cx="-1" cy="3.8" rx="19" ry="9" fill="#0c5c8a" opacity=".32"/>
      <!-- Curved pointed boat hull (gunwales bow-to-stern) -->
      <path d="M21 0 Q10 -10.2 -2 -9.8 Q-14 -9.4 -21 0 Q-14 9.4 -2 9.8 Q10 10.2 21 0 Z" fill="#d94e26"/>
      <path d="M21 0 Q10 -10.2 -2 -9.8 Q-14 -9.4 -21 0 L-16.5 0 Q-10 -6.4 -2 -6.6 Q8 -6.8 16 0 Z" fill="#ff9f38"/>
      <path d="M21 0 Q10 10.2 -2 9.8 Q-14 9.4 -21 0 L-16.5 0 Q-10 6.4 -2 6.6 Q8 6.8 16 0 Z" fill="#f06b30"/>
      <!-- Hollow recessed interior cavity of the folded paper boat -->
      <path d="M15.8 0 Q7.5 -6.6 -2 -6.4 Q-10.5 -6.2 -15.8 0 Q-10.5 6.2 -2 6.4 Q7.5 6.6 15.8 0 Z" fill="#9c3219"/>
      <!-- Cast shadow inside hull from raised central paper sail -->
      <path d="M9.5 0 L-2 6 L-11 2.2 L-4 -1 Z" fill="#6e1e0d" opacity=".48"/>
      <!-- Folded bow & stern crease ribs -->
      <path d="M15.8 0 L21 0 M-15.8 0 L-21 0" stroke="#ffd87a" stroke-width="1.3" stroke-linecap="round"/>
      <!-- Sunlit gunwale rim highlight -->
      <path d="M20.5 0 Q10 -9.8 -2 -9.4 Q-13.5 -9 -20.2 0" fill="none" stroke="#ffdf8a" stroke-width="1" stroke-linecap="round" opacity=".92"/>
      <!-- Raised central folded cream/gold origami peak -->
      <g class="boat-sail">
        <path d="M10.5 0 L-1.5 -8.2 L-9 0 Z" fill="#fffbe3"/>
        <path d="M10.5 0 L-1.5 8.2 L-9 0 Z" fill="#ffd98a"/>
        <path d="M10.5 0 L-1.5 -1.4 L-9 0 L-1.5 1.4 Z" fill="#fffdf5" opacity=".75"/>
        <path d="M-9 0 L10.5 0" stroke="#e6ab55" stroke-width=".9" stroke-linecap="round" opacity=".8"/>
        <path d="M-1.5 -8.2 L-1.5 8.2" stroke="#f0c06c" stroke-width=".7" opacity=".45"/>
      </g>
    </g>
  `;
}

/**
 * Starts the track win animation: golden highlight wave along the route,
 * followed by the steam locomotive + golden passenger carriage from src/train.svg.
 */
export function startTrackWinAnimation(railwayEl, grid) {
  stopWinAnimation();
  const data = buildTrackRoute(grid);
  if (!data || !railwayEl) return;

  const { w, h } = grid;
  railwayEl.querySelector('.win-overlay')?.remove();

  const overlay = svgEl('svg', {
    class: 'win-overlay track-win-overlay',
    viewBox: `0 0 ${w * 48} ${h * 48}`,
    'aria-hidden': 'true',
  });

  const defs = svgEl('defs');
  defs.innerHTML = `
    <filter id="trackGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3.5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  `;
  overlay.append(defs);

  const glowPath = svgEl('path', {
    class: 'track-win-glow',
    d: data.pathD,
    filter: 'url(#trackGlow)',
  });
  const shimmerPath = svgEl('path', {
    class: 'track-win-shimmer',
    d: data.pathD,
  });
  const motionPath = svgEl('path', {
    class: 'win-motion-path',
    d: data.motionD,
  });
  const steamLayer = svgEl('g', { class: 'steam-layer' });
  const couplerOuter = svgEl('line', {
    class: 'train-coupler',
    stroke: '#193954',
    'stroke-width': '4',
    'stroke-linecap': 'round',
    opacity: '0',
  });
  const couplerInner = svgEl('line', {
    class: 'train-coupler-pin',
    stroke: '#607b8c',
    'stroke-width': '1.6',
    'stroke-linecap': 'round',
    opacity: '0',
  });
  const tenderGroup = svgEl('g', { class: 'train-car', opacity: '0' });
  tenderGroup.innerHTML = createTenderMarkup();
  const locoGroup = svgEl('g', { class: 'train-loco', opacity: '0' });
  locoGroup.innerHTML = createLocomotiveMarkup();

  overlay.append(glowPath, shimmerPath, motionPath, steamLayer, couplerOuter, couplerInner, tenderGroup, locoGroup);
  railwayEl.append(overlay);

  if (typeof glowPath.getTotalLength !== 'function') return;

  const trackLen = glowPath.getTotalLength();
  const motionLen = motionPath.getTotalLength();

  // Prepare draw-in animation on the highlight path.
  glowPath.style.strokeDasharray = `${trackLen}`;
  glowPath.style.strokeDashoffset = `${trackLen}`;

  let rafId = 0;
  let stopped = false;
  let lastPuffAt = 0;
  const startTime = performance.now();

  const highlightDuration = Math.min(1300, Math.max(700, data.cells.length * 26));
  const trainDelay = highlightDuration * 0.55;
  // Consistent visual speed (~155 SVG units/sec ≈ 3.2 tiles/sec).
  const driveDuration = Math.max(3200, (motionLen / 155) * 1000);
  const pauseBetweenLoops = 1600;
  const tenderOffset = 42;

  const setCoupler = (x1, y1, x2, y2, opacity) => {
    for (const el of [couplerOuter, couplerInner]) {
      el.setAttribute('x1', x1.toFixed(2));
      el.setAttribute('y1', y1.toFixed(2));
      el.setAttribute('x2', x2.toFixed(2));
      el.setAttribute('y2', y2.toFixed(2));
      el.setAttribute('opacity', opacity.toFixed(2));
    }
  };

  const spawnSteam = (x, y) => {
    const puff = svgEl('circle', {
      class: 'steam-puff',
      cx: x.toFixed(1),
      cy: y.toFixed(1),
      r: (3.2 + Math.random() * 2.2).toFixed(1),
    });
    steamLayer.append(puff);
    puff.addEventListener('animationend', () => puff.remove(), { once: true });
    if (steamLayer.childElementCount > 18) steamLayer.firstChild?.remove();
  };

  const tick = now => {
    if (stopped) return;
    const elapsed = Math.max(0, now - startTime);

    // Phase 1: Highlight sweep along the track.
    const hProgress = Math.min(1, elapsed / highlightDuration);
    const easedH = 1 - Math.pow(1 - hProgress, 3);
    glowPath.style.strokeDashoffset = String(trackLen * (1 - easedH));

    // Phase 2: Locomotive + tender drive smoothly from start to end, then loop after a pause.
    if (elapsed >= trainDelay) {
      const cycleElapsed = (elapsed - trainDelay) % (driveDuration + pauseBetweenLoops);
      if (cycleElapsed <= driveDuration) {
        const t = cycleElapsed / driveDuration;
        const dist = t * motionLen;
        const loco = sampleTangent(motionPath, dist, motionLen, false);
        const fade = Math.min(1, dist / 24, (motionLen - dist) / 24);
        const locoOpacity = Math.max(0, fade);
        locoGroup.setAttribute('transform', `translate(${loco.x.toFixed(2)} ${loco.y.toFixed(2)}) rotate(${loco.angle.toFixed(1)})`);
        locoGroup.setAttribute('opacity', locoOpacity.toFixed(2));

        const locoRad = (loco.angle * Math.PI) / 180;
        const tenderDist = dist - tenderOffset;
        if (tenderDist >= 0 && tenderDist <= motionLen) {
          const tender = sampleTangent(motionPath, tenderDist, motionLen, false);
          const tenderFade = Math.min(1, tenderDist / 20, (motionLen - tenderDist) / 20);
          const tenderOpacity = Math.max(0, tenderFade);
          tenderGroup.setAttribute('transform', `translate(${tender.x.toFixed(2)} ${tender.y.toFixed(2)}) rotate(${tender.angle.toFixed(1)})`);
          tenderGroup.setAttribute('opacity', tenderOpacity.toFixed(2));

          const tenderRad = (tender.angle * Math.PI) / 180;
          setCoupler(
            loco.x - Math.cos(locoRad) * 19,
            loco.y - Math.sin(locoRad) * 19,
            tender.x + Math.cos(tenderRad) * 14.5,
            tender.y + Math.sin(tenderRad) * 14.5,
            Math.min(locoOpacity, tenderOpacity)
          );
        } else {
          tenderGroup.setAttribute('opacity', '0');
          couplerOuter.setAttribute('opacity', '0');
          couplerInner.setAttribute('opacity', '0');
        }

        if (fade > 0.5 && now - lastPuffAt > 190) {
          lastPuffAt = now;
          const chimneyX = loco.x + Math.cos(locoRad) * 11.2;
          const chimneyY = loco.y + Math.sin(locoRad) * 11.2;
          spawnSteam(chimneyX, chimneyY);
        }
      } else {
        locoGroup.setAttribute('opacity', '0');
        tenderGroup.setAttribute('opacity', '0');
        couplerOuter.setAttribute('opacity', '0');
        couplerInner.setAttribute('opacity', '0');
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  activeStop = () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

/**
 * Starts the river win animation: luminous flowing water highlight around the closed loop,
 * followed by a koi fish swimming continuously along the river with ripples and tail wiggle.
 */
export function startRiverWinAnimation(boardEl, grid) {
  stopWinAnimation();
  const data = buildRiverCycle(grid);
  if (!data || !boardEl) return;

  boardEl.querySelector('.river-win-layer')?.remove();

  const layer = svgEl('g', { class: 'river-win-layer', 'aria-hidden': 'true' });

  const defs = svgEl('defs');
  defs.innerHTML = `
    <filter id="riverGlow" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  `;

  const glowPath = svgEl('path', {
    class: 'river-win-glow',
    d: data.pathD,
    filter: 'url(#riverGlow)',
  });
  const currentPath = svgEl('path', {
    class: 'river-win-current',
    d: data.pathD,
  });
  const rippleLayer = svgEl('g', { class: 'ripple-layer' });
  const boatGroup = svgEl('g', { class: 'river-boat', opacity: '0' });
  boatGroup.innerHTML = createPaperBoatMarkup();

  layer.append(defs, glowPath, currentPath, rippleLayer, boatGroup);
  boardEl.append(layer);

  if (typeof glowPath.getTotalLength !== 'function') return;

  const loopLen = glowPath.getTotalLength();

  glowPath.style.strokeDasharray = `${loopLen}`;
  glowPath.style.strokeDashoffset = `${loopLen}`;

  let rafId = 0;
  let stopped = false;
  let lastRippleAt = 0;
  const startTime = performance.now();

  const highlightDuration = Math.min(1300, Math.max(700, data.order.length * 24));
  const boatDelay = highlightDuration * 0.45;
  // Consistent sailing speed (~110 SVG units/sec ≈ 2.2 cells/sec).
  const lapDuration = Math.max(4800, (loopLen / 110) * 1000);

  const spawnRipple = (x, y) => {
    const ring = svgEl('circle', {
      class: 'water-ripple',
      cx: x.toFixed(1),
      cy: y.toFixed(1),
      r: '3',
    });
    rippleLayer.append(ring);
    ring.addEventListener('animationend', () => ring.remove(), { once: true });
    if (rippleLayer.childElementCount > 16) rippleLayer.firstChild?.remove();
  };

  const tick = now => {
    if (stopped) return;
    const elapsed = Math.max(0, now - startTime);

    // Phase 1: Luminous highlight wave sweeps around the completed river loop.
    const hProgress = Math.min(1, elapsed / highlightDuration);
    const easedH = 1 - Math.pow(1 - hProgress, 3);
    glowPath.style.strokeDashoffset = String(loopLen * (1 - easedH));

    // Phase 2: Paper boat fades in and sails smoothly around the river loop forever.
    if (elapsed >= boatDelay) {
      const sailElapsed = elapsed - boatDelay;
      const boatFade = Math.min(1, sailElapsed / 450);
      const dist = ((sailElapsed % lapDuration) / lapDuration) * loopLen;
      const pose = sampleTangent(glowPath, dist, loopLen, true);

      // Gentle buoyant rocking as the paper boat rides the current.
      const rock = Math.sin(sailElapsed * 0.0085) * 5.5;
      const bob = 1 + Math.sin(sailElapsed * 0.0065) * 0.04;

      boatGroup.setAttribute(
        'transform',
        `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${(pose.angle + rock).toFixed(1)}) scale(${bob.toFixed(3)})`
      );
      boatGroup.setAttribute('opacity', boatFade.toFixed(2));

      if (boatFade > 0.6 && now - lastRippleAt > 250) {
        lastRippleAt = now;
        const rad = (pose.angle * Math.PI) / 180;
        const wakeX = pose.x - Math.cos(rad) * 19;
        const wakeY = pose.y - Math.sin(rad) * 19;
        spawnRipple(wakeX, wakeY);
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  activeStop = () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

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

  overlay.append(defs, waterLayer, borderPath, wheatLayer);
  gridEl.append(overlay);

  // Clean up overlay cleanly if animation is stopped.
  activeStop = () => {
    overlay.classList.add('paused');
  };
}

/**
 * Traces the ordered closed vertex cycle of a solved Schlangenring (Slitherlink)
 * puzzle and builds a smooth rounded-corner SVG path for the Ouroboros chase.
 */
export function buildSnakeLoop(grid) {
  const { w, geom, solution } = grid;
  if (!geom || !solution?.size) return null;

  const adj = new Map();
  for (const e of solution) {
    const [u, v] = geom.edgeVertices[e];
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u).push(v);
    adj.get(v).push(u);
  }

  let start = Infinity;
  for (const v of adj.keys()) {
    if (v < start) start = v;
  }
  if (!Number.isFinite(start)) return null;

  const startNeighbors = adj.get(start);
  if (!startNeighbors?.length) return null;

  // Prefer moving East first for a natural clockwise loop from the top-left vertex.
  const firstNext = startNeighbors.includes(start + 1) ? start + 1 : startNeighbors[0];
  const order = [start];
  let prev = start;
  let cur = firstNext;
  while (cur !== undefined && cur !== start && order.length <= solution.size) {
    order.push(cur);
    const next = adj.get(cur)?.find(nb => nb !== prev);
    prev = cur;
    cur = next;
  }

  if (order.length < 4) return null;

  const step = 50;
  const pad = 24;
  const point = v => [pad + (v % (w + 1)) * step, pad + Math.floor(v / (w + 1)) * step];
  const pts = order.map(point);
  const n = pts.length;
  const radius = 12;

  const cmds = [];
  for (let i = 0; i < n; i++) {
    const pPrev = pts[(i - 1 + n) % n];
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % n];

    const d1x = Math.sign(pCurr[0] - pPrev[0]);
    const d1y = Math.sign(pCurr[1] - pPrev[1]);
    const d2x = Math.sign(pNext[0] - pCurr[0]);
    const d2y = Math.sign(pNext[1] - pCurr[1]);

    const isTurn = d1x !== d2x || d1y !== d2y;
    if (!isTurn) {
      cmds.push(`${i === 0 ? 'M' : 'L'}${pCurr[0]} ${pCurr[1]}`);
    } else {
      const inX = pCurr[0] - d1x * radius;
      const inY = pCurr[1] - d1y * radius;
      const outX = pCurr[0] + d2x * radius;
      const outY = pCurr[1] + d2y * radius;
      cmds.push(`${i === 0 ? 'M' : 'L'}${inX} ${inY}`);
      cmds.push(`Q${pCurr[0]} ${pCurr[1]} ${outX} ${outY}`);
    }
  }
  cmds.push('Z');

  return {
    order,
    pathD: cmds.join(' '),
  };
}

function createSnakeHeadMarkup() {
  // Top-down friendly emerald snake head matching src/snake.svg
  // (forest contour, emerald fill, golden crown diamond, bright golden eyes, coral forked tongue).
  return `
    <g class="snake-head-sprite">
      <g class="snake-tongue">
        <path d="M12 0 L21 0 M21 0 L26 -3.8 M21 0 L26 3.8" fill="none" stroke="#e8553a" stroke-width="2" stroke-linecap="round"/>
      </g>
      <ellipse cx="0" cy="2" rx="13" ry="9.5" fill="#0d4a3a" opacity=".24"/>
      <path d="M-9 -8.8 Q3 -11.5 12.5 -4.8 Q15.5 0 12.5 4.8 Q3 11.5 -9 8.8 Q-12 0 -9 -8.8 Z" fill="#0c5d42"/>
      <path d="M-7.2 -6.8 Q2.8 -9.2 10.6 -3.5 Q13 0 10.6 3.5 Q2.8 9.2 -7.2 6.8 Q-9.6 0 -7.2 -6.8 Z" fill="#1cb079"/>
      <path d="M-4.5 0 L-0.5 -2.8 L3.2 0 L-0.5 2.8 Z" fill="#f6cf58" opacity=".95"/>
      <circle cx="4.2" cy="-4.5" r="2.9" fill="#ffe270" stroke="#0c5d42" stroke-width="1"/>
      <circle cx="5.2" cy="-4.5" r="1.4" fill="#123450"/>
      <circle cx="5.7" cy="-5" r=".55" fill="#ffffff"/>
      <circle cx="4.2" cy="4.5" r="2.9" fill="#ffe270" stroke="#0c5d42" stroke-width="1"/>
      <circle cx="5.2" cy="4.5" r="1.4" fill="#123450"/>
      <circle cx="5.7" cy="4" r=".55" fill="#ffffff"/>
      <circle cx="10" cy="-1.6" r=".7" fill="#0c5d42"/>
      <circle cx="10" cy="1.6" r=".7" fill="#0c5d42"/>
    </g>
  `;
}

function createSnakeTailMarkup() {
  // Tapered emerald-to-gold tail tip pointing backward along the path (-x direction).
  return `
    <g class="snake-tail-sprite">
      <path d="M3 -6.5 Q-9 -5.4 -19 0 Q-9 5.4 3 6.5 Z" fill="#0c5d42"/>
      <path d="M2 -4.6 Q-8 -3.8 -16 0 Q-8 3.8 2 4.6 Z" fill="#189e6e"/>
      <path d="M-5 -2.6 Q-11 -2 -16.5 0 Q-11 2 -5 2.6 Z" fill="#f6c952"/>
      <circle cx="-15.5" cy="0" r="1.5" fill="#ffe68c"/>
    </g>
  `;
}

/**
 * Starts the Schlangenring win animation: head and golden tail tip emerge on the
 * solved loop and the snake continuously slithers along the path chasing its own tail.
 */
export function startSnakeWinAnimation(boardEl, grid) {
  stopWinAnimation();
  const data = buildSnakeLoop(grid);
  if (!data || !boardEl) return;

  boardEl.querySelector('.snake-win-layer')?.remove();

  const layer = svgEl('g', { class: 'snake-win-layer', 'aria-hidden': 'true' });

  const defs = svgEl('defs');
  defs.innerHTML = `
    <filter id="snakeGlow" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="3.5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <mask id="snakeBodyMask">
      <path class="snake-mask-path" d="${data.pathD}" fill="none" stroke="white" stroke-width="18" stroke-linecap="round"/>
    </mask>
  `;

  const glowPath = svgEl('path', {
    class: 'snake-win-glow',
    d: data.pathD,
    filter: 'url(#snakeGlow)',
  });
  const bodyOutline = svgEl('path', {
    class: 'snake-chase-outline',
    d: data.pathD,
  });
  const bodyMain = svgEl('path', {
    class: 'snake-chase-body',
    d: data.pathD,
  });
  const bodyScales = svgEl('path', {
    class: 'snake-chase-scales',
    d: data.pathD,
    mask: 'url(#snakeBodyMask)',
  });
  const tailGroup = svgEl('g', { class: 'snake-tail', opacity: '0' });
  tailGroup.innerHTML = createSnakeTailMarkup();
  const headGroup = svgEl('g', { class: 'snake-head', opacity: '0' });
  headGroup.innerHTML = createSnakeHeadMarkup();

  layer.append(defs, glowPath, bodyOutline, bodyMain, bodyScales, tailGroup, headGroup);
  boardEl.append(layer);

  if (typeof bodyMain.getTotalLength !== 'function') return;

  const maskPath = defs.querySelector('.snake-mask-path');
  const loopLen = bodyMain.getTotalLength();
  const targetGap = Math.min(44, Math.max(24, loopLen * 0.12));
  const emergeDuration = 650;
  // Smooth, lively slither speed (~125 SVG units/sec ≈ 2.5 segments/sec).
  const lapDuration = Math.max(4200, (loopLen / 125) * 1000);
  const startTime = performance.now();

  let rafId = 0;
  let stopped = false;
  const tongueEl = headGroup.querySelector('.snake-tongue');

  const tick = now => {
    if (stopped) return;
    const elapsed = Math.max(0, now - startTime);

    // Phase 1: Head & tail emerge at the starting segment as the chase gap opens smoothly.
    const emergeT = Math.min(1, elapsed / emergeDuration);
    const easedEmerge = 1 - Math.pow(1 - emergeT, 3);
    const gap = Math.max(1, targetGap * easedEmerge);
    const bodyLen = Math.max(4, loopLen - gap);

    // Phase 2: Head glides forward along the closed loop, chasing the tail tip just ahead of it.
    const chaseElapsed = Math.max(0, elapsed - emergeDuration * 0.45);
    const headDist = ((chaseElapsed / lapDuration) * loopLen) % loopLen;
    const tailDist = (headDist + gap) % loopLen;

    const dashArray = `${bodyLen.toFixed(2)} ${gap.toFixed(2)}`;
    const dashOffset = `${(loopLen - tailDist).toFixed(2)}`;
    bodyOutline.style.strokeDasharray = dashArray;
    bodyOutline.style.strokeDashoffset = dashOffset;
    bodyMain.style.strokeDasharray = dashArray;
    bodyMain.style.strokeDashoffset = dashOffset;
    if (maskPath) {
      maskPath.style.strokeDasharray = dashArray;
      maskPath.style.strokeDashoffset = dashOffset;
    }
    // Slide golden dorsal scales forward in sync with the slithering snake.
    bodyScales.style.strokeDashoffset = `${(-headDist).toFixed(2)}`;

    const headPose = sampleTangent(bodyMain, headDist, loopLen, true);
    const tailPose = sampleTangent(bodyMain, tailDist, loopLen, true);
    const tailWag = Math.sin(elapsed / 120) * 9;
    const spriteScale = 0.55 + 0.45 * easedEmerge;

    headGroup.setAttribute(
      'transform',
      `translate(${headPose.x.toFixed(2)} ${headPose.y.toFixed(2)}) rotate(${headPose.angle.toFixed(1)}) scale(${spriteScale.toFixed(3)})`
    );
    headGroup.setAttribute('opacity', easedEmerge.toFixed(2));

    tailGroup.setAttribute(
      'transform',
      `translate(${tailPose.x.toFixed(2)} ${tailPose.y.toFixed(2)}) rotate(${(tailPose.angle + tailWag).toFixed(1)}) scale(${spriteScale.toFixed(3)})`
    );
    tailGroup.setAttribute('opacity', easedEmerge.toFixed(2));

    // Periodic playful tongue flick.
    if (tongueEl) {
      const flickPhase = (elapsed % 1300) / 1300;
      const flick = flickPhase < 0.22 ? Math.sin((flickPhase / 0.22) * Math.PI) : 0;
      tongueEl.setAttribute('transform', `scale(${(0.5 + 0.55 * flick).toFixed(2)} 1)`);
      tongueEl.setAttribute('opacity', (0.35 + 0.65 * flick).toFixed(2));
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  activeStop = () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

/**
 * Extracts solved Zoodoku geometry: culprit enclosure bounding box, animal cells,
 * and sparkle coordinates for the celebratory overlay.
 */
export function buildZoodokuWinData(grid) {
  if (!grid?.roomInfo || grid.culpritRoom === undefined) return null;
  const room = grid.roomInfo[grid.culpritRoom];
  if (!room) return null;
  const { size, solution, culprit, victim } = grid;
  const cellSize = 48;
  const rect = room.rect;
  const culpritCell = solution[culprit];
  const victimCell = solution[victim];
  const centerOf = cell => ({
    x: (cell % size) * cellSize + cellSize / 2,
    y: Math.floor(cell / size) * cellSize + cellSize / 2,
  });

  return {
    viewW: size * cellSize,
    viewH: size * cellSize,
    roomBox: {
      x: rect.x * cellSize,
      y: rect.y * cellSize,
      w: rect.w * cellSize,
      h: rect.h * cellSize,
    },
    culpritPos: centerOf(culpritCell),
    victimPos: centerOf(victimCell),
    animalCells: solution.slice(),
  };
}

/**
 * Plays a celebratory golden-apple & culprit-enclosure glow animation over the solved Zoodoku board.
 */
export function startZoodokuWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const data = buildZoodokuWinData(grid);
  if (!data) return;

  boardEl.querySelector('.win-overlay')?.remove();

  // Stagger a celebratory pop across placed animals.
  const cellStep = new Map();
  data.animalCells.forEach((cell, idx) => cellStep.set(cell, idx));
  for (const btn of boardEl.querySelectorAll('button.zoo-cell')) {
    const cell = Number(btn.dataset.cell);
    if (cellStep.has(cell)) {
      btn.style.setProperty('--step', String(cellStep.get(cell)));
    }
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const overlay = svgEl('svg', {
    class: `win-overlay zoo-win-overlay${reduced ? ' paused' : ''}`,
    viewBox: `0 0 ${data.viewW} ${data.viewH}`,
    'aria-hidden': 'true',
  });

  const { roomBox, culpritPos, victimPos } = data;
  const frame = svgEl('rect', {
    class: 'zoo-win-frame',
    x: roomBox.x + 2,
    y: roomBox.y + 2,
    width: Math.max(0, roomBox.w - 4),
    height: Math.max(0, roomBox.h - 4),
    rx: 8,
  });

  // Floating golden apple right between Pippa and the culprit!
  const midX = (culpritPos.x + victimPos.x) / 2;
  const midY = (culpritPos.y + victimPos.y) / 2;
  const apple = svgEl('g', {
    class: 'zoo-win-apple',
    transform: `translate(${midX.toFixed(1)} ${midY.toFixed(1)})`,
  });
  apple.innerHTML = `
    <circle cx="0" cy="0" r="16" fill="#ffca3a" opacity=".28"/>
    <circle cx="0" cy="1" r="10.5" fill="#ffca3a" stroke="#c87d0d" stroke-width="2"/>
    <ellipse cx="-3.4" cy="-2.5" rx="2.6" ry="4" transform="rotate(-24 -3.4 -2.5)" fill="#fff7cc" opacity=".9"/>
    <path d="M0-9.5q1.5-5 6-6.5" fill="none" stroke="#6e421f" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="5.2" cy="-11" rx="4.5" ry="2.4" transform="rotate(-22 5.2 -11)" fill="#2fa36b"/>
  `;

  overlay.append(frame, apple);
  boardEl.append(overlay);

  activeStop = () => {
    overlay.remove();
  };
}

/**
 * Extracts solved Aquarium geometry: water surface segments, rising bubble anchors,
 * and the widest horizontal water swim lane for the celebratory fish animation.
 */
export function buildAquariumWinData(grid) {
  if (!grid?.solution || !grid?.tanks) return null;
  const { w, h, tanks, solution } = grid;
  const cellSize = 48;
  const waterCells = [];
  const surfaceSegments = [];
  const bubbles = [];

  for (let i = 0; i < w * h; i++) {
    if (solution[i] !== 1) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    waterCells.push(i);

    const aboveSameTankWater = y > 0 && tanks[i - w] === tanks[i] && solution[i - w] === 1;
    if (!aboveSameTankWater) {
      surfaceSegments.push({
        x1: x * cellSize + 4,
        x2: (x + 1) * cellSize - 4,
        y: y * cellSize + 5,
      });
    }
  }

  if (!waterCells.length) return null;

  // Find the widest contiguous horizontal water run within a single tank for the fish swim lane.
  let bestRun = null;
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const idx = y * w + x;
      if (solution[idx] !== 1) { x++; continue; }
      const tank = tanks[idx];
      let end = x;
      while (end + 1 < w && solution[y * w + end + 1] === 1 && tanks[y * w + end + 1] === tank) {
        end++;
      }
      const len = end - x + 1;
      if (!bestRun || len > bestRun.len) {
        bestRun = { y, xStart: x, xEnd: end, len };
      }
      x = end + 1;
    }
  }

  // Pick up to 8 evenly spaced water cells as bubble spawners.
  const bubbleCount = Math.min(8, waterCells.length);
  const step = Math.max(1, Math.floor(waterCells.length / bubbleCount));
  for (let k = 0; k < bubbleCount; k++) {
    const cell = waterCells[(k * step) % waterCells.length];
    const cx = (cell % w) * cellSize + 14 + ((k * 13) % 20);
    const cy = Math.floor(cell / w) * cellSize + cellSize - 10;
    bubbles.push({
      x: cx,
      y: cy,
      r: 3 + (k % 3) * 1.4,
      delay: (k * 0.35).toFixed(2),
    });
  }

  const swimLane = {
    xMin: bestRun.xStart * cellSize + 18,
    xMax: (bestRun.xEnd + 1) * cellSize - 18,
    y: bestRun.y * cellSize + cellSize * 0.54,
  };

  return {
    viewW: w * cellSize,
    viewH: h * cellSize,
    waterCells,
    surfaceSegments,
    bubbles,
    swimLane,
  };
}

/**
 * Plays a celebratory aquatic animation over the solved Aquarium board:
 * shimmering water surfaces, gently rising bubbles, and a golden-orange fish
 * matching src/aquarium.svg swimming back and forth through the widest basin.
 */
export function startAquariumWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const data = buildAquariumWinData(grid);
  if (!data) return;

  boardEl.querySelector('.win-overlay')?.remove();

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const overlay = svgEl('svg', {
    class: `win-overlay aquarium-win-overlay${reduced ? ' paused' : ''}`,
    viewBox: `0 0 ${data.viewW} ${data.viewH}`,
    'aria-hidden': 'true',
  });

  // Shimmering surface highlights on top of each filled water level.
  for (const seg of data.surfaceSegments) {
    const wave = svgEl('path', {
      class: 'aq-win-surface',
      d: `M${seg.x1} ${seg.y}Q${(seg.x1 + seg.x2) / 2} ${seg.y - 3} ${seg.x2} ${seg.y}`,
    });
    overlay.append(wave);
  }

  // Rising air bubbles inside filled water cells.
  for (const b of data.bubbles) {
    const bubble = svgEl('circle', {
      class: 'aq-win-bubble',
      cx: b.x.toFixed(1),
      cy: b.y.toFixed(1),
      r: b.r.toFixed(1),
      style: `animation-delay:${b.delay}s`,
    });
    overlay.append(bubble);
  }

  // Cheerful golden-orange fish matching src/aquarium.svg.
  const { swimLane } = data;
  const midX = (swimLane.xMin + swimLane.xMax) / 2;
  const fish = svgEl('g', {
    class: 'aq-win-fish',
    transform: `translate(${midX.toFixed(1)} ${swimLane.y.toFixed(1)})`,
  });
  fish.innerHTML = `
    <path fill="#ff8f2b" stroke="#c94b1e" stroke-width="1.5" stroke-linejoin="round" d="M11 0 21-7q-2.5 7 0 14Z"/>
    <ellipse cx="0" cy="0" rx="13" ry="8" fill="#ff7d2c" stroke="#c94b1e" stroke-width="1.5"/>
    <path fill="#fffaf0" d="M-3.5-7.4q2 7.4 0 14.8h3.4q2-7.4 0-14.8Z"/>
    <path fill="#fffaf0" d="M4.5-6.2q1.8 6.2 0 12.4h2.8q1.8-6.2 0-12.4Z"/>
    <circle cx="-7.2" cy="-1.6" r="2.2" fill="#ffffff"/>
    <circle cx="-7.8" cy="-1.6" r="1.2" fill="#123450"/>
  `;
  overlay.append(fish);
  boardEl.append(overlay);

  if (reduced) {
    activeStop = () => {
      overlay.remove();
    };
    return;
  }

  let rafId = 0;
  let stopped = false;
  const startTime = performance.now();
  const span = Math.max(12, swimLane.xMax - swimLane.xMin);
  const period = Math.max(2600, span * 26);

  const tick = now => {
    if (stopped) return;
    const elapsed = now - startTime;
    const phase = (elapsed % period) / period;
    // Smooth cosine oscillation between xMin and xMax.
    const t = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    const fx = swimLane.xMin + t * (swimLane.xMax - swimLane.xMin);
    const fy = swimLane.y + Math.sin(elapsed / 280) * 3.2;
    // Fish faces left by default (head at -x); flip horizontally when moving right.
    const movingRight = Math.sin(phase * Math.PI * 2) > 0;
    const scaleX = movingRight ? -1 : 1;
    fish.setAttribute(
      'transform',
      `translate(${fx.toFixed(1)} ${fy.toFixed(1)}) scale(${scaleX} 1)`
    );
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  activeStop = () => {
    stopped = true;
    cancelAnimationFrame(rafId);
    overlay.remove();
  };
}

function sunpathEdgePoint(x, y, dir, isEntry) {
  const cx = x * 100 + 50;
  const cy = y * 100 + 50;
  if (isEntry) {
    if (dir === 'S') return [cx, y * 100];
    if (dir === 'N') return [cx, y * 100 + 100];
    if (dir === 'E') return [x * 100, cy];
    return [x * 100 + 100, cy];
  }
  if (dir === 'S') return [cx, y * 100 + 100];
  if (dir === 'N') return [cx, y * 100];
  if (dir === 'E') return [x * 100 + 100, cy];
  return [x * 100, cy];
}

/**
 * Extracts solved Sonnenpfad win-animation geometry: up to 4 distinct, visually rich
 * sun-and-rainbow ray paths (prioritizing rays that reflect off clouds) for sequential reveal.
 */
export function buildSunpathWinData(grid) {
  if (!grid?.rays?.length) return null;
  const { w, h, rays } = grid;

  // Prefer cloud-refracted rays with the longest paths, avoiding reverse-ray duplicates.
  const sorted = [...rays].sort((a, b) => {
    if (a.hasCloud !== b.hasCloud) return a.hasCloud ? -1 : 1;
    return b.steps.length - a.steps.length;
  });

  const picked = [];
  const seenPairs = new Set();
  for (const ray of sorted) {
    const pairKey = [ray.id, ray.reverseId].sort().join('|');
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    picked.push(ray);
    if (picked.length >= 4) break;
  }

  const beams = picked.map((ray, idx) => {
    const sunPoints = [];
    const rainbowPoints = [];
    let firstCloudPoint = null;

    for (const step of ray.steps) {
      const pIn = sunpathEdgePoint(step.x, step.y, step.inDir, true);
      const pMid = [step.x * 100 + 50, step.y * 100 + 50];
      const pOut = sunpathEdgePoint(step.x, step.y, step.outDir, false);

      if (step.isFirstCloud) {
        if (!sunPoints.length) sunPoints.push(pIn);
        sunPoints.push(pMid);
        firstCloudPoint = pMid;
        rainbowPoints.push(pMid, pOut);
      } else if (!step.rainbowBefore) {
        if (!sunPoints.length) sunPoints.push(pIn);
        sunPoints.push(pOut);
      } else {
        if (!rainbowPoints.length) rainbowPoints.push(pIn);
        if (step.kind === '/' || step.kind === '\\') rainbowPoints.push(pMid);
        rainbowPoints.push(pOut);
      }
    }

    const toD = pts => pts.length >= 2
      ? pts.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px} ${py}`).join(' ')
      : '';

    let rainbowBounds = null;
    if (rainbowPoints.length >= 2) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of rainbowPoints) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const dx = maxX - minX;
      const dy = maxY - minY;
      rainbowBounds = dx >= dy
        ? { x1: minX, y1: minY, x2: Math.max(maxX, minX + 100), y2: maxY }
        : { x1: minX, y1: minY, x2: maxX, y2: Math.max(maxY, minY + 100) };
    }

    return {
      id: ray.id,
      reverseId: ray.reverseId,
      sunD: toD(sunPoints),
      rainbowD: toD(rainbowPoints),
      firstCloudPoint,
      rainbowBounds,
      delay: (idx * 0.8).toFixed(2),
    };
  });

  return {
    viewW: w * 100,
    viewH: h * 100,
    beams,
  };
}

/**
 * Plays a celebratory sequential sun-and-rainbow light-beam animation over the solved Sonnenpfad board:
 * a glowing golden sunbeam shoots from the border to the first angled raincloud, bursts into a prism
 * starburst flash, and refracts into a vivid rainbow beam sweeping across the solved board.
 */
export function startSunpathWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const data = buildSunpathWinData(grid);
  if (!data?.beams.length) return;

  boardEl.querySelector('.win-overlay')?.remove();
  for (const clue of boardEl.querySelectorAll('.sp-clue.win-lit')) {
    clue.classList.remove('win-lit');
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const overlay = svgEl('svg', {
    class: `win-overlay sunpath-win-overlay${reduced ? ' paused' : ''}`,
    viewBox: `0 0 ${data.viewW} ${data.viewH}`,
    'aria-hidden': 'true',
  });

  const defs = svgEl('defs');
  data.beams.forEach((beam, idx) => {
    const rb = beam.rainbowBounds ?? { x1: 0, y1: 0, x2: data.viewW, y2: data.viewH };
    const grad = svgEl('linearGradient', {
      id: `sp-win-rainbow-${idx}`,
      gradientUnits: 'userSpaceOnUse',
      x1: rb.x1,
      y1: rb.y1,
      x2: rb.x2,
      y2: rb.y2,
    });
    grad.innerHTML = `
      <stop offset="0%" stop-color="#ff6b8b"/>
      <stop offset="25%" stop-color="#ffd166"/>
      <stop offset="50%" stop-color="#4ce0a6"/>
      <stop offset="75%" stop-color="#4db8ff"/>
      <stop offset="100%" stop-color="#a675ff"/>
    `;
    defs.append(grad);
  });
  overlay.append(defs);

  const beamNodes = data.beams.map((beam, idx) => {
    const group = svgEl('g', {
      class: 'sp-win-ray',
      opacity: '0',
    });

    let sunBand = null;
    let sunCore = null;
    if (beam.sunD) {
      sunBand = svgEl('path', { class: 'sp-win-sun-band sp-beam-sun-band', d: beam.sunD });
      sunCore = svgEl('path', { class: 'sp-win-sun-core sp-beam-sun-core', d: beam.sunD });
      group.append(sunBand, sunCore);
    }

    let rainbowBand = null;
    let rainbowCore = null;
    if (beam.rainbowD) {
      rainbowBand = svgEl('path', {
        class: 'sp-win-rainbow-band sp-beam-rainbow-band',
        stroke: `url(#sp-win-rainbow-${idx})`,
        d: beam.rainbowD,
      });
      rainbowCore = svgEl('path', { class: 'sp-win-rainbow-core sp-beam-rainbow-core', d: beam.rainbowD });
      group.append(rainbowBand, rainbowCore);
    }

    let flashGroup = null;
    let flashRing = null;
    if (beam.firstCloudPoint) {
      const [fx, fy] = beam.firstCloudPoint;
      const outer = svgEl('g', { transform: `translate(${fx} ${fy})` });
      flashRing = svgEl('circle', {
        class: 'sp-win-flash-ring',
        r: '14',
        fill: 'none',
        stroke: '#ffffff',
        'stroke-width': '5',
        opacity: '0',
      });
      flashGroup = svgEl('g', {
        class: 'sp-beam-flash',
        opacity: reduced ? '1' : '0',
      });
      flashGroup.innerHTML = `
        <circle r="22" fill="#fff7cc" opacity=".78"/>
        <path d="M0-30 L7-7 L30 0 L7 7 L0 30 L-7 7 L-30 0 L-7-7 Z" fill="#ffffff"/>
        <circle r="9" fill="#ffd166"/>
      `;
      outer.append(flashRing, flashGroup);
      group.append(outer);
    }

    overlay.append(group);
    return { beam, group, sunBand, sunCore, rainbowBand, rainbowCore, flashGroup, flashRing };
  });

  // Traveling glowing light orb sprite that leads each beam!
  const orb = svgEl('g', { class: 'sp-win-orb', opacity: '0' });
  orb.innerHTML = `
    <circle class="sp-win-orb-halo" r="26" fill="#ffd166" opacity=".48"/>
    <circle class="sp-win-orb-body" r="13" fill="#ffffff" stroke="#ffb703" stroke-width="3.5"/>
    <path d="M0-18 L4-4 L18 0 L4 4 L0 18 L-4 4 L-18 0 L-4-4 Z" fill="#ffffff"/>
  `;
  const orbHalo = orb.querySelector('.sp-win-orb-halo');
  const orbBody = orb.querySelector('.sp-win-orb-body');
  overlay.append(orb);
  boardEl.append(overlay);

  const clearLitClues = () => {
    for (const clue of boardEl.querySelectorAll('.sp-clue.win-lit')) {
      clue.classList.remove('win-lit');
    }
  };

  // Measure path lengths safely (JSDOM may not implement getTotalLength)
  const measure = path => {
    if (!path || typeof path.getTotalLength !== 'function') return 0;
    try { return path.getTotalLength(); } catch { return 0; }
  };
  const pointAt = (path, dist) => {
    if (!path || typeof path.getPointAtLength !== 'function') return null;
    try { return path.getPointAtLength(dist); } catch { return null; }
  };

  const metrics = beamNodes.map(n => ({
    ...n,
    sunLen: measure(n.sunBand),
    rainLen: measure(n.rainbowBand),
  }));

  const CYCLE_MS = reduced ? 2600 : 2100; // per beam
  const totalCycle = CYCLE_MS * metrics.length;
  let rafId = 0;
  let stopped = false;
  let lastLitIdx = -1;
  const startTime = performance.now();

  const tick = now => {
    if (stopped) return;
    const elapsed = (now - startTime) % totalCycle;
    const activeIdx = Math.floor(elapsed / CYCLE_MS);
    const localT = (elapsed % CYCLE_MS) / CYCLE_MS; // 0..1 within current beam

    if (activeIdx !== lastLitIdx) {
      clearLitClues();
      const activeBeam = metrics[activeIdx].beam;
      boardEl.querySelector(`.sp-clue[data-ray="${activeBeam.id}"]`)?.classList.add('win-lit');
      boardEl.querySelector(`.sp-clue[data-ray="${activeBeam.reverseId}"]`)?.classList.add('win-lit');
      lastLitIdx = activeIdx;
    }

    for (let i = 0; i < metrics.length; i++) {
      const m = metrics[i];
      if (i !== activeIdx) {
        m.group.setAttribute('opacity', '0');
        continue;
      }

      if (reduced) {
        // Calm, accessible sequential cross-fade: one ray at a time, no rapid motion or flashing.
        const fadeIn = Math.min(1, localT / 0.22);
        const fadeOut = localT > 0.78 ? Math.max(0, 1 - (localT - 0.78) / 0.22) : 1;
        m.group.setAttribute('opacity', (fadeIn * fadeOut * 0.92).toFixed(3));
        continue;
      }

      // Timeline within a single beam:
      // 0.00..0.28: sunbeam shoots from entry to first cloud
      // 0.25..0.52: prism starburst flashes & expands at first cloud
      // 0.28..0.72: rainbow beam shoots from first cloud to exit
      // 0.72..0.86: full beam shimmers brightly
      // 0.86..1.00: smooth fade out
      const fadeOut = localT > 0.86 ? Math.max(0, 1 - (localT - 0.86) / 0.14) : 1;
      m.group.setAttribute('opacity', fadeOut.toFixed(3));

      const hasRain = Boolean(m.rainbowBand && m.rainLen > 0);
      const sunEndT = hasRain ? 0.28 : 0.72;
      const sunP = Math.min(1, localT / sunEndT);
      const rainP = hasRain ? Math.max(0, Math.min(1, (localT - 0.28) / 0.44)) : 0;

      if (m.sunBand && m.sunLen > 0) {
        const drawn = m.sunLen * sunP;
        m.sunBand.style.strokeDasharray = `${drawn.toFixed(1)} ${(m.sunLen + 10).toFixed(1)}`;
        m.sunBand.style.strokeDashoffset = '0';
        m.sunCore.style.strokeDasharray = `${drawn.toFixed(1)} ${(m.sunLen + 10).toFixed(1)}`;
        m.sunCore.style.strokeDashoffset = '0';
      }

      if (m.rainbowBand && m.rainLen > 0) {
        const drawn = m.rainLen * rainP;
        m.rainbowBand.style.strokeDasharray = `${drawn.toFixed(1)} ${(m.rainLen + 10).toFixed(1)}`;
        m.rainbowBand.style.strokeDashoffset = '0';
        m.rainbowCore.style.strokeDasharray = `${drawn.toFixed(1)} ${(m.rainLen + 10).toFixed(1)}`;
        m.rainbowCore.style.strokeDashoffset = '0';
      }

      if (m.flashGroup) {
        if (localT >= 0.25 && localT <= 0.88) {
          const burstP = Math.min(1, (localT - 0.25) / 0.18);
          const scale = 0.55 + Math.sin(burstP * Math.PI) * 0.75 + 0.35 * burstP;
          m.flashGroup.setAttribute('opacity', fadeOut.toFixed(3));
          m.flashGroup.setAttribute('transform', `scale(${scale.toFixed(2)})`);
          const ringP = Math.min(1, (localT - 0.25) / 0.32);
          m.flashRing.setAttribute('r', (14 + ringP * 44).toFixed(1));
          m.flashRing.setAttribute('opacity', ((1 - ringP) * 0.85).toFixed(3));
        } else {
          m.flashGroup.setAttribute('opacity', '0');
          m.flashRing.setAttribute('opacity', '0');
        }
      }

      // Position traveling light orb at the beam tip
      let pt = null;
      let isRainbow = false;
      if (localT < sunEndT && m.sunBand && m.sunLen > 0) {
        pt = pointAt(m.sunBand, m.sunLen * sunP);
      } else if (hasRain && localT >= 0.28 && localT <= 0.74) {
        pt = pointAt(m.rainbowBand, m.rainLen * rainP);
        isRainbow = true;
      }

      if (pt) {
        orb.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
        orb.setAttribute('opacity', fadeOut.toFixed(3));
        orbHalo.setAttribute('fill', isRainbow ? '#a675ff' : '#ffd166');
        orbBody.setAttribute('stroke', isRainbow ? '#4ce0a6' : '#ffb703');
      } else {
        orb.setAttribute('opacity', '0');
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  activeStop = () => {
    stopped = true;
    cancelAnimationFrame(rafId);
    clearLitClues();
    overlay.remove();
  };
}





