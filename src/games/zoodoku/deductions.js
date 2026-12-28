// Pure deterministic solver for Zoodoku (animal Murdoku).
// Performs constraint propagation only — no guessing, no backtracking, no contradiction proofs.

export function zoodokuCellEdges(grid) {
  const { size, rooms } = grid;
  const n = size * size;
  const corners = new Uint8Array(n);
  const walls = Array.from({ length: n }, () => ({ n: false, e: false, s: false, w: false }));

  for (let i = 0; i < n; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const r = rooms[i];
    const wn = y === 0 || rooms[i - size] !== r;
    const we = x === size - 1 || rooms[i + 1] !== r;
    const ws = y === size - 1 || rooms[i + size] !== r;
    const ww = x === 0 || rooms[i - 1] !== r;
    walls[i] = { n: wn, e: we, s: ws, w: ww };
    if ((wn && we) || (we && ws) || (ws && ww) || (ww && wn)) {
      corners[i] = 1;
    }
  }
  return { walls, corners };
}

export function zoodokuRoomMeta(grid) {
  const { size, rooms, roomInfo, obstacles, features } = grid;
  const roomCount = roomInfo ? roomInfo.length : (Math.max(...rooms) + 1);
  const roomAdj = Array.from({ length: roomCount }, () => new Set());
  const roomProps = Array.from({ length: roomCount }, () => new Set());
  const roomFeatures = Array.from({ length: roomCount }, () => new Set());
  const n = size * size;

  for (let i = 0; i < n; i++) {
    const r = rooms[i];
    if (obstacles?.[i]) roomProps[r].add(obstacles[i]);
    if (features?.[i]) roomFeatures[r].add(features[i]);
    const x = i % size;
    const y = Math.floor(i / size);
    if (x + 1 < size) {
      const r2 = rooms[i + 1];
      if (r2 !== r) {
        roomAdj[r].add(r2);
        roomAdj[r2].add(r);
      }
    }
    if (y + 1 < size) {
      const r2 = rooms[i + size];
      if (r2 !== r) {
        roomAdj[r].add(r2);
        roomAdj[r2].add(r);
      }
    }
  }
  return { roomAdj, roomProps, roomFeatures };
}

export function zoodokuModel(grid, playerState = null) {
  const { size, animals, rooms, obstacles, features } = grid;
  const n = size * size;
  const count = animals.length;
  const { walls, corners } = zoodokuCellEdges(grid);
  const { roomAdj, roomProps, roomFeatures } = zoodokuRoomMeta(grid);

  // cand[a][cell] === 1 if animal a can still be placed at cell.
  const cand = Array.from({ length: count }, () => new Uint8Array(n));
  for (let a = 0; a < count; a++) {
    for (let i = 0; i < n; i++) {
      if (!obstacles[i]) cand[a][i] = 1;
    }
  }

  // placed[a] = cell index or -1
  const placed = new Int16Array(count).fill(-1);
  // cellOwner[cell] = animal index or -1
  const cellOwner = new Int16Array(n).fill(-1);
  // cellBlocked[cell] = 1 if NO animal can be placed on this cell
  const cellBlocked = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (obstacles[i]) cellBlocked[i] = 1;
  }

  const board = {
    grid,
    size,
    n,
    count,
    rooms,
    obstacles,
    features,
    walls,
    corners,
    roomAdj,
    roomProps,
    roomFeatures,
    cand,
    placed,
    cellOwner,
    cellBlocked,
  };

  if (playerState) {
    // Apply player's confirmed placements
    const placements = playerState.placements ?? {};
    for (const [animalStr, cell] of Object.entries(placements)) {
      const a = Number(animalStr);
      if (a >= 0 && a < count && Number.isInteger(cell) && cell >= 0 && cell < n) {
        forcePlace(board, a, cell);
      }
    }

    // Apply player's × exclusion marks (skip any inconsistent mark)
    const marks = playerState.marks ?? [];
    const solutionSet = Array.isArray(grid.solution) ? new Set(grid.solution) : null;
    for (const cell of marks) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= n) continue;
      if (cellOwner[cell] !== -1) continue;
      if (solutionSet && solutionSet.has(cell)) continue;
      eliminateCellForAll(board, cell);
    }

    // Apply player's candidate notes when an unplaced animal is narrowed to >= 2 consistent cells
    const notes = playerState.notes ?? {};
    const notedByAnimal = Array.from({ length: count }, () => new Set());
    for (const [cellStr, list] of Object.entries(notes)) {
      const cell = Number(cellStr);
      if (!Number.isInteger(cell) || cell < 0 || cell >= n || cellOwner[cell] !== -1 || obstacles[cell]) continue;
      if (!Array.isArray(list)) continue;
      for (const a of list) {
        if (Number.isInteger(a) && a >= 0 && a < count && placed[a] === -1) {
          notedByAnimal[a].add(cell);
        }
      }
    }
    for (let a = 0; a < count; a++) {
      if (placed[a] !== -1) continue;
      const noted = notedByAnimal[a];
      if (noted.size < 2) continue;
      const solCell = grid.solution?.[a];
      if (solCell !== undefined && !noted.has(solCell)) continue;
      for (let i = 0; i < n; i++) {
        if (cand[a][i] && !noted.has(i)) {
          eliminateCellForAnimal(board, a, i);
        }
      }
    }
  }

  return board;
}

