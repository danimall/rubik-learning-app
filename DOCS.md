# Rubik's Cube Learning App — Architecture & Reference

This document is for developers (or curious users) who want to understand **how the app works under the hood**: the cube state representation, the solver architecture, the pedagogy design, and how the pieces fit together. If you just want to run the app, see [README.md](./README.md).

## Design philosophy

Every decision in this codebase is driven by one goal: **help someone learn to solve a Rubik's cube**, not just provide them with a sequence of moves. That influences the architecture at every level:

- The solver produces **explanations**, not just moves.
- Algorithms are labeled with their **canonical names and mnemonics** when recognised.
- The code is written so that adding new pedagogy (e.g., CFOP later) is a matter of adding a stage, not rewriting the core.
- The cube engine is **pure TypeScript** with no UI dependencies, so the same logic can drive the web app, a CLI, a macOS shell, or future platforms.

## Project structure

```
rubik/
├── web/                            # Web app (Vite + React + TS)
│   ├── vite.config.ts              # Vitest config: node env, jsdom opt-in
│   ├── vitest.setup.ts             # Registers jest-dom matchers
│   └── src/
│       ├── App.tsx
│       ├── store.ts                # Zustand store (app state + action queue)
│       ├── store.test.ts           # Action coverage
│       ├── components/
│       │   ├── Cube3D.tsx          # react-three-fiber scene + animation
│       │   ├── SidePanel.tsx       # Progress, step card, controls
│       │   ├── SidePanel.test.tsx  # RTL + jsdom component test
│       │   ├── CubeNet.tsx         # 2D unfolded-cube grid for color entry
│       │   ├── CubeNet.test.tsx
│       │   ├── ManualEntry.tsx     # Modal wrapping CubeNet + validation
│       │   └── ManualEntry.test.tsx
│       └── engine/                 # Cube engine — pure TS, no React
│           ├── state.ts
│           ├── moves.ts
│           ├── cubies.ts
│           ├── scramble.ts
│           ├── colorScheme.ts
│           ├── rendering.ts        # Sticker↔3D-position mapping
│           ├── solver.ts
│           ├── index.ts            # Barrel export
│           └── stages/             # Teaching stages
│               ├── types.ts
│               ├── search.ts
│               ├── whiteCross.ts
│               ├── whiteCorners.ts
│               ├── middleEdges.ts
│               ├── yellowCross.ts
│               ├── yellowFace.ts
│               ├── cornerPerm.ts
│               └── edgePerm.ts
```

## The cube engine

### State representation

A cube is a `CubeState`: a flat array of 54 stickers, indexed in **URFDLB face order** (the Kociemba standard, for future interop with external solvers).

```
U face  (indices  0..8)   — up
R face  (indices  9..17)  — right
F face  (indices 18..26)  — front
D face  (indices 27..35)  — down
L face  (indices 36..44)  — left
B face  (indices 45..53)  — back
```

Within each face, stickers are row-major (0 top-left, 8 bottom-right) as seen when looking **at that face from outside the cube**. The orientation conventions for how faces border each other are fixed in `state.ts` and enforced by the move-primitive tests.

```ts
type Color = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
type CubeState = readonly Color[]; // length 54

const SOLVED: CubeState = /* 9 of each color in URFDLB order */;
```

Note: colors are named by **face position** (U, D, F, R, L, B), not by real-world color. A `ColorScheme` maps each face to a human-readable color nickname (e.g., `U → 'yellow'`, `D → 'white'`). This keeps the engine colorblind and lets the UI adapt to whatever cube the user physically owns.

### Move primitives

All 18 face turns — quarter-turns (U, R, F, D, L, B), prime turns (U', R', ...), and double turns (U2, ...) — are implemented as pure functions `CubeState → CubeState`.

Internally, each face turn is defined as a set of **4-cycles** over sticker indices:

- Two cycles rotate the face itself (4 corners, 4 edges).
- Three cycles rotate the side strips (three stickers each) that move between adjacent faces.

```ts
import { applyMoves, parseMoves } from './engine/moves';

const scrambled = applyMoves(SOLVED, parseMoves("R U R' U' F R U R' U' F'"));
```

Move notation follows standard speedcubing convention:

- `R`, `U`, `F`, `D`, `L`, `B` — 90° clockwise (CW)
- `R'`, `U'`, ... — 90° counterclockwise (CCW)
- `R2`, `U2`, ... — 180°

Whitespace or commas separate tokens. `formatMoves` reverses the parse and canonicalises consecutive same-face turns (e.g., `U U → U2`, `U U' → cancel`).

