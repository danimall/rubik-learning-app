# Rubik's Cube Learning App

An interactive app that teaches you to solve a Rubik's cube using the beginner's layer-by-layer method — not just by dictating moves, but by **explaining the reasoning** behind every turn and reinforcing each algorithm with mnemonics you can actually remember.

> **Status:** active development. The interactive cube, step-by-step solver,
> manual color entry, and validation flow are implemented and tested.

## What makes this different

Most cube solvers tell you *what* to do. This one tells you *why*:

- Every suggested move sequence comes with a plain-English explanation of which piece is being placed, where it's going, and why the algorithm works.
- Well-known patterns ("sexy move", "sune", "headlights", "right insert / left insert") are labeled by name with the mnemonic that speedcubers actually use.
- When your cube state matches a canonical beginner case, the app tells you. When it doesn't, the app explains the optimized path it found for your specific situation.
- Pedagogy follows the classic layer-by-layer method so you can always match what you're seeing on the screen to what a book or YouTube tutorial would teach.

## The beginner's method, built in

The app guides you through all 7 stages of the beginner's solve:

1. **White cross** — four white edges on the bottom, matching side centers
2. **White corners** — first layer complete, using the "sexy move" (R U R' U')
3. **Middle layer edges** — "right-insert" and "left-insert" algorithms
4. **Yellow cross** — F R U R' U' F', working from dot → L → line → cross
5. **Yellow face** — Sune (R U R' U R U2 R'), applied 1–3 times
6. **Corner positions** — A-perm (R' F R' B2 R F' R' B2 R2)
7. **Edge positions** — Ua/Ub perms to finish

## What works today

- ✅ **Interactive 3D cube** — drag to rotate the camera, scramble, animated face turns
- ✅ **Guided solver** — step through the full 7-stage beginner solve with reasoning, mnemonics, and highlighted target pieces
- ✅ **Manual color entry** — click-to-cycle 2D cube net with solvability validation
- ✅ **Stable progress indicator** — stage view doesn't regress during multi-move animations

## Planned features

- **Camera scan** (webcam + color detection) to auto-populate the cube from your real cube's state
- **Algorithm trainer** — flashcard drills for OLL/PLL recognition with spaced repetition
- **"Next N moves" hints** — pick how much hand-holding you want
- **SwiftUI macOS shell** — runs as a native Mac app via WKWebView

## Tech stack

- **Web app:** React + TypeScript + Vite
- **3D rendering:** Three.js via `@react-three/fiber` and `@react-three/drei`
- **State:** Zustand
- **Testing:** Vitest
- **macOS shell:** SwiftUI + WKWebView (planned)

## Project layout

```
rubik/
├── web/                    # Vite + React + TS app
│   └── src/
│       └── engine/         # Pure-TS cube library, no React deps
│           ├── state.ts    # 54-sticker flat cube state
│           ├── moves.ts    # 18 face turns + notation parser
│           ├── cubies.ts   # Cubie-level decoder + validator
│           ├── scramble.ts # Random-move scrambler
│           ├── colorScheme.ts
│           ├── solver.ts   # Composes all 7 stages
│           └── stages/     # Teaching stages
│               ├── types.ts
│               ├── search.ts
│               ├── whiteCross.ts
│               ├── whiteCorners.ts
│               ├── middleEdges.ts
│               ├── yellowCross.ts
│               ├── yellowFace.ts
│               ├── cornerPerm.ts
│               └── edgePerm.ts
├── DOCS.md                 # Architecture & API reference
└── README.md
```

## Getting started

Use Node.js 22 LTS (22.13 or newer) or Node.js 24+.

```bash
cd web
npm ci
npm run dev       # start the dev server
npm test          # run the engine test suite
npm run lint      # run static analysis
npm run build     # create a production build
```

## Testing

103 tests across 17 files, split across engine, store, and components.

**Engine (13 files, 66 tests):**

- All 18 face-turn primitives (R4 = identity, opposite faces commute, etc.)
- Classic algorithm identities (sexy move ×6, T-perm ×2, Y-perm ×2)
- Scramble validity and round-trip inverses
- Cubie-level decoder and the solvability validator
- Every solve stage from random scrambles
- End-to-end: 50 random scrambles fully solved through all 7 stages

**Store (19 tests):** every Zustand action — scramble, reset, commitMove, applyAllRemaining, setCubeState, the highlight-recompute logic, and the progress-snapshot regression (no stage rewinds during multi-move animations).

**Components (18 tests):** `<SidePanel />`, `<CubeNet />`, and `<ManualEntry />` via React Testing Library + jsdom, covering stage progress, button enable/disable, sticker color cycling, and solvability validation.

Run them with:

```bash
npm test
```

## Documentation

For a deeper dive into the engine architecture, cube state representation, pedagogy design decisions, and how to extend the app, see [DOCS.md](./DOCS.md).

## License

Released under the [MIT License](./LICENSE).

## Trademark notice

This is an independent educational project and is not affiliated with,
endorsed by, or sponsored by Spin Master or the Rubik's brand. “Rubik's” and
“Rubik's Cube” are trademarks of their respective owners.

## Security

Please report vulnerabilities using the process in
[SECURITY.md](./SECURITY.md).