function forcePlace(board, a, cell) {
  const { size, n, count, cand, placed, cellOwner, cellBlocked } = board;
  if (placed[a] === cell) return;
  placed[a] = cell;
  cellOwner[cell] = a;
  const r = Math.floor(cell / size);
  const c = cell % size;
  for (let i = 0; i < n; i++) {
    if (i !== cell) cand[a][i] = 0;
  }
  for (let other = 0; other < count; other++) {
    if (other === a) continue;
    cand[other][cell] = 0;
    for (let x = 0; x < size; x++) cand[other][r * size + x] = 0;
    for (let y = 0; y < size; y++) cand[other][y * size + c] = 0;
  }
  for (let x = 0; x < size; x++) {
    const idx = r * size + x;
    if (idx !== cell) cellBlocked[idx] = 1;
  }
  for (let y = 0; y < size; y++) {
    const idx = y * size + c;
    if (idx !== cell) cellBlocked[idx] = 1;
  }
}

function candidateCells(board, a) {
  const list = [];
  const row = board.cand[a];
  for (let i = 0; i < board.n; i++) {
    if (row[i]) list.push(i);
  }
  return list;
}

function candidateRooms(board, a) {
  const set = new Set();
  const row = board.cand[a];
  for (let i = 0; i < board.n; i++) {
    if (row[i]) set.add(board.rooms[i]);
  }
  return set;
}

function eliminateCellForAnimal(board, a, cell) {
  if (!board.cand[a][cell]) return false;
  board.cand[a][cell] = 0;
  // Check if any animal can still occupy this cell
  let any = false;
  for (let k = 0; k < board.count; k++) {
    if (board.cand[k][cell]) {
      any = true;
      break;
    }
  }
  if (!any && board.cellOwner[cell] === -1) {
    board.cellBlocked[cell] = 1;
  }
  return true;
}

function eliminateCellForAll(board, cell, exceptSet = null) {
  let changed = false;
  for (let a = 0; a < board.count; a++) {
    if (exceptSet && exceptSet.has(a)) continue;
    if (eliminateCellForAnimal(board, a, cell)) changed = true;
  }
  return changed;
}

function sameRoomOrthAdj(board, c1, c2) {
  if (board.rooms[c1] !== board.rooms[c2]) return false;
  const x1 = c1 % board.size;
  const y1 = Math.floor(c1 / board.size);
  const x2 = c2 % board.size;
  const y2 = Math.floor(c2 / board.size);
  return Math.abs(x1 - x2) + Math.abs(y1 - y2) === 1;
}

function adjacentToPropInRoom(board, cell, propType) {
  const { size, rooms, obstacles } = board;
  const x = cell % size;
  const y = Math.floor(cell / size);
  const r = rooms[cell];
  const nbs = [];
  if (y > 0) nbs.push(cell - size);
  if (x + 1 < size) nbs.push(cell + 1);
  if (y + 1 < size) nbs.push(cell + size);
  if (x > 0) nbs.push(cell - 1);
  return nbs.some(nb => rooms[nb] === r && obstacles[nb] === propType);
}

function adjacentToAnyPropInRoom(board, cell) {
  const { size, rooms, obstacles } = board;
  const x = cell % size;
  const y = Math.floor(cell / size);
  const r = rooms[cell];
  const nbs = [];
  if (y > 0) nbs.push(cell - size);
  if (x + 1 < size) nbs.push(cell + 1);
  if (y + 1 < size) nbs.push(cell + size);
  if (x > 0) nbs.push(cell - 1);
  return nbs.some(nb => rooms[nb] === r && Boolean(obstacles[nb]));
}

function dirOfPropInRoom(board, cell, dir, propType) {
  const { size, rooms, obstacles } = board;
  const x = cell % size;
  const y = Math.floor(cell / size);
  const r = rooms[cell];
  // If animal is north ('n') of prop, prop is one cell south (y + 1), etc.
  let propCell = -1;
  if (dir === 'n' && y + 1 < size) propCell = cell + size;
  else if (dir === 's' && y > 0) propCell = cell - size;
  else if (dir === 'e' && x > 0) propCell = cell - 1;
  else if (dir === 'w' && x + 1 < size) propCell = cell + 1;
  return propCell !== -1 && rooms[propCell] === r && obstacles[propCell] === propType;
}

function adjacentToFeatureInRoom(board, cell, featureType) {
  const { size, rooms, features } = board;
  const x = cell % size;
  const y = Math.floor(cell / size);
  const r = rooms[cell];
  const nbs = [];
  if (y > 0) nbs.push(cell - size);
  if (x + 1 < size) nbs.push(cell + 1);
  if (y + 1 < size) nbs.push(cell + size);
  if (x > 0) nbs.push(cell - 1);
  return nbs.some(nb => rooms[nb] === r && features[nb] === featureType);
}

function unaryPredicate(board, clue, cell) {
  const { size, rooms, features, walls, corners, roomProps, roomFeatures } = board;
  const x = cell % size;
  const y = Math.floor(cell / size);
  const half = size / 2;
  switch (clue.type) {
    case 'inRoom': return rooms[cell] === clue.room;
    case 'notInRoom': return rooms[cell] !== clue.room;
    case 'inOneOfTwoRooms': return rooms[cell] === clue.rooms[0] || rooms[cell] === clue.rooms[1];
    case 'inRoomWithProp': return roomProps[rooms[cell]].has(clue.prop);
    case 'inRoomWithoutProp': return !roomProps[rooms[cell]].has(clue.prop);
    case 'inRoomWithFeature': return roomFeatures[rooms[cell]].has(clue.feature);
    case 'inRoomWithoutFeature': return !roomFeatures[rooms[cell]].has(clue.feature);
    case 'inCorner': return corners[cell] === 1;
    case 'notInCorner': return corners[cell] === 0;
    case 'againstWall': return Boolean(walls[cell]?.[clue.wall]);
    case 'onBoardEdge': return x === 0 || x === size - 1 || y === 0 || y === size - 1;
    case 'notOnBoardEdge': return x > 0 && x < size - 1 && y > 0 && y < size - 1;
    case 'inHalf':
      if (clue.half === 'top') return y < half;
      if (clue.half === 'bottom') return y >= half;
      if (clue.half === 'left') return x < half;
      if (clue.half === 'right') return x >= half;
      return true;
    case 'onFeature': return features[cell] === clue.feature;
    case 'notOnFeature': return features[cell] !== clue.feature;
    case 'onAnyFeature': return Boolean(features[cell]);
    case 'onBareGround': return !features[cell];
    case 'adjFeature': return adjacentToFeatureInRoom(board, cell, clue.feature);
    case 'inRow': return y === clue.row;
    case 'inCol': return x === clue.col;
    case 'adjProp': return adjacentToPropInRoom(board, cell, clue.prop);
    case 'notAdjProp': return !adjacentToPropInRoom(board, cell, clue.prop);
    case 'dirOfProp': return dirOfPropInRoom(board, cell, clue.dir, clue.prop);
    case 'nextToAnyProp': return adjacentToAnyPropInRoom(board, cell);
    case 'notNextToAnyProp': return !adjacentToAnyPropInRoom(board, cell);
    default: return true;
  }
}

