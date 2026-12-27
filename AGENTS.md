# Agent notes

## Puzzle deduction

- `src/shared/deductions.js` owns the shared board model and deduction rules. `deduce()` is the player/generator path: it performs deterministic propagation only and reports `contradiction`, `stuck`, rule counters, and individual moves. Keep guessing, assumption trials, and contradiction proofs out of this path.
- `deduceExact()` is the separate legacy contradiction-based path. Do not use it to certify generated puzzles or produce player hints. It is not a solution-counting uniqueness checker; add or preserve a separately named exact check if global uniqueness needs to be established.
- Rule priority is encoded in `deduce()` and rule names are also used in hints and generation telemetry. After any single deduction, the solver restarts from local propagation.
- The current order is local degree/line propagation, premature-cycle elimination, bridge and two-passage cut analysis, boundary-crossing parity, then checkerboard parity. Keep positive and negative minimal examples for every stage.
- The game entry points are `trackHint()` in `src/games/tracks/puzzle.js` and `suggestEdge()` in `src/games/river/puzzle.js`; keep them on the same pure `deduce()` path and avoid contradiction-only explanations.
- `src/games/tracks/board.js` and `games.js` render the cells and specific edges involved in hints. If a rule starts returning exclusions as hints, preserve the difference between setting a path edge and marking an edge with ×.
- **Single-step hints (no long deduction chains):** Every game's hint function (`suggestEdge`, `trackHint`, `fieldHint`, `snakeHint`, `zoodokuHint`, `aquariumHint`, `sunpathHint`, `bridgesHint`) must return a single, self-contained deductive step rather than chaining multiple intermediate eliminations into a long multi-step derivation (`Herleitung`). Prefer a direct 1-step placement from simple rules when available; otherwise return the first crisp 1-step elimination or exclusion directly (and combine simultaneous eliminations on the same cell within one rule into a single move).
- **Incorporate player notes and marks safely:** Whenever a game supports candidate notes or exclusion marks (e.g., `×` marks in Flussschleife, Schlangenring, Aquarium, Zoodoku, and Inselbrücken; `?`/`×` tiles in Gleiswechsel; candidate `notes` in Sonnenpfad and Zoodoku), pass them into the hint model so hints build on the player's own progress and do not repeat already-known eliminations. Only narrow candidate domains with notes that are consistent with the true solution (and leave at least 2 candidates for unplaced entries) so mistaken or partial reminder notes can never cause false hints or contradictions.

## Puzzle generation

- `trackCandidate()` and `riverCandidate()` generate deterministic candidates. A candidate is retained only when the pure solver resolves every cell and its result matches the generated answer.
- `build/generate-puzzles.js` verifies all four mirrored orientations and caps candidate selection at 100 deterministic seeds. It logs the aggregate count of rule applications by game and level.
- Regenerate weekly recipes with `npm run puzzles:week` after changing solver or generation behavior; `src/shared/daily-puzzles.json` is generated output (there is no static fallback pool).
- Track clue-ratio bands are recalibrated for fully deductive puzzles in `build/generate-puzzles.js`. Keep the corresponding checks in `tests/unit/tracks.test.js` synchronized if these bands change; if generation approaches its attempt cap, inspect candidate acceptance rates before raising the cap.
- **Standard grid sizes (`src/shared/levels.js`):** Every grid-based puzzle without special external border-clue constraints (such as Flussschleife, Farbfelder, Schlangenring, and Inselbrücken) MUST use the standard three-level dimensions from `src/shared/levels.js`: *Leicht* `6 × 8`, *Mittel* `8 × 10`, and *Knifflig* `12 × 14`. Only games whose layout/mechanics require dedicated compact sizes (like Zoodoku's N-rooks clue cards or Sonnenpfad's 4-sided ray borders) may define custom level dimensions.
- **No empty rows or columns:** Generated puzzle boards must use the full grid cleanly — never leave any row or column completely empty (e.g., every row and column in Inselbrücken must contain at least one island, every row and column in Aquarium must contain at least one water cell and not be completely full, and every row and column in Sonnenpfad must contain at least one playable cell). Enforce this in both the generator and unit tests.

## Hero illustrations

