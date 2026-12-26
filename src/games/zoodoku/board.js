import { zoodokuCellEdges } from './deductions.js';
import { zoodokuSolved } from './puzzle.js';

const zooContainer = () => document.querySelector('#zoodoku');
const zooBanner = () => document.querySelector('#zooBanner');
const zooBoard = () => document.querySelector('#zooBoard');
const zooTools = () => document.querySelector('#zooTools');
const zooCards = () => document.querySelector('#zooCards');

let currentGrid = null;
let currentState = null;
let selectedAnimal = 0;
let activeTool = 'note'; // 'note' | 'place' | 'mark' | 'erase'
let actionHandler = null;

// Gesture state for hold-to-place & drag-to-paint notes/marks
let pointerGesture = null;

const LONG_PRESS_PLACE_MS = 320;
const LONG_PRESS_CLEAR_MS = 650;

export function animalAvatarSvg(letter, color) {
  switch (letter) {
    case 'A': // Affe (Monkey)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="11" cy="24" r="6" fill="#a85524"/><circle cx="11" cy="24" r="3.2" fill="#f5cca0"/>
        <circle cx="37" cy="24" r="6" fill="#a85524"/><circle cx="37" cy="24" r="3.2" fill="#f5cca0"/>
        <circle cx="24" cy="25" r="14" fill="#b85e27"/>
        <ellipse cx="24" cy="29" rx="10" ry="7.5" fill="#f7d5ad"/>
        <circle cx="19" cy="22" r="4.5" fill="#f7d5ad"/><circle cx="29" cy="22" r="4.5" fill="#f7d5ad"/>
        <circle cx="19.2" cy="22" r="2.1" fill="#123450"/><circle cx="28.8" cy="22" r="2.1" fill="#123450"/>
        <path d="M20 31q4 3 8 0" fill="none" stroke="#6b3413" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    case 'B': // Bär (Bear)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="13" cy="14" r="5.5" fill="#7d4a26"/><circle cx="13" cy="14" r="2.8" fill="#d9a679"/>
        <circle cx="35" cy="14" r="5.5" fill="#7d4a26"/><circle cx="35" cy="14" r="2.8" fill="#d9a679"/>
        <circle cx="24" cy="26" r="14.5" fill="#8f562e"/>
        <ellipse cx="24" cy="30.5" rx="7.5" ry="5.5" fill="#e6be96"/>
        <ellipse cx="24" cy="28" rx="3.4" ry="2.2" fill="#2f1c11"/>
        <circle cx="18.5" cy="22.5" r="2.1" fill="#123450"/><circle cx="29.5" cy="22.5" r="2.1" fill="#123450"/>
        <path d="M21 33q3 2 6 0" fill="none" stroke="#4a2b16" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    case 'C': // Chamäleon (Chameleon)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 10c7 0 13 5 14 14 0 9-6 14-14 14s-14-5-14-14c1-9 7-14 14-14z" fill="#1ba874"/>
        <path d="M24 7l5 7h-10z" fill="#0f7c54"/>
        <circle cx="17.5" cy="23" r="5" fill="#68e3ad" stroke="#0f7c54" stroke-width="1.5"/>
        <circle cx="30.5" cy="23" r="5" fill="#68e3ad" stroke="#0f7c54" stroke-width="1.5"/>
        <circle cx="17.5" cy="23" r="2.2" fill="#123450"/><circle cx="30.5" cy="23" r="2.2" fill="#123450"/>
        <path d="M19 32q5 3 10 0" fill="none" stroke="#0c5d42" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    case 'D': // Dachs (Badger)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="13" cy="15" r="4.5" fill="#3a4c5e"/><circle cx="35" cy="15" r="4.5" fill="#3a4c5e"/>
        <ellipse cx="24" cy="26" rx="14.5" ry="13.5" fill="#f0f4f7" stroke="#3a4c5e" stroke-width="1.5"/>
        <path d="M13 17q4 1 6 12l-5 4q-4-7-1-16z" fill="#334557"/>
        <path d="M35 17q-4 1-6 12l5 4q4-7 1-16z" fill="#334557"/>
        <circle cx="17.5" cy="23.5" r="2" fill="#ffffff"/><circle cx="30.5" cy="23.5" r="2" fill="#ffffff"/>
        <circle cx="17.5" cy="23.5" r="1.1" fill="#123450"/><circle cx="30.5" cy="23.5" r="1.1" fill="#123450"/>
        <ellipse cx="24" cy="31.5" rx="3.4" ry="2.2" fill="#243342"/>
      </svg>`;
    case 'E': // Elefant (Elephant)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <ellipse cx="10" cy="24" rx="7" ry="11" fill="#5b95c4"/><ellipse cx="10.5" cy="24" rx="4" ry="7" fill="#c7e2f5"/>
        <ellipse cx="38" cy="24" rx="7" ry="11" fill="#5b95c4"/><ellipse cx="37.5" cy="24" rx="4" ry="7" fill="#c7e2f5"/>
        <circle cx="24" cy="24" r="12.5" fill="#6ba3cf"/>
        <path d="M21 27q0 11 4 12q4 1 3-3q-2 0-2-9z" fill="#5b95c4"/>
        <circle cx="19" cy="22" r="2" fill="#123450"/><circle cx="29" cy="22" r="2" fill="#123450"/>
        <path d="M18 31l-2 4m14-4l2 4" stroke="#fff7df" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    case 'F': // Fuchs (Fox)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M11 21L13 8l9 9z" fill="#d9542b"/><path d="M13 18l1-7 5 5z" fill="#ffe1c4"/>
        <path d="M37 21L35 8l-9 9z" fill="#d9542b"/><path d="M35 18l-1-7-5 5z" fill="#ffe1c4"/>
        <path d="M10 25q14-12 28 0l-6 12q-8 4-16 0z" fill="#e65f32"/>
        <path d="M10 25q8 2 14 13q-6 1-8-1z" fill="#fff5e8"/>
        <path d="M38 25q-8 2-14 13q6 1 8-1z" fill="#fff5e8"/>
        <circle cx="18.5" cy="25" r="2" fill="#123450"/><circle cx="29.5" cy="25" r="2" fill="#123450"/>
        <circle cx="24" cy="34.5" r="2.6" fill="#123450"/>
      </svg>`;
    case 'G': // Giraffe
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M18 14v-6m12 6v-6" stroke="#b87816" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="18" cy="7.5" r="2.4" fill="#8f5612"/><circle cx="30" cy="7.5" r="2.4" fill="#8f5612"/>
        <ellipse cx="12" cy="18" rx="4.5" ry="2.5" transform="rotate(-20 12 18)" fill="#f0b63a"/>
        <ellipse cx="36" cy="18" rx="4.5" ry="2.5" transform="rotate(20 36 18)" fill="#f0b63a"/>
        <rect x="13" y="13" width="22" height="25" rx="11" fill="#f7c852"/>
        <circle cx="18" cy="18" r="2.2" fill="#b8731a" opacity=".7"/><circle cx="30" cy="20" r="2" fill="#b8731a" opacity=".7"/>
        <ellipse cx="24" cy="32" rx="9" ry="5.5" fill="#fff0c4"/>
        <circle cx="19" cy="24" r="2" fill="#123450"/><circle cx="29" cy="24" r="2" fill="#123450"/>
        <circle cx="21.5" cy="31.5" r="1.2" fill="#6b4212"/><circle cx="26.5" cy="31.5" r="1.2" fill="#6b4212"/>
      </svg>`;
    case 'H': // Hase (Rabbit)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <ellipse cx="17" cy="14" rx="4" ry="10" fill="#d9a5be"/><ellipse cx="17" cy="14" rx="2" ry="6.5" fill="#fae1ec"/>
        <ellipse cx="31" cy="14" rx="4" ry="10" fill="#d9a5be"/><ellipse cx="31" cy="14" rx="2" ry="6.5" fill="#fae1ec"/>
        <circle cx="24" cy="29" r="12.5" fill="#e5bbd0"/>
        <circle cx="19" cy="27" r="2" fill="#123450"/><circle cx="29" cy="27" r="2" fill="#123450"/>
        <ellipse cx="24" cy="31" rx="2.4" ry="1.8" fill="#ad4b77"/>
        <path d="M21 34q3 2 6 0" fill="none" stroke="#7d3b59" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;
    case 'I': // Igel (Hedgehog)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="15.5" fill="#70563f"/>
        <circle cx="24" cy="28" r="11.5" fill="#f0d5b4"/>
        <circle cx="19.5" cy="25.5" r="2" fill="#123450"/><circle cx="28.5" cy="25.5" r="2" fill="#123450"/>
        <circle cx="24" cy="30.5" r="2.6" fill="#2c1f16"/>
        <path d="M21 34q3 1.8 6 0" fill="none" stroke="#5c422f" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;
    case 'P': // Pinguin (Pippa - Keeper)
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="25" r="14.5" fill="#253b54"/>
        <path d="M14 25c0-6 4-10 10-7c6-3 10 1 10 7c0 8-4.5 13-10 13s-10-5-10-13z" fill="#ffffff"/>
        <circle cx="19" cy="23.5" r="2.1" fill="#123450"/><circle cx="29" cy="23.5" r="2.1" fill="#123450"/>
        <path d="M20 27.5h8l-4 5.5z" fill="#ff9e2c"/>
        <circle cx="34" cy="13" r="4.2" fill="#e84b4b"/><path d="M34 9l1.8-2.5" stroke="#2c7a4b" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    default:
      return `<svg class="zoo-avatar" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="${color}"/></svg>`;
  }
}

function propSvg(type) {
  if (type === 'tree') {
    return `<svg class="zoo-prop" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="15.5" y="22" width="5" height="9" rx="1.5" fill="#8b5a34"/>
      <circle cx="18" cy="14" r="9.5" fill="#2b8c62"/>
      <circle cx="12.5" cy="18" r="6" fill="#38a674"/>
      <circle cx="23.5" cy="18" r="6" fill="#207350"/>
    </svg>`;
  }
  if (type === 'rock') {
    return `<svg class="zoo-prop" viewBox="0 0 36 36" aria-hidden="true">
      <path d="M6 27L11 13l9-3 9 6 2 11z" fill="#7d8f9c"/>
      <path d="M11 13l9-3 3 7-8 3z" fill="#a8b9c4"/>
      <path d="M6 27h25l-2-4H8z" fill="#5e707d"/>
    </svg>`;
  }
  return `<svg class="zoo-prop" viewBox="0 0 36 36" aria-hidden="true">
    <rect x="6" y="14" width="24" height="12" rx="3" fill="#a96b3b" stroke="#6e421f" stroke-width="1.8"/>
    <ellipse cx="18" cy="15" rx="9" ry="3" fill="#f3c552"/>
    <path d="M10 26v4m16-4v4" stroke="#6e421f" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}

function featureSvg(type) {
  if (type === 'hay') {
    return `<svg class="zoo-feature" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="6" y="13" width="24" height="14" rx="4" fill="#f3cb57" stroke="#c59424" stroke-width="1.6"/>
      <path d="M12 13v14M24 13v14M9 19h18" stroke="#c59424" stroke-width="1.4" opacity=".75"/>
    </svg>`;
  }
  return `<svg class="zoo-feature" viewBox="0 0 36 36" aria-hidden="true">
    <ellipse cx="18" cy="25" rx="10" ry="4.5" fill="#9c663d"/>
    <rect x="10" y="15" width="16" height="10" fill="#b27647"/>
    <ellipse cx="18" cy="15" rx="8.5" ry="4" fill="#e6c391" stroke="#8b5932" stroke-width="1.4"/>
    <ellipse cx="18" cy="15" rx="4" ry="1.8" fill="none" stroke="#b27647" stroke-width="1.2"/>
  </svg>`;
}

function formatBold(text) {
  return text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function resolveCellFromEvent(event) {
  const el = document.elementFromPoint(event.clientX, event.clientY);
  const btn = el?.closest?.('button.zoo-cell[data-cell]');
  if (!btn || !zooBoard().contains(btn)) return null;
  const cell = Number(btn.dataset.cell);
  if (currentGrid.obstacles[cell]) return null;
  return cell;
}

export function cleanupZoodokuBoard() {
  clearPointerGesture();
}

function clearPointerGesture() {
  if (pointerGesture?.timer != null) clearTimeout(pointerGesture.timer);
  pointerGesture = null;
}

function emitAction(action) {
  if (actionHandler) actionHandler(action);
}

function renderTools() {
  const tools = zooTools();
  if (!tools) return;
  const animal = currentGrid?.animals[selectedAnimal];
  const toolItems = [
    {
      id: 'note',
      label: 'Notiz',
      icon: `<svg class="zoo-tool-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#pencil"/></svg>`,
      title: 'Notiz malen (Tippen oder Ziehen)',
    },
    {
      id: 'place',
      label: 'Setzen',
      icon: animal ? animalAvatarSvg(animal.letter, animal.color) : '<span class="zoo-tool-fallback">A</span>',
      title: 'Tier fest platzieren',
    },
    {
      id: 'mark',
      label: 'Sperren',
      icon: `<svg class="zoo-tool-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#mark-x"/></svg>`,
      title: 'Feld als unmöglich markieren',
    },
    {
      id: 'erase',
      label: 'Radierer',
      icon: `<svg class="zoo-tool-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#eraser"/></svg>`,
      title: 'Tippen: Feld leeren · Halten: Notizen & × löschen',
    },
  ];

  tools.replaceChildren(...toolItems.map(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `zoo-tool zoo-tool-${item.id}`;
    btn.dataset.tool = item.id;
    btn.title = item.title;
    btn.setAttribute('aria-label', item.label);
    btn.setAttribute('aria-pressed', String(activeTool === item.id));
    btn.innerHTML = item.icon;

    if (item.id === 'erase') {
      let holdTimer = null;
      let held = false;
      btn.onpointerdown = () => {
        held = false;
        holdTimer = setTimeout(() => {
          held = true;
          holdTimer = null;
          emitAction({ type: 'clearAllNotes' });
        }, LONG_PRESS_CLEAR_MS);
      };
      btn.onpointerup = btn.onpointercancel = btn.onpointerleave = () => {
        if (holdTimer != null) { clearTimeout(holdTimer); holdTimer = null; }
      };
      btn.onclick = () => {
        if (held) return;
        activeTool = 'erase';
        renderTools();
      };
    } else {
      btn.onclick = () => {
        activeTool = item.id;
        renderTools();
      };
    }
    return btn;
  }));
}

export function setupZoodoku(grid, onAction, options = {}) {
  currentGrid = grid;
  actionHandler = onAction;
  selectedAnimal = 0;
  activeTool = 'note';
  clearPointerGesture();

  const board = zooBoard();
  board.classList.remove('solved');
  board.querySelector('.win-overlay')?.remove();
  board.style.setProperty('--size', grid.size);

  // Global banner
  const banner = zooBanner();
  const emptyClues = grid.clues.filter(c => c.type === 'emptyRoom');
  banner.innerHTML = [
    `<p class="zoo-rule-pill">Genau <strong>ein Tier pro Zeile &amp; Spalte</strong> · nur auf freien Feldern</p>`,
    ...emptyClues.map(c => `<p class="zoo-rule-pill zoo-rule-clue">${formatBold(c.text)}</p>`),
  ].join('');

  // Build cells
  const { walls } = zoodokuCellEdges(grid);
  const labelCellMap = new Map(grid.roomInfo.map(r => [r.labelCell, r]));
  const buttons = [];

  for (let i = 0; i < grid.size * grid.size; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'zoo-cell';
    btn.dataset.cell = String(i);
    btn.dataset.room = String(grid.rooms[i]);
    btn.style.setProperty('--room-bg', grid.roomInfo[grid.rooms[i]].fill);

    const w = walls[i];
    if (w.n) btn.classList.add('wall-n');
    if (w.e) btn.classList.add('wall-e');
    if (w.s) btn.classList.add('wall-s');
    if (w.w) btn.classList.add('wall-w');

    const obs = grid.obstacles[i];
    const feat = grid.features[i];
    const labelRoom = labelCellMap.get(i);

    if (obs) {
      btn.classList.add('obstacle');
      btn.disabled = true;
      btn.setAttribute('aria-label', `Zeile ${Math.floor(i / grid.size) + 1}, Spalte ${(i % grid.size) + 1}: Hindernis`);
    } else if (feat) {
      btn.classList.add('has-feature');
    }

    const inner = [];
    if (labelRoom) {
      inner.push(`<span class="zoo-room-label">${labelRoom.name}</span>`);
    }
    if (obs) {
      inner.push(propSvg(obs));
    } else {
      if (feat) inner.push(featureSvg(feat));
      inner.push('<span class="zoo-cell-content"></span>');
    }
    btn.innerHTML = inner.join('');

    if (!obs) {
      btn.onkeydown = event => {
        const s = grid.size;
        const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -s, ArrowDown: s };
        const delta = moves[event.key];
        if (!delta) return;
        event.preventDefault();
        let next = i + delta;
        while (next >= 0 && next < s * s) {
          if ((delta === -1 && next % s === s - 1) || (delta === 1 && next % s === 0)) break;
          const target = buttons[next];
          if (target && !target.disabled) { target.focus(); break; }
          next += delta;
        }
      };
      btn.oncontextmenu = event => {
        event.preventDefault();
        if (board.classList.contains('solved')) return;
        if (options.hasHint?.()) {
          options.onDismissHint?.();
          return;
        }
        emitAction({ type: 'togglePlace', animal: selectedAnimal, cell: i });
      };
    }

    buttons.push(btn);
  }
  board.replaceChildren(...buttons);

  // Pointer interactions on the board for tap, hold-to-place, and drag-to-paint
  board.onpointerdown = event => {
    if (board.classList.contains('solved')) return;
    if (options.hasHint?.()) {
      event.preventDefault();
      clearPointerGesture();
      options.onDismissHint?.();
      return;
    }
    if (event.button !== 0) return;
    const cell = resolveCellFromEvent(event);
    if (cell == null) return;
    event.preventDefault();
    board.setPointerCapture?.(event.pointerId);

    const gesture = {
      pointerId: event.pointerId,
      startCell: cell,
      lastCell: cell,
      dragged: false,
      longPressed: false,
      paintValue: null,
      timer: null,
    };

    if (activeTool === 'note') {
      gesture.timer = setTimeout(() => {
        gesture.timer = null;
        if (pointerGesture !== gesture || gesture.dragged) return;
        gesture.longPressed = true;
        emitAction({ type: 'togglePlace', animal: selectedAnimal, cell });
      }, LONG_PRESS_PLACE_MS);
    }

    pointerGesture = gesture;
  };

  board.onpointermove = event => {
    if (!pointerGesture || pointerGesture.pointerId !== event.pointerId) return;
    if (pointerGesture.longPressed) return;
    const cell = resolveCellFromEvent(event);
    if (cell == null || cell === pointerGesture.lastCell) return;

    if (pointerGesture.timer != null) {
      clearTimeout(pointerGesture.timer);
      pointerGesture.timer = null;
    }

    if (!pointerGesture.dragged) {
      pointerGesture.dragged = true;
      if (activeTool === 'note') {
        const curNotes = currentState?.notes?.[pointerGesture.startCell] ?? [];
        pointerGesture.paintValue = !curNotes.includes(selectedAnimal);
        emitAction({ type: 'setNote', animal: selectedAnimal, cell: pointerGesture.startCell, value: pointerGesture.paintValue });
      } else if (activeTool === 'mark') {
        const hasMark = (currentState?.marks ?? []).includes(pointerGesture.startCell);
        pointerGesture.paintValue = !hasMark;
        emitAction({ type: 'setMark', cell: pointerGesture.startCell, value: pointerGesture.paintValue });
      }
    }

    pointerGesture.lastCell = cell;
    if (activeTool === 'note') {
      emitAction({ type: 'setNote', animal: selectedAnimal, cell, value: pointerGesture.paintValue });
    } else if (activeTool === 'mark') {
      emitAction({ type: 'setMark', cell, value: pointerGesture.paintValue });
    }
  };

  board.onpointerup = event => {
    if (!pointerGesture || pointerGesture.pointerId !== event.pointerId) return;
    const g = pointerGesture;
    clearPointerGesture();
    if (g.dragged || g.longPressed) return;

    const cell = g.startCell;
    if (activeTool === 'place') {
      emitAction({ type: 'togglePlace', animal: selectedAnimal, cell });
    } else if (activeTool === 'mark') {
      emitAction({ type: 'toggleMark', cell });
    } else if (activeTool === 'erase') {
      emitAction({ type: 'eraseCell', cell });
    } else {
      // In note mode: Shift+click places directly, normal tap toggles note
      if (event.shiftKey) {
        emitAction({ type: 'togglePlace', animal: selectedAnimal, cell });
      } else {
        emitAction({ type: 'toggleNote', animal: selectedAnimal, cell });
      }
    }
  };

  board.onpointercancel = board.onlostpointercapture = () => clearPointerGesture();

  renderTools();
}

