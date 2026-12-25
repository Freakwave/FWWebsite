import { sampleTangent, setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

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

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const highlightDuration = Math.min(1300, Math.max(700, data.order.length * 24));
  const boatDelay = highlightDuration * 0.45;
  // Consistent sailing speed (~110 SVG units/sec; calmer ~65 units/sec under reduced motion).
  const lapDuration = Math.max(4800, (loopLen / (reduced ? 65 : 110)) * 1000);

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

      // Gentle buoyant rocking as the paper boat rides the current (steady glide under reduced motion).
      const rock = reduced ? 0 : Math.sin(sailElapsed * 0.0085) * 5.5;
      const bob = reduced ? 1 : 1 + Math.sin(sailElapsed * 0.0065) * 0.04;

      boatGroup.setAttribute(
        'transform',
        `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${(pose.angle + rock).toFixed(1)}) scale(${bob.toFixed(3)})`
      );
      boatGroup.setAttribute('opacity', boatFade.toFixed(2));

      if (!reduced && boatFade > 0.6 && now - lastRippleAt > 250) {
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
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
  });
}
