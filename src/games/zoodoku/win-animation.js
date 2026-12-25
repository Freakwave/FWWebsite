import { animalAvatarSvg } from './board.js';
import { setActiveStop, stopWinAnimation, svgEl } from '../../shared/win-fx.js';

function animalAvatarInner(letter, color) {
  const raw = animalAvatarSvg(letter, color);
  return raw.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

function buildRoundedRectLoop(box) {
  const padX = Math.min(24, box.w * 0.25);
  const padY = Math.min(24, box.h * 0.25);
  const x0 = box.x + padX;
  const y0 = box.y + padY;
  const x1 = box.x + box.w - padX;
  const y1 = box.y + box.h - padY;
  const w = Math.max(8, x1 - x0);
  const h = Math.max(8, y1 - y0);
  const r = Math.min(18, w / 2, h / 2);
  const topLen = Math.max(0, w - 2 * r);
  const sideLen = Math.max(0, h - 2 * r);
  const arcLen = 0.5 * Math.PI * r;
  const perimeter = 2 * topLen + 2 * sideLen + 4 * arcLen;

  const pathD = [
    `M${(x0 + r).toFixed(1)} ${y0.toFixed(1)}`,
    `H${(x1 - r).toFixed(1)}`,
    `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${(y0 + r).toFixed(1)}`,
    `V${(y1 - r).toFixed(1)}`,
    `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(x1 - r).toFixed(1)} ${y1.toFixed(1)}`,
    `H${(x0 + r).toFixed(1)}`,
    `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x0.toFixed(1)} ${(y1 - r).toFixed(1)}`,
    `V${(y0 + r).toFixed(1)}`,
    `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(x0 + r).toFixed(1)} ${y0.toFixed(1)}`,
    'Z',
  ].join(' ');

  return { x0, y0, x1, y1, r, topLen, sideLen, arcLen, perimeter, pathD };
}

function sampleRoundedRectLoop(loop, dist) {
  const { x0, y0, x1, y1, r, topLen, sideLen, arcLen, perimeter } = loop;
  if (perimeter <= 0) return { x: x0, y: y0, tx: 1, ty: 0 };
  let s = ((dist % perimeter) + perimeter) % perimeter;

  if (s < topLen) {
    return { x: x0 + r + s, y: y0, tx: 1, ty: 0 };
  }
  s -= topLen;

  if (s < arcLen) {
    const a = -Math.PI / 2 + (s / arcLen) * (Math.PI / 2);
    return {
      x: (x1 - r) + Math.cos(a) * r,
      y: (y0 + r) + Math.sin(a) * r,
      tx: -Math.sin(a),
      ty: Math.cos(a),
    };
  }
  s -= arcLen;

  if (s < sideLen) {
    return { x: x1, y: y0 + r + s, tx: 0, ty: 1 };
  }
  s -= sideLen;

  if (s < arcLen) {
    const a = (s / arcLen) * (Math.PI / 2);
    return {
      x: (x1 - r) + Math.cos(a) * r,
      y: (y1 - r) + Math.sin(a) * r,
      tx: -Math.sin(a),
      ty: Math.cos(a),
    };
  }
  s -= arcLen;

  if (s < topLen) {
    return { x: x1 - r - s, y: y1, tx: -1, ty: 0 };
  }
  s -= topLen;

  if (s < arcLen) {
    const a = Math.PI / 2 + (s / arcLen) * (Math.PI / 2);
    return {
      x: (x0 + r) + Math.cos(a) * r,
      y: (y1 - r) + Math.sin(a) * r,
      tx: -Math.sin(a),
      ty: Math.cos(a),
    };
  }
  s -= arcLen;

  if (s < sideLen) {
    return { x: x0, y: y1 - r - s, tx: 0, ty: -1 };
  }
  s -= sideLen;

  const a = Math.PI + (s / Math.max(1e-6, arcLen)) * (Math.PI / 2);
  return {
    x: (x0 + r) + Math.cos(a) * r,
    y: (y0 + r) + Math.sin(a) * r,
    tx: -Math.sin(a),
    ty: Math.cos(a),
  };
}

function createGoldenAppleMarkup(scale = 1) {
  return `
    <g class="zoo-win-apple" transform="scale(${scale.toFixed(2)})">
      <circle cx="0" cy="0" r="14" fill="#ffca3a" opacity=".32"/>
      <circle cx="0" cy="1" r="9.5" fill="#ffca3a" stroke="#c87d0d" stroke-width="2"/>
      <ellipse cx="-3" cy="-2.2" rx="2.3" ry="3.6" transform="rotate(-24 -3 -2.2)" fill="#fff7cc" opacity=".92"/>
      <path d="M0-8.5q1.4-4.5 5.4-5.8" fill="none" stroke="#6e421f" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="4.8" cy="-10" rx="4.2" ry="2.2" transform="rotate(-22 4.8 -10)" fill="#2fa36b"/>
    </g>
  `;
}

function createCulpritChaseMarkup(animal) {
  const bg = animal?.bg ?? '#fff1e3';
  const color = animal?.color ?? '#d96b27';
  const letter = animal?.letter ?? 'A';
  return `
    <g class="zoo-chase-runner">
      <ellipse cx="0" cy="16" rx="13" ry="4" fill="#123450" opacity=".22"/>
      <circle cx="0" cy="0" r="16" fill="${bg}" stroke="${color}" stroke-width="2.4"/>
      <g transform="scale(0.66) translate(-24 -24)">
        ${animalAvatarInner(letter, color)}
      </g>
      <g transform="translate(15 2)">
        ${createGoldenAppleMarkup(0.76)}
      </g>
    </g>
  `;
}

function createPippaChaseMarkup(animal) {
  const bg = animal?.bg ?? '#fae5f2';
  const color = animal?.color ?? '#ad3582';
  return `
    <g class="zoo-chase-runner">
      <ellipse cx="0" cy="16" rx="13" ry="4" fill="#123450" opacity=".22"/>
      <circle cx="0" cy="0" r="16" fill="${bg}" stroke="${color}" stroke-width="2.4"/>
      <g transform="scale(0.68) translate(-24 -24)">
        <circle cx="24" cy="25" r="14.5" fill="#253b54"/>
        <path d="M14 25c0-6 4-10 10-7c6-3 10 1 10 7c0 8-4.5 13-10 13s-10-5-10-13z" fill="#ffffff"/>
        <circle cx="19" cy="24" r="2.2" fill="#123450"/>
        <circle cx="29" cy="24" r="2.2" fill="#123450"/>
        <path d="M15.5 19.5l5.5 2.2M32.5 19.5l-5.5 2.2" stroke="#123450" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M20 28h8l-4 5.5z" fill="#ff9e2c"/>
      </g>
      <g class="zoo-pippa-alert" transform="translate(0 -20)">
        <circle r="5.5" fill="#ffca3a" stroke="#ad3582" stroke-width="1.4"/>
        <path d="M0-2.6v2.8" stroke="#ad3582" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="0" cy="2.3" r="1" fill="#ad3582"/>
      </g>
    </g>
  `;
}

/**
 * Extracts solved Zoodoku geometry: culprit enclosure bounding box, chase loop,
 * animal cells, and culprit/Pippa positions for the celebratory chase overlay.
 */
export function buildZoodokuWinData(grid) {
  if (!grid?.roomInfo || grid.culpritRoom === undefined) return null;
  const room = grid.roomInfo[grid.culpritRoom];
  if (!room) return null;
  const { size, solution, culprit, victim, animals = [] } = grid;
  const cellSize = 48;
  const rect = room.rect;
  const culpritCell = solution[culprit];
  const victimCell = solution[victim];
  const centerOf = cell => ({
    x: (cell % size) * cellSize + cellSize / 2,
    y: Math.floor(cell / size) * cellSize + cellSize / 2,
  });

  const roomBox = {
    x: rect.x * cellSize,
    y: rect.y * cellSize,
    w: rect.w * cellSize,
    h: rect.h * cellSize,
  };
  const chaseLoop = buildRoundedRectLoop(roomBox);

  return {
    viewW: size * cellSize,
    viewH: size * cellSize,
    roomBox,
    chaseLoop,
    chasePathD: chaseLoop.pathD,
    culpritCell,
    victimCell,
    culpritAnimal: animals[culprit] ?? null,
    victimAnimal: animals[victim] ?? null,
    culpritPos: centerOf(culpritCell),
    victimPos: centerOf(victimCell),
    animalCells: solution.slice(),
  };
}

/**
 * Plays a celebratory chase animation inside the solved Zoodoku culprit room:
 * the thief runs away clutching the golden apple while Pippa chases right behind!
 */
export function startZoodokuWinAnimation(boardEl, grid) {
  stopWinAnimation();
  if (!boardEl || !grid) return;

  const data = buildZoodokuWinData(grid);
  if (!data) return;

  boardEl.querySelector('.win-overlay')?.remove();
  for (const btn of boardEl.querySelectorAll('button.zoo-cell.zoo-chasing')) {
    btn.classList.remove('zoo-chasing');
  }

  // Stagger a celebratory pop across placed animals.
  const cellStep = new Map();
  data.animalCells.forEach((cell, idx) => cellStep.set(cell, idx));
  const chasingButtons = [];
  for (const btn of boardEl.querySelectorAll('button.zoo-cell')) {
    const cell = Number(btn.dataset.cell);
    if (cellStep.has(cell)) {
      btn.style.setProperty('--step', String(cellStep.get(cell)));
    }
    if (cell === data.culpritCell || cell === data.victimCell) {
      chasingButtons.push(btn);
    }
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const overlay = svgEl('svg', {
    class: `win-overlay zoo-win-overlay${reduced ? ' paused' : ''}`,
    viewBox: `0 0 ${data.viewW} ${data.viewH}`,
    'aria-hidden': 'true',
  });

  const { roomBox, chaseLoop, culpritPos, victimPos } = data;
  const frame = svgEl('rect', {
    class: 'zoo-win-frame',
    x: roomBox.x + 2,
    y: roomBox.y + 2,
    width: Math.max(0, roomBox.w - 4),
    height: Math.max(0, roomBox.h - 4),
    rx: 8,
  });

  const dustLayer = svgEl('g', { class: 'zoo-dust-layer' });

  const pippaGroup = svgEl('g', {
    class: 'zoo-win-pippa',
    transform: `translate(${victimPos.x.toFixed(1)} ${victimPos.y.toFixed(1)})`,
  });
  pippaGroup.innerHTML = createPippaChaseMarkup(data.victimAnimal);

  const culpritGroup = svgEl('g', {
    class: 'zoo-win-culprit',
    transform: `translate(${culpritPos.x.toFixed(1)} ${culpritPos.y.toFixed(1)})`,
  });
  culpritGroup.innerHTML = createCulpritChaseMarkup(data.culpritAnimal);

  overlay.append(frame, dustLayer, pippaGroup, culpritGroup);
  boardEl.append(overlay);

  for (const btn of chasingButtons) btn.classList.add('zoo-chasing');

  const perimeter = chaseLoop.perimeter;
  const chaseGap = Math.min(48, Math.max(30, perimeter * 0.25));
  const speed = reduced ? 78 : 138; // SVG units per second
  const emergeMs = reduced ? 550 : 420;
  const startTime = performance.now();

  let rafId = 0;
  let stopped = false;
  let lastDustAt = 0;
  let culpritFacing = 1;
  let pippaFacing = 1;

  const spawnDust = (x, y) => {
    const puff = svgEl('circle', {
      class: 'zoo-dust-puff',
      cx: x.toFixed(1),
      cy: (y + 12).toFixed(1),
      r: (2.8 + Math.random() * 2.2).toFixed(1),
    });
    dustLayer.append(puff);
    puff.addEventListener('animationend', () => puff.remove(), { once: true });
    if (dustLayer.childElementCount > 16) dustLayer.firstChild?.remove();
  };

  const startCulprit = sampleRoundedRectLoop(chaseLoop, chaseGap);
  const startPippa = sampleRoundedRectLoop(chaseLoop, 0);

  const tick = now => {
    if (stopped) return;
    const elapsed = Math.max(0, now - startTime);

    let cx, cy, ctx, px, py, ptx;
    if (elapsed < emergeMs) {
      const t = elapsed / emergeMs;
      const e = 1 - Math.pow(1 - t, 3);
      cx = culpritPos.x + (startCulprit.x - culpritPos.x) * e;
      cy = culpritPos.y + (startCulprit.y - culpritPos.y) * e;
      ctx = startCulprit.x - culpritPos.x;
      px = victimPos.x + (startPippa.x - victimPos.x) * e;
      py = victimPos.y + (startPippa.y - victimPos.y) * e;
      ptx = startPippa.x - victimPos.x;
    } else {
      const runMs = elapsed - emergeMs;
      // Subtle speed oscillation so Pippa surges closer and the thief darts ahead!
      const surge = reduced ? 0 : Math.sin(runMs * 0.0042) * 5;
      const dist = (runMs / 1000) * speed;
      const cPose = sampleRoundedRectLoop(chaseLoop, chaseGap + dist + surge);
      const pPose = sampleRoundedRectLoop(chaseLoop, dist);
      cx = cPose.x;
      cy = cPose.y;
      ctx = cPose.tx;
      px = pPose.x;
      py = pPose.y;
      ptx = pPose.tx;
    }

    if (ctx > 0.15) culpritFacing = 1;
    else if (ctx < -0.15) culpritFacing = -1;
    if (ptx > 0.15) pippaFacing = 1;
    else if (ptx < -0.15) pippaFacing = -1;

    // Energetic running bounce & slight lean (calm glide under reduced motion)
    const cBounce = reduced ? 0 : Math.abs(Math.sin(elapsed * 0.015)) * 5.2;
    const cLean = reduced ? 0 : Math.sin(elapsed * 0.015) * 7;
    const pBounce = reduced ? 0 : Math.abs(Math.sin(elapsed * 0.015 + 1.1)) * 4.8;
    const pLean = reduced ? 0 : Math.sin(elapsed * 0.015 + 1.1) * 7;

    culpritGroup.setAttribute(
      'transform',
      `translate(${cx.toFixed(1)} ${(cy - cBounce).toFixed(1)}) rotate(${(cLean * culpritFacing).toFixed(1)}) scale(${culpritFacing} 1)`
    );
    pippaGroup.setAttribute(
      'transform',
      `translate(${px.toFixed(1)} ${(py - pBounce).toFixed(1)}) rotate(${(pLean * pippaFacing).toFixed(1)}) scale(${pippaFacing} 1)`
    );

    if (!reduced && elapsed >= emergeMs && now - lastDustAt > 170) {
      lastDustAt = now;
      spawnDust(cx - culpritFacing * 10, cy);
      spawnDust(px - pippaFacing * 10, py);
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  setActiveStop(() => {
    stopped = true;
    cancelAnimationFrame(rafId);
    for (const btn of chasingButtons) btn.classList.remove('zoo-chasing');
    overlay.remove();
  });
}
