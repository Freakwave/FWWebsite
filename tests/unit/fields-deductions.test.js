import { describe, expect, it } from 'vitest';
import { deduceFields, FIELD_RULES, fieldsModel } from '../../src/games/fields/deductions.js';

describe('fields deterministic deduction stages', () => {
  it('applies Abgeschlossenes Feld (positive and negative)', () => {
    // Positive: green 1 at (0,0) is already complete, so (1,0) and (0,1) must be blue.
    const pos = fieldsModel({
      w: 2,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 1 },
        { cell: 3, color: 'B', size: 3 },
      ],
    });
    const res = deduceFields(pos, { maxSteps: 1 });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].name).toBe(FIELD_RULES.complete);
    expect(res.moves[0].colorCode).toBe('B');

    // Negative: incomplete green 2 at (0,0) does not trigger Abgeschlossenes Feld.
    const neg = fieldsModel({
      w: 2,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 3, color: 'B', size: 2 },
      ],
    });
    const negRes = deduceFields(neg, { maxSteps: 1 });
    expect(negRes.moves.filter(m => m.name === FIELD_RULES.complete)).toHaveLength(0);
  });

  it('applies Farbtrennung between two same-colored clues (positive and negative)', () => {
    // Positive: cell 1 sits between two green clues (0 and 2), so cell 1 must be blue.
    const pos = fieldsModel({
      w: 3,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 2, color: 'G', size: 2 },
        { cell: 4, color: 'B', size: 2 },
      ],
    });
    const res = deduceFields(pos, { maxSteps: 1 });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].name).toBe(FIELD_RULES.separation);
    expect(res.moves[0].cell).toBe(1);
    expect(res.moves[0].colorCode).toBe('B');

    // Negative: cell 1 sits between a green clue and a blue clue — no same-color separation.
    const neg = fieldsModel({
      w: 3,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 2, color: 'B', size: 2 },
      ],
    });
    const negRes = deduceFields(neg, { maxSteps: 1 });
    expect(negRes.moves.filter(m => m.name === FIELD_RULES.separation)).toHaveLength(0);
  });

  it('applies Erzwungene Erweiterung when an incomplete field has a single liberty (positive and negative)', () => {
    // Positive: green 2 at (0,0) is blocked on the right by blue 2 at (1,0), leaving only (0,1).
    const pos = fieldsModel({
      w: 2,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 1, color: 'B', size: 2 },
      ],
    });
    const res = deduceFields(pos, { maxSteps: 1 });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].name).toBe(FIELD_RULES.expansion);
    expect(res.moves[0].cell).toBe(2);
    expect(res.moves[0].colorCode).toBe('G');

    // Negative: green 2 at (0,0) with two free neighbors (1 and 2) is not yet forced.
    const neg = fieldsModel({
      w: 2,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 3, color: 'B', size: 2 },
      ],
    });
    const negRes = deduceFields(neg, { maxSteps: 1 });
    expect(negRes.stuck).toBe(true);
    expect(negRes.moves).toHaveLength(0);
  });

  it('applies Unerreichbare Farbe when one color cannot reach a cell (positive and negative)', () => {
    // Positive: 4x1 strip — green 2 at cell 0 cannot reach cell 3 (distance 3 > remaining 1), so cell 3 must be blue.
    const pos = fieldsModel({
      w: 4,
      h: 1,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 2, color: 'B', size: 2 },
      ],
    });
    // Cell 1 is forced by Erzwungene Erweiterung first, so test on a 2x3 board where no local rule applies first:
    // Row 0: G2  .  .
    // Row 1: .   .  B4
    // Cell (2,0)=2 has distance 2 from G2 (needs 1 more cell), so G2 cannot reach cell 2 -> cell 2 must be B!
    const pos2 = fieldsModel({
      w: 3,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 5, color: 'B', size: 4 },
      ],
    });
    const res = deduceFields(pos2, { maxSteps: 1 });
    expect(res.contradiction).toBeUndefined();
    expect(res.moves[0].name).toBe(FIELD_RULES.unreachable);
    expect(res.moves[0].cell).toBe(2);
    expect(res.moves[0].colorCode).toBe('B');

    // Negative: if G is size 3, cell 2 is within distance 2 so Unerreichbare Farbe does not fire on cell 2.
    const neg = fieldsModel({
      w: 3,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 3 },
        { cell: 5, color: 'B', size: 3 },
      ],
    });
    const negRes = deduceFields(neg, { maxSteps: 1 });
    expect(negRes.moves.filter(m => m.name === FIELD_RULES.unreachable)).toHaveLength(0);
  });

  it('applies Engpass-Analyse for mandatory bottleneck cells (positive and negative)', () => {
    // Positive: 4x2 board with G5 at 0 and B? at 5. Both colors reach all 6 unknown cells,
    // and G5 has 2 liberties (1 and 4), but removing cell 1 leaves only 1 reachable cell (< 4 needed).
    const bottleneckBoard = fieldsModel({
      w: 4,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 5 },
        { cell: 5, color: 'B', size: null },
      ],
    });
    const bRes = deduceFields(bottleneckBoard, { maxSteps: 1 });
    expect(bRes.contradiction).toBeUndefined();
    expect(bRes.moves[0].name).toBe(FIELD_RULES.bottleneck);
    expect(bRes.moves[0].cell).toBe(1);
    expect(bRes.moves[0].colorCode).toBe('G');

    // Negative: if G is only size 2, removing cell 1 still leaves cell 4 (1 cell >= 1 needed), so no bottleneck.
    const negBoard = fieldsModel({
      w: 4,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: 2 },
        { cell: 5, color: 'B', size: null },
      ],
    });
    const negRes = deduceFields(negBoard, { maxSteps: 1 });
    expect(negRes.moves.filter(m => m.name === FIELD_RULES.bottleneck)).toHaveLength(0);
  });

  it('applies Restgröße for a single mystery ? clue when needed (positive and negative)', () => {
    // Positive: 3x3 board with G? at 0, B5 at 4, G3 at 8. Rules 1-5 are stuck; Restgröße deduces G? = 1 -> cells 1 & 3 are B.
    const pos = fieldsModel({
      w: 3,
      h: 3,
      clues: [
        { cell: 0, color: 'G', size: null },
        { cell: 4, color: 'B', size: 5 },
        { cell: 8, color: 'G', size: 3 },
      ],
    });
    const res = deduceFields(pos, { maxSteps: 1 });
    expect(res.contradiction).toBeUndefined();
    expect(res.rules[FIELD_RULES.remainder]).toBeGreaterThan(0);
    expect(res.moves[0].name).toBe(FIELD_RULES.remainder);
    expect(res.moves[0].colorCode).toBe('B');

    // Negative: two '?' clues cannot use Restgröße to fix their sizes.
    const neg = fieldsModel({
      w: 2,
      h: 2,
      clues: [
        { cell: 0, color: 'G', size: null },
        { cell: 3, color: 'B', size: null },
      ],
    });
    const negRes = deduceFields(neg);
    expect(negRes.stuck).toBe(true);
    expect(negRes.rules[FIELD_RULES.remainder]).toBeUndefined();
  });

  it('detects contradictions when same-colored clues merge or exceed size', () => {
    const merged = fieldsModel(
      {
        w: 3,
        h: 1,
        clues: [
          { cell: 0, color: 'G', size: 2 },
          { cell: 2, color: 'G', size: 1 },
        ],
      },
      { 1: 'G' },
    );
    expect(deduceFields(merged).contradiction).toBeTruthy();

    const oversized = fieldsModel(
      {
        w: 3,
        h: 1,
        clues: [{ cell: 0, color: 'B', size: 1 }],
      },
      { 1: 'B' },
    );
    expect(deduceFields(oversized).contradiction).toBeTruthy();
  });
});
