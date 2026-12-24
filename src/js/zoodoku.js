import { dailyRecipe } from './calendar.js';
import { deduceZoodoku, zoodokuCellEdges, zoodokuModel } from './zoodoku-deductions.js';

export const zoodokuLevels = [
  { name: 'Leicht', size: 6 },
  { name: 'Mittel', size: 8 },
  { name: 'Knifflig', size: 10 },
];

export const ZOODOKU_ROSTER = [
  { letter: 'A', name: 'Anton', species: 'Affe', pronoun: 'Er', poss: 'Seine', color: '#d96b27', bg: '#fff1e3' },
  { letter: 'B', name: 'Bruno', species: 'Bär', pronoun: 'Er', poss: 'Seine', color: '#8f562e', bg: '#f6ebe0' },
  { letter: 'C', name: 'Cleo', species: 'Chamäleon', pronoun: 'Sie', poss: 'Ihre', color: '#169668', bg: '#e3f7ef' },
  { letter: 'D', name: 'Dora', species: 'Dachs', pronoun: 'Sie', poss: 'Ihre', color: '#475d72', bg: '#ebf0f5' },
  { letter: 'E', name: 'Emil', species: 'Elefant', pronoun: 'Er', poss: 'Seine', color: '#3b79ab', bg: '#e6f2fa' },
  { letter: 'F', name: 'Frida', species: 'Fuchs', pronoun: 'Sie', poss: 'Ihre', color: '#cf4824', bg: '#fdece6' },
  { letter: 'G', name: 'Gustav', species: 'Giraffe', pronoun: 'Er', poss: 'Seine', color: '#c48414', bg: '#fdf5df' },
  { letter: 'H', name: 'Hanna', species: 'Hase', pronoun: 'Sie', poss: 'Ihre', color: '#a85f84', bg: '#f9ebf2' },
  { letter: 'I', name: 'Ida', species: 'Igel', pronoun: 'Sie', poss: 'Ihre', color: '#735c47', bg: '#f3eee8' },
];

export const ZOODOKU_KEEPER = {
  letter: 'P',
  name: 'Pippa',
  species: 'Pinguin',
  pronoun: 'Sie',
  poss: 'Ihre',
  color: '#ad3582',
  bg: '#fae5f2',
  special: true,
};

export const ROOM_TEMPLATES = [
  { name: 'Savanne', dativ: 'in der Savanne', fill: '#fdf3dc' },
  { name: 'Teich', dativ: 'am Teich', fill: '#e0f4fb' },
  { name: 'Bambuswald', dativ: 'im Bambuswald', fill: '#e2f5e6' },
  { name: 'Felsental', dativ: 'im Felsental', fill: '#eceef5' },
  { name: 'Wiese', dativ: 'auf der Wiese', fill: '#ebf7db' },
  { name: 'Oase', dativ: 'in der Oase', fill: '#e0f6f3' },
  { name: 'Scheune', dativ: 'in der Scheune', fill: '#fbece3' },
  { name: 'Dschungel', dativ: 'im Dschungel', fill: '#dff1e7' },
  { name: 'Gehege', dativ: 'im Nordgehege', fill: '#f2eaf8' },
];

export const PROP_LABELS = {
  tree: { name: 'Baum', dativ: 'einem Baum' },
  rock: { name: 'Felsen', dativ: 'einem Felsen' },
  trough: { name: 'Futtertrog', dativ: 'einem Futtertrog' },
};

export const FEATURE_LABELS = {
  hay: { name: 'Heuballen', dativ: 'einem Heuballen' },
  stump: { name: 'Baumstumpf', dativ: 'einem Baumstumpf' },
};

