import {
  OBJECT_NAMES,
  SUNPATH_OBJECTS,
  cellLabel,
  evaluateRay,
  objectWeightForCell,
  rayLabel,
} from './sunpath-deductions.js';
import { sunpathSolved } from './sunpath.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const containerEl = () => document.querySelector('#sunpath');
const inventoryEl = () => document.querySelector('#sunpathInventory');
const boardEl = () => document.querySelector('#sunpathBoard');
const toolsEl = () => document.querySelector('#sunpathTools');

let currentGrid = null;
let currentState = null;
let currentHint = null;
let actionHandler = null;
let activeTool = 'S'; // 'S' | 'K' | 'T' | 'erase' | null (null = tap-to-cycle)
let noteMode = false;
let activeRayId = null;
let outsideClickBound = false;

export function sunpathObjectSvg(type, mini = false) {
  const cls = mini ? 'sp-mini-icon' : 'sp-obj-icon';
  if (type === 'S') {
    // Sonnenblume: vibrant yellow-orange bloom with dark warm brown center
    return `<svg class="${cls} sp-icon-s" viewBox="0 0 48 48" aria-hidden="true">
      <g fill="#ff9f1c">
        <ellipse cx="24" cy="9" rx="4.2" ry="7.2"/>
        <ellipse cx="24" cy="39" rx="4.2" ry="7.2"/>
        <ellipse cx="9" cy="24" rx="7.2" ry="4.2"/>
        <ellipse cx="39" cy="24" rx="7.2" ry="4.2"/>
        <ellipse cx="13.4" cy="13.4" rx="4.2" ry="7.2" transform="rotate(-45 13.4 13.4)"/>
        <ellipse cx="34.6" cy="34.6" rx="4.2" ry="7.2" transform="rotate(-45 34.6 34.6)"/>
        <ellipse cx="34.6" cy="13.4" rx="4.2" ry="7.2" transform="rotate(45 34.6 13.4)"/>
        <ellipse cx="13.4" cy="34.6" rx="4.2" ry="7.2" transform="rotate(45 13.4 34.6)"/>
      </g>
      <g fill="#ffd166">
        <ellipse cx="24" cy="10.5" rx="2.6" ry="5.5"/>
        <ellipse cx="24" cy="37.5" rx="2.6" ry="5.5"/>
        <ellipse cx="10.5" cy="24" rx="5.5" ry="2.6"/>
        <ellipse cx="37.5" cy="24" rx="5.5" ry="2.6"/>
        <ellipse cx="14.5" cy="14.5" rx="2.6" ry="5.5" transform="rotate(-45 14.5 14.5)"/>
        <ellipse cx="33.5" cy="33.5" rx="2.6" ry="5.5" transform="rotate(-45 33.5 33.5)"/>
        <ellipse cx="33.5" cy="14.5" rx="2.6" ry="5.5" transform="rotate(45 33.5 14.5)"/>
        <ellipse cx="14.5" cy="33.5" rx="2.6" ry="5.5" transform="rotate(45 14.5 33.5)"/>
      </g>
      <circle cx="24" cy="24" r="9.8" fill="#5e3116" stroke="#3f1f0c" stroke-width="1.6"/>
      <circle cx="21.5" cy="21.5" r="1.4" fill="#9a5c30"/>
      <circle cx="26.5" cy="22" r="1.2" fill="#9a5c30"/>
      <circle cx="24" cy="26.5" r="1.3" fill="#9a5c30"/>
    </svg>`;
  }
  if (type === 'K') {
    // Kristall: pointed faceted violet/turquoise gemstone with white glint
    return `<svg class="${cls} sp-icon-k" viewBox="0 0 48 48" aria-hidden="true">
      <polygon points="24,4 38,18 32,42 16,42 10,18" fill="#7c4dff" stroke="#45249e" stroke-width="1.8" stroke-linejoin="round"/>
      <polygon points="24,4 38,18 24,22" fill="#3cd3c4"/>
      <polygon points="24,4 10,18 24,22" fill="#b388ff"/>
      <polygon points="24,22 38,18 32,42" fill="#5b34c7"/>
      <polygon points="24,22 10,18 16,42" fill="#9568ff"/>
      <polygon points="24,22 32,42 16,42" fill="#2cb9b0" opacity=".88"/>
      <path d="M21 11.5l1.6-4 1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6z" fill="#ffffff"/>
    </svg>`;
  }
  // Baum (Tanne): rich green stylized pine tree
  return `<svg class="${cls} sp-icon-t" viewBox="0 0 48 48" aria-hidden="true">
    <rect x="20.5" y="34.5" width="7" height="9" rx="1.6" fill="#7a4a24"/>
    <polygon points="24,5 36.5,22 11.5,22" fill="#239e6d" stroke="#115c40" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="24,14 39.5,31 8.5,31" fill="#1b865c" stroke="#115c40" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="24,23 41.5,38 6.5,38" fill="#146e4b" stroke="#115c40" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="24,7.5 31,20.5 24,20.5" fill="#41be89" opacity=".45"/>
  </svg>`;
}