### Cubie-level decoder

Sticker-level state is fine for applying moves, but reasoning about what's "solved" is easier at the cubie level. `cubies.ts` decodes a sticker state into:

- **Corner permutation** (length 8) — which of the 8 corner cubies sits in each slot
- **Corner orientation** (0, 1, or 2) — how each corner is twisted
- **Edge permutation** (length 12) — which edge cubie sits in each slot
- **Edge orientation** (0 or 1) — whether each edge is flipped

The corner and edge slots are enumerated in fixed canonical order:

```
Corners (0..7): URF UFL ULB UBR DFR DLF DBL DRB
Edges  (0..11): UR UF UL UB DR DF DL DB FR FL BL BR
```

A state is solvable iff all three hold:

1. Corner orientation sum ≡ 0 (mod 3)
2. Edge orientation sum ≡ 0 (mod 2)
3. Corner permutation parity = edge permutation parity

The `validate` function returns either `{ ok: true }` or `{ ok: false, reason: <human-readable> }`. This is used to catch impossible cube states from camera scans or manual color entry (e.g., "Corner orientation sum = 2 — a single corner is twisted").

### Scrambler

`scramble(length)` generates a random-move scramble (WCA-style length 25 by default). It avoids trivially redundant consecutive same-face turns. Returns `Move[]` that can be applied with `applyMoves`.

For truly uniform random states (random-state scrambling) you'd need a full solver; that's out of scope for v1 but the same engine primitives would support it.

## The solver and teaching stages

### `SolveStage` interface

Each of the 7 beginner-method phases implements this interface (`engine/stages/types.ts`):

```ts
interface SolveStage {
  readonly id: string;           // e.g., "white-cross"
  readonly name: string;
  readonly description: string;
  isComplete(state: CubeState): boolean;
  nextStep(state: CubeState): StageStep | null;
}

type StageStep = {
  moves: Move[];           // What to do next
  targetPiece: string;     // e.g., "white-green edge"
  caseName: string;        // e.g., "edge on top, flipped, not aligned"
  reason: string;          // Plain-English explanation
  mnemonic?: string;       // Named algorithm if applicable
  highlight: number[];     // Sticker indices the UI should glow
};
```

A stage is responsible for:

1. Classifying the current state into a **case** (named pattern)
2. Producing the shortest (or canonical) **move sequence** for that case
3. Explaining **why** those moves solve the case

### Animation-vs-solver state split

The store keeps a **progress snapshot** separate from the live cube state. When the user clicks "Apply next step," the generated move sequence gets queued and animated one move at a time. Each move updates `cubeState` on commit — but mid-sequence, the cube can be in transient states the solver would classify as "earlier stage" (e.g., a white-corners extraction via sexy move temporarily displaces a cross edge).

To prevent the UI from appearing to regress, the store snapshots the solver's `progress(state)` at two moments:

1. When a new sequence is enqueued (queue was empty, now populated).
2. When the queue drains (last move of a sequence committed).

The side panel reads from the snapshot, not from `solver.progress(cubeState)` directly. `store.test.ts` has a regression test (`does not regress while a multi-move step is partially applied`) that asserts the displayed stage index is monotonic while a queue is active.

### Solver composition

`Solver` (in `engine/solver.ts`) composes the 7 stages in order:

```ts
import { Solver } from './engine/solver';

const solver = new Solver({ scheme: myColorScheme });

// One step at a time:
const { currentStage, step } = solver.progress(state);

// Or solve everything:
const { steps, moves, final } = solver.solve(state);
```

The seven stages in order:

| # | Stage | Key algorithm | Mnemonic |
|---|-------|---------------|----------|
| 1 | White cross | BFS (situational) | — |
| 2 | White corners | `R U R' U'` × {1, 3, 5} | "Sexy move" |
| 3 | Middle edges | `U R U' R' U' F' U F` / `U' L' U L U F U' F'` | Right-insert / left-insert |
| 4 | Yellow cross | `F R U R' U' F'` | "Fur-Ur-Ef" |
| 5 | Yellow face | `R U R' U R U2 R'` | "Sune" |
| 6 | Corner positions | `R' F R' B2 R F' R' B2 R2` | A-perm (watch for headlights) |
| 7 | Edge positions | `R U' R U R U R U' R' U' R2` / mirror | Ua-perm / Ub-perm |

### Stage implementation strategies

Stages use one of two approaches:

