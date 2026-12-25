import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

/**
 * Extracts solved Aquarium geometry: water surface segments, rising bubble anchors,
 * filled basins ordered into a jumping tour, parabolic jump arcs between basins,
 * and the widest horizontal water swim lane.
 */
export function buildAquariumWinData(grid) {
  if (!grid?.solution || !grid?.tanks) return null;
  const { w, h, tanks, solution } = grid;
  const cellSize = 48;
  const waterCells = [];
  const surfaceSegments = [];
  const bubbles = [];
  const cellsByTank = new Map();

  for (let i = 0; i < w * h; i++) {
    if (solution[i] !== 1) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    const tank = tanks[i];
    waterCells.push(i);

    if (!cellsByTank.has(tank)) cellsByTank.set(tank, []);
    cellsByTank.get(tank).push(i);

    const aboveSameTankWater = y > 0 && tanks[i - w] === tank && solution[i - w] === 1;
    if (!aboveSameTankWater) {
      surfaceSegments.push({
        x1: x * cellSize + 4,
        x2: (x + 1) * cellSize - 4,
        y: y * cellSize + 5,
      });
    }
  }

  if (!waterCells.length) return null;

  // Find the widest contiguous horizontal water run within a single tank.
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

  // Build per-basin geometry (surface row, swim span, center).
  const rawBasins = [];
  for (const [tank, cells] of cellsByTank.entries()) {
    let minY = Infinity;
    for (const c of cells) {
      const y = Math.floor(c / w);
      if (y < minY) minY = y;
    }
    const topXs = cells
      .filter(c => Math.floor(c / w) === minY)
      .map(c => c % w)
      .sort((a, b) => a - b);

    // Pick the widest contiguous horizontal run on the basin's water surface.
    let runStart = topXs[0];
    let runEnd = topXs[0];
    let bestStart = runStart;
    let bestEnd = runEnd;
    for (let k = 1; k < topXs.length; k++) {
      if (topXs[k] === runEnd + 1) {
        runEnd = topXs[k];
      } else {
        if (runEnd - runStart > bestEnd - bestStart) {
          bestStart = runStart;
          bestEnd = runEnd;
        }
        runStart = topXs[k];
        runEnd = topXs[k];
      }
    }
    if (runEnd - runStart > bestEnd - bestStart) {
      bestStart = runStart;
      bestEnd = runEnd;
    }

    const xMinRaw = bestStart * cellSize + 15;
    const xMaxRaw = (bestEnd + 1) * cellSize - 15;
    const cx = (bestStart + bestEnd + 1) * cellSize * 0.5;
    const xMin = xMinRaw <= xMaxRaw ? xMinRaw : cx;
    const xMax = xMinRaw <= xMaxRaw ? xMaxRaw : cx;
    const surfaceY = minY * cellSize + 6;
    const swimY = minY * cellSize + cellSize * 0.54;

    rawBasins.push({
      tank,
      cells,
      surfaceRow: minY,
      surfaceY,
      swimY,
      xMin,
      xMax,
      cx,
    });
  }

  // Order filled basins into a smooth nearest-neighbor tour starting top-left.
  rawBasins.sort((a, b) => a.surfaceRow - b.surfaceRow || a.cx - b.cx);
  const basins = [];
  const remaining = rawBasins.slice();
  if (remaining.length) {
    basins.push(remaining.shift());
    while (remaining.length) {
      const prev = basins[basins.length - 1];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        const d = Math.hypot(cand.cx - prev.cx, cand.swimY - prev.swimY);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      basins.push(remaining.splice(bestIdx, 1)[0]);
    }
  }

  // Build basin-to-basin swim + parabolic jump legs.
  const jumps = [];
  const basinCount = basins.length;
  for (let i = 0; i < basinCount; i++) {
    const from = basins[i];
    const to = basins[(i + 1) % basinCount];
    const prev = basins[(i - 1 + basinCount) % basinCount];

    const entryX = basinCount === 1
      ? from.xMin
      : prev.cx < from.cx ? from.xMin : prev.cx > from.cx ? from.xMax : from.cx;
    const launchX = basinCount === 1
      ? from.xMax
      : to.cx > from.cx ? from.xMax : to.cx < from.cx ? from.xMin : from.cx;
    const landX = basinCount === 1
      ? from.xMin
      : to.cx > from.cx ? to.xMin : to.cx < from.cx ? to.xMax : to.cx;

    const dist = Math.hypot(landX - launchX, to.swimY - from.swimY);
    const arcLift = Math.max(40, Math.min(105, dist * 0.34 + 24));
    const peakY = Math.max(-20, Math.min(from.surfaceY, to.surfaceY) - arcLift);
    const ctrlX = (launchX + landX) / 2;
    const ctrlY = 2 * peakY - 0.5 * (from.swimY + to.swimY);

    const swimSpan = Math.abs(launchX - entryX);
    const swimMs = Math.max(420, Math.min(820, 420 + swimSpan * 4));
    const jumpMs = Math.max(600, Math.min(1100, 520 + dist * 2.1));

    jumps.push({
      fromTank: from.tank,
      toTank: to.tank,
      entryX,
      launchX,
      fromY: from.swimY,
      fromSurfaceY: from.surfaceY,
      landX,
      toY: to.swimY,
      toSurfaceY: to.surfaceY,
      ctrlX,
      ctrlY,
      swimMs,
      jumpMs,
    });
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
    basins,
    jumps,
  };
}