export function sunpathCloudSvg(kind) {
  // '/' tilts bottom-left to top-right (-45deg); '\\' tilts top-left to bottom-right (+45deg)
  const angle = kind === '/' ? -45 : 45;
  return `<svg class="sp-cloud-svg" viewBox="0 0 48 48" aria-hidden="true">
    <g transform="rotate(${angle} 24 24)">
      <path d="M7 24c0-4.2 3.2-7.4 7.4-7.4 1.2 0 2.3.3 3.3.8 1.5-2.6 4.2-4.4 7.5-4.4 3.5 0 6.5 2 7.8 4.9.8-.3 1.7-.5 2.6-.5 3.6 0 6.4 2.9 6.4 6.6 0 3.7-2.9 6.6-6.6 6.6H14.2C10.2 30.6 7 27.7 7 24z" fill="#eaf6ff" stroke="#5ca4d6" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M11 26.5c-1.8 0-3.2-1.3-3.2-3 0-1.6 1.2-2.9 2.8-3 .8-2.3 3-4 5.6-4 1.4 0 2.6.5 3.6 1.2 1.2-1.7 3.1-2.8 5.3-2.8 2.8 0 5.1 1.8 5.9 4.2h4c2.1 0 3.8 1.6 3.8 3.6 0 2.1-1.7 3.8-3.8 3.8z" fill="#ffffff" opacity=".88"/>
      <line x1="6.5" y1="24" x2="41.5" y2="24" stroke="#1888b8" stroke-width="3.6" stroke-linecap="round" opacity=".28"/>
      <line x1="7.5" y1="24" x2="40.5" y2="24" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="10" y1="24" x2="38" y2="24" stroke="#38bdf8" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="3 3"/>
      <circle cx="15" cy="27.8" r="1.25" fill="#52b3e8"/>
      <circle cx="24" cy="28.3" r="1.35" fill="#52b3e8"/>
      <circle cx="33" cy="27.8" r="1.25" fill="#52b3e8"/>
    </g>
  </svg>`;
}

function edgePoint(x, y, dir, isEntry) {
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

export function buildRayPaths(ray) {
  const sunPoints = [];
  const rainbowPoints = [];
  let firstCloudPoint = null;

  for (let i = 0; i < ray.steps.length; i++) {
    const step = ray.steps[i];
    const pIn = edgePoint(step.x, step.y, step.inDir, true);
    const pMid = [step.x * 100 + 50, step.y * 100 + 50];
    const pOut = edgePoint(step.x, step.y, step.outDir, false);

    if (step.isFirstCloud) {
      if (!sunPoints.length) sunPoints.push(pIn);
      sunPoints.push(pMid);
      firstCloudPoint = pMid;
      rainbowPoints.push(pMid);
      rainbowPoints.push(pOut);
    } else if (!step.rainbowBefore) {
      if (!sunPoints.length) sunPoints.push(pIn);
      sunPoints.push(pOut);
    } else {
      if (!rainbowPoints.length) rainbowPoints.push(pIn);
      if (step.kind === '/' || step.kind === '\\') {
        rainbowPoints.push(pMid);
      }
      rainbowPoints.push(pOut);
    }
  }

  const toD = pts => pts.length >= 2
    ? pts.map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'}${px} ${py}`).join(' ')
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
    sunD: toD(sunPoints),
    rainbowD: toD(rainbowPoints),
    firstCloudPoint,
    rainbowBounds,
  };
}