export function drawZoodoku(grid, state, hint = null) {
  currentGrid = grid;
  currentState = state;
  const board = zooBoard();
  const cards = zooCards();
  const placements = state.placements ?? {};
  const notes = state.notes ?? {};
  const marks = new Set(state.marks ?? []);

  // Reverse lookup: cell -> placed animal id
  const cellToAnimal = new Map();
  for (const [aStr, cell] of Object.entries(placements)) {
    cellToAnimal.set(cell, Number(aStr));
  }

  const solved = zoodokuSolved(grid, state);
  board.classList.toggle('solved', solved);

  const hintCells = new Set(hint?.cells ?? (hint?.cell !== undefined ? [hint.cell] : []));

  for (const btn of board.querySelectorAll('button.zoo-cell')) {
    const i = Number(btn.dataset.cell);
    if (grid.obstacles[i]) continue;

    const content = btn.querySelector('.zoo-cell-content');
    const owner = cellToAnimal.get(i);
    const cellNotes = notes[i] ?? [];
    const isMarked = marks.has(i);
    const isHint = hintCells.has(i);

    btn.classList.toggle('placed', owner !== undefined);
    btn.classList.toggle('marked', owner === undefined && isMarked);
    btn.classList.toggle('suggested', isHint);
    btn.classList.toggle('culprit-room', solved && grid.rooms[i] === grid.culpritRoom);

    if (owner !== undefined) {
      const a = grid.animals[owner];
      content.innerHTML = `<span class="zoo-piece" style="--animal-color:${a.color};--animal-bg:${a.bg}">
        ${animalAvatarSvg(a.letter, a.color)}
        <b>${a.letter}</b>
      </span>`;
      btn.setAttribute('aria-label', `Zeile ${Math.floor(i / grid.size) + 1}, Spalte ${(i % grid.size) + 1}: ${a.name} (${a.species})`);
    } else if (isMarked) {
      content.innerHTML = '<span class="zoo-mark" aria-hidden="true">×</span>';
      btn.setAttribute('aria-label', `Zeile ${Math.floor(i / grid.size) + 1}, Spalte ${(i % grid.size) + 1}: ausgeschlossen`);
    } else if (cellNotes.length) {
      const sorted = [...cellNotes].sort((a, b) => a - b);
      content.innerHTML = `<span class="zoo-notes">${sorted.map(id => {
        const a = grid.animals[id];
        return `<i style="color:${a.color}">${a.letter.toLowerCase()}</i>`;
      }).join('')}</span>`;
      btn.setAttribute('aria-label', `Zeile ${Math.floor(i / grid.size) + 1}, Spalte ${(i % grid.size) + 1}: Notizen ${sorted.map(id => grid.animals[id].name).join(', ')}`);
    } else {
      content.innerHTML = '';
      btn.setAttribute('aria-label', `Zeile ${Math.floor(i / grid.size) + 1}, Spalte ${(i % grid.size) + 1}: frei`);
    }
  }

  // Render animal clue cards
  const cluesByAnimal = Array.from({ length: grid.animals.length }, () => []);
  for (const clue of grid.clues) {
    if (clue.animal !== undefined) cluesByAnimal[clue.animal].push(clue.text);
  }

  cards.replaceChildren(...grid.animals.map(animal => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'zoo-card';
    if (animal.special) card.classList.add('special');
    if (animal.id === selectedAnimal && !solved) card.classList.add('selected');
    if (placements[animal.id] !== undefined) card.classList.add('done');
    if (hint?.animal === animal.id) card.classList.add('hinted');
    if (solved && (animal.id === grid.culprit || animal.id === grid.victim)) {
      card.classList.add('culprit-highlight');
    }
    card.style.setProperty('--animal-color', animal.color);
    card.style.setProperty('--animal-bg', animal.bg);
    card.setAttribute('aria-pressed', String(animal.id === selectedAnimal));

    const clueTexts = cluesByAnimal[animal.id];
    const clueHtml = clueTexts.length
      ? clueTexts.map(t => `<p>${formatBold(t)}</p>`).join('')
      : '<p class="zoo-no-clue">Kein eigener Hinweis – nutze die anderen Tipps.</p>';

    const culpritTag = solved && animal.id === grid.culprit
      ? '<span class="zoo-culprit-tag">Nasch-Dieb!</span>'
      : '';

    card.innerHTML = `
      <div class="zoo-card-head">
        ${animalAvatarSvg(animal.letter, animal.color)}
        <div class="zoo-card-title">
          <strong><span class="zoo-letter">${animal.letter}</span> ${animal.name}</strong>
          <small>${animal.species}</small>
        </div>
        ${culpritTag}
      </div>
      <div class="zoo-card-clue">${clueHtml}</div>
    `;

    card.onclick = () => {
      if (solved) return;
      selectedAnimal = animal.id;
      if (activeTool === 'mark' || activeTool === 'erase') activeTool = 'note';
      renderTools();
      drawZoodoku(grid, state, hint);
    };

    return card;
  }));

  zooTools().hidden = solved;
  renderTools();
  return solved;
}

export { zooContainer };