function binaryCompatible(board, clue, cellA, cellB) {
  const { size, rooms, roomAdj } = board;
  const xa = cellA % size;
  const ya = Math.floor(cellA / size);
  const xb = cellB % size;
  const yb = Math.floor(cellB / size);
  // Two distinct animals can never share a row or column.
  if (xa === xb || ya === yb) return false;
  switch (clue.type) {
    case 'westOf': return xa < xb;
    case 'eastOf': return xa > xb;
    case 'northOf': return ya < yb;
    case 'southOf': return ya > yb;
    case 'oneRowSouthOf': return ya === yb + 1;
    case 'oneRowNorthOf': return ya === yb - 1;
    case 'oneColEastOf': return xa === xb + 1;
    case 'oneColWestOf': return xa === xb - 1;
    case 'diagonalOf': return Math.abs(xa - xb) === Math.abs(ya - yb);
    case 'notDiagonalOf': return Math.abs(xa - xb) !== Math.abs(ya - yb);
    case 'diagAdj': return Math.abs(xa - xb) === 1 && Math.abs(ya - yb) === 1;
    case 'knightMove': {
      const dx = Math.abs(xa - xb);
      const dy = Math.abs(ya - yb);
      return (dx === 2 && dy === 1) || (dx === 1 && dy === 2);
    }
    case 'quadrantOf':
      if (clue.quadrant === 'nw') return xa < xb && ya < yb;
      if (clue.quadrant === 'ne') return xa > xb && ya < yb;
      if (clue.quadrant === 'sw') return xa < xb && ya > yb;
      if (clue.quadrant === 'se') return xa > xb && ya > yb;
      return true;
    case 'sameRoom': return rooms[cellA] === rooms[cellB];
    case 'notSameRoom': return rooms[cellA] !== rooms[cellB];
    case 'adjRoom': return rooms[cellA] !== rooms[cellB] && roomAdj[rooms[cellA]].has(rooms[cellB]);
    case 'notAdjRoom': return rooms[cellA] !== rooms[cellB] && !roomAdj[rooms[cellA]].has(rooms[cellB]);
    case 'aloneWith': return rooms[cellA] === rooms[cellB];
    case 'notAdjCol': return Math.abs(xa - xb) > 1;
    case 'notAdjRow': return Math.abs(ya - yb) > 1;
    default: return true;
  }
}

function formatCell(cell, size) {
  return `Zeile ${Math.floor(cell / size) + 1}, Spalte ${(cell % size) + 1}`;
}

function animalName(board, a) {
  return board.grid.animals[a].name;
}

function roomName(board, roomId) {
  return board.grid.roomInfo[roomId]?.name ?? `Gehege ${roomId + 1}`;
}

function checkContradiction(board) {
  const { size, count, cand, placed, cellOwner } = board;
  for (let a = 0; a < count; a++) {
    let cnt = 0;
    for (let i = 0; i < board.n; i++) if (cand[a][i]) cnt++;
    if (cnt === 0) {
      return `Für ${animalName(board, a)} bleibt kein gültiges Feld übrig.`;
    }
  }
  for (let r = 0; r < size; r++) {
    let any = false;
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      if (cellOwner[idx] !== -1) { any = true; break; }
      for (let a = 0; a < count; a++) {
        if (cand[a][idx]) { any = true; break; }
      }
      if (any) break;
    }
    if (!any) return `In Zeile ${r + 1} kann kein Tier mehr stehen.`;
  }
  for (let c = 0; c < size; c++) {
    let any = false;
    for (let r = 0; r < size; r++) {
      const idx = r * size + c;
      if (cellOwner[idx] !== -1) { any = true; break; }
      for (let a = 0; a < count; a++) {
        if (cand[a][idx]) { any = true; break; }
      }
      if (any) break;
    }
    if (!any) return `In Spalte ${c + 1} kann kein Tier mehr stehen.`;
  }
  // Check placed animals do not conflict in row/col
  const rowsUsed = new Set();
  const colsUsed = new Set();
  for (let a = 0; a < count; a++) {
    const cell = placed[a];
    if (cell === -1) continue;
    const r = Math.floor(cell / size);
    const c = cell % size;
    if (rowsUsed.has(r) || colsUsed.has(c)) {
      return `${animalName(board, a)} teilt sich eine Zeile oder Spalte mit einem anderen Tier.`;
    }
    rowsUsed.add(r);
    colsUsed.add(c);
  }
  return null;
}

function isSolved(board) {
  for (let a = 0; a < board.count; a++) {
    if (board.placed[a] === -1) return false;
  }
  return true;
}

/**
 * Stage 1: Direct unary clues and empty-room clues.
 */