function renderRayOverlay(grid, ray) {
  const board = boardEl();
  board.querySelector('.sp-ray-overlay')?.remove();
  if (!ray) return;

  const { w, h } = grid;
  const { sunD, rainbowD, firstCloudPoint, rainbowBounds } = buildRayPaths(ray);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'sp-ray-overlay');
  svg.setAttribute('viewBox', `0 0 ${w * 100} ${h * 100}`);
  svg.setAttribute('aria-hidden', 'true');

  const gradId = `sp-rainbow-grad-${ray.id.replace(':', '-')}`;
  const gx1 = rainbowBounds ? rainbowBounds.x1 : 0;
  const gy1 = rainbowBounds ? rainbowBounds.y1 : 0;
  const gx2 = rainbowBounds ? rainbowBounds.x2 : w * 100;
  const gy2 = rainbowBounds ? rainbowBounds.y2 : h * 100;
  const parts = [
    `<defs>
      <linearGradient id="${gradId}" gradientUnits="userSpaceOnUse" x1="${gx1}" y1="${gy1}" x2="${gx2}" y2="${gy2}">
        <stop offset="0%" stop-color="#ff8fa3"/>
        <stop offset="25%" stop-color="#ffd166"/>
        <stop offset="50%" stop-color="#7ae5b8"/>
        <stop offset="75%" stop-color="#7cc6fe"/>
        <stop offset="100%" stop-color="#c39bff"/>
      </linearGradient>
    </defs>`,
  ];

  if (sunD) {
    parts.push(`<path class="sp-beam-sun-band" d="${sunD}"/>`);
    parts.push(`<path class="sp-beam-sun-core" d="${sunD}"/>`);
  }
  if (rainbowD) {
    parts.push(`<path class="sp-beam-rainbow-band" stroke="url(#${gradId})" d="${rainbowD}"/>`);
    parts.push(`<path class="sp-beam-rainbow-core" d="${rainbowD}"/>`);
  }
  if (firstCloudPoint) {
    const [fx, fy] = firstCloudPoint;
    parts.push(`<g transform="translate(${fx} ${fy})">
      <g class="sp-beam-flash">
        <circle r="18" fill="#ffffff" opacity=".72"/>
        <path d="M0-24 L5-5 L24 0 L5 5 L0 24 L-5 5 L-24 0 L-5-5 Z" fill="#ffffff"/>
        <circle r="7" fill="#fff7cc"/>
      </g>
    </g>`);
  }

  svg.innerHTML = parts.join('');
  board.append(svg);
}