function makeRng(seed) {
  let state = seed >>> 0;
  state = Math.imul(state ^ (state >>> 16), 2246822519) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
  state ^= state >>> 16;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const pick = list => list[Math.floor(next() * list.length)];
  const shuffle = list => {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  return { next, int, pick, shuffle };
}

/**
 * Splits an N x N grid into compact rectangular enclosures via BSP.
 */
function buildRooms(rng, size) {
  const targetRooms = size <= 6 ? 5 : size <= 8 ? 6 : 8;
  const rects = [{ x: 0, y: 0, w: size, h: size }];

  while (rects.length < targetRooms) {
    // Pick the largest splittable rectangle
    const candidates = rects
      .map((r, idx) => ({ r, idx, area: r.w * r.h }))
      .filter(({ r }) => r.w >= 4 || r.h >= 4)
      .sort((a, b) => b.area - a.area);
    if (!candidates.length) break;
    const chosen = candidates[Math.min(candidates.length - 1, rng.next() < 0.7 ? 0 : 1)];
    const { r, idx } = chosen;
    const canH = r.h >= 4;
    const canV = r.w >= 4;
    let splitH = canH && (!canV || r.h > r.w || (r.h === r.w && rng.next() < 0.5));
    if (splitH) {
      const cut = rng.int(2, r.h - 2);
      rects.splice(idx, 1,
        { x: r.x, y: r.y, w: r.w, h: cut },
        { x: r.x, y: r.y + cut, w: r.w, h: r.h - cut });
    } else {
      const cut = rng.int(2, r.w - 2);
      rects.splice(idx, 1,
        { x: r.x, y: r.y, w: cut, h: r.h },
        { x: r.x + cut, y: r.y, w: r.w - cut, h: r.h });
    }
  }

  const rooms = new Uint8Array(size * size);
  const templates = rng.shuffle(ROOM_TEMPLATES).slice(0, rects.length);
  const roomInfo = rects.map((rect, id) => {
    const cells = [];
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const idx = y * size + x;
        rooms[idx] = id;
        cells.push(idx);
      }
    }
    return {
      id,
      ...templates[id],
      rect,
      cells,
      labelCell: rect.y * size + rect.x,
    };
  });

  return { rooms, roomInfo };
}

/**
 * Generates a valid N-rooks permutation of animals on the board where
 * the keeper (last animal) shares an enclosure with exactly 1 culprit,
 * and every enclosure has enough space.
 */
function buildSolution(rng, size, rooms, roomInfo) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const cols = rng.shuffle(Array.from({ length: size }, (_, i) => i));
    const perm = cols.map((c, r) => r * size + c);

    // Count animals per room
    const byRoom = Array.from({ length: roomInfo.length }, () => []);
    for (let i = 0; i < size; i++) {
      byRoom[rooms[perm[i]]].push(perm[i]);
    }

    // Find rooms with exactly 2 animals — one of them will host Pippa + the culprit!
    const pairRooms = byRoom
      .map((cells, id) => ({ id, cells }))
      .filter(entry => entry.cells.length === 2);
    if (!pairRooms.length) continue;

    const chosenRoom = rng.pick(pairRooms);
    const [victimCell, culpritCell] = rng.shuffle(chosenRoom.cells);

    // Assign animals 0..size-2 (with one being culprit) and size-1 being Pippa
    const others = perm.filter(c => c !== victimCell && c !== culpritCell);
    const orderedOthers = rng.shuffle([culpritCell, ...others]);
    const solution = [...orderedOthers, victimCell];
    const culprit = orderedOthers.indexOf(culpritCell);
    const victim = size - 1;

    return { solution, culprit, victim, culpritRoom: chosenRoom.id };
  }
  return null;
}

/**
 * Places non-walkable zoo props (tree, rock, trough) on empty cells
 * and walkable features (hay, stump) on selected walkable cells.
 */