function applyUnaryClues(board) {
  let changed = false;
  const { clues } = board.grid;
  for (const clue of clues) {
    if (clue.type === 'emptyRoom') {
      for (let i = 0; i < board.n; i++) {
        if (board.rooms[i] === clue.room && eliminateCellForAll(board, i)) {
          changed = true;
        }
      }
      continue;
    }
    if (clue.target !== undefined) continue;
    if (clue.type === 'alone' || clue.type === 'notAlone' || clue.type === 'aloneWith' || clue.type === 'culprit') continue;
    const a = clue.animal;
    for (let i = 0; i < board.n; i++) {
      if (board.cand[a][i] && !unaryPredicate(board, clue, i)) {
        if (eliminateCellForAnimal(board, a, i)) changed = true;
      }
    }
  }
  return changed;
}

/**
 * Stage 2: Animal placement singles (an animal has only 1 remaining candidate cell,
 * or a row/column has only 1 possible animal).
 */
function applyPlacementSingles(board, recordMove) {
  const { size, count, cand, placed, cellOwner } = board;

  // 2a. Naked single for an animal: only 1 candidate cell left.
  for (let a = 0; a < count; a++) {
    if (placed[a] !== -1) continue;
    const cells = candidateCells(board, a);
    if (cells.length === 1) {
      const cell = cells[0];
      forcePlace(board, a, cell);
      recordMove('animalSingle', {
        animal: a,
        cell,
        placement: true,
        reason: `Für ${animalName(board, a)} bleibt nach den Hinweisen nur noch ${formatCell(cell, size)} übrig.`,
      });
      return true;
    }
  }

  // 2b. Hidden single in a row: only 1 unplaced animal can occupy row r.
  for (let r = 0; r < size; r++) {
    let rowSolved = false;
    for (let c = 0; c < size; c++) {
      if (cellOwner[r * size + c] !== -1) { rowSolved = true; break; }
    }
    if (rowSolved) continue;

    const possibleAnimals = [];
    for (let a = 0; a < count; a++) {
      if (placed[a] !== -1) continue;
      for (let c = 0; c < size; c++) {
        if (cand[a][r * size + c]) { possibleAnimals.push(a); break; }
      }
    }
    if (possibleAnimals.length === 1) {
      const a = possibleAnimals[0];
      // Eliminate all cells of animal a outside row r
      let narrowed = false;
      for (let i = 0; i < board.n; i++) {
        if (Math.floor(i / size) !== r && cand[a][i]) {
          eliminateCellForAnimal(board, a, i);
          narrowed = true;
        }
      }
      const cells = candidateCells(board, a);
      if (cells.length === 1) {
        const cell = cells[0];
        forcePlace(board, a, cell);
        recordMove('rowHiddenSingle', {
          animal: a,
          cell,
          placement: true,
          reason: `In Zeile ${r + 1} kann nur ${animalName(board, a)} stehen – damit ist ${formatCell(cell, size)} eindeutig.`,
        });
        return true;
      }
      if (narrowed) {
        recordMove('rowHiddenSingle', {
          animal: a,
          cells,
          reason: `In Zeile ${r + 1} kann nur ${animalName(board, a)} stehen – alle anderen Zeilen sind für ${animalName(board, a)} ausgeschlossen. Markiert sind die noch möglichen Felder.`,
        });
        return true;
      }
    }
  }

  // 2c. Hidden single in a column: only 1 unplaced animal can occupy col c.
  for (let c = 0; c < size; c++) {
    let colSolved = false;
    for (let r = 0; r < size; r++) {
      if (cellOwner[r * size + c] !== -1) { colSolved = true; break; }
    }
    if (colSolved) continue;

    const possibleAnimals = [];
    for (let a = 0; a < count; a++) {
      if (placed[a] !== -1) continue;
      for (let r = 0; r < size; r++) {
        if (cand[a][r * size + c]) { possibleAnimals.push(a); break; }
      }
    }
    if (possibleAnimals.length === 1) {
      const a = possibleAnimals[0];
      let narrowed = false;
      for (let i = 0; i < board.n; i++) {
        if (i % size !== c && cand[a][i]) {
          eliminateCellForAnimal(board, a, i);
          narrowed = true;
        }
      }
      const cells = candidateCells(board, a);
      if (cells.length === 1) {
        const cell = cells[0];
        forcePlace(board, a, cell);
        recordMove('colHiddenSingle', {
          animal: a,
          cell,
          placement: true,
          reason: `In Spalte ${c + 1} kann nur ${animalName(board, a)} stehen – damit ist ${formatCell(cell, size)} eindeutig.`,
        });
        return true;
      }
      if (narrowed) {
        recordMove('colHiddenSingle', {
          animal: a,
          cells,
          reason: `In Spalte ${c + 1} kann nur ${animalName(board, a)} stehen – alle anderen Spalten sind für ${animalName(board, a)} ausgeschlossen. Markiert sind die noch möglichen Felder.`,
        });
        return true;
      }
    }
  }

  return false;
}

/**
 * Stage 3: Single open cell in a row or column (Screenshot 8: "Analysiere Zeile für Zeile, Spalte für Spalte").
 * If a row has only 1 unblocked cell (r, c), SOME animal must stand there,
 * so no animal can stand anywhere else in column c (and vice versa for a column).
 */