function renderTools() {
  const tools = toolsEl();
  if (!tools) return;

  const items = [
    ...SUNPATH_OBJECTS.map(obj => ({
      id: obj,
      label: OBJECT_NAMES[obj],
      icon: sunpathObjectSvg(obj, true),
      active: activeTool === obj,
      title: `${OBJECT_NAMES[obj]} setzen (erneut tippen zum Abwählen)`,
      onClick: () => {
        activeTool = activeTool === obj ? null : obj;
        renderTools();
      },
    })),
    {
      id: 'note',
      label: 'Notiz',
      icon: `<svg class="sp-tool-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4.5L19 9.5a2.1 2.1 0 0 0-3-3L5.5 17zM13.5 9l3 3"/></svg>`,
      active: noteMode,
      title: 'Notiz-Modus umschalten (Kandidaten in den Ecken)',
      onClick: () => {
        noteMode = !noteMode;
        if (noteMode && (!activeTool || activeTool === 'erase')) activeTool = 'S';
        renderTools();
      },
    },
    {
      id: 'erase',
      label: 'Radierer',
      icon: `<svg class="sp-tool-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 21 12-12a2.5 2.5 0 0 0 0-3.5l-2.5-2.5a2.5 2.5 0 0 0-3.5 0L3 13a2.5 2.5 0 0 0 0 3.5L7.5 21H20"/></svg>`,
      active: activeTool === 'erase',
      title: 'Feld leeren (Objekt und Notizen entfernen)',
      onClick: () => {
        noteMode = false;
        activeTool = activeTool === 'erase' ? null : 'erase';
        renderTools();
      },
    },
  ];

  tools.replaceChildren(...items.map(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sp-tool sp-tool-${item.id.toLowerCase()}`;
    btn.dataset.tool = item.id;
    btn.title = item.title;
    btn.setAttribute('aria-pressed', String(item.active));
    btn.innerHTML = `${item.icon}<span>${item.label}</span>`;
    btn.onclick = item.onClick;
    return btn;
  }));
}

function handleCellTap(cell, reverse = false) {
  if (!actionHandler || !currentGrid || currentGrid.clouds[cell]) return;
  if (reverse) {
    if (noteMode) actionHandler({ type: 'eraseCell', cell });
    else actionHandler({ type: 'cycleCell', cell, dir: -1 });
    return;
  }
  if (activeTool === 'erase') {
    actionHandler({ type: 'eraseCell', cell });
  } else if (noteMode && (activeTool === 'S' || activeTool === 'K' || activeTool === 'T')) {
    actionHandler({ type: 'toggleNote', cell, obj: activeTool });
  } else if (activeTool === 'S' || activeTool === 'K' || activeTool === 'T') {
    actionHandler({ type: 'togglePlace', cell, obj: activeTool });
  } else {
    actionHandler({ type: 'cycleCell', cell, dir: 1 });
  }
}

function toggleRayHighlight(rayId) {
  activeRayId = activeRayId === rayId ? null : rayId;
  if (currentGrid && currentState) {
    drawSunpath(currentGrid, currentState, currentHint);
  }
}

function bindOutsideClick() {
  if (outsideClickBound) return;
  outsideClickBound = true;
  document.addEventListener('pointerdown', event => {
    if (!activeRayId) return;
    const container = containerEl();
    if (!container || container.hidden) return;
    const board = boardEl();
    if (!board || board.classList.contains('solved')) return;
    if (event.target.closest?.('.sp-clue')) return;
    if (!board.contains(event.target)) {
      activeRayId = null;
      if (currentGrid && currentState) {
        drawSunpath(currentGrid, currentState, currentHint);
      }
    }
  });
}

export function setupSunpath(grid, onAction, options = {}) {
  currentGrid = grid;
  actionHandler = onAction;
  activeRayId = null;
  activeTool = 'S';
  noteMode = false;
  bindOutsideClick();

  const { w, h, clouds, rays, targets } = grid;
  const board = boardEl();
  board.classList.remove('solved', 'has-active-ray');
  board.querySelector('.win-overlay')?.remove();
  board.querySelector('.sp-ray-overlay')?.remove();
  board.style.setProperty('--cols', w);
  board.style.setProperty('--rows', h);
  board.replaceChildren();

  // Inner frame background behind the w x h playfield
  const frame = document.createElement('div');
  frame.className = 'sp-playfield-frame';
  board.append(frame);

  // Border number buttons on all 4 sides
  for (const ray of rays) {
    const clue = document.createElement('button');
    clue.type = 'button';
    clue.className = `sp-clue sp-clue-${ray.side.toLowerCase()}`;
    clue.dataset.ray = ray.id;
    clue.textContent = String(targets[ray.id]);
    clue.setAttribute('aria-pressed', 'false');
    clue.setAttribute('aria-label', `${rayLabel(ray.side, ray.index)}: Ziel ${targets[ray.id]}. Tippen für Lichtstrahl.`);

    if (ray.side === 'N') {
      clue.style.gridColumn = String(ray.index + 2);
      clue.style.gridRow = '1';
    } else if (ray.side === 'S') {
      clue.style.gridColumn = String(ray.index + 2);
      clue.style.gridRow = String(h + 2);
    } else if (ray.side === 'W') {
      clue.style.gridColumn = '1';
      clue.style.gridRow = String(ray.index + 2);
    } else {
      clue.style.gridColumn = String(w + 2);
      clue.style.gridRow = String(ray.index + 2);
    }

    clue.onclick = () => {
      if (options.hasHint?.()) options.onDismissHint?.();
      toggleRayHighlight(ray.id);
    };
    board.append(clue);
  }

  // Playfield cells (clouds and interactive cells)
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    const cloud = clouds[i];

    if (cloud === '/' || cloud === '\\') {
      const div = document.createElement('div');
      div.className = `sp-cell sp-cloud ${cloud === '/' ? 'sp-cloud-slash' : 'sp-cloud-backslash'}`;
      div.dataset.cell = String(i);
      div.style.gridColumn = String(x + 2);
      div.style.gridRow = String(y + 2);
      div.innerHTML = sunpathCloudSvg(cloud);
      div.setAttribute('aria-label', `${cellLabel(i, w)}: Regenwolke ${cloud}`);
      board.append(div);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sp-cell sp-empty';
      btn.dataset.cell = String(i);
      btn.style.gridColumn = String(x + 2);
      btn.style.gridRow = String(y + 2);

      btn.onclick = () => {
        if (options.hasHint?.()) {
          options.onDismissHint?.();
          return;
        }
        handleCellTap(i, false);
      };
      btn.oncontextmenu = event => {
        event.preventDefault();
        if (options.hasHint?.()) {
          options.onDismissHint?.();
          return;
        }
        handleCellTap(i, true);
      };
      btn.onkeydown = event => {
        if (event.key === '1' || event.key === 's' || event.key === 'S') {
          event.preventDefault();
          actionHandler?.({ type: 'togglePlace', cell: i, obj: 'S' });
        } else if (event.key === '2' || event.key === 'k' || event.key === 'K') {
          event.preventDefault();
          actionHandler?.({ type: 'togglePlace', cell: i, obj: 'K' });
        } else if (event.key === '3' || event.key === 't' || event.key === 'T' || event.key === 'b' || event.key === 'B') {
          event.preventDefault();
          actionHandler?.({ type: 'togglePlace', cell: i, obj: 'T' });
        } else if (event.key === 'n' || event.key === 'N') {
          event.preventDefault();
          noteMode = !noteMode;
          renderTools();
        } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
          event.preventDefault();
          actionHandler?.({ type: 'eraseCell', cell: i });
        } else {
          const step = { ArrowUp: -w, ArrowDown: w, ArrowLeft: -1, ArrowRight: 1 }[event.key];
          if (!step) return;
          event.preventDefault();
          let next = i + step;
          while (next >= 0 && next < w * h) {
            if (Math.abs(step) === 1 && Math.floor(next / w) !== Math.floor(i / w)) break;
            const targetBtn = board.querySelector(`button.sp-cell[data-cell="${next}"]`);
            if (targetBtn) {
              targetBtn.focus();
              break;
            }
            next += step;
          }
        }
      };

      board.append(btn);
    }
  }

  renderTools();
}

export function drawSunpath(grid, state, hint = null) {
  currentGrid = grid;
  currentState = state;
  currentHint = hint;

  const { w, h, clouds, rays, targets, inventory } = grid;
  const entries = state.cells ?? {};
  const notes = state.notes ?? {};
  const solved = sunpathSolved(grid, entries);

  if (solved) activeRayId = null;

  // Inventory bar
  const counts = { S: 0, K: 0, T: 0 };
  for (let i = 0; i < w * h; i++) {
    if (clouds[i]) continue;
    const val = entries[i];
    if (val === 'S' || val === 'K' || val === 'T') counts[val]++;
  }

  const invEl = inventoryEl();
  if (invEl) {
    invEl.replaceChildren(...SUNPATH_OBJECTS.map(obj => {
      const chip = document.createElement('button');
      chip.type = 'button';
      const cur = counts[obj];
      const tgt = inventory[obj];
      const status = cur === tgt ? ' complete' : cur > tgt ? ' excess' : '';
      chip.className = `sp-inv-chip${status}${activeTool === obj ? ' is-selected' : ''}`;
      chip.dataset.obj = obj;
      chip.disabled = solved;
      chip.setAttribute('aria-label', `${OBJECT_NAMES[obj]}: ${cur} von ${tgt}`);
      chip.innerHTML = `${sunpathObjectSvg(obj, true)}<span class="sp-inv-count"><b>${cur}</b> / ${tgt}</span>`;
      chip.onclick = () => {
        if (solved) return;
        activeTool = obj;
        renderTools();
        drawSunpath(currentGrid, currentState, currentHint);
      };
      return chip;
    }));
  }

  const board = boardEl();
  board.classList.toggle('solved', solved);
  if (!solved) board.querySelector('.win-overlay')?.remove();

  // If hint specifies a ray and user hasn't picked one manually, don't force override;
  // highlight hint rays via CSS class instead, and render activeRayId if chosen.
  const activeRay = activeRayId ? rays.find(r => r.id === activeRayId) ?? null : null;
  board.classList.toggle('has-active-ray', !!activeRay);
  renderRayOverlay(grid, activeRay);

  const hintRaySet = new Set(hint?.rayIds ?? []);
  const hintCellSet = new Set(hint?.cells ?? (hint?.cell !== undefined ? [hint.cell] : []));

  // Update border numbers
  for (const ray of rays) {
    const clue = board.querySelector(`.sp-clue[data-ray="${ray.id}"]`);
    if (!clue) continue;
    const ev = evaluateRay(ray, entries);
    const target = targets[ray.id];
    const isComplete = ev.complete && ev.count === target;
    const isError = ev.count > target || (ev.complete && ev.count !== target);
    const isActive = activeRay?.id === ray.id;

    clue.classList.toggle('complete', isComplete);
    clue.classList.toggle('error', isError);
    clue.classList.toggle('active', isActive);
    clue.classList.toggle('hint-ray', hintRaySet.has(ray.id));
    clue.setAttribute('aria-pressed', String(isActive));
    clue.disabled = solved;
    clue.title = `${rayLabel(ray.side, ray.index)}: ${ev.count} von ${target}`;
  }

  // Build active ray cell feedback map
  const activeRayWeights = new Map();
  if (activeRay) {
    for (const cw of activeRay.cellWeights) {
      activeRayWeights.set(cw.cell, cw);
    }
  }

  // Update cells
  for (let i = 0; i < w * h; i++) {
    if (clouds[i]) continue;
    const btn = board.querySelector(`button.sp-cell[data-cell="${i}"]`);
    if (!btn) continue;

    const val = entries[i] ?? '';
    const cellNotes = notes[i] ?? [];
    const cw = activeRayWeights.get(i);
    let rayCounted = 0;
    let rayInvisible = false;

    if (cw && val) {
      rayCounted = objectWeightForCell(cw, val);
      rayInvisible = rayCounted === 0;
    }

    btn.disabled = solved;
    btn.classList.toggle('filled', !!val);
    btn.classList.toggle('ray-on-path', !!cw);
    btn.classList.toggle('ray-counted', rayCounted > 0);
    btn.classList.toggle('ray-invisible', rayInvisible);
    btn.classList.toggle('suggested', hintCellSet.has(i));
    btn.classList.toggle('hint-target', hint?.cell === i);

    if (val) {
      const badge = rayCounted > 1
        ? `<span class="sp-ray-mult" aria-hidden="true">×${rayCounted}</span>`
        : rayCounted === 1
          ? `<span class="sp-ray-dot" aria-hidden="true"></span>`
          : '';
      btn.innerHTML = `${sunpathObjectSvg(val, false)}${badge}`;
    } else if (cellNotes.length) {
      const miniHtml = SUNPATH_OBJECTS.map(obj => (
        `<span class="sp-note-slot sp-note-${obj.toLowerCase()}">${cellNotes.includes(obj) ? sunpathObjectSvg(obj, true) : ''}</span>`
      )).join('');
      btn.innerHTML = `<span class="sp-notes-grid" aria-hidden="true">${miniHtml}</span>`;
    } else {
      btn.innerHTML = '';
    }

    if (solved) {
      btn.style.setProperty('--step', String(Math.floor(i / w) + (i % w)));
    } else {
      btn.style.removeProperty('--step');
    }

    const label = val
      ? OBJECT_NAMES[val]
      : cellNotes.length
        ? `Notizen: ${cellNotes.map(n => OBJECT_NAMES[n]).join(', ')}`
        : 'Leer';
    btn.setAttribute('aria-label', `${cellLabel(i, w)}: ${label}`);
  }

  const tools = toolsEl();
  if (tools) tools.hidden = solved;

  return solved;
}
