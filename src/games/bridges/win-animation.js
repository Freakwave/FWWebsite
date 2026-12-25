import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

/**
 * Builds the continuous archipelago tour, lighthouse island selection, water ripple
 * timing, and bridge lantern positions for the Inselbrücken win animation.
 */
export function buildBridgesTour(grid, { step = 54, pad = 32 } = {}) {
  const { islands, edges, incident, solution } = grid ?? {};
  if (!islands?.length || !edges?.length || !solution) return null;

  const coord = isl => [pad + isl.x * step, pad + isl.y * step];

  // Pick the highest-degree island as the coastal lighthouse island
  let lighthouse = islands[0];
  for (const isl of islands) {
    if (
      isl.target > lighthouse.target
      || (isl.target === lighthouse.target && (isl.x - isl.y) > (lighthouse.x - lighthouse.y))
    ) {
      lighthouse = isl;
    }
  }

  // Build adjacency of solved bridges
  const adj = islands.map(() => []);
  for (const edge of edges) {
    const count = Number(solution[edge.id] ?? 0);
    if (count < 1) continue;
    adj[edge.a].push({ to: edge.b, edge, count });
    adj[edge.b].push({ to: edge.a, edge, count });
  }
  for (const list of adj) {
    list.sort((a, b) => a.to - b.to);
  }

  // BFS distances from lighthouse for staggered water ripples & lantern illumination
  const dist = new Int32Array(islands.length).fill(-1);
  const queue = [lighthouse.id];
  dist[lighthouse.id] = 0;
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const { to } of adj[u]) {
      if (dist[to] === -1) {
        dist[to] = dist[u] + 1;
        queue.push(to);
      }
    }
  }

  // Spanning-tree DFS closed tour visiting every island along real solved bridges
  const visited = new Uint8Array(islands.length);
  const tourNodes = [lighthouse.id];
  visited[lighthouse.id] = 1;
  const dfs = u => {
    for (const { to } of adj[u]) {
      if (visited[to]) continue;
      visited[to] = 1;
      tourNodes.push(to);
      dfs(to);
      tourNodes.push(u);
    }
  };
  dfs(lighthouse.id);

  const segments = [];
  let totalLen = 0;
  for (let i = 0; i + 1 < tourNodes.length; i++) {
    const fromId = tourNodes[i];
    const toId = tourNodes[i + 1];
    const [x1, y1] = coord(islands[fromId]);
    const [x2, y2] = coord(islands[toId]);
    const len = Math.hypot(x2 - x1, y2 - y1);
    segments.push({
      fromId,
      toId,
      x1,
      y1,
      x2,
      y2,
      len,
      startDist: totalLen,
      endDist: totalLen + len,
    });
    totalLen += len;
  }

  // Compute warm golden lanterns strung along every solved bridge
  const lanterns = [];
  for (const edge of edges) {
    const count = Number(solution[edge.id] ?? 0);
    if (count < 1) continue;
    const [x1, y1] = coord(islands[edge.a]);
    const [x2, y2] = coord(islands[edge.b]);
    const spanLen = Math.hypot(x2 - x1, y2 - y1);
    const wave = Math.min(
      dist[edge.a] >= 0 ? dist[edge.a] : 0,
      dist[edge.b] >= 0 ? dist[edge.b] : 0,
    );
    const fracs = spanLen > step * 1.6 ? [0.34, 0.66] : [0.5];
    const offsets = count === 2 ? [-5.4, 5.4] : [0];
    for (const t of fracs) {
      for (const off of offsets) {
        const bx = x1 + (x2 - x1) * t + (edge.dir === 'V' ? off : 0);
        const by = y1 + (y2 - y1) * t + (edge.dir === 'H' ? off : 0);
        lanterns.push({
          x: bx,
          y: by,
          edgeId: edge.id,
          delay: wave * 0.14 + t * 0.12,
        });
      }
    }
  }

  const ripples = islands.map(isl => {
    const [x, y] = coord(isl);
    return {
      islandId: isl.id,
      x,
      y,
      delay: Math.max(0, dist[isl.id]) * 0.18,
    };
  });

  return {
    lighthouseId: lighthouse.id,
    lighthousePoint: coord(lighthouse),
    tourNodes,
    segments,
    totalLen,
    lanterns,
    ripples,
  };
}

/**
 * Plays the Inselbrücken win animation:
 * - Water foam ripples pulsing around every connected island
 * - Miniature red-and-white coastal lighthouse with sweeping golden light cone
 * - Twinkling golden bridge lanterns strung along every single & double wooden bridge
 * - The red-capped lantern-keeper strolling continuously across the connected bridges
 */