function applyLineIsolation(board, recordMove) {
  const { size, count, cand, cellOwner } = board;
  let changed = false;

  // Rows
  for (let r = 0; r < size; r++) {
    let openCols = [];
    let solved = false;
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      if (cellOwner[idx] !== -1) { solved = true; break; }
      for (let a = 0; a < count; a++) {
        if (cand[a][idx]) { openCols.push(c); break; }
      }
    }
    if (solved || openCols.length !== 1) continue;
    const col = openCols[0];
    const pivot = r * size + col;
    for (let rr = 0; rr < size; rr++) {
      if (rr === r) continue;
      if (eliminateCellForAll(board, rr * size + col)) changed = true;
    }
    if (changed) {
      recordMove('lineIsolation', {
        cell: pivot,
        reason: `In Zeile ${r + 1} ist nur noch ${formatCell(pivot, size)} frei – dort muss ein Tier stehen, also ist der Rest von Spalte ${col + 1} blockiert.`,
      });
      return true;
    }
  }

  // Columns
  for (let c = 0; c < size; c++) {
    let openRows = [];
    let solved = false;
    for (let r = 0; r < size; r++) {
      const idx = r * size + c;
      if (cellOwner[idx] !== -1) { solved = true; break; }
      for (let a = 0; a < count; a++) {
        if (cand[a][idx]) { openRows.push(r); break; }
      }
    }
    if (solved || openRows.length !== 1) continue;
    const row = openRows[0];
    const pivot = row * size + c;
    for (let cc = 0; cc < size; cc++) {
      if (cc === c) continue;
      if (eliminateCellForAll(board, row * size + cc)) changed = true;
    }
    if (changed) {
      recordMove('lineIsolation', {
        cell: pivot,
        reason: `In Spalte ${c + 1} ist nur noch ${formatCell(pivot, size)} frei – dort muss ein Tier stehen, also ist der Rest von Zeile ${row + 1} blockiert.`,
      });
      return true;
    }
  }

  return false;
}

/**
 * Stage 4: Binary clue arc-consistency & room-exclusivity (`alone`, `aloneWith`, `culprit`).
 */
function describeRelationalClue(board, clue) {
  const a = animalName(board, clue.animal);
  const b = animalName(board, clue.target);
  const quadLabels = { nw: 'nordwestlich', ne: 'nordöstlich', sw: 'südwestlich', se: 'südöstlich' };
  switch (clue.type) {
    case 'westOf': return `${a} steht links von ${b}.`;
    case 'eastOf': return `${a} steht rechts von ${b}.`;
    case 'northOf': return `${a} steht über ${b}.`;
    case 'southOf': return `${a} steht unter ${b}.`;
    case 'oneRowSouthOf': return `${a} steht genau eine Zeile unter ${b}.`;
    case 'oneRowNorthOf': return `${a} steht genau eine Zeile über ${b}.`;
    case 'oneColEastOf': return `${a} steht genau eine Spalte rechts von ${b}.`;
    case 'oneColWestOf': return `${a} steht genau eine Spalte links von ${b}.`;
    case 'diagonalOf': return `${a} steht diagonal zu ${b}.`;
    case 'notDiagonalOf': return `${a} steht nicht auf derselben Diagonale wie ${b}.`;
    case 'diagAdj': return `${a} steht schräg direkt neben ${b}.`;
    case 'knightMove': return `${a} steht genau einen Rösselsprung (2×1 Felder) von ${b} entfernt.`;
    case 'quadrantOf': return `${a} steht ${quadLabels[clue.quadrant] ?? ''} von ${b}.`;
    case 'sameRoom': return `${a} und ${b} stehen im selben Gehege.`;
    case 'notSameRoom': return `${a} und ${b} stehen nicht im selben Gehege.`;
    case 'adjRoom': return `${a} steht in einem direkt angrenzenden Gehege wie ${b}.`;
    case 'notAdjRoom': return `${a} steht weder im selben noch in einem angrenzenden Gehege wie ${b}.`;
    case 'aloneWith': return `${a} war nur mit ${b} allein im selben Gehege.`;
    case 'notAdjCol': return `${a} und ${b} stehen nicht in benachbarten Spalten.`;
    case 'notAdjRow': return `${a} und ${b} stehen nicht in benachbarten Zeilen.`;
    default: return `Nach dem gemeinsamen Hinweis zu ${a} und ${b}:`;
  }
}