function buildPropsAndFeatures(rng, size, rooms, roomInfo, solution) {
  const n = size * size;
  const occupied = new Set(solution);
  const obstacles = new Array(n).fill(null);
  const features = new Array(n).fill(null);
  const propTypes = ['tree', 'rock', 'trough'];
  const featureTypes = ['hay', 'stump'];

  // Place obstacles (~18-24% of empty cells), keeping every room with >= 2 walkable cells
  const targetObstacles = Math.round(n * (size <= 6 ? 0.17 : size <= 8 ? 0.2 : 0.22));
  const emptyCells = rng.shuffle(
    Array.from({ length: n }, (_, i) => i).filter(i => !occupied.has(i)),
  );
  const roomWalkable = roomInfo.map(r => r.cells.length);
  const rowWalkable = new Uint8Array(size).fill(size);
  const colWalkable = new Uint8Array(size).fill(size);

  let placedObs = 0;
  for (const cell of emptyCells) {
    if (placedObs >= targetObstacles) break;
    const rId = rooms[cell];
    const row = Math.floor(cell / size);
    const col = cell % size;
    if (roomWalkable[rId] <= 2) continue;
    if (rowWalkable[row] <= 2 || colWalkable[col] <= 2) continue;
    obstacles[cell] = propTypes[placedObs % propTypes.length];
    roomWalkable[rId]--;
    rowWalkable[row]--;
    colWalkable[col]--;
    placedObs++;
  }

  // Place walkable features (~24% of walkable cells)
  const walkableCells = rng.shuffle(
    Array.from({ length: n }, (_, i) => i).filter(i => !obstacles[i]),
  );
  const targetFeatures = Math.max(4, Math.round(walkableCells.length * 0.24));
  for (let i = 0; i < targetFeatures && i < walkableCells.length; i++) {
    features[walkableCells[i]] = featureTypes[i % featureTypes.length];
  }

  return { obstacles, features };
}

export function formatClueText(clue, grid) {
  const { animals, roomInfo, size } = grid;
  const subj = clue.animal !== undefined ? animals[clue.animal] : null;
  const targ = clue.target !== undefined ? animals[clue.target] : null;
  const P = subj?.pronoun ?? 'Es';
  const Poss = subj?.poss ?? 'Seine';

  switch (clue.type) {
    case 'emptyRoom':
      return `Im Bereich **${roomInfo[clue.room].name}** war niemand – er war ein **leerer Bereich**.`;
    case 'culprit':
      return `Der goldene Apfel ist weg! ${subj.name} war **allein mit** dem Nasch-Dieb im selben Gehege.`;
    case 'inRoom':
      return `${P} war **${roomInfo[clue.room].dativ}**.`;
    case 'notInRoom':
      return `${P} war **nicht ${roomInfo[clue.room].dativ}**.`;
    case 'inCorner':
      return `${P} stand in einer **Ecke** des Geheges.`;
    case 'notInCorner':
      return `${P} stand **nicht** in einer **Ecke**.`;
    case 'onFeature':
      return `${P} stand auf **${FEATURE_LABELS[clue.feature].dativ}**.`;
    case 'notOnFeature':
      return `${P} stand **nicht** auf **${FEATURE_LABELS[clue.feature].dativ}**.`;
    case 'inRow':
      if (clue.row === 0) return `${P} war in der **obersten Reihe**.`;
      if (clue.row === size - 1) return `${P} war in der **untersten Reihe**.`;
      return `${P} war in **Reihe ${clue.row + 1}**.`;
    case 'inCol':
      if (clue.col === 0) return `${P} war in der **linken Spalte**.`;
      if (clue.col === size - 1) return `${P} war in der **rechten Spalte**.`;
      return `${P} war in **Spalte ${clue.col + 1}**.`;
    case 'adjProp':
      return `${P} stand **neben ${PROP_LABELS[clue.prop].dativ}**.`;
    case 'notAdjProp':
      return `${P} stand **nicht neben ${PROP_LABELS[clue.prop].dativ}**.`;
    case 'alone':
      return `${P} war **allein** im Gehege.`;
    case 'aloneWith':
      return `${P} war **allein mit ${targ.name}** im Gehege.`;
    case 'sameRoom':
      return `${P} war im selben Gehege wie **${targ.name}**.`;
    case 'notSameRoom':
      return `${P} war **nicht** im selben Gehege wie **${targ.name}**.`;
    case 'westOf':
      return `${P} war **westlich von ${targ.name}**.`;
    case 'eastOf':
      return `${P} war **östlich von ${targ.name}**.`;
    case 'northOf':
      return `${P} war **nördlich von ${targ.name}**.`;
    case 'southOf':
      return `${P} war **südlich von ${targ.name}**.`;
    case 'oneRowSouthOf':
      return `${P} war genau eine Reihe **südlich von ${targ.name}**.`;
    case 'oneRowNorthOf':
      return `${P} war genau eine Reihe **nördlich von ${targ.name}**.`;
    case 'oneColEastOf':
      return `${P} war genau eine Spalte **östlich von ${targ.name}**.`;
    case 'oneColWestOf':
      return `${P} war genau eine Spalte **westlich von ${targ.name}**.`;
    case 'diagonalOf':
      return `${P} stand auf derselben **Diagonale** wie **${targ.name}**.`;
    case 'notAdjCol':
      return `${Poss} **Spalte** grenzte **nicht** an die von **${targ.name}**.`;
    case 'notAdjRow':
      return `${Poss} **Reihe** grenzte **nicht** an die von **${targ.name}**.`;
    default:
      return '';
  }
}