function createAquariumFishMarkup() {
  // Golden-orange striped fish matching src/aquarium.svg, oriented facing RIGHT (+x).
  return `
    <g class="aq-fish-sprite">
      <path class="aq-fish-tail" fill="#ff8f2b" stroke="#c94b1e" stroke-width="1.5" stroke-linejoin="round" d="M-11 0 -21-7q2.5 7 0 14Z"/>
      <path fill="#ff9e3d" stroke="#c94b1e" stroke-width="1.3" stroke-linejoin="round" d="M-3 -7.5q4 -5.5 9 -2.5q-3 2 -4 3Z"/>
      <ellipse cx="0" cy="0" rx="13" ry="8" fill="#ff7d2c" stroke="#c94b1e" stroke-width="1.5"/>
      <path fill="#fffaf0" d="M3.5-7.4q-2 7.4 0 14.8h-3.4q-2-7.4 0-14.8Z"/>
      <path fill="#fffaf0" d="M-4.5-6.2q-1.8 6.2 0 12.4h-2.8q-1.8-6.2 0-12.4Z"/>
      <circle cx="7.2" cy="-1.6" r="2.2" fill="#ffffff"/>
      <circle cx="7.8" cy="-1.6" r="1.2" fill="#123450"/>
      <circle cx="8.2" cy="-2.1" r=".45" fill="#ffffff"/>
    </g>
  `;
}

