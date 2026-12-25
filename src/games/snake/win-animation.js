import { sampleTangent, setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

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

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const maskPath = defs.querySelector('.snake-mask-path');
  const loopLen = bodyMain.getTotalLength();
  const targetGap = Math.min(44, Math.max(24, loopLen * 0.12));
  const emergeDuration = 650;
  // Smooth, lively slither speed (~125 SVG units/sec; calmer ~72 units/sec under reduced motion).
  const lapDuration = Math.max(4200, (loopLen / (reduced ? 72 : 125)) * 1000);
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
    const tailWag = reduced ? 0 : Math.sin(elapsed / 120) * 9;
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

    // Periodic playful tongue flick (suppressed under reduced motion).
    if (tongueEl) {
      const flickPhase = (elapsed % 1300) / 1300;
      const flick = !reduced && flickPhase < 0.22 ? Math.sin((flickPhase / 0.22) * Math.PI) : 0;
      tongueEl.setAttribute('transform', `scale(${(0.5 + 0.55 * flick).toFixed(2)} 1)`);
      tongueEl.setAttribute('opacity', (0.35 + 0.65 * flick).toFixed(2));
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
  });
}