/**
 * Generates candidate true clues from the solution, then selects & prunes a
 * minimal set that is 100% deterministically solvable via pure `deduceZoodoku()`.
 */
function buildClues(rng, grid) {
  const { size, animals, rooms, roomInfo, obstacles, features, solution, victim, culprit } = grid;
  const count = animals.length;
  const { corners } = zoodokuCellEdges(grid);

  const adjProps = cell => {
    const x = cell % size;
    const y = Math.floor(cell / size);
    const r = rooms[cell];
    const found = new Set();
    const nbs = [];
    if (y > 0) nbs.push(cell - size);
    if (x + 1 < size) nbs.push(cell + 1);
    if (y + 1 < size) nbs.push(cell + size);
    if (x > 0) nbs.push(cell - 1);
    for (const nb of nbs) {
      if (rooms[nb] === r && obstacles[nb]) found.add(obstacles[nb]);
    }
    return found;
  };

  // Room occupancy map
  const roomOccupants = Array.from({ length: roomInfo.length }, () => []);
  for (let a = 0; a < count; a++) {
    roomOccupants[rooms[solution[a]]].push(a);
  }

  // Mandatory core clues: Pippa's culprit clue + any empty rooms
  const mandatory = [{ type: 'culprit', animal: victim }];
  for (let r = 0; r < roomInfo.length; r++) {
    if (roomOccupants[r].length === 0) {
      mandatory.push({ type: 'emptyRoom', room: r });
    }
  }

  // Candidate clue pool (prioritized: fun Murdoku clues first, direct row/col clues later)
  const pool = [];
  const propTypes = ['tree', 'rock', 'trough'];
  const featureTypes = ['hay', 'stump'];

  for (let a = 0; a < count; a++) {
    const cell = solution[a];
    const x = cell % size;
    const y = Math.floor(cell / size);
    const r = rooms[cell];
    const occ = roomOccupants[r];

    // Room clues (avoid naming victim/culprit's room directly on victim unless needed)
    if (a !== victim) {
      pool.push({ type: 'inRoom', animal: a, room: r, weight: 2 });
    } else {
      pool.push({ type: 'inRoom', animal: a, room: r, weight: 5 });
    }

    // Alone / aloneWith
    if (occ.length === 1) {
      pool.push({ type: 'alone', animal: a, weight: 1 });
    } else if (occ.length === 2 && !(occ.includes(victim) && occ.includes(culprit))) {
      const other = occ[0] === a ? occ[1] : occ[0];
      if (a < other) pool.push({ type: 'aloneWith', animal: a, target: other, weight: 1 });
    }

    // Adjacent to prop in same room
    const props = adjProps(cell);
    for (const prop of props) {
      pool.push({ type: 'adjProp', animal: a, prop, weight: 1 });
    }

    // Corner
    if (corners[cell]) {
      pool.push({ type: 'inCorner', animal: a, weight: 2 });
    }

    // Walkable feature
    if (features[cell]) {
      pool.push({ type: 'onFeature', animal: a, feature: features[cell], weight: 1 });
    } else {
      const ft = rng.pick(featureTypes);
      pool.push({ type: 'notOnFeature', animal: a, feature: ft, weight: 4 });
    }

    // Edge rows / cols (very Murdoku-authentic!)
    if (y === 0 || y === size - 1) {
      pool.push({ type: 'inRow', animal: a, row: y, weight: 2 });
    } else {
      pool.push({ type: 'inRow', animal: a, row: y, weight: 6 });
    }
    if (x === 0 || x === size - 1) {
      pool.push({ type: 'inCol', animal: a, col: x, weight: 2 });
    } else {
      pool.push({ type: 'inCol', animal: a, col: x, weight: 6 });
    }

    // Negative room clue
    const otherRooms = roomInfo.filter(rm => rm.id !== r && roomOccupants[rm.id].length > 0);
    if (otherRooms.length) {
      pool.push({ type: 'notInRoom', animal: a, room: rng.pick(otherRooms).id, weight: 4 });
    }

    // Negative prop clue (rare fallback)
    const absentProp = propTypes.find(p => !props.has(p));
    if (absentProp) {
      pool.push({ type: 'notAdjProp', animal: a, prop: absentProp, weight: 7 });
    }

    // Binary relational clues with other animals
    for (let b = 0; b < count; b++) {
      if (b === a) continue;
      // Don't directly reveal culprit via aloneWith/sameRoom with victim
      const isSecretPair = (a === victim && b === culprit) || (a === culprit && b === victim);
      const cellB = solution[b];
      const xb = cellB % size;
      const yb = Math.floor(cellB / size);

      if (Math.abs(x - xb) === Math.abs(y - yb)) {
        pool.push({ type: 'diagonalOf', animal: a, target: b, weight: 1 });
      }
      if (y === yb + 1) {
        pool.push({ type: 'oneRowSouthOf', animal: a, target: b, weight: 1 });
      } else if (y === yb - 1) {
        pool.push({ type: 'oneRowNorthOf', animal: a, target: b, weight: 2 });
      }
      if (x === xb + 1) {
        pool.push({ type: 'oneColEastOf', animal: a, target: b, weight: 2 });
      } else if (x === xb - 1) {
        pool.push({ type: 'oneColWestOf', animal: a, target: b, weight: 2 });
      }
      if (x < xb) pool.push({ type: 'westOf', animal: a, target: b, weight: 3 });
      if (x > xb) pool.push({ type: 'eastOf', animal: a, target: b, weight: 3 });
      if (y < yb) pool.push({ type: 'northOf', animal: a, target: b, weight: 3 });
      if (y > yb) pool.push({ type: 'southOf', animal: a, target: b, weight: 3 });
      if (!isSecretPair && rooms[cell] === rooms[cellB]) {
        pool.push({ type: 'sameRoom', animal: a, target: b, weight: 2 });
      }
      if (Math.abs(x - xb) > 1) {
        pool.push({ type: 'notAdjCol', animal: a, target: b, weight: 5 });
      }
    }
  }

  // Sort pool by weight (with random tie-breaking) so rich Murdoku clues are preferred
  const weighted = rng.shuffle(pool).sort((a, b) => a.weight - b.weight);

  const testSolve = clueList => {
    const testGrid = { ...grid, clues: clueList };
    const board = zoodokuModel(testGrid);
    const result = deduceZoodoku(board);
    if (result.contradiction || result.stuck) return null;
    for (let a = 0; a < count; a++) {
      if (board.placed[a] !== solution[a]) return null;
    }
    return result;
  };

  // Greedy forward selection: prefer adding clues that actually narrow candidates,
  // balancing clues across animals (aiming for 1-3 clues per animal).
  const active = [...mandatory];
  const animalClueCount = new Uint8Array(count);

  const countCandidates = clueList => {
    const testGrid = { ...grid, clues: clueList };
    const board = zoodokuModel(testGrid);
    deduceZoodoku(board);
    let total = 0;
    for (let a = 0; a < count; a++) {
      for (let i = 0; i < board.n; i++) total += board.cand[a][i];
    }
    return total;
  };

  let remaining = countCandidates(active);
  const usedKeys = new Set();
  const clueKey = c => `${c.type}:${c.animal ?? ''}:${c.target ?? ''}:${c.room ?? ''}:${c.row ?? ''}:${c.col ?? ''}:${c.prop ?? ''}:${c.feature ?? ''}`;

  // Pass 1: give each non-victim animal at least 1 strong thematic clue
  for (let pass = 0; pass < 3 && remaining > count; pass++) {
    const order = rng.shuffle(Array.from({ length: count }, (_, i) => i));
    for (const a of order) {
      if (remaining <= count) break;
      if (a === victim && pass < 2) continue;
      if (animalClueCount[a] > pass + 1) continue;

      let bestClue = null;
      let bestRem = remaining;
      let checked = 0;
      for (const c of weighted) {
        if (c.animal !== a) continue;
        const k = clueKey(c);
        if (usedKeys.has(k)) continue;
        // Avoid giving both inRow and inCol to the same animal
        if ((c.type === 'inRow' && active.some(x => x.animal === a && x.type === 'inCol')) ||
            (c.type === 'inCol' && active.some(x => x.animal === a && x.type === 'inRow'))) {
          continue;
        }
        const rem = countCandidates([...active, c]);
        checked++;
        if (rem < bestRem) {
          bestRem = rem;
          bestClue = c;
          if (rem <= count || checked >= 6) break;
        }
        if (checked >= 10) break;
      }
      if (bestClue) {
        active.push(bestClue);
        usedKeys.add(clueKey(bestClue));
        animalClueCount[a]++;
        remaining = bestRem;
      }
    }
  }

  // Pass 2: if still not fully solved, add best reducing clues from the whole pool
  let safety = 0;
  while (remaining > count && safety < 30) {
    safety++;
    let bestClue = null;
    let bestRem = remaining;
    for (const c of weighted) {
      const k = clueKey(c);
      if (usedKeys.has(k)) continue;
      if (c.animal !== undefined && animalClueCount[c.animal] >= 3) continue;
      const rem = countCandidates([...active, c]);
      if (rem < bestRem) {
        bestRem = rem;
        bestClue = c;
        if (rem <= count) break;
      }
    }
    if (!bestClue) break;
    active.push(bestClue);
    usedKeys.add(clueKey(bestClue));
    if (bestClue.animal !== undefined) animalClueCount[bestClue.animal]++;
    remaining = bestRem;
  }

  let solvedResult = testSolve(active);
  if (!solvedResult) return null;

  // Pass 3: prune redundant optional clues (reverse order so early thematic clues stay)
  for (let i = active.length - 1; i >= mandatory.length; i--) {
    const candidateList = active.filter((_, idx) => idx !== i);
    const res = testSolve(candidateList);
    if (res) {
      active.splice(i, 1);
      solvedResult = res;
    }
  }

  // Strip internal weight field and attach formatted German text
  const finalClues = active.map(({ weight, ...rest }) => ({
    ...rest,
    text: formatClueText(rest, grid),
  }));

  return { clues: finalClues, result: solvedResult };
}

