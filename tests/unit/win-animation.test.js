import { describe, expect, it } from 'vitest';
import dailyPuzzles from '../../src/shared/daily-puzzles.json' with { type: 'json' };
import { puzzle } from '../../src/games/river/puzzle.js';
import { trackPuzzle } from '../../src/games/tracks/puzzle.js';
import { fieldsPuzzle } from '../../src/games/fields/puzzle.js';
import { snakePuzzle } from '../../src/games/snake/puzzle.js';
import { zoodokuPuzzle } from '../../src/games/zoodoku/puzzle.js';
import { aquariumPuzzle } from '../../src/games/aquarium/puzzle.js';
import { sunpathPuzzle } from '../../src/games/sunpath/puzzle.js';
import { bridgesPuzzle } from '../../src/games/bridges/puzzle.js';
import { tentsPuzzle } from '../../src/games/tents/puzzle.js';
import { akariPuzzle } from '../../src/games/akari/puzzle.js';
import { shikakuPuzzle } from '../../src/games/shikaku/puzzle.js';
import { kuromasuPuzzle } from '../../src/games/kuromasu/puzzle.js';
import { buildRiverCycle, startRiverWinAnimation } from '../../src/games/river/win-animation.js';
import { buildTrackRoute, startTrackWinAnimation } from '../../src/games/tracks/win-animation.js';
import { buildFieldsRegions, startFieldsWinAnimation } from '../../src/games/fields/win-animation.js';
import { buildSnakeLoop, startSnakeWinAnimation } from '../../src/games/snake/win-animation.js';
import { buildZoodokuWinData, startZoodokuWinAnimation } from '../../src/games/zoodoku/win-animation.js';
import { buildAquariumWinData, startAquariumWinAnimation } from '../../src/games/aquarium/win-animation.js';
import { buildSunpathWinData, startSunpathWinAnimation } from '../../src/games/sunpath/win-animation.js';
import { buildBridgesTour, startBridgesWinAnimation } from '../../src/games/bridges/win-animation.js';
import { buildTentGlowPoints, startTentsWinAnimation } from '../../src/games/tents/win-animation.js';
import { buildAkariLanternBeams, startAkariWinAnimation } from '../../src/games/akari/win-animation.js';
import { buildShikakuBloomCenters, startShikakuWinAnimation } from '../../src/games/shikaku/win-animation.js';
import { buildKuromasuMeadowPaths, startKuromasuWinAnimation } from '../../src/games/kuromasu/win-animation.js';

const sampleDate = Object.keys(dailyPuzzles).sort()[0];