function applyRelationalClues(board, recordMove) {
  const { size, count, cand, rooms, placed } = board;
  const { clues } = board.grid;
  let changed = false;

  for (const clue of clues) {
    // 4a. Binary relation between two animals
    if (clue.target !== undefined) {
      const a = clue.animal;
      const b = clue.target;
      const cellsA = candidateCells(board, a);
      const cellsB = candidateCells(board, b);

      let clueChanged = false;
      let changedA = false;
      let changedB = false;
      for (const ca of cellsA) {
        if (!cellsB.some(cb => binaryCompatible(board, clue, ca, cb))) {
          if (eliminateCellForAnimal(board, a, ca)) {
            clueChanged = true;
            changedA = true;
          }
        }
      }
      const nextA = changedA ? candidateCells(board, a) : cellsA;
      for (const cb of cellsB) {
        if (!nextA.some(ca => binaryCompatible(board, clue, ca, cb))) {
          if (eliminateCellForAnimal(board, b, cb)) {
            clueChanged = true;
            changedB = true;
          }
        }
      }

      // If clue is aloneWith(a, b):
      if (clue.type === 'aloneWith') {
        const roomsA = candidateRooms(board, a);
        const roomsB = candidateRooms(board, b);
        const sharedRooms = [...roomsA].filter(r => roomsB.has(r));

        // Any room where a third animal is already confined cannot host a & b
        const occupiedByOther = new Set();
        for (let other = 0; other < count; other++) {
          if (other === a || other === b) continue;
          const rOther = candidateRooms(board, other);
          if (rOther.size === 1) occupiedByOther.add([...rOther][0]);
        }
        for (const r of sharedRooms) {
          if (occupiedByOther.has(r)) {
            for (let i = 0; i < board.n; i++) {
              if (rooms[i] === r) {
                if (eliminateCellForAnimal(board, a, i)) {
                  clueChanged = true;
                  changedA = true;
                }
                if (eliminateCellForAnimal(board, b, i)) {
                  clueChanged = true;
                  changedB = true;
                }
              }
            }
          }
        }

        // If a & b are narrowed to a single room, no other animal can be in that room!
        const finalRooms = [...candidateRooms(board, a)].filter(r => candidateRooms(board, b).has(r));
        if (finalRooms.length === 1) {
          const r = finalRooms[0];
          const keep = new Set([a, b]);
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] === r && eliminateCellForAll(board, i, keep)) {
              clueChanged = true;
            }
          }
        }
      }

      if (clueChanged) {
        changed = true;
        const relText = describeRelationalClue(board, clue);
        const focusAnimal = changedA ? a : changedB ? b : a;
        const focusName = animalName(board, focusAnimal);
        const focusCells = candidateCells(board, focusAnimal);
        const focusRooms = candidateRooms(board, focusAnimal);
        let reason;
        if (focusCells.length === 1) {
          reason = `${relText} Damit bleibt für ${focusName} nur noch ${formatCell(focusCells[0], size)} als einziges mögliches Feld übrig.`;
        } else if ((clue.type === 'sameRoom' || clue.type === 'aloneWith') && focusRooms.size === 1) {
          const r = [...focusRooms][0];
          reason = `${relText} Damit kann ${focusName} nur noch im Gehege ${roomName(board, r)} stehen. Markiert sind die noch möglichen Felder.`;
        } else {
          reason = `${relText} Damit bleiben für ${focusName} nur noch die markierten Felder (${focusCells.length}) möglich.`;
        }
        recordMove('relationalClue', {
          animal: focusAnimal,
          reason,
        });
        return true;
      }
      continue;
    }

    // 4b. Alone in room
    if (clue.type === 'alone') {
      const a = clue.animal;
      let clueChanged = false;
      // If any other animal is confined to room R, a cannot be in R.
      for (let other = 0; other < count; other++) {
        if (other === a) continue;
        const rOther = candidateRooms(board, other);
        if (rOther.size === 1) {
          const r = [...rOther][0];
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] === r && eliminateCellForAnimal(board, a, i)) {
              clueChanged = true;
            }
          }
        }
      }
      // If a is confined to a single room R, no other animal can be in R.
      const roomsA = candidateRooms(board, a);
      if (roomsA.size === 1) {
        const r = [...roomsA][0];
        const keep = new Set([a]);
        for (let i = 0; i < board.n; i++) {
          if (rooms[i] === r && eliminateCellForAll(board, i, keep)) {
            clueChanged = true;
          }
        }
      }
      if (clueChanged) {
        changed = true;
        const roomsAfter = candidateRooms(board, a);
        const roomLabel = roomsAfter.size === 1 ? ` ${roomName(board, [...roomsAfter][0])}` : '';
        recordMove('aloneClue', {
          animal: a,
          reason: `${animalName(board, a)} war allein im Gehege${roomLabel} – dort können keine anderen Tiere stehen. Markiert sind die noch möglichen Felder für ${animalName(board, a)}.`,
        });
        return true;
      }
      continue;
    }

    // 4b2. Not alone in room (at least one other animal shares the same enclosure)
    if (clue.type === 'notAlone') {
      const a = clue.animal;
      let clueChanged = false;
      const roomsA = candidateRooms(board, a);

      // Any room where NO other animal can stand cannot host a
      for (const r of roomsA) {
        let possiblePartner = false;
        for (let other = 0; other < count; other++) {
          if (other === a) continue;
          if (candidateRooms(board, other).has(r)) {
            possiblePartner = true;
            break;
          }
        }
        if (!possiblePartner) {
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] === r && eliminateCellForAnimal(board, a, i)) {
              clueChanged = true;
            }
          }
        }
      }

      // If a is confined to a single room R and only 1 other animal can stand in R,
      // that partner must stand in R.
      const finalRooms = candidateRooms(board, a);
      if (finalRooms.size === 1) {
        const r = [...finalRooms][0];
        const possibleInR = [];
        for (let other = 0; other < count; other++) {
          if (other === a) continue;
          if (candidateRooms(board, other).has(r)) possibleInR.push(other);
        }
        if (possibleInR.length === 1) {
          const partner = possibleInR[0];
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] !== r && eliminateCellForAnimal(board, partner, i)) {
              clueChanged = true;
            }
          }
        }
      }

      if (clueChanged) {
        changed = true;
        recordMove('notAloneClue', {
          animal: a,
          reason: `${animalName(board, a)} war nicht allein im Gehege – es muss mindestens ein weiteres Tier dort stehen. Markiert sind die noch möglichen Felder für ${animalName(board, a)}.`,
        });
        return true;
      }
      continue;
    }

    // 4c. Special target animal: "War allein mit genau einem anderen Tier (dem Nasch-Dieb) im selben Gehege."
    if (clue.type === 'culprit') {
      const victim = clue.animal;
      let clueChanged = false;
      const victimRooms = candidateRooms(board, victim);

      // For each candidate room R of victim:
      // 1) If 2+ other animals are already confined to R, victim cannot be in R.
      // 2) If NO other animal can be in R (at a non-conflicting row/col), victim cannot be in R.
      for (const r of victimRooms) {
        let confirmedOthers = 0;
        let possiblePartners = 0;
        for (let other = 0; other < count; other++) {
          if (other === victim) continue;
          const rOther = candidateRooms(board, other);
          if (rOther.size === 1 && rOther.has(r)) confirmedOthers++;
          if (rOther.has(r)) possiblePartners++;
        }
        if (confirmedOthers >= 2 || possiblePartners === 0) {
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] === r && eliminateCellForAnimal(board, victim, i)) {
              clueChanged = true;
            }
          }
        }
      }

      // If victim is confined to a single room R:
      const finalRooms = candidateRooms(board, victim);
      if (finalRooms.size === 1) {
        const r = [...finalRooms][0];
        const confirmedInR = [];
        const possibleInR = [];
        for (let other = 0; other < count; other++) {
          if (other === victim) continue;
          const rOther = candidateRooms(board, other);
          if (rOther.size === 1 && rOther.has(r)) confirmedInR.push(other);
          if (rOther.has(r)) possibleInR.push(other);
        }
        // If exactly 1 other animal is confirmed in R, nobody else can be in R!
        if (confirmedInR.length === 1) {
          const keep = new Set([victim, confirmedInR[0]]);
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] === r && eliminateCellForAll(board, i, keep)) {
              clueChanged = true;
            }
          }
        }
        // If only 1 other animal CAN be in R, that animal MUST be in R!
        if (possibleInR.length === 1) {
          const partner = possibleInR[0];
          for (let i = 0; i < board.n; i++) {
            if (rooms[i] !== r && eliminateCellForAnimal(board, partner, i)) {
              clueChanged = true;
            }
          }
        }
      }

      if (clueChanged) {
        changed = true;
        recordMove('culpritClue', {
          animal: victim,
          reason: `${animalName(board, victim)} war genau mit dem Nasch-Dieb allein im Gehege (${roomName(board, [...candidateRooms(board, victim)][0] ?? 0)}) – weitere Tiere sind dort ausgeschlossen. Markiert sind die noch möglichen Felder.`,
        });
        return true;
      }
    }
  }

  // Suppress unused variable warnings
  void size;
  void cand;
  void placed;
  return changed;
}

