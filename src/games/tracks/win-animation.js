import { sampleTangent, setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
const DIR_VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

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

        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        if (!reduced && fade > 0.5 && now - lastPuffAt > 190) {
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
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
  });
}
