// Face-turn primitives.
//
// Each of the six face turns (U, R, F, D, L, B) is defined as a *cycle list*:
// - One 4-cycle of the stickers on the face itself (rotating the face 90° CW
//   when viewed from outside).
// - Four 4-cycles of the side-strip stickers that move between adjacent faces.
//
// A 90° CW turn is implemented by applying the cycles in their declared order.
// We derive CCW (prime) and 180° variants by re-applying.

import {
  type CubeState,
  type Color,
  type Face,
  FACE_BASES,
  U,
  R,
  F,
  D,
  L,
  B,
  clone,
} from './state';

// A Cycle is a list of sticker indices a→b→c→d. Applying it CW places
// the color from a into b, b into c, c into d, d into a.
type Cycle = readonly [number, number, number, number];

type FaceTurn = {
  face: Face;
  // Rotating the face itself (two 4-cycles: corners and edges of that face).
  faceCycles: readonly Cycle[];
  // Stickers on adjacent faces that ride along (four 4-cycles: three columns
  // of three stickers each, grouped by position within the strip).
  sideCycles: readonly Cycle[];
};

// The 8 positions on a face are numbered row-major:
//   0 1 2
//   3 4 5
//   6 7 8
// A 90° CW rotation of the face permutes:
//   corners: 0 → 2 → 8 → 6 → 0
//   edges:   1 → 5 → 7 → 3 → 1
function faceSelfCycles(baseIdx: number): readonly Cycle[] {
  return [
    [baseIdx + 0, baseIdx + 2, baseIdx + 8, baseIdx + 6],
    [baseIdx + 1, baseIdx + 5, baseIdx + 7, baseIdx + 3],
  ];
}

// Helper: build three parallel 4-cycles from four strips of three stickers.
// Each strip is listed in the order the turn advances. strip1 → strip2 → strip3
// → strip4 → strip1.
function stripCycles(
  s1: readonly [number, number, number],
  s2: readonly [number, number, number],
  s3: readonly [number, number, number],
  s4: readonly [number, number, number],
): readonly Cycle[] {
  return [
    [s1[0], s2[0], s3[0], s4[0]],
    [s1[1], s2[1], s3[1], s4[1]],
    [s1[2], s2[2], s3[2], s4[2]],
  ];
}

// Side-strip definitions for each face turn. A CW turn advances strip1 → strip2
// → strip3 → strip4 → strip1. Correctness is pinned by the identities in
// moves.test.ts and the adjacent/opposite commutator tests in debug.test.ts.

const U_SIDES = stripCycles(
  // U CW (as seen from above): top strips cycle B → R → F → L → B.
  [FACE_BASES.B + 0, FACE_BASES.B + 1, FACE_BASES.B + 2],
  [FACE_BASES.R + 0, FACE_BASES.R + 1, FACE_BASES.R + 2],
  [FACE_BASES.F + 0, FACE_BASES.F + 1, FACE_BASES.F + 2],
  [FACE_BASES.L + 0, FACE_BASES.L + 1, FACE_BASES.L + 2],
);

const D_SIDES = stripCycles(
  // D CW (as seen from below): bottom strips cycle F → R → B → L → F.
  [FACE_BASES.F + 6, FACE_BASES.F + 7, FACE_BASES.F + 8],
  [FACE_BASES.R + 6, FACE_BASES.R + 7, FACE_BASES.R + 8],
  [FACE_BASES.B + 6, FACE_BASES.B + 7, FACE_BASES.B + 8],
  [FACE_BASES.L + 6, FACE_BASES.L + 7, FACE_BASES.L + 8],
);

const F_SIDES = stripCycles(
  // F CW (looking at front from outside):
  //   U-bottom-row  → R-left-col  → D-top-row(reversed) → L-right-col(reversed) → U-bottom-row
  // U bottom row:   U[6], U[7], U[8]
  // R left col:     R[0], R[3], R[6]
  // D top row rev:  D[2], D[1], D[0]
  // L right col rev:L[8], L[5], L[2]
  [FACE_BASES.U + 6, FACE_BASES.U + 7, FACE_BASES.U + 8],
  [FACE_BASES.R + 0, FACE_BASES.R + 3, FACE_BASES.R + 6],
  [FACE_BASES.D + 2, FACE_BASES.D + 1, FACE_BASES.D + 0],
  [FACE_BASES.L + 8, FACE_BASES.L + 5, FACE_BASES.L + 2],
);

const B_SIDES = stripCycles(
  // B CW (looking at back from outside, i.e. from behind the cube):
  //   U-top-row(reversed) → L-left-col → D-bottom-row → R-right-col(reversed) → U-top-row(reversed)
  [FACE_BASES.U + 2, FACE_BASES.U + 1, FACE_BASES.U + 0],
  [FACE_BASES.L + 0, FACE_BASES.L + 3, FACE_BASES.L + 6],
  [FACE_BASES.D + 6, FACE_BASES.D + 7, FACE_BASES.D + 8],
  [FACE_BASES.R + 8, FACE_BASES.R + 5, FACE_BASES.R + 2],
);

const R_SIDES = stripCycles(
  // R CW: U-right → B-near-R → D-right → F-right → U-right.
  [FACE_BASES.U + 2, FACE_BASES.U + 5, FACE_BASES.U + 8],
  [FACE_BASES.B + 6, FACE_BASES.B + 3, FACE_BASES.B + 0],
  [FACE_BASES.D + 2, FACE_BASES.D + 5, FACE_BASES.D + 8],
  [FACE_BASES.F + 2, FACE_BASES.F + 5, FACE_BASES.F + 8],
);