describe('win-animation route geometry', () => {
  it('traces a continuous start-to-end track route and SVG path across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = trackPuzzle(sampleDate, level);
      const data = buildTrackRoute(grid);
      expect(data).toBeTruthy();
      const expectedCount = grid.solution.filter(Boolean).length;
      expect(data.cells).toHaveLength(expectedCount);
      expect(new Set(data.cells).size).toBe(expectedCount);
      expect(data.pathD.startsWith('M')).toBe(true);
      expect(data.motionD.startsWith('M')).toBe(true);
      // Every consecutive pair in the route must be orthogonally adjacent.
      for (let i = 1; i < data.cells.length; i++) {
        const a = data.cells[i - 1];
        const b = data.cells[i];
        const dist = Math.abs((a % grid.w) - (b % grid.w)) +
          Math.abs(Math.floor(a / grid.w) - Math.floor(b / grid.w));
        expect(dist).toBe(1);
      }
    }
  });

  it('traces a closed river cycle with rounded corners across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = puzzle(sampleDate, level);
      const data = buildRiverCycle(grid);
      expect(data).toBeTruthy();
      const activeCount = grid.cells.length - grid.islands.size;
      expect(data.order).toHaveLength(activeCount);
      expect(new Set(data.order).size).toBe(activeCount);
      expect(data.pathD.startsWith('M')).toBe(true);
      expect(data.pathD.endsWith('Z')).toBe(true);
      expect(data.pathD).toContain('Q');
      // Verify wrap-around adjacency from last cell back to first cell.
      for (let i = 0; i < data.order.length; i++) {
        const a = data.order[i];
        const b = data.order[(i + 1) % data.order.length];
        const dist = Math.abs((a % grid.w) - (b % grid.w)) +
          Math.abs(Math.floor(a / grid.w) - Math.floor(b / grid.w));
        expect(dist).toBe(1);
      }
    }
  });

  it('extracts all solved Farbfelder regions, borders, wheat cells, and water cells across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = fieldsPuzzle(sampleDate, level);
      const data = buildFieldsRegions(grid);
      expect(data).toBeTruthy();
      expect(data.regions).toHaveLength(grid.clues.length);
      expect(data.cellStep.size).toBe(grid.w * grid.h);
      expect(data.borderPathD.startsWith('M')).toBe(true);
      expect(data.wheatCells.length + data.waterCells.length).toBe(grid.w * grid.h);
      expect(data.wheatCells.length).toBeGreaterThan(0);
      expect(data.waterCells.length).toBeGreaterThan(0);
    }
  });

  it('traces a closed Schlangenring vertex loop with rounded corners across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = snakePuzzle(sampleDate, level);
      const data = buildSnakeLoop(grid);
      expect(data).toBeTruthy();
      expect(data.order).toHaveLength(grid.solution.size);
      expect(new Set(data.order).size).toBe(grid.solution.size);
      expect(data.pathD.startsWith('M')).toBe(true);
      expect(data.pathD.endsWith('Z')).toBe(true);
      expect(data.pathD).toContain('Q');
      // Every consecutive vertex pair (including wrap-around) must be orthogonally adjacent.
      for (let i = 0; i < data.order.length; i++) {
        const a = data.order[i];
        const b = data.order[(i + 1) % data.order.length];
        const cols = grid.w + 1;
        const dist = Math.abs((a % cols) - (b % cols)) +
          Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
        expect(dist).toBe(1);
      }
    }
  });
  it('extracts solved Zoodoku culprit enclosure, chase loop, and animal positions across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = zoodokuPuzzle(sampleDate, level);
      const data = buildZoodokuWinData(grid);
      expect(data).toBeTruthy();
      expect(data.animalCells).toHaveLength(grid.size);
      expect(data.roomBox.w).toBeGreaterThan(0);
      expect(data.roomBox.h).toBeGreaterThan(0);
      expect(data.chaseLoop.perimeter).toBeGreaterThan(0);
      expect(data.chasePathD.startsWith('M')).toBe(true);
      expect(data.chasePathD.endsWith('Z')).toBe(true);
      expect(data.culpritAnimal?.letter).toBe(grid.animals[grid.culprit].letter);
      expect(data.victimAnimal?.letter).toBe('P');
    }
  });

  it('extracts solved Aquarium water surfaces, bubbles, basin tour, and parabolic jump arcs across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = aquariumPuzzle(sampleDate, level);
      const data = buildAquariumWinData(grid);
      expect(data).toBeTruthy();
      expect(data.waterCells.length).toBeGreaterThan(0);
      expect(data.surfaceSegments.length).toBeGreaterThan(0);
      expect(data.bubbles.length).toBeGreaterThan(0);
      expect(data.swimLane.xMax).toBeGreaterThanOrEqual(data.swimLane.xMin);
      expect(data.basins.length).toBeGreaterThan(1);
      expect(data.jumps).toHaveLength(data.basins.length);
      for (const jump of data.jumps) {
        expect(jump.fromTank).not.toBe(jump.toTank);
        expect(jump.ctrlY).toBeLessThan(Math.min(jump.fromY, jump.toY));
      }
    }
  });

  it('extracts solved Sonnenpfad sun-and-rainbow beams across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = sunpathPuzzle(sampleDate, level);
      const data = buildSunpathWinData(grid);
      expect(data).toBeTruthy();
      expect(data.beams.length).toBeGreaterThan(0);
      expect(data.beams.some(b => b.sunD && b.rainbowD && b.firstCloudPoint)).toBe(true);
    }
  });

  it('extracts solved Inselbrücken tours, lanterns, and ripples across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = bridgesPuzzle(sampleDate, level);
      const tour = buildBridgesTour(grid);
      expect(tour).toBeTruthy();
      expect(new Set(tour.tourNodes).size).toBe(grid.islands.length);
      expect(tour.lanterns.length).toBeGreaterThan(0);
      expect(tour.ripples).toHaveLength(grid.islands.length);
    }
  });

  it('extracts solved Zeltplatz tent glow points across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = tentsPuzzle(sampleDate, level);
      const glows = buildTentGlowPoints(grid);
      expect(glows).toHaveLength(grid.trees.length);
    }
  });

  it('extracts solved Laternenhof lantern beams across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = akariPuzzle(sampleDate, level);
      const beams = buildAkariLanternBeams(grid);
      expect(beams.length).toBeGreaterThan(0);
    }
  });

  it('extracts solved Gartenbeete bloom centers across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = shikakuPuzzle(sampleDate, level);
      const blooms = buildShikakuBloomCenters(grid);
      expect(blooms).toHaveLength(grid.solution.length);
      expect(blooms.every(b => b.kind >= 0 && b.kind < 6 && b.clueCell >= 0)).toBe(true);
    }
  });

  it('extracts solved Schäfchenblick meadow paths and hay bales across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = kuromasuPuzzle(sampleDate, level);
      const meadow = buildKuromasuMeadowPaths(grid);
      expect(meadow.bales.length).toBeGreaterThan(0);
      expect(meadow.paths.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('win-animation sprite markup', () => {
  it('renders train coupler lines, locomotive, carriage, paper boat sail, Ouroboros snake, Zoodoku chase, Aquarium jumping fish, and Sonnenpfad beams', () => {

    const railway = document.createElement('div');
    startTrackWinAnimation(railway, trackPuzzle(sampleDate, 0));
    const trackOverlay = railway.querySelector('.track-win-overlay');
    expect(trackOverlay).toBeTruthy();
    expect(trackOverlay.querySelector('.train-coupler')).toBeTruthy();
    expect(trackOverlay.querySelector('.train-loco')).toBeTruthy();
    expect(trackOverlay.querySelector('.train-car')).toBeTruthy();

    const board = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    startRiverWinAnimation(board, puzzle(sampleDate, 0));
    const riverLayer = board.querySelector('.river-win-layer');
    expect(riverLayer).toBeTruthy();
    expect(riverLayer.querySelector('.river-boat .boat-sail')).toBeTruthy();

    const fieldGrid = document.createElement('div');
    startFieldsWinAnimation(fieldGrid, fieldsPuzzle(sampleDate, 0));
    expect(fieldGrid.querySelector('.fields-win-overlay')).toBeTruthy();

    const snakeBoard = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    startSnakeWinAnimation(snakeBoard, snakePuzzle(sampleDate, 0));
    const snakeLayer = snakeBoard.querySelector('.snake-win-layer');
    expect(snakeLayer).toBeTruthy();
    expect(snakeLayer.querySelector('.snake-head .snake-tongue')).toBeTruthy();
    expect(snakeLayer.querySelector('.snake-tail .snake-tail-sprite')).toBeTruthy();
    expect(snakeLayer.querySelector('.snake-chase-body')).toBeTruthy();

    const zooBoard = document.createElement('div');
    startZoodokuWinAnimation(zooBoard, zoodokuPuzzle(sampleDate, 0));
    const zooOverlay = zooBoard.querySelector('.zoo-win-overlay');
    expect(zooOverlay).toBeTruthy();
    expect(zooOverlay.querySelector('.zoo-win-frame')).toBeTruthy();
    expect(zooOverlay.querySelector('.zoo-win-culprit')).toBeTruthy();
    expect(zooOverlay.querySelector('.zoo-win-culprit .zoo-win-apple')).toBeTruthy();
    expect(zooOverlay.querySelector('.zoo-win-pippa')).toBeTruthy();

    const aquariumGrid = document.createElement('div');
    startAquariumWinAnimation(aquariumGrid, aquariumPuzzle(sampleDate, 0));
    const aqOverlay = aquariumGrid.querySelector('.aquarium-win-overlay');
    expect(aqOverlay).toBeTruthy();
    expect(aqOverlay.querySelector('.aq-win-surface')).toBeTruthy();
    expect(aqOverlay.querySelector('.aq-win-bubble')).toBeTruthy();
    expect(aqOverlay.querySelector('.aq-splash-layer')).toBeTruthy();
    expect(aqOverlay.querySelector('.aq-win-fish')).toBeTruthy();

    const sunpathBoard = document.createElement('div');
    startSunpathWinAnimation(sunpathBoard, sunpathPuzzle(sampleDate, 0));
    const spOverlay = sunpathBoard.querySelector('.sunpath-win-overlay');
    expect(spOverlay).toBeTruthy();
    expect(spOverlay.querySelector('.sp-win-ray')).toBeTruthy();
    expect(spOverlay.querySelector('.sp-beam-sun-band')).toBeTruthy();
    expect(spOverlay.querySelector('.sp-beam-rainbow-band')).toBeTruthy();
    expect(spOverlay.querySelector('.sp-win-orb')).toBeTruthy();

    const bridgesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const bridgesGrid = bridgesPuzzle(sampleDate, 0);
    const tour = buildBridgesTour(bridgesGrid);
    expect(tour).toBeTruthy();
    expect(new Set(tour.tourNodes).size).toBe(bridgesGrid.islands.length);
    expect(tour.lanterns.length).toBeGreaterThan(0);
    expect(tour.ripples).toHaveLength(bridgesGrid.islands.length);

    startBridgesWinAnimation(bridgesSvg, bridgesGrid);
    const brLayer = bridgesSvg.querySelector('.bridges-win-layer');
    expect(brLayer).toBeTruthy();
    expect(brLayer.querySelector('.bridges-win-lighthouse')).toBeTruthy();
    expect(brLayer.querySelector('.bridges-win-keeper')).toBeTruthy();
    expect(brLayer.querySelectorAll('.bridges-win-lantern-core').length).toBe(tour.lanterns.length);

    const tentsGrid = document.createElement('div');
    const tentsData = tentsPuzzle(sampleDate, 0);
    const tentGlows = buildTentGlowPoints(tentsData);
    expect(tentGlows.length).toBe(tentsData.trees.length);
    startTentsWinAnimation(tentsGrid, tentsData);
    const tentsOverlay = tentsGrid.querySelector('.tents-win-overlay');
    expect(tentsOverlay).toBeTruthy();
    expect(tentsOverlay.querySelectorAll('.tents-win-halo').length).toBe(tentGlows.length);
    expect(tentsOverlay.querySelector('.tents-win-firefly')).toBeTruthy();

    const akariGrid = document.createElement('div');
    const akariData = akariPuzzle(sampleDate, 0);
    const akariBeams = buildAkariLanternBeams(akariData);
    expect(akariBeams.length).toBeGreaterThan(0);
    startAkariWinAnimation(akariGrid, akariData);
    const akariOverlay = akariGrid.querySelector('.akari-win-overlay');
    expect(akariOverlay).toBeTruthy();
    expect(akariOverlay.querySelectorAll('.akari-win-halo').length).toBe(akariBeams.length);
    expect(akariOverlay.querySelector('.akari-win-beam')).toBeTruthy();

    const shikakuGrid = document.createElement('div');
    const shikakuData = shikakuPuzzle(sampleDate, 0);
    const shikakuBlooms = buildShikakuBloomCenters(shikakuData);
    expect(shikakuBlooms).toHaveLength(shikakuData.solution.length);
    expect(shikakuBlooms.every(b => b.kind >= 0 && b.kind < 6 && b.clueCell >= 0)).toBe(true);
    startShikakuWinAnimation(shikakuGrid, shikakuData);
    const shikakuOverlay = shikakuGrid.querySelector('.shikaku-win-overlay');
    expect(shikakuOverlay).toBeTruthy();
    const beds = shikakuOverlay.querySelectorAll('.shikaku-win-bloom');
    expect(beds.length).toBe(shikakuBlooms.length);
    expect(shikakuOverlay.querySelectorAll('.shikaku-win-foliage').length).toBe(shikakuBlooms.length);
    expect(shikakuOverlay.querySelectorAll('.shikaku-win-sway').length).toBe(shikakuBlooms.length);
    for (const bed of beds) {
      expect(bed.querySelector('.shikaku-win-sway').children.length).toBeGreaterThanOrEqual(4);
    }
    expect(shikakuOverlay.querySelector('.shikaku-win-butterfly')).toBeTruthy();

    const kuromasuGrid = document.createElement('div');
    const kuromasuData = kuromasuPuzzle(sampleDate, 0);
    const meadow = buildKuromasuMeadowPaths(kuromasuData);
    expect(meadow.bales.length).toBeGreaterThan(0);
    expect(meadow.paths.length).toBeGreaterThanOrEqual(2);
    startKuromasuWinAnimation(kuromasuGrid, kuromasuData);
    const kuromasuOverlay = kuromasuGrid.querySelector('.kuromasu-win-overlay');
    expect(kuromasuOverlay).toBeTruthy();
    expect(kuromasuOverlay.querySelectorAll('.kuromasu-win-sheep').length).toBe(meadow.paths.length);
    expect(kuromasuOverlay.querySelector('.kuromasu-win-wisp')).toBeTruthy();
  });
});