export function startBridgesWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const tour = buildBridgesTour(grid);
  if (!tour) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const layer = svgEl('g', { class: 'bridges-win-layer', 'aria-hidden': 'true' });

  // Gradients for lighthouse light cone and lantern-keeper glow
  const defs = svgEl('defs');
  const beamGrad = svgEl('linearGradient', { id: 'bridgeLighthouseBeamGrad', x1: '0', y1: '0', x2: '1', y2: '0' });
  beamGrad.append(
    svgEl('stop', { offset: '0%', 'stop-color': '#fff5b5', 'stop-opacity': '0.72' }),
    svgEl('stop', { offset: '55%', 'stop-color': '#ffd25a', 'stop-opacity': '0.28' }),
    svgEl('stop', { offset: '100%', 'stop-color': '#ffd25a', 'stop-opacity': '0' }),
  );
  const keeperGlow = svgEl('radialGradient', { id: 'bridgeKeeperGlowGrad', cx: '50%', cy: '50%', r: '50%' });
  keeperGlow.append(
    svgEl('stop', { offset: '0%', 'stop-color': '#fff7c2', 'stop-opacity': '0.95' }),
    svgEl('stop', { offset: '45%', 'stop-color': '#ffc947', 'stop-opacity': '0.52' }),
    svgEl('stop', { offset: '100%', 'stop-color': '#ff9924', 'stop-opacity': '0' }),
  );
  defs.append(beamGrad, keeperGlow);
  layer.append(defs);

  // 1. Water ripples around islands (inserted behind islands)
  const rippleGroup = svgEl('g', { class: 'bridges-win-ripples' });
  for (const r of tour.ripples) {
    const ring = svgEl('circle', {
      class: 'bridges-win-ripple',
      cx: r.x,
      cy: r.y,
      r: '22',
      style: `animation-delay: ${r.delay.toFixed(2)}s`,
    });
    rippleGroup.append(ring);
  }
  layer.append(rippleGroup);

  // 2. Twinkling golden lanterns along every solved bridge
  const lanternGroup = svgEl('g', { class: 'bridges-win-lanterns' });
  for (const l of tour.lanterns) {
    const g = svgEl('g', { transform: `translate(${l.x.toFixed(1)} ${l.y.toFixed(1)})` });
    g.append(
      svgEl('circle', {
        class: 'bridges-win-lantern-halo',
        r: '6.8',
        style: `animation-delay: ${(l.delay % 1.8).toFixed(2)}s`,
      }),
      svgEl('circle', {
        class: 'bridges-win-lantern-core',
        r: '2.6',
      }),
    );
    lanternGroup.append(g);
  }
  layer.append(lanternGroup);

  // 3. Rotating lighthouse beam & miniature red-and-white lighthouse beacon on main island
  const [lx, ly] = tour.lighthousePoint;
  const lighthouseWrap = svgEl('g', {
    class: 'bridges-win-lighthouse',
    transform: `translate(${lx} ${ly})`,
  });
  const beamRotator = svgEl('g', { class: 'bridges-win-beam-rotator', transform: 'translate(0 -15) rotate(-25)' });
  beamRotator.append(
    svgEl('polygon', { class: 'bridges-win-lighthouse-beam', points: '0,0 78,-18 78,18' }),
    svgEl('polygon', { class: 'bridges-win-lighthouse-beam', points: '0,0 -78,-18 -78,18' }),
  );
  lighthouseWrap.append(beamRotator);

  // Tiny red-and-white lighthouse perched on the top rim of the lighthouse island
  const miniTower = svgEl('g', { transform: 'translate(0 -15)' });
  miniTower.append(
    svgEl('path', { d: 'M-5 8L-3.5-8H3.5L5 8Z', fill: '#fffaf0', stroke: '#1b3d57', 'stroke-width': '1.2' }),
    svgEl('path', { d: 'M-4.3 2H4.3L3.9-2.8H-3.9Z', fill: '#e04f35' }),
    svgEl('rect', { x: '-5.5', y: '-10', width: '11', height: '2.2', rx: '1', fill: '#1b3d57' }),
    svgEl('circle', { cx: '0', cy: '-12.5', r: '3.2', fill: '#fff4b5', stroke: '#d96b18', 'stroke-width': '1' }),
    svgEl('path', { d: 'M-4-14.5q4-4.5 8 0Z', fill: '#e04f35', stroke: '#1b3d57', 'stroke-width': '1' }),
  );
  lighthouseWrap.append(miniTower);
  layer.append(lighthouseWrap);

  // 4. Arrival sparkle ring at visited islands
  const arrivalSpark = svgEl('circle', {
    class: 'bridges-win-spark-ring',
    cx: lx,
    cy: ly,
    r: '18',
    fill: 'none',
    stroke: '#ffd159',
    'stroke-width': '3',
    opacity: '0',
  });
  layer.append(arrivalSpark);

  // 5. Charming red-capped lantern-keeper strolling across the bridges (echoing src/bridges.svg)
  const keeper = svgEl('g', { class: 'bridges-win-keeper', transform: `translate(${lx} ${ly})` });
  const keeperInner = svgEl('g', { class: 'bridges-win-keeper-body' });
  keeperInner.append(
    svgEl('ellipse', { cx: '0', cy: '7.5', rx: '6.5', ry: '2.4', fill: '#10445e', opacity: '0.35' }),
    svgEl('circle', { cx: '8.5', cy: '-1.5', r: '10.5', fill: 'url(#bridgeKeeperGlowGrad)' }),
    svgEl('path', { d: 'M-4.5 5.5l1.2-9h6.6l1.2 9Z', fill: '#17877d', stroke: '#0f4748', 'stroke-width': '1.1', 'stroke-linejoin': 'round' }),
    svgEl('path', { d: 'M-3.8-3.2h7.6l-.8 2.6h-6Z', fill: '#ffca3a' }),
    svgEl('circle', { cx: '0', cy: '-7.2', r: '4', fill: '#ffe1c2', stroke: '#5b3b2c', 'stroke-width': '1' }),
    svgEl('path', { d: 'M-4.4-8c.8-4.2 8-4.2 8.8 0Z', fill: '#e04f35', stroke: '#7d2517', 'stroke-width': '1' }),
    svgEl('line', { x1: '-4.2', y1: '-8', x2: '5.5', y2: '-7.8', stroke: '#7d2517', 'stroke-width': '1.2', 'stroke-linecap': 'round' }),
    svgEl('line', { x1: '3.2', y1: '-1.5', x2: '7.5', y2: '-0.8', stroke: '#17877d', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    svgEl('rect', { x: '6.8', y: '-3.5', width: '3.6', height: '4.6', rx: '1.4', fill: '#fff6be', stroke: '#cc6414', 'stroke-width': '0.9' }),
  );
  keeper.append(keeperInner);
  layer.append(keeper);

  boardEl.append(layer);

  if (!tour.segments.length || tour.totalLen <= 0) {
    setActiveStop(() => {
      layer.remove();
    });
    return;
  }

  let rafId = 0;
  let stopped = false;
  const start = performance.now();
  const speed = reduced ? 44 : 78; // SVG units per second (calmer glide under reduced motion)
  const beamSpeed = reduced ? 18 : 42; // degrees per second
  let lastSegIdx = -1;
  let sparkStart = -1;
  let sparkX = lx;
  let sparkY = ly;

  const tick = now => {
    if (stopped) return;
    const elapsedSec = (now - start) / 1000;

    // Rotate lighthouse beam smoothly
    const beamAngle = (elapsedSec * beamSpeed) % 360;
    beamRotator.setAttribute('transform', `translate(0 -15) rotate(${beamAngle.toFixed(1)})`);

    // Move lantern-keeper continuously along the closed archipelago tour
    const distAlong = (elapsedSec * speed) % tour.totalLen;
    let segIdx = 0;
    for (let i = 0; i < tour.segments.length; i++) {
      if (distAlong <= tour.segments[i].endDist || i === tour.segments.length - 1) {
        segIdx = i;
        break;
      }
    }
    const seg = tour.segments[segIdx];
    if (segIdx !== lastSegIdx) {
      lastSegIdx = segIdx;
      sparkStart = elapsedSec;
      sparkX = seg.x1;
      sparkY = seg.y1;
    }

    const t = seg.len > 0 ? Math.max(0, Math.min(1, (distAlong - seg.startDist) / seg.len)) : 0;
    const kx = seg.x1 + (seg.x2 - seg.x1) * t;
    const ky = seg.y1 + (seg.y2 - seg.y1) * t;
    const bob = reduced ? 0 : -Math.abs(Math.sin(elapsedSec * 9.5)) * 2.4;
    const facing = seg.x2 < seg.x1 - 1 ? -1 : 1;

    keeper.setAttribute('transform', `translate(${kx.toFixed(1)} ${(ky + bob).toFixed(1)})`);
    keeperInner.setAttribute('transform', `scale(${facing} 1)`);

    // Pulse golden arrival ring when entering an island (suppressed under reduced motion)
    if (!reduced && sparkStart >= 0) {
      const sp = (elapsedSec - sparkStart) / 0.55;
      if (sp >= 0 && sp <= 1) {
        arrivalSpark.setAttribute('cx', sparkX.toFixed(1));
        arrivalSpark.setAttribute('cy', sparkY.toFixed(1));
        arrivalSpark.setAttribute('r', (19 + sp * 14).toFixed(1));
        arrivalSpark.setAttribute('opacity', ((1 - sp) * 0.85).toFixed(3));
      } else {
        arrivalSpark.setAttribute('opacity', '0');
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
    layer.remove();
  });
}