- **Full-bleed panoramic landscapes (`viewBox="0 0 740 440"`):** Every game's hero artwork (`src/games/<game>/hero.svg`) must depict a complete, edge-to-edge storybook landscape with layered depth (sky or sunlit water surface, distant ridges/reefs, midground, and foreground framing elements) rather than an isolated object, framed box, or diagram on a plain backdrop.
- **Build the world around the motif in matching perspective:** Design a distinct, game-specific environment around the focal subject so it is physically grounded in the scene with consistent perspective, contact shadows, and color contrast (e.g., a warm sandstone desert oasis built around the emerald-and-gold snake in `src/games/snake/hero.svg`, or a panoramic sunlit underwater reef in `src/games/aquarium/hero.svg`). Avoid slapping a flat top-down game piece onto a generic side-view meadow.
- **No baked-in left-edge fade (match `tint` / `topTint` in CSS):** Place the main focal motif in the center-right, and do **not** bake a left-edge fade gradient (`url(#fade)`) into `hero.svg`. Keep the SVG artwork pure and edge-to-edge so overview cards stay crisp; the game-page `.hero` applies the soft left-edge fade in `src/shell/shell.css` via `mask-image`. Match each game's `tint` and `topTint` in `src/shell/manifest.js` and `src/games/<game>/index.js` to the SVG's actual background/sky colors.
- **Visual inspection:** Render new or updated hero SVGs and visually inspect the rendered image before committing to catch perspective mismatches, stroke-cap seams, or awkward cropping.

## Win screens & animations

- Every puzzle game should provide clear, joyful visual feedback directly on the solved board rather than only showing a status line underneath.
- **Hero-to-win continuity:** Every game's win screen animation and `#winBadge` icon MUST visually tie into its start/hero illustration (`src/games/<game>/hero.svg`) so the start screen and solved board feel like one cohesive world:
  - Gleiswechsel (`src/games/tracks/hero.svg`): red-orange steam locomotive with golden brass bands, teal cab, and golden-yellow passenger carriage chugging along the solved track.
  - Flussschleife (`src/games/river/hero.svg`): the folded orange-and-cream origami paper boat sailing along the completed river loop with water ripples.
  - Farbfelder (`src/games/fields/hero.svg`): golden wheat sprouting and swaying gently in the wind on green fields while blue fields turn into gently moving water.
  - Schlangenring (`src/games/snake/hero.svg`): emerald-and-gold coiled snake whose head and tapered golden tail tip emerge on the solved loop and continuously chase each other along the path.
  - Zoodoku (`src/games/zoodoku/hero.svg`): the culprit running away with the golden apple while Pippa chases them around the highlighted culprit enclosure.
  - Aquarium (`src/games/aquarium/hero.svg`): shimmering water surfaces, rising air bubbles, and the golden-orange striped fish jumping from filled basin to filled basin with water splashes.
  - Sonnenpfad (`src/games/sunpath/hero.svg`): sequential sun-and-rainbow light beams sweeping across the solved board with prism starbursts on the angled rainclouds and the rainbow-and-sun badge.
  - Inselbrücken (`src/games/bridges/hero.svg`): water foam ripples around every island, twinkling golden lanterns along every single and double wooden bridge, a miniature red-and-white coastal lighthouse with rotating light beam, and the red-capped lantern-keeper strolling across the connected archipelago.
  - Zeltplatz (`src/games/tents/hero.svg`): warm twilight glow flickering inside every solved tent with drifting golden fireflies across the pine clearing.
  - Laternenhof (`src/games/akari/hero.svg`): golden light beams sweeping along illuminated rows/columns with flickering lantern halos and rising light motes.
  - Gartenbeete (`src/games/shikaku/hero.svg`): each solved rectangular garden bed blooming sequentially with sunflowers, lavender, strawberries, and daisies while butterflies flutter overhead.