/**
 * Stage 5: Intersecting-cell elimination (Screenshot 10: "Eliminiere sich schneidende Felder").
 * If all candidate cells of animal A attack a cell (r, c) (by sharing row r or col c),
 * and (r, c) is not itself a candidate of A, then NO animal can be placed at (r, c)!
 * Also: if all candidate cells of animal A lie in a single row r (or single col c),
 * no OTHER animal can be in row r (or col c).
 */
function applyIntersectingCells(board, recordMove) {
  const { size, count, cand, placed } = board;

  for (let a = 0; a < count; a++) {
    if (placed[a] !== -1) continue;
    const cells = candidateCells(board, a);
    if (cells.length === 0) continue;

    // 5a. Animal confined to a single row -> eliminate other animals from that row.
    const rows = new Set(cells.map(i => Math.floor(i / size)));
    if (rows.size === 1) {
      const r = [...rows][0];
      let narrowed = false;
      const keep = new Set([a]);
      for (let c = 0; c < size; c++) {
        if (eliminateCellForAll(board, r * size + c, keep)) narrowed = true;
      }
      if (narrowed) {
        recordMove('lineClaim', {
          animal: a,
          reason: `${animalName(board, a)} kann nur in Zeile ${r + 1} stehen – andere Tiere sind dort ausgeschlossen. Markiert sind die möglichen Felder für ${animalName(board, a)}.`,
        });
        return true;
      }
    }

    // 5b. Animal confined to a single column -> eliminate other animals from that column.
    const cols = new Set(cells.map(i => i % size));
    if (cols.size === 1) {
      const c = [...cols][0];
      let narrowed = false;
      const keep = new Set([a]);
      for (let r = 0; r < size; r++) {
        if (eliminateCellForAll(board, r * size + c, keep)) narrowed = true;
      }
      if (narrowed) {
        recordMove('lineClaim', {
          animal: a,
          reason: `${animalName(board, a)} kann nur in Spalte ${c + 1} stehen – andere Tiere sind dort ausgeschlossen. Markiert sind die möglichen Felder für ${animalName(board, a)}.`,
        });
        return true;
      }
    }

    // 5c. General intersecting-cell rule (Screenshot 10):
    // Any cell (r, c) not in `cells` where every candidate of A shares row r or col c
    // cannot hold ANY animal!
    if (cells.length >= 2) {
      let eliminatedAny = false;
      let sampleCell = -1;
      for (const r of rows) {
        for (const c of cols) {
          const idx = r * size + c;
          if (cand[a][idx]) continue;
          const allAlign = cells.every(p => Math.floor(p / size) === r || (p % size) === c);
          if (allAlign && eliminateCellForAll(board, idx)) {
            eliminatedAny = true;
            if (sampleCell === -1) sampleCell = idx;
          }
        }
      }
      if (eliminatedAny) {
        recordMove('intersectingCells', {
          animal: a,
          cell: sampleCell,
          reason: `Alle möglichen Felder von ${animalName(board, a)} liegen in derselben Zeile oder Spalte wie ${formatCell(sampleCell, size)} – egal wo ${animalName(board, a)} steht, ist dieses Feld blockiert.`,
        });
        return true;
      }
    }
  }

  return false;
}

/**
 * Stage 6: Overloaded rows & columns (Screenshot 9: "Achte auf überladene Zeilen und Spalten").
 * If k unplaced animals (k = 2 or 3) can only appear in a union of k rows (or k columns),
 * then no other animal can appear in those k rows (or k columns).
 */