const L_SIDES = stripCycles(
  // L CW: U-left → F-left → D-left → B-near-L → U-left.
  [FACE_BASES.U + 0, FACE_BASES.U + 3, FACE_BASES.U + 6],
  [FACE_BASES.F + 0, FACE_BASES.F + 3, FACE_BASES.F + 6],
  [FACE_BASES.D + 0, FACE_BASES.D + 3, FACE_BASES.D + 6],
  [FACE_BASES.B + 8, FACE_BASES.B + 5, FACE_BASES.B + 2],
);

// Registry of the six CW face turns.
const FACE_TURNS: Record<Face, FaceTurn> = {
  U: { face: 'U', faceCycles: faceSelfCycles(U), sideCycles: U_SIDES },
  D: { face: 'D', faceCycles: faceSelfCycles(D), sideCycles: D_SIDES },
  F: { face: 'F', faceCycles: faceSelfCycles(F), sideCycles: F_SIDES },
  B: { face: 'B', faceCycles: faceSelfCycles(B), sideCycles: B_SIDES },
  R: { face: 'R', faceCycles: faceSelfCycles(R), sideCycles: R_SIDES },
  L: { face: 'L', faceCycles: faceSelfCycles(L), sideCycles: L_SIDES },
};

// Apply a single 4-cycle in CW direction: a → b → c → d → a.
// The color previously at `a` goes to `b`, etc.
function applyCycleCW(arr: Color[], c: Cycle): void {
  const [a, b, cc, d] = c;
  const tmp = arr[d];
  arr[d] = arr[cc];
  arr[cc] = arr[b];
  arr[b] = arr[a];
  arr[a] = tmp;
}

function applyCycleCCW(arr: Color[], c: Cycle): void {
  const [a, b, cc, d] = c;
  const tmp = arr[a];
  arr[a] = arr[b];
  arr[b] = arr[cc];
  arr[cc] = arr[d];
  arr[d] = tmp;
}

function applyCycle180(arr: Color[], c: Cycle): void {
  const [a, b, cc, d] = c;
  [arr[a], arr[cc]] = [arr[cc], arr[a]];
  [arr[b], arr[d]] = [arr[d], arr[b]];
}

export type Direction = 'CW' | 'CCW' | '180';

export type Move = {
  face: Face;
  direction: Direction;
};

export function applyMove(state: CubeState, move: Move): CubeState {
  const out = clone(state);
  const turn = FACE_TURNS[move.face];
  const apply =
    move.direction === 'CW'
      ? applyCycleCW
      : move.direction === 'CCW'
        ? applyCycleCCW
        : applyCycle180;
  for (const c of turn.faceCycles) apply(out, c);
  for (const c of turn.sideCycles) apply(out, c);
  return out;
}

export function applyMoves(state: CubeState, moves: readonly Move[]): CubeState {
  let s = state;
  for (const m of moves) s = applyMove(s, m);
  return s;
}

// Notation parser: "R U R' U'" → Move[]
// Accepts: U, U', U2, U2', etc. Whitespace-separated or comma-separated.
const MOVE_RE = /^([URFDLB])(2?)('?)$/;

export function parseMove(token: string): Move {
  const m = MOVE_RE.exec(token);
  if (!m) throw new Error(`Invalid move token: "${token}"`);
  const face = m[1] as Face;
  const half = m[2] === '2';
  const prime = m[3] === "'";
  const direction: Direction = half ? '180' : prime ? 'CCW' : 'CW';
  return { face, direction };
}

export function parseMoves(notation: string): Move[] {
  return notation
    .split(/[\s,]+/)
    .filter((t) => t.length > 0)
    .map(parseMove);
}

export function formatMove(m: Move): string {
  const suffix = m.direction === 'CW' ? '' : m.direction === 'CCW' ? "'" : '2';
  return m.face + suffix;
}

export function formatMoves(moves: readonly Move[]): string {
  return simplifyMoves(moves).map(formatMove).join(' ');
}

/**
 * Collapse consecutive same-face moves into their canonical form.
 * E.g., [U, U] → [U2], [U, U'] → [], [U2, U2] → [], [U, U2] → [U'].
 * Applied only at format time; the raw Move[] from stages stays as-is so
 * internal step counting and serialization are unchanged.
 */
export function simplifyMoves(moves: readonly Move[]): Move[] {
  const out: Move[] = [];
  const netFor = (dir: Direction) => (dir === 'CW' ? 1 : dir === 'CCW' ? -1 : 2);
  const dirFor = (n: number): Direction | null => {
    const m = ((n % 4) + 4) % 4;
    if (m === 0) return null;
    if (m === 1) return 'CW';
    if (m === 2) return '180';
    return 'CCW';
  };
  for (const move of moves) {
    const last = out[out.length - 1];
    if (last && last.face === move.face) {
      const net = netFor(last.direction) + netFor(move.direction);
      out.pop();
      const d = dirFor(net);
      if (d) out.push({ face: move.face, direction: d });
    } else {
      out.push(move);
    }
  }
  return out;
}

export function inverseMove(m: Move): Move {
  const direction: Direction =
    m.direction === 'CW' ? 'CCW' : m.direction === 'CCW' ? 'CW' : '180';
  return { face: m.face, direction };
}

export function inverseMoves(moves: readonly Move[]): Move[] {
  return moves.slice().reverse().map(inverseMove);
}