export function zoodokuCandidate(seed, level) {
  const { size } = zoodokuLevels[level];
  const rng = makeRng(seed);
  const animals = [
    ...ZOODOKU_ROSTER.slice(0, size - 1).map((a, id) => ({ ...a, id })),
    { ...ZOODOKU_KEEPER, id: size - 1 },
  ];

  const { rooms, roomInfo } = buildRooms(rng, size);
  const sol = buildSolution(rng, size, rooms, roomInfo);
  if (!sol) return null;

  const { obstacles, features } = buildPropsAndFeatures(rng, size, rooms, roomInfo, sol.solution);
  const baseGrid = {
    seed,
    level,
    size,
    w: size,
    h: size,
    animals,
    rooms,
    roomInfo,
    obstacles,
    features,
    solution: sol.solution,
    culprit: sol.culprit,
    victim: sol.victim,
    culpritRoom: sol.culpritRoom,
    clues: [],
  };

  const built = buildClues(rng, baseGrid);
  if (!built) return null;

  const { clues, result } = built;
  const grid = { ...baseGrid, clues };

  // Compute difficulty rating
  const nonUnaryRules = Object.entries(result.rules)
    .filter(([rule]) => rule !== 'unaryClues' && rule !== 'animalSingle')
    .reduce((sum, [, n]) => sum + n, 0);
  const clueRatio = clues.length / (size * 2.5);

  grid.rating = {
    fraction: clueRatio,
    clueCount: clues.length,
    nonUnaryRules,
    rules: result.rules,
  };

  return grid;
}