/**
 * Plays a celebratory aquatic animation over the solved Aquarium board:
 * shimmering water surfaces, gently rising bubbles, and a golden-orange fish
 * matching src/aquarium.svg leaping playfully from basin to basin with water splashes.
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

  const splashLayer = svgEl('g', { class: 'aq-splash-layer' });

  // Cheerful golden-orange fish matching src/aquarium.svg.
  const firstBasin = data.basins[0];
  const initX = firstBasin ? firstBasin.cx : (data.swimLane.xMin + data.swimLane.xMax) / 2;
  const initY = firstBasin ? firstBasin.swimY : data.swimLane.y;
  const fish = svgEl('g', {
    class: 'aq-win-fish',
    transform: `translate(${initX.toFixed(1)} ${initY.toFixed(1)})`,
  });
  fish.innerHTML = createAquariumFishMarkup();

  overlay.append(splashLayer, fish);
  boardEl.append(overlay);

  if (!data.jumps.length) {
    setActiveStop(() => {
      overlay.remove();
    });
    return;
  }

  const spawnSplash = (x, y) => {
    if (reduced) return;
    const ring = svgEl('ellipse', {
      class: 'aq-splash-ring',
      cx: x.toFixed(1),
      cy: y.toFixed(1),
      rx: '6',
      ry: '2.5',
    });
    splashLayer.append(ring);
    ring.addEventListener('animationend', () => ring.remove(), { once: true });

    const drops = [
      { dx: -11, dy: -14, r: 2.3 },
      { dx: -4, dy: -19, r: 2.6 },
      { dx: 5, dy: -18, r: 2.4 },
      { dx: 12, dy: -13, r: 2.1 },
    ];
    for (const d of drops) {
      const drop = svgEl('circle', {
        class: 'aq-splash-drop',
        cx: x.toFixed(1),
        cy: y.toFixed(1),
        r: d.r.toFixed(1),
      });
      drop.style.setProperty('--dx', `${d.dx}px`);
      drop.style.setProperty('--dy', `${d.dy}px`);
      splashLayer.append(drop);
      drop.addEventListener('animationend', () => drop.remove(), { once: true });
    }
    while (splashLayer.childElementCount > 32) splashLayer.firstChild?.remove();
  };

  // Precompute cumulative timeline across all basin legs (calmer pacing under reduced motion).
  const pace = reduced ? 1.55 : 1;
  let totalCycle = 0;
  const timeline = data.jumps.map(leg => {
    const start = totalCycle;
    const swimDur = leg.swimMs * pace;
    const jumpDur = leg.jumpMs * pace;
    const jumpStart = start + swimDur;
    const end = jumpStart + jumpDur;
    totalCycle = end;
    return { leg, start, jumpStart, end, swimDur, jumpDur };
  });

  let rafId = 0;
  let stopped = false;
  let lastPhaseKey = '';
  const startTime = performance.now();

  const tick = now => {
    if (stopped) return;
    const elapsed = Math.max(0, now - startTime);
    const cycleT = elapsed % totalCycle;

    let activeIdx = 0;
    for (let i = 0; i < timeline.length; i++) {
      if (cycleT < timeline[i].end) {
        activeIdx = i;
        break;
      }
    }
    const { leg, start, jumpStart, swimDur, jumpDur } = timeline[activeIdx];
    const inJump = cycleT >= jumpStart;
    const phaseKey = `${activeIdx}:${inJump ? 'jump' : 'swim'}`;

    if (phaseKey !== lastPhaseKey) {
      if (inJump) {
        spawnSplash(leg.launchX, leg.fromSurfaceY);
      } else if (lastPhaseKey !== '') {
        spawnSplash(leg.entryX, leg.fromSurfaceY);
      }
      lastPhaseKey = phaseKey;
    }

    if (!inJump) {
      const u = (cycleT - start) / swimDur;
      const eased = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const fx = leg.entryX + (leg.launchX - leg.entryX) * eased;
      const fy = leg.fromY + (reduced ? 0 : Math.sin(elapsed / 145) * 2.8);
      const swimDir = leg.launchX !== leg.entryX
        ? Math.sign(leg.launchX - leg.entryX)
        : (leg.landX >= leg.launchX ? 1 : -1);
      // Tilt upward gently right before breaching out of the water.
      const prep = u > 0.78 ? ((u - 0.78) / 0.22) : 0;
      const pitch = -28 * prep;
      const scaleX = swimDir >= 0 ? 1 : -1;
      fish.setAttribute(
        'transform',
        `translate(${fx.toFixed(1)} ${fy.toFixed(1)}) scale(${scaleX} 1) rotate(${pitch.toFixed(1)})`
      );
    } else {
      const u = (cycleT - jumpStart) / jumpDur;
      const inv = 1 - u;
      // Quadratic Bezier P(u) from (launchX, fromY) via (ctrlX, ctrlY) to (landX, toY).
      const fx = inv * inv * leg.launchX + 2 * inv * u * leg.ctrlX + u * u * leg.landX;
      const fy = inv * inv * leg.fromY + 2 * inv * u * leg.ctrlY + u * u * leg.toY;
      // Exact tangent vector P'(u) so the fish aims up on launch and dives nose-first on splashdown.
      const dx = 2 * inv * (leg.ctrlX - leg.launchX) + 2 * u * (leg.landX - leg.ctrlX);
      const dy = 2 * inv * (leg.ctrlY - leg.fromY) + 2 * u * (leg.toY - leg.ctrlY);
      const deg = Math.atan2(dy, dx) * (180 / Math.PI);
      const pop = reduced ? 1 : 1 + 0.16 * Math.sin(u * Math.PI);
      const flipY = dx < 0 ? -pop : pop;
      fish.setAttribute(
        'transform',
        `translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${pop.toFixed(3)} ${flipY.toFixed(3)})`
      );
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
    overlay.remove();
  });
}