**BFS search.** Used for white cross, where the number of reachable states within a few moves is small and the "canonical" path is less important than getting the shortest legitimate sequence. The BFS respects a goal predicate that also preserves previously-solved pieces. (`stages/search.ts`.)

**Scripted procedures.** Used for white corners, middle edges, and all four last-layer stages. These stages map directly onto named beginner algorithms (sexy move, right-insert, sune, A-perm, U-perm). For each case, the stage:

1. Optionally rotates U to align the target
2. Applies a canonical algorithm
3. Possibly iterates (e.g., sune may need 1–3 applications)

Scripted stages are more verbose but produce teaching-accurate move sequences that match what a human teacher would explain.

### Why the white cross uses BFS and other stages don't

The white cross has many possible starting positions and no canonical case-by-case algorithm — a skilled beginner doesn't memorize 48 cross-edge placements, they eyeball the path. BFS produces the shortest valid insertion, which matches the "look ahead a few moves and pick the best" skill we want to teach.

The later stages, by contrast, are **exactly** about memorizing algorithms. Forcing BFS there would produce short-but-opaque sequences a learner can't tie to pedagogy.

## Pedagogy design

### The three pillars

Every `StageStep` returns three things the user sees:

1. **`caseName`** — what pattern they're looking at, named the way speedcubers do when a name exists ("sune," "headlights," "L-shape") or positionally when one doesn't ("piece on top, flipped, not aligned").
2. **`reason`** — case-specific explanation of why the computed moves work. **Never boilerplate.** If a learner reads the reason and can't verify the logic against the cube, the reason failed.
3. **`mnemonic`** — when the move sequence matches a canonical algorithm, surface it by name. This gives the learner something to memorize.

### Canonical-pattern detection with BFS fallback

When a scripted stage applies a known algorithm (e.g., "sexy move"), the `mnemonic` field is populated. When the BFS finds an unusual shortcut (optimal for this specific case but not a canonical algorithm), the stage reports it as "optimized path for this case" without pretending it's a named pattern.

This matches how an intermediate cuber thinks: they know the canonical algs, but they also spot shortcuts. We teach the algs, and transparently explain the shortcuts.

### Color scheme (physical-cube-aware)

The engine is colorblind. All pedagogy text interpolates color names from a `ColorScheme` (`U → 'yellow'`, `D → 'white'`, etc.).

- **Default:** US speedcubing convention (white on bottom, yellow on top).
- **Customizable:** pass a custom scheme to any stage factory or `new Solver({ scheme })`.
- **Future:** Phase 4's camera scan will auto-populate the scheme from the user's actual cube, so the app speaks in the user's cube's colors.

## Testing

The app has 90+ tests split across three tiers:

### Engine tests (node environment, fast)

- **Move identities.** `R^4 = identity`, sexy move `(R U R' U')^6 = identity`, T-perm squared = identity, Y-perm squared = identity. If these pass, the face-turn implementations are almost certainly correct.
- **Commutator coverage.** All 12 adjacent face pairs satisfy `(A B A' B')^6 = identity`, and all 3 opposite pairs commute outright. Catches any direction error in the face-cycle definitions.
- **Validator correctness.** Known-bad states (twisted corner, flipped edge, wrong color count) are rejected with a specific reason.
- **Scrambler.** 100 random scrambles all produce solvable states.
- **Per-stage.** Each stage is tested against 20–50 random scrambles filtered through the preceding stages.
- **End-to-end solver.** `Solver` fully solves 50 random scrambles through all 7 stages.
- **Rendering mapping.** The flat-state → 3D sticker position map is tested for uniqueness, correct cubie counts, and center placement.

### Store tests (node environment)

The Zustand store (`src/store.ts`) has its own test file covering every action:

- Initial state is solved with an empty queue
- `scramble` produces a non-solved state, populates highlights, clears any pending queue
- `reset` returns to solved and clears queue + highlights
- `applyNextSolverStep` / `applyAllRemaining` correctly enqueue solver output
- `commitMove` applies the move, pops the queue, and recomputes highlights only when the queue drains (so mid-step highlights stay stable)
- `currentStep` returns null while animation is in progress, the solver step when idle

### Component tests (jsdom environment, React Testing Library)

`src/components/SidePanel.test.tsx` establishes the pattern:

```tsx
// @vitest-environment jsdom
import { render, screen, act, fireEvent } from '@testing-library/react';
```

Other component tests should opt into `jsdom` with the same directive at the top of the file. Engine tests stay on the default `node` environment for speed.

