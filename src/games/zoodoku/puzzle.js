import { dailyRecipe } from '../../shared/calendar.js';
import { deduceZoodoku, zoodokuCellEdges, zoodokuModel, zoodokuRoomMeta } from './deductions.js';
import { makeRng } from '../../shared/prng.js';

export const zoodokuLevels = [
  { name: 'Leicht', size: 6 },
  { name: 'Mittel', size: 8 },
  { name: 'Knifflig', size: 10 },
];

export const ZOODOKU_CLUE_META = {
  // Mandatory / global
  emptyRoom: { family: 'global', minLevel: 0 },
  culprit: { family: 'global', minLevel: 0 },
  // Room clues
  inRoom: { family: 'room', minLevel: 0 },
  inRoomWithProp: { family: 'room', minLevel: 0 },
  inRoomWithFeature: { family: 'room', minLevel: 0 },
  inOneOfTwoRooms: { family: 'room', minLevel: 1 },
  notInRoom: { family: 'room', minLevel: 1 },
  inRoomWithoutProp: { family: 'room', minLevel: 1 },
  inRoomWithoutFeature: { family: 'room', minLevel: 1 },
  // Social / enclosure occupancy clues
  alone: { family: 'social', minLevel: 0 },
  aloneWith: { family: 'social', minLevel: 0 },
  sameRoom: { family: 'social', minLevel: 0 },
  notAlone: { family: 'social', minLevel: 1 },
  notSameRoom: { family: 'social', minLevel: 1 },
  adjRoom: { family: 'social', minLevel: 1 },
  notAdjRoom: { family: 'social', minLevel: 2 },
  // Obstacle / prop clues
  adjProp: { family: 'prop', minLevel: 0 },
  dirOfProp: { family: 'prop', minLevel: 0 },
  nextToAnyProp: { family: 'prop', minLevel: 0 },
  notNextToAnyProp: { family: 'prop', minLevel: 1 },
  notAdjProp: { family: 'prop', minLevel: 2 },
  // Walkable feature clues
  onFeature: { family: 'feature', minLevel: 0 },
  onAnyFeature: { family: 'feature', minLevel: 0 },
  notOnFeature: { family: 'feature', minLevel: 1 },
  onBareGround: { family: 'feature', minLevel: 1 },
  adjFeature: { family: 'feature', minLevel: 1 },
  // Board & enclosure geometry clues
  inCorner: { family: 'geometry', minLevel: 0 },
  againstWall: { family: 'geometry', minLevel: 0 },
  onBoardEdge: { family: 'geometry', minLevel: 0 },
  notInCorner: { family: 'geometry', minLevel: 1 },
  notOnBoardEdge: { family: 'geometry', minLevel: 1 },
  inHalf: { family: 'geometry', minLevel: 1 },
  // Non-line spatial relations between animals
  diagAdj: { family: 'spatial', minLevel: 0 },
  diagonalOf: { family: 'spatial', minLevel: 0 },
  quadrantOf: { family: 'spatial', minLevel: 1 },
  knightMove: { family: 'spatial', minLevel: 2 },
  notDiagonalOf: { family: 'spatial', minLevel: 2 },
  // Relative row/column clues (capped to keep puzzles varied)
  oneRowSouthOf: { family: 'lineRel', minLevel: 0 },
  oneRowNorthOf: { family: 'lineRel', minLevel: 0 },
  oneColEastOf: { family: 'lineRel', minLevel: 0 },
  oneColWestOf: { family: 'lineRel', minLevel: 0 },
  westOf: { family: 'lineRel', minLevel: 1 },
  eastOf: { family: 'lineRel', minLevel: 1 },
  northOf: { family: 'lineRel', minLevel: 1 },
  southOf: { family: 'lineRel', minLevel: 1 },
  notAdjCol: { family: 'lineRel', minLevel: 2 },
  notAdjRow: { family: 'lineRel', minLevel: 2 },
  // Direct row/column clues (tightly capped; fallback-only on Knifflig)
  inRow: { family: 'lineAbs', minLevel: 0 },
  inCol: { family: 'lineAbs', minLevel: 0 },
};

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
  const possGen = subj?.pronoun === 'Er' ? 'seines' : 'ihres';
  const dirLabels = { n: 'nördlich', s: 'südlich', e: 'östlich', w: 'westlich' };
  const wallLabels = { n: 'Nordwand', s: 'Südwand', e: 'Ostwand', w: 'Westwand' };
  const halfLabels = {
    top: 'oberen Hälfte',
    bottom: 'unteren Hälfte',
    left: 'linken Hälfte',
    right: 'rechten Hälfte',
  };
  const quadLabels = {
    nw: 'nordwestlich',
    ne: 'nordöstlich',
    sw: 'südwestlich',
    se: 'südöstlich',
  };

  switch (clue.type) {
    case 'emptyRoom':
      return `Im Bereich **${roomInfo[clue.room].name}** war niemand – er war ein **leerer Bereich**.`;
    case 'culprit':
      return `Der goldene Apfel ist weg! ${subj.name} war **allein mit** dem Nasch-Dieb im selben Gehege.`;
    case 'inRoom':
      return `${P} war **${roomInfo[clue.room].dativ}**.`;
    case 'notInRoom':
      return `${P} war **nicht ${roomInfo[clue.room].dativ}**.`;
    case 'inOneOfTwoRooms':
      return `${P} war entweder **${roomInfo[clue.rooms[0]].dativ}** oder **${roomInfo[clue.rooms[1]].dativ}**.`;
    case 'inRoomWithProp':
      return `${P} war in einem Gehege **mit ${PROP_LABELS[clue.prop].dativ}**.`;
    case 'inRoomWithoutProp':
      return `${P} war in einem Gehege **ohne ${PROP_LABELS[clue.prop].name}**.`;
    case 'inRoomWithFeature':
      return `${P} war in einem Gehege **mit ${FEATURE_LABELS[clue.feature].dativ}**.`;
    case 'inRoomWithoutFeature':
      return `${P} war in einem Gehege **ohne ${FEATURE_LABELS[clue.feature].name}**.`;
    case 'inCorner':
      return `${P} stand in einer **Ecke** des Geheges.`;
    case 'notInCorner':
      return `${P} stand **nicht** in einer **Ecke** des Geheges.`;
    case 'againstWall':
      return `${P} stand direkt an der **${wallLabels[clue.wall]}** ${possGen} Geheges.`;
    case 'onBoardEdge':
      return `${P} stand am **äußeren Rand** des Zoos.`;
    case 'notOnBoardEdge':
      return `${P} stand **nicht** am **äußeren Rand** des Zoos.`;
    case 'inHalf':
      return `${P} war in der **${halfLabels[clue.half]}** des Zoos.`;
    case 'onFeature':
      return `${P} stand auf **${FEATURE_LABELS[clue.feature].dativ}**.`;
    case 'notOnFeature':
      return `${P} stand **nicht** auf **${FEATURE_LABELS[clue.feature].dativ}**.`;
    case 'onAnyFeature':
      return `${P} stand auf **Heuballen oder Baumstumpf**.`;
    case 'onBareGround':
      return `${P} stand auf **freiem Boden** (weder auf Heuballen noch Baumstumpf).`;
    case 'adjFeature':
      return `${P} stand direkt **neben ${FEATURE_LABELS[clue.feature].dativ}** (im selben Gehege).`;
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
    case 'dirOfProp':
      return `${P} stand direkt **${dirLabels[clue.dir]} von ${PROP_LABELS[clue.prop].dativ}** (im selben Gehege).`;
    case 'nextToAnyProp':
      return `${P} stand direkt neben **einem Hindernis** (im selben Gehege).`;
    case 'notNextToAnyProp':
      return `${P} stand neben **keinem Hindernis** (im selben Gehege).`;
    case 'alone':
      return `${P} war **allein** im Gehege.`;
    case 'notAlone':
      return `${P} war **nicht allein** im Gehege.`;
    case 'aloneWith':
      return `${P} war **allein mit ${targ.name}** im Gehege.`;
    case 'sameRoom':
      return `${P} war im selben Gehege wie **${targ.name}**.`;
    case 'notSameRoom':
      return `${P} war **nicht** im selben Gehege wie **${targ.name}**.`;
    case 'adjRoom':
      return `${P} war in einem **direkt angrenzenden Gehege** wie **${targ.name}**.`;
    case 'notAdjRoom':
      return `${P} war **weder im selben noch in einem angrenzenden Gehege** wie **${targ.name}**.`;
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
    case 'notDiagonalOf':
      return `${P} stand **nicht** auf derselben **Diagonale** wie **${targ.name}**.`;
    case 'diagAdj':
      return `${P} stand **schräg direkt neben ${targ.name}** (Ecke an Ecke).`;
    case 'knightMove':
      return `${P} stand genau einen **Rösselsprung** (2×1 Felder) von **${targ.name}** entfernt.`;
    case 'quadrantOf':
      return `${P} war **${quadLabels[clue.quadrant]} von ${targ.name}**.`;
    case 'notAdjCol':
      return `${Poss} **Spalte** grenzte **nicht** an die von **${targ.name}**.`;
    case 'notAdjRow':
      return `${Poss} **Reihe** grenzte **nicht** an die von **${targ.name}**.`;
    default:
      return '';
  }
}