- **Calm motion under `prefers-reduced-motion: reduce` (never freeze completely):** Do not bail out of a win animation with an early `if (reduced) return;` that leaves a completely static board. Instead, keep the core win animation visibly running at a calmer, slower pace without rapid bouncing, flashing, or particle bursts (as in Sonnenpfad, Aquarium, Zoodoku, and Inselbrücken), and cover `reducedMotion: 'reduce'` in Playwright E2E tests (`tests/e2e/win-animations.spec.js`).
- **SVG overlay alignment in CSS Grid boards:** When appending an SVG `.win-overlay` inside a CSS Grid board (e.g., `#aquariumGrid`), exclude `.win-overlay` from generic cell rules like `#grid > * { aspect-ratio: 1; display: grid; }` and explicitly set `display: block; aspect-ratio: auto;` so non-square boards (such as 6×8, 8×10, or 12×14) do not squash or misalign the overlay.
- Follow the pattern in `src/games/<game>/win-animation.js` for any new game:
  1. Highlight the completed solution on the board with a smooth animated reveal while softly receding unused cells or exclusion marks.
  2. Play a game-themed animation over the solved board that directly echoes the motif and palette of the game's start screen illustration.
  3. Reuse the shared celebratory win card (`#winBox`, `#winBadge` with a game-specific icon and label matching the start screen motif, `#feedback`, `#winMeta`, `#nextLevel`, `#more`, and `#replayWin`) in `src/shell/app.js`, cancel active loops via `stopWinAnimation()` on route/level changes, and provide a calm reduced-motion mode for `prefers-reduced-motion: reduce`.
  4. Keep existing accessibility and E2E selectors intact (e.g. `#feedback[role="status"]` containing `Geschafft`, `#more` visible when solved, and unchanged board cell/edge counts) and cover any new path/geometry helpers in `tests/unit/win-animation.test.js`.

## Game help dialogs & deduction school

- **Mandatory for every game (`src/games/<game>/lexicon.js`):** Every puzzle game MUST provide a dedicated deduction-techniques module in `src/games/<game>/lexicon.js` and export it as `lexicon` on its game adapter (`src/games/<game>/index.js`). Never add a new game without its deduction-techniques entry.
- **Integrated into `#guideDialog` (no standalone lexicon page):** Each game's deduction techniques are rendered directly inside that game's help dialog (`#guideDialog`, via `renderGuideTechniquesHtml()` in `src/shell/lexicon.js`) right below the game rules. Users can open a game's help dialog either from `#rules` inside the game or via the `?` button (`.game-card-help`) right-aligned on the title row of every game card on the start page.
- **Authentic in-game assets & mathematical validity:** Each game's `lexicon` object MUST define:
  - `intro`: concise 1–2 sentence German overview of the game's deductive core.
  - `techniques`: at least 3 concrete deduction techniques that match the game's real pure-deductive solver rules (`id`, `title`, `level` in `Grundregel` | `Fortgeschritten` | `Profi`, `summary`, `tip` as a short memorable rule of thumb, and `diagram` built with `src/shared/lexicon-diagram.js` using `<svg class="lex-svg" ...>` as a grid-accurate, mathematically valid Before → After mini-board). Diagrams MUST reuse the game's real visual assets (e.g., wooden sleepers & twin steel rails for Gleiswechsel, real animal SVGs for Zoodoku, real sunflower/crystal/tree/cloud SVGs for Sonnenpfad, layered river streams, wooden plank bridges, exact tree/tent/lantern SVGs) rather than generic abstract strokes, and MUST NOT put prose text inside the SVG.
- **Contract enforcement:** `tests/unit/game-registry.test.js` automatically verifies that every registered game exports a valid `lexicon` with `intro`, at least 3 techniques, valid `level` labels, and inline `<svg` diagrams.

## Validation

- Always run both `npm test` and the Playwright browser tests (`npm run test:e2e`) and verify every test passes before proposing changes, committing, or opening a pull request. If a test fails, fix the cause instead of assuming it is unrelated (note that `src/games/tracks/puzzle.js` imports `riverCycle()` from `src/games/river/puzzle.js`, so river layout changes also affect track candidates and tests).
- `npm test` runs the unit, API, and browser-independent tests.
- `npm run test:e2e` runs the Playwright browser end-to-end tests (`tests/e2e/*.spec.js`).
- `tests/unit/deductions.test.js` contains focused positive and negative examples for each deduction stage.
- `tests/unit/generation-deductions.test.js` certifies 24 generated puzzles with varied deterministic seeds across both games and all levels.