export function zoodokuFromRecipe(layout, level) {
  return zoodokuCandidate(layout.seed, level);
}

export function zoodokuPuzzle(day, level) {
  const layout = dailyRecipe('zoodoku', day, level);
  return layout ? zoodokuFromRecipe(layout, level) : null;
}

export function zoodokuSolved(grid, state) {
  const placements = state?.placements ?? {};
  for (let a = 0; a < grid.animals.length; a++) {
    if (placements[a] !== grid.solution[a]) return false;
  }
  return true;
}

export function zoodokuError(grid, state) {
  const { size, animals, solution } = grid;
  const placements = state?.placements ?? {};
  const marks = state?.marks ?? [];

  for (const [aStr, cell] of Object.entries(placements)) {
    const a = Number(aStr);
    if (solution[a] !== cell) {
      const r = Math.floor(cell / size) + 1;
      const c = (cell % size) + 1;
      return {
        animal: a,
        cell,
        message: `Prüfe ${animals[a].name} (${animals[a].species}) in Zeile ${r}, Spalte ${c}.`,
      };
    }
  }

  const solutionSet = new Set(solution);
  for (const cell of marks) {
    if (solutionSet.has(cell)) {
      const r = Math.floor(cell / size) + 1;
      const c = (cell % size) + 1;
      return {
        cell,
        message: `Prüfe das × in Zeile ${r}, Spalte ${c} – dort muss ein Tier stehen.`,
      };
    }
  }

  return null;
}