const SYMMETRIC_TYPES = new Set([
  'diagAdj', 'diagonalOf', 'notDiagonalOf', 'knightMove',
  'sameRoom', 'notSameRoom', 'adjRoom', 'notAdjRoom',
  'aloneWith', 'notAdjCol', 'notAdjRow',
]);

/**
 * Generates candidate true clues from the solution, then selects & prunes a
 * diverse, difficulty-tiered minimal set that is 100% deterministically
 * solvable via pure `deduceZoodoku()`.
 */
function buildClues(rng, grid) {
  const { size, level = 0, animals, rooms, roomInfo, obstacles, features, solution, victim, culprit } = grid;
  const count = animals.length;
  const { walls, corners } = zoodokuCellEdges(grid);
  const { roomAdj, roomProps, roomFeatures } = zoodokuRoomMeta(grid);

  const orthNeighborsInRoom = cell => {
    const x = cell % size;
    const y = Math.floor(cell / size);
    const r = rooms[cell];
    const list = [];
    if (y > 0 && rooms[cell - size] === r) list.push({ nb: cell - size, dirFromNb: 's' });
    if (x + 1 < size && rooms[cell + 1] === r) list.push({ nb: cell + 1, dirFromNb: 'w' });
    if (y + 1 < size && rooms[cell + size] === r) list.push({ nb: cell + size, dirFromNb: 'n' });
    if (x > 0 && rooms[cell - 1] === r) list.push({ nb: cell - 1, dirFromNb: 'e' });
    return list;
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

  // Precompute which props/features actually split the rooms (present in some, absent in others)
  const propTypes = ['tree', 'rock', 'trough'];
  const featureTypes = ['hay', 'stump'];
  const nonEmptyRooms = roomInfo.filter(rm => roomOccupants[rm.id].length > 0);
  const propSplitsRooms = prop => {
    let has = 0;
    let lacks = 0;
    for (const rm of nonEmptyRooms) {
      if (roomProps[rm.id].has(prop)) has++;
      else lacks++;
    }
    return has > 0 && lacks > 0;
  };
  const featureSplitsRooms = ft => {
    let has = 0;
    let lacks = 0;
    for (const rm of nonEmptyRooms) {
      if (roomFeatures[rm.id].has(ft)) has++;
      else lacks++;
    }
    return has > 0 && lacks > 0;
  };

  // Build candidate clue pool filtered by difficulty tier (`minLevel <= level`)
  const pool = [];
  const addClue = (clue, baseWeight) => {
    const meta = ZOODOKU_CLUE_META[clue.type];
    if (!meta || meta.minLevel > level) return;
    // Slight bonus for tier-signature clues on Mittel and Knifflig so higher levels showcase their new rules
    const tierBonus = level > 0 && meta.minLevel === level ? -0.6 : 0;
    pool.push({ ...clue, weight: baseWeight + tierBonus + rng.next() * 0.8 });
  };

  const half = size / 2;

  for (let a = 0; a < count; a++) {
    const cell = solution[a];
    const x = cell % size;
    const y = Math.floor(cell / size);
    const r = rooms[cell];
    const occ = roomOccupants[r];
    const orthNbs = orthNeighborsInRoom(cell);

    // --- Family: room ---
    if (a !== victim) {
      addClue({ type: 'inRoom', animal: a, room: r }, level === 0 ? 1.5 : level === 1 ? 2.6 : 3.4);
    } else {
      addClue({ type: 'inRoom', animal: a, room: r }, 5.5);
    }

    const otherOccupiedRooms = nonEmptyRooms.filter(rm => rm.id !== r);
    if (otherOccupiedRooms.length) {
      const altRoom = rng.pick(otherOccupiedRooms).id;
      const pairRooms = rng.next() < 0.5 ? [r, altRoom] : [altRoom, r];
      addClue({ type: 'inOneOfTwoRooms', animal: a, rooms: pairRooms }, 1.8);
      addClue({ type: 'notInRoom', animal: a, room: rng.pick(otherOccupiedRooms).id }, 3.2);
    }

    for (const prop of propTypes) {
      if (!propSplitsRooms(prop)) continue;
      if (roomProps[r].has(prop)) {
        addClue({ type: 'inRoomWithProp', animal: a, prop }, 2.2);
      } else {
        addClue({ type: 'inRoomWithoutProp', animal: a, prop }, 2.8);
      }
    }
    for (const ft of featureTypes) {
      if (!featureSplitsRooms(ft)) continue;
      if (roomFeatures[r].has(ft)) {
        addClue({ type: 'inRoomWithFeature', animal: a, feature: ft }, 2.4);
      } else {
        addClue({ type: 'inRoomWithoutFeature', animal: a, feature: ft }, 2.9);
      }
    }

    // --- Family: social ---
    if (occ.length === 1) {
      addClue({ type: 'alone', animal: a }, 1.2);
    } else {
      if (a !== victim) {
        addClue({ type: 'notAlone', animal: a }, 2.1);
      }
      if (occ.length === 2 && !(occ.includes(victim) && occ.includes(culprit))) {
        const other = occ[0] === a ? occ[1] : occ[0];
        if (a < other) addClue({ type: 'aloneWith', animal: a, target: other }, 1.1);
      }
    }

    // --- Family: prop ---
    const adjPropSet = new Set();
    for (const { nb, dirFromNb } of orthNbs) {
      const prop = obstacles[nb];
      if (prop) {
        adjPropSet.add(prop);
        addClue({ type: 'dirOfProp', animal: a, dir: dirFromNb, prop }, 1.3);
      }
    }
    for (const prop of adjPropSet) {
      addClue({ type: 'adjProp', animal: a, prop }, 1.6);
    }
    if (adjPropSet.size > 0) {
      addClue({ type: 'nextToAnyProp', animal: a }, 2.4);
    } else {
      addClue({ type: 'notNextToAnyProp', animal: a }, 2.6);
    }
    const absentProp = rng.pick(propTypes.filter(p => !adjPropSet.has(p)));
    if (absentProp) {
      addClue({ type: 'notAdjProp', animal: a, prop: absentProp }, 3.8);
    }

    // --- Family: feature ---
    if (features[cell]) {
      addClue({ type: 'onFeature', animal: a, feature: features[cell] }, level === 0 ? 1.4 : 2.1);
      addClue({ type: 'onAnyFeature', animal: a }, 2.2);
    } else {
      addClue({ type: 'onBareGround', animal: a }, 2.8);
      addClue({ type: 'notOnFeature', animal: a, feature: rng.pick(featureTypes) }, 3.4);
    }
    const adjFeatureSet = new Set();
    for (const { nb } of orthNbs) {
      if (features[nb]) adjFeatureSet.add(features[nb]);
    }
    for (const ft of adjFeatureSet) {
      addClue({ type: 'adjFeature', animal: a, feature: ft }, 1.8);
    }

    // --- Family: geometry ---
    if (corners[cell]) {
      addClue({ type: 'inCorner', animal: a }, 1.7);
    } else {
      addClue({ type: 'notInCorner', animal: a }, 3.1);
    }
    const matchingWalls = rng.shuffle(['n', 's', 'e', 'w'].filter(w => walls[cell][w]));
    for (const w of matchingWalls.slice(0, 2)) {
      addClue({ type: 'againstWall', animal: a, wall: w }, 2.4);
    }
    const isEdge = x === 0 || x === size - 1 || y === 0 || y === size - 1;
    if (isEdge) {
      addClue({ type: 'onBoardEdge', animal: a }, 2.0);
    } else {
      addClue({ type: 'notOnBoardEdge', animal: a }, 2.7);
    }
    const halves = [
      y < half ? 'top' : 'bottom',
      x < half ? 'left' : 'right',
    ];
    addClue({ type: 'inHalf', animal: a, half: rng.pick(halves) }, 2.7);

    // --- Family: lineAbs (strictly deprioritized & capped!) ---
    if (y === 0 || y === size - 1) {
      addClue({ type: 'inRow', animal: a, row: y }, level === 0 ? 4.2 : level === 1 ? 5.8 : 8.5);
    } else if (level >= 1) {
      addClue({ type: 'inRow', animal: a, row: y }, level === 1 ? 7.2 : 9.5);
    }
    if (x === 0 || x === size - 1) {
      addClue({ type: 'inCol', animal: a, col: x }, level === 0 ? 4.2 : level === 1 ? 5.8 : 8.5);
    } else if (level >= 1) {
      addClue({ type: 'inCol', animal: a, col: x }, level === 1 ? 7.2 : 9.5);
    }

    // --- Binary relational clues with other animals ---
    for (let b = 0; b < count; b++) {
      if (b === a) continue;
      const isSecretPair = (a === victim && b === culprit) || (a === culprit && b === victim);
      const cellB = solution[b];
      const xb = cellB % size;
      const yb = Math.floor(cellB / size);
      const dx = Math.abs(x - xb);
      const dy = Math.abs(y - yb);
      const rb = rooms[cellB];

      // Family: spatial (non-line)
      if (dx === 1 && dy === 1) {
        addClue({ type: 'diagAdj', animal: a, target: b }, 1.2);
      }
      if (dx === dy) {
        addClue({ type: 'diagonalOf', animal: a, target: b }, 1.9);
      } else {
        addClue({ type: 'notDiagonalOf', animal: a, target: b }, 3.4);
      }
      if ((dx === 2 && dy === 1) || (dx === 1 && dy === 2)) {
        addClue({ type: 'knightMove', animal: a, target: b }, 1.3);
      }
      const quad = (y < yb ? 'n' : 's') + (x < xb ? 'w' : 'e');
      addClue({ type: 'quadrantOf', animal: a, target: b, quadrant: quad }, 2.3);

      // Family: social (rooms between two animals)
      if (!isSecretPair && r === rb) {
        addClue({ type: 'sameRoom', animal: a, target: b }, 1.6);
      } else if (r !== rb) {
        addClue({ type: 'notSameRoom', animal: a, target: b }, 3.2);
        if (roomAdj[r].has(rb)) {
          addClue({ type: 'adjRoom', animal: a, target: b }, 1.9);
        } else {
          addClue({ type: 'notAdjRoom', animal: a, target: b }, 2.4);
        }
      }

      // Family: lineRel (capped so row/col clues don't flood the puzzle)
      if (y === yb + 1) {
        addClue({ type: 'oneRowSouthOf', animal: a, target: b }, 3.6);
      } else if (y === yb - 1) {
        addClue({ type: 'oneRowNorthOf', animal: a, target: b }, 3.6);
      }
      if (x === xb + 1) {
        addClue({ type: 'oneColEastOf', animal: a, target: b }, 3.6);
      } else if (x === xb - 1) {
        addClue({ type: 'oneColWestOf', animal: a, target: b }, 3.6);
      }
      if (x < xb) addClue({ type: 'westOf', animal: a, target: b }, 4.2);
      if (x > xb) addClue({ type: 'eastOf', animal: a, target: b }, 4.2);
      if (y < yb) addClue({ type: 'northOf', animal: a, target: b }, 4.2);
      if (y > yb) addClue({ type: 'southOf', animal: a, target: b }, 4.2);
      if (dx > 1) addClue({ type: 'notAdjCol', animal: a, target: b }, 4.4);
      if (dy > 1) addClue({ type: 'notAdjRow', animal: a, target: b }, 4.4);
    }
  }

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

  // Diversity & tier caps for Pass 1
  const caps = level === 0
    ? { maxLineAbs: 1, maxLineRel: 1, maxLineTotal: 2, maxPerType: 1, maxPerFamily: 2 }
    : level === 1
      ? { maxLineAbs: 1, maxLineRel: 2, maxLineTotal: 2, maxPerType: 1, maxPerFamily: 3 }
      : { maxLineAbs: 0, maxLineRel: 2, maxLineTotal: 2, maxPerType: 2, maxPerFamily: 3 };

  const active = [...mandatory];
  const animalClueCount = new Uint8Array(count);
  const typeCounts = Object.create(null);
  const familyCounts = Object.create(null);
  const usedKeys = new Set();
  const usedSymPairs = new Set();

  const clueKey = c => [
    c.type,
    c.animal ?? '',
    c.target ?? '',
    c.room ?? '',
    c.rooms ? c.rooms.join(',') : '',
    c.row ?? '',
    c.col ?? '',
    c.prop ?? '',
    c.feature ?? '',
    c.dir ?? '',
    c.wall ?? '',
    c.half ?? '',
    c.quadrant ?? '',
  ].join(':');

  const symPairKey = c => {
    if (!SYMMETRIC_TYPES.has(c.type) || c.target === undefined) return null;
    const lo = Math.min(c.animal, c.target);
    const hi = Math.max(c.animal, c.target);
    return `${c.type}:${lo}:${hi}`;
  };

  const familyOf = c => ZOODOKU_CLUE_META[c.type]?.family ?? 'other';

  const conflictsWithExisting = c => {
    const a = c.animal;
    if (a === undefined) return false;
    for (const x of active) {
      if (x.animal !== a) continue;
      if ((c.type === 'inRow' && x.type === 'inCol') || (c.type === 'inCol' && x.type === 'inRow')) return true;
      if ((c.type === 'inRoom' && x.type === 'inOneOfTwoRooms') || (c.type === 'inOneOfTwoRooms' && x.type === 'inRoom')) return true;
      if ((c.type === 'onFeature' && x.type === 'onAnyFeature') || (c.type === 'onAnyFeature' && x.type === 'onFeature')) return true;
      if ((c.type === 'dirOfProp' && x.type === 'adjProp' && c.prop === x.prop) ||
          (c.type === 'adjProp' && x.type === 'dirOfProp' && c.prop === x.prop)) return true;
    }
    return false;
  };

  const recordChosen = c => {
    active.push(c);
    usedKeys.add(clueKey(c));
    const sp = symPairKey(c);
    if (sp) usedSymPairs.add(sp);
    if (c.animal !== undefined) animalClueCount[c.animal]++;
    typeCounts[c.type] = (typeCounts[c.type] ?? 0) + 1;
    const fam = familyOf(c);
    familyCounts[fam] = (familyCounts[fam] ?? 0) + 1;
  };

  const dynamicPriority = c => {
    const fam = familyOf(c);
    const tc = typeCounts[c.type] ?? 0;
    const fc = familyCounts[fam] ?? 0;
    const linePenalty = (fam === 'lineAbs' || fam === 'lineRel')
      ? ((familyCounts.lineAbs ?? 0) + (familyCounts.lineRel ?? 0)) * 3.5
      : 0;
    return c.weight + tc * 3.2 + fc * 1.4 + linePenalty;
  };

  let remaining = countCandidates(active);

  // Pass 1: give each animal varied, tier-appropriate clues while respecting family & line caps
  for (let pass = 0; pass < 3 && remaining > count; pass++) {
    const order = rng.shuffle(Array.from({ length: count }, (_, i) => i));
    for (const a of order) {
      if (remaining <= count) break;
      if (a === victim && pass < 2) continue;
      if (animalClueCount[a] > pass + 1) continue;

      const candidatesForA = pool
        .filter(c => {
          if (c.animal !== a) return false;
          if (usedKeys.has(clueKey(c))) return false;
          const sp = symPairKey(c);
          if (sp && usedSymPairs.has(sp)) return false;
          if (conflictsWithExisting(c)) return false;
          const fam = familyOf(c);
          const lineAbs = familyCounts.lineAbs ?? 0;
          const lineRel = familyCounts.lineRel ?? 0;
          if (fam === 'lineAbs' && lineAbs >= caps.maxLineAbs) return false;
          if (fam === 'lineRel' && lineRel >= caps.maxLineRel) return false;
          if ((fam === 'lineAbs' || fam === 'lineRel') && (lineAbs + lineRel) >= caps.maxLineTotal) return false;
          if ((typeCounts[c.type] ?? 0) >= caps.maxPerType) return false;
          if ((familyCounts[fam] ?? 0) >= caps.maxPerFamily) return false;
          return true;
        })
        .sort((x, y) => dynamicPriority(x) - dynamicPriority(y));

      let bestClue = null;
      let bestScore = Infinity;
      let bestRem = remaining;
      let checked = 0;

      for (const c of candidatesForA) {
        const rem = countCandidates([...active, c]);
        checked++;
        if (rem < remaining) {
          const drop = remaining - rem;
          // Combine diversity priority with a bounded progress bonus so overpowered
          // row/col clues don't always win over richer thematic clues.
          const progressBonus = Math.min(drop, 12) * 0.12;
          const score = dynamicPriority(c) - progressBonus;
          if (score < bestScore) {
            bestScore = score;
            bestClue = c;
            bestRem = rem;
          }
          if (rem <= count || checked >= 7) break;
        }
        if (checked >= 12) break;
      }

      if (bestClue) {
        recordChosen(bestClue);
        remaining = bestRem;
      }
    }
  }

  // Pass 2: if still not fully solved, add reducing clues dynamically prioritizing
  // underrepresented families/types and avoiding row/column pileups.
  let safety = 0;
  while (remaining > count && safety < 35) {
    safety++;
    const sortedPool = pool
      .filter(c => {
        if (usedKeys.has(clueKey(c))) return false;
        const sp = symPairKey(c);
        if (sp && usedSymPairs.has(sp)) return false;
        if (c.animal !== undefined && animalClueCount[c.animal] >= 3) return false;
        if (conflictsWithExisting(c)) return false;
        return true;
      })
      .sort((x, y) => dynamicPriority(x) - dynamicPriority(y));

    let bestClue = null;
    let bestScore = Infinity;
    let bestRem = remaining;
    let evaluated = 0;

    for (const c of sortedPool) {
      const rem = countCandidates([...active, c]);
      evaluated++;
      if (rem < remaining) {
        const drop = remaining - rem;
        const score = dynamicPriority(c) - Math.min(drop, 14) * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestClue = c;
          bestRem = rem;
        }
        if (rem <= count || evaluated >= 14) break;
      }
      if (bestClue && evaluated >= 28) break;
    }

    if (!bestClue) break;
    recordChosen(bestClue);
    remaining = bestRem;
  }

  let solvedResult = testSolve(active);
  if (!solvedResult) return null;

  // Pass 3: prune redundant optional clues — try removing lineAbs, lineRel, and
  // duplicate-type clues first so varied thematic clues survive!
  const prunePriority = c => {
    const fam = familyOf(c);
    if (fam === 'lineAbs') return 0;
    if (fam === 'lineRel') return 1;
    if ((typeCounts[c.type] ?? 0) > 1) return 2;
    return 3;
  };
  const optionalClues = active.slice(mandatory.length);
  const pruneOrder = optionalClues
    .map((c, idx) => ({ c, idx, prio: prunePriority(c) }))
    .sort((a, b) => a.prio - b.prio || b.idx - a.idx);

  const removed = new Set();
  for (const { c } of pruneOrder) {
    const candidateList = active.filter(item => item !== c && !removed.has(item));
    const res = testSolve(candidateList);
    if (res) {
      removed.add(c);
      typeCounts[c.type] = Math.max(0, (typeCounts[c.type] ?? 1) - 1);
      solvedResult = res;
    }
  }
  const kept = active.filter(item => !removed.has(item));

  // Strip internal weight field and attach formatted German text
  const finalClues = kept.map(({ weight, ...rest }) => ({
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

  const usesMarkCells = !move.cells?.length && move.cell === undefined && markCells.length > 0;
  const message = usesMarkCells
    ? `${move.reason.replace(/\s*Markiert sind .*$/, '')} Markiert sind die nun für alle Tiere ausgeschlossenen Felder (×).`
    : move.reason;

  return {
    animal: move.animal,
    cell: move.cell,
    cells,
    markCells,
    remainingCells,
    narrowed,
    placement: false,
    rule: move.rule,
    reason: message,
    steps: [],
    message,
  };
}