Key pattern: **Zustand state mutations outside a React event handler must be wrapped in `act()`** so React flushes renders synchronously. For example:

```tsx
render(<SidePanel />);
act(() => useApp.getState().scramble()); // flushes re-render
expect(screen.getByText(/placing:/i)).toBeInTheDocument();
```

The test config lives in `vite.config.ts` (the `test` section) and `vitest.setup.ts` imports `@testing-library/jest-dom/vitest` for matchers like `toBeInTheDocument()` and `toBeDisabled()`.

### Running tests

```bash
cd web
npm test           # headless run (all tests)
npm run test:watch # interactive
```

### What is *not* tested (and why)

- **`Cube3D.tsx`** — testing 3D scene graphs is genuinely painful (canvas mocking, deep r3f internals). Instead, the flat-state → 3D position mapping is covered in `engine/rendering.test.ts`, and animation correctness is verified manually in a browser. If a regression breaks rendering, it will be visually obvious.
- **Animation timing & ease curves** — tested by feel, not assertions.

## Extending the app

### Adding a new stage (e.g., CFOP F2L)

1. Create `engine/stages/fooStage.ts` with a `createFooStage(opts)` factory.
2. Implement `SolveStage.isComplete` and `SolveStage.nextStep`.
3. Add tests in `fooStage.test.ts`.
4. Register the factory in `engine/solver.ts` (or create a new `CFOPSolver` class).

### Supporting a new color scheme

Pass a custom `ColorScheme` to the solver:

```ts
const solver = new Solver({
  scheme: { U: 'white', D: 'yellow', F: 'red', R: 'blue', L: 'green', B: 'orange' },
});
```

### Integrating with a UI

The `StageStep.highlight` array contains sticker indices (0..53) that the UI should visually emphasize. The `moves` array can be played back with an animation system; see future UI documentation for how `react-three-fiber` consumes these.

## Cube input

### Manual entry (`ManualEntry`)

`<ManualEntry open onClose>` is a modal that hosts `<CubeNet>` — an unfolded 2D view of the cube in the standard cross layout (U on top, L/F/R/B in the middle row, D on the bottom). Each face is a 3×3 grid of clickable "sticker" buttons; clicking cycles the color through `U → R → F → D → L → B → U`. The six center stickers are disabled because they define the color scheme.

On submit, the modal runs the engine's `validate()` function (from `engine/cubies.ts`). If the state is solvable, `setCubeState(draft)` replaces the store state; if not, the modal shows the validator's human-readable reason and keeps itself open so the user can correct the entry.

The flow is decoupled from camera scan (Phase 4b) — both inputs ultimately converge on a `CubeState`, run through the same `validate()`, and land in the store via `setCubeState`.

## Roadmap

- ✅ **Phase 3:** Interactive 3D cube UI (react-three-fiber)
- ⚙️ **Phase 4:**
  - ✅ 4a — Manual color entry
  - ⏳ 4b — Camera scan (OpenCV.js / MediaPipe)
- **Phase 5:** Algorithm trainer with spaced repetition
- **Phase 6:** "Next N moves" hint mode
- **Phase 7:** SwiftUI macOS shell + polish

See the [commit history](../../commits/main) and [README.md](./README.md) for what's currently done vs. planned.

## Glossary

- **Sticker** — one of the 54 colored squares on the cube surface.
- **Cubie / cublet** — a physical corner, edge, or center piece (the cube has 8 corners + 12 edges + 6 centers = 26 cubies).
- **Face turn** — a 90° or 180° rotation of one of the six outer layers.
- **CW / CCW** — clockwise / counterclockwise, as seen looking **at that face from outside** the cube.
- **Cross** — the first-stage "plus" pattern on the bottom (four D-color edges + center).
- **F2L** — "first two layers," the combination of cross + corners + middle edges.
- **OLL** — "orient last layer," the stage where all U-face stickers point up. In the beginner's method this is stages 4 and 5 (yellow cross + yellow face).
- **PLL** — "permute last layer," positioning the now-oriented last-layer pieces. Stages 6 and 7.
- **Sexy move** — `R U R' U'`. A 6-move commutator whose repeated application cycles through corner orientations.
- **Sune** — `R U R' U R U2 R'`. The primary OLL-corner algorithm.
- **A-perm** — a PLL algorithm that cycles three corners, leaving the fourth fixed.
- **U-perm** — a PLL algorithm that cycles three edges.
- **Headlights** — two corners on the same face that share a color (telling you those two corners form a matched pair).
