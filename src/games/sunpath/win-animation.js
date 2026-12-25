import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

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
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
    clearLitClues();
    overlay.remove();
  });
}
