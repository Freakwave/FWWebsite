# Agent notes

## Puzzle deduction

- `src/js/deductions.js` owns the shared board model and deduction rules. `deduce()` is the player/generator path: it performs deterministic propagation only and reports `contradiction`, `stuck`, rule counters, and individual moves. Keep guessing, assumption trials, and contradiction proofs out of this path.
- `deduceExact()` is the separate legacy contradiction-based path. Do not use it to certify generated puzzles or produce player hints. It is not a solution-counting uniqueness checker; add or preserve a separately named exact check if global uniqueness needs to be established.
- Rule priority is encoded in `deduce()` and rule names are also used in hints and generation telemetry. After any single deduction, the solver restarts from local propagation.
- The current order is local degree/line propagation, premature-cycle elimination, bridge and two-passage cut analysis, boundary-crossing parity, then checkerboard parity. Keep positive and negative minimal examples for every stage.
- The game entry points are `trackHint()` in `src/js/tracks.js` and `suggestEdge()` in `src/js/river.js`; keep them on the same pure `deduce()` path and avoid contradiction-only explanations.
- `track-board.js` and `games.js` render the cells and specific edges involved in hints. If a rule starts returning exclusions as hints, preserve the difference between setting a path edge and marking an edge with ×.

## Puzzle generation

- `trackCandidate()` and `riverCandidate()` generate deterministic candidates. A candidate is retained only when the pure solver resolves every cell and its result matches the generated answer.
- `build/generate-puzzles.js` verifies all four mirrored orientations and caps candidate selection at 100 deterministic seeds. It logs the aggregate count of rule applications by game and level.
- Regenerate weekly recipes with `npm run puzzles:week` after changing solver or generation behavior; `src/js/daily-puzzles.json` is generated output (there is no static fallback pool).
- Track clue-ratio bands are recalibrated for fully deductive puzzles in `build/generate-puzzles.js`. Keep the corresponding checks in `tests/unit/tracks.test.js` synchronized if these bands change; if generation approaches its attempt cap, inspect candidate acceptance rates before raising the cap.

## Validation

- Always run `npm test` and verify every test passes before committing changes or opening a pull request. If a test fails, fix the cause instead of assuming it is unrelated (note that `src/js/tracks.js` imports `riverCycle()` from `src/js/river.js`, so river layout changes also affect track candidates and tests).
- `npm test` runs the unit, API, and browser-independent tests.
- `tests/unit/deductions.test.js` contains focused positive and negative examples for each deduction stage.
- `tests/unit/generation-deductions.test.js` certifies 24 generated puzzles with varied deterministic seeds across both games and all levels.