export function zoodokuHint(grid, state) {
  const conflict = zoodokuError(grid, state);
  if (conflict) return null;

  const board = zoodokuModel(grid, state);
  const prevBlocked = board.cellBlocked.slice();
  const prevCand = board.cand.map(row => row.slice());
  const result = deduceZoodoku(board, { stopAfterFirst: true });
  if (result.contradiction || !result.moves.length) return null;

  const move = result.moves[0];
  if (move.placement) {
    const animal = grid.animals[move.animal];
    return {
      animal: move.animal,
      cell: move.cell,
      cells: [move.cell],
      placement: true,
      rule: move.rule,
      reason: move.reason,
      steps: [],
      message: `${move.reason} Vorschlag: ${animal.name} (${animal.letter}) hier platzieren.`,
    };
  }

  const markCells = [];
  for (let i = 0; i < board.n; i++) {
    if (board.cellBlocked[i] && !prevBlocked[i]) markCells.push(i);
  }
  const narrowed = [];
  for (let a = 0; a < board.count; a++) {
    if (board.placed[a] !== -1) continue;
    let changed = false;
    const remainingCells = [];
    for (let i = 0; i < board.n; i++) {
      if (board.cand[a][i] !== prevCand[a][i]) changed = true;
      if (board.cand[a][i]) remainingCells.push(i);
    }
    if (changed) narrowed.push({ animal: a, remainingCells });
  }
  const remainingCells = narrowed.find(n => n.animal === move.animal)?.remainingCells
    ?? narrowed[0]?.remainingCells
    ?? [];
  const cells = move.cells?.length
    ? move.cells
    : move.cell !== undefined
      ? [move.cell]
      : markCells.length
        ? markCells
        : remainingCells;

  return {
    animal: move.animal,
    cell: move.cell,
    cells,
    markCells,
    remainingCells,
    narrowed,
    placement: false,
    rule: move.rule,
    reason: move.reason,
    steps: [],
    message: move.reason,
  };
}