function applyOverloadedLines(board, recordMove) {
  const { size, count, placed } = board;
  const unplaced = [];
  for (let a = 0; a < count; a++) {
    if (placed[a] === -1) unplaced.push(a);
  }
  if (unplaced.length < 3) return false;

  const rowMasks = new Map();
  const colMasks = new Map();
  for (const a of unplaced) {
    let rm = 0;
    let cm = 0;
    for (let i = 0; i < board.n; i++) {
      if (!board.cand[a][i]) continue;
      rm |= 1 << Math.floor(i / size);
      cm |= 1 << (i % size);
    }
    rowMasks.set(a, rm);
    colMasks.set(a, cm);
  }

  const popcount = mask => {
    let n = mask;
    let c = 0;
    while (n) { n &= n - 1; c++; }
    return c;
  };

  // Pairs (k = 2)
  for (let i = 0; i < unplaced.length; i++) {
    for (let j = i + 1; j < unplaced.length; j++) {
      const a = unplaced[i];
      const b = unplaced[j];

      // Column pair
      const cm = colMasks.get(a) | colMasks.get(b);
      if (popcount(cm) === 2) {
        const keep = new Set([a, b]);
        let changed = false;
        for (let c = 0; c < size; c++) {
          if (!(cm & (1 << c))) continue;
          for (let r = 0; r < size; r++) {
            if (eliminateCellForAll(board, r * size + c, keep)) changed = true;
          }
        }
        if (changed) {
          recordMove('overloadedLines', {
            animal: a,
            reason: `${animalName(board, a)} und ${animalName(board, b)} belegen zusammen genau zwei Spalten – dort kann kein anderes Tier stehen. Markiert sind die noch möglichen Felder für ${animalName(board, a)}.`,
          });
          return true;
        }
      }

      // Row pair
      const rm = rowMasks.get(a) | rowMasks.get(b);
      if (popcount(rm) === 2) {
        const keep = new Set([a, b]);
        let changed = false;
        for (let r = 0; r < size; r++) {
          if (!(rm & (1 << r))) continue;
          for (let c = 0; c < size; c++) {
            if (eliminateCellForAll(board, r * size + c, keep)) changed = true;
          }
        }
        if (changed) {
          recordMove('overloadedLines', {
            animal: a,
            reason: `${animalName(board, a)} und ${animalName(board, b)} belegen zusammen genau zwei Zeilen – dort kann kein anderes Tier stehen. Markiert sind die noch möglichen Felder für ${animalName(board, a)}.`,
          });
          return true;
        }
      }
    }
  }

  // Triples (k = 3)
  if (unplaced.length >= 4) {
    for (let i = 0; i < unplaced.length; i++) {
      for (let j = i + 1; j < unplaced.length; j++) {
        for (let k = j + 1; k < unplaced.length; k++) {
          const a = unplaced[i], b = unplaced[j], d = unplaced[k];

          const cm = colMasks.get(a) | colMasks.get(b) | colMasks.get(d);
          if (popcount(cm) === 3) {
            const keep = new Set([a, b, d]);
            let changed = false;
            for (let c = 0; c < size; c++) {
              if (!(cm & (1 << c))) continue;
              for (let r = 0; r < size; r++) {
                if (eliminateCellForAll(board, r * size + c, keep)) changed = true;
              }
            }
            if (changed) {
              recordMove('overloadedLines', {
                animal: a,
                reason: `${animalName(board, a)}, ${animalName(board, b)} und ${animalName(board, d)} können zusammen nur in drei Spalten stehen – dort ist kein Platz mehr für andere Tiere. Markiert sind die noch möglichen Felder für ${animalName(board, a)}.`,
              });
              return true;
            }
          }

          const rm = rowMasks.get(a) | rowMasks.get(b) | rowMasks.get(d);
          if (popcount(rm) === 3) {
            const keep = new Set([a, b, d]);
            let changed = false;
            for (let r = 0; r < size; r++) {
              if (!(rm & (1 << r))) continue;
              for (let c = 0; c < size; c++) {
                if (eliminateCellForAll(board, r * size + c, keep)) changed = true;
              }
            }
            if (changed) {
              recordMove('overloadedLines', {
                animal: a,
                reason: `${animalName(board, a)}, ${animalName(board, b)} und ${animalName(board, d)} können zusammen nur in drei Zeilen stehen – dort ist kein Platz mehr für andere Tiere. Markiert sind die noch möglichen Felder für ${animalName(board, a)}.`,
              });
              return true;
            }
          }
        }
      }
    }
  }

  return false;
}

/**
 * Pure deterministic Zoodoku deduction engine.
 * Restarts from the simplest stage after any progress.
 */
export function deduceZoodoku(board, { stopOnPlacement = false, stopAfterFirst = false } = {}) {
  const rules = {};
  const moves = [];
  const recordMove = (rule, detail) => {
    rules[rule] = (rules[rule] ?? 0) + 1;
    moves.push({ rule, ...detail });
  };

  if (applyUnaryClues(board)) {
    rules.unaryClues = (rules.unaryClues ?? 0) + 1;
  }

  let guard = 0;
  while (guard < 500) {
    guard++;
    const contradiction = checkContradiction(board);
    if (contradiction) return { contradiction, stuck: false, rules, moves };
    if (isSolved(board)) return { contradiction: undefined, stuck: false, rules, moves };

    const prevLen = moves.length;
    if (applyPlacementSingles(board, recordMove)) {
      const last = moves.at(-1);
      if (stopAfterFirst && moves.length > prevLen) {
        return { contradiction: undefined, stuck: false, rules, moves };
      }
      if (stopOnPlacement && last?.placement) {
        return { contradiction: undefined, stuck: false, rules, moves };
      }
      continue;
    }
    if (applyLineIsolation(board, recordMove)) {
      if (stopAfterFirst && moves.length > prevLen) {
        return { contradiction: undefined, stuck: false, rules, moves };
      }
      continue;
    }
    if (applyRelationalClues(board, recordMove)) {
      if (stopAfterFirst && moves.length > prevLen) {
        return { contradiction: undefined, stuck: false, rules, moves };
      }
      continue;
    }
    if (applyIntersectingCells(board, recordMove)) {
      if (stopAfterFirst && moves.length > prevLen) {
        return { contradiction: undefined, stuck: false, rules, moves };
      }
      continue;
    }
    if (applyOverloadedLines(board, recordMove)) {
      if (stopAfterFirst && moves.length > prevLen) {
        return { contradiction: undefined, stuck: false, rules, moves };
      }
      continue;
    }

    return { contradiction: undefined, stuck: true, rules, moves };
  }

  return { contradiction: undefined, stuck: !isSolved(board), rules, moves };
}

export { sameRoomOrthAdj };
