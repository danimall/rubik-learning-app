// Cubie-level decoding of a flat sticker state.
//
// 8 corners, 12 edges. Each cubie has an identity (which cubie is at this
// slot) and an orientation (how it's twisted/flipped relative to solved).
//
// Corner orientation: 0 = U/D sticker faces U or D; 1 = one CW twist; 2 = two.
// Edge orientation: 0 = "good" (can be solved without F/B quarter turns);
//                   1 = flipped.
//
// Solvability requires:
//   - sum(corner orientations) ≡ 0 (mod 3)
//   - sum(edge orientations) ≡ 0 (mod 2)
//   - parity(corner permutation) == parity(edge permutation)

import type { Color, CubeState } from './state';
import { FACE_BASES } from './state';

// Each slot is defined by the sticker indices of its facelets, listed in a
// canonical order. For corners: (U/D, clockwise-neighbor, next). For edges:
// (U/D if applicable, otherwise F/B, then the other).

// Corner slots, in fixed enumeration order 0..7.
// Order: URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB
// Each entry lists the three sticker indices of that corner, with the first
// being the sticker that is "up" or "down" in the solved state (used for
// orientation).
export const CORNER_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  // URF: U[8], R[0], F[2]
  [FACE_BASES.U + 8, FACE_BASES.R + 0, FACE_BASES.F + 2],
  // UFL: U[6], F[0], L[2]
  [FACE_BASES.U + 6, FACE_BASES.F + 0, FACE_BASES.L + 2],
  // ULB: U[0], L[0], B[2]
  [FACE_BASES.U + 0, FACE_BASES.L + 0, FACE_BASES.B + 2],
  // UBR: U[2], B[0], R[2]
  [FACE_BASES.U + 2, FACE_BASES.B + 0, FACE_BASES.R + 2],
  // DFR: D[2], F[8], R[6]
  [FACE_BASES.D + 2, FACE_BASES.F + 8, FACE_BASES.R + 6],
  // DLF: D[0], L[8], F[6]
  [FACE_BASES.D + 0, FACE_BASES.L + 8, FACE_BASES.F + 6],
  // DBL: D[6], B[8], L[6]
  [FACE_BASES.D + 6, FACE_BASES.B + 8, FACE_BASES.L + 6],
  // DRB: D[8], R[8], B[6]
  [FACE_BASES.D + 8, FACE_BASES.R + 8, FACE_BASES.B + 6],
];

// Each corner cubie has a canonical color triple (U/D first, matching slot
// order above).
export const CORNER_COLORS: ReadonlyArray<readonly [Color, Color, Color]> = [
  ['U', 'R', 'F'], // URF
  ['U', 'F', 'L'], // UFL
  ['U', 'L', 'B'], // ULB
  ['U', 'B', 'R'], // UBR
  ['D', 'F', 'R'], // DFR
  ['D', 'L', 'F'], // DLF
  ['D', 'B', 'L'], // DBL
  ['D', 'R', 'B'], // DRB
];

// Edge slots, in enumeration order 0..11.
// Order: UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR
// First sticker is the "orientation reference" facelet (U/D if applicable,
// otherwise F/B).
export const EDGE_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [FACE_BASES.U + 5, FACE_BASES.R + 1], // UR
  [FACE_BASES.U + 7, FACE_BASES.F + 1], // UF
  [FACE_BASES.U + 3, FACE_BASES.L + 1], // UL
  [FACE_BASES.U + 1, FACE_BASES.B + 1], // UB
  [FACE_BASES.D + 5, FACE_BASES.R + 7], // DR
  [FACE_BASES.D + 1, FACE_BASES.F + 7], // DF
  [FACE_BASES.D + 3, FACE_BASES.L + 7], // DL
  [FACE_BASES.D + 7, FACE_BASES.B + 7], // DB
  [FACE_BASES.F + 5, FACE_BASES.R + 3], // FR
  [FACE_BASES.F + 3, FACE_BASES.L + 5], // FL
  [FACE_BASES.B + 5, FACE_BASES.L + 3], // BL
  [FACE_BASES.B + 3, FACE_BASES.R + 5], // BR
];

export const EDGE_COLORS: ReadonlyArray<readonly [Color, Color]> = [
  ['U', 'R'],
  ['U', 'F'],
  ['U', 'L'],
  ['U', 'B'],
  ['D', 'R'],
  ['D', 'F'],
  ['D', 'L'],
  ['D', 'B'],
  ['F', 'R'],
  ['F', 'L'],
  ['B', 'L'],
  ['B', 'R'],
];

export type CubieDecoding = {
  cornerPerm: readonly number[]; // cornerPerm[slot] = which cubie is here (0..7)
  cornerOri: readonly number[]; // 0, 1, or 2
  edgePerm: readonly number[]; // edgePerm[slot] = which cubie is here (0..11)
  edgeOri: readonly number[]; // 0 or 1
};

function findCornerCubie(triple: readonly Color[]): number {
  // Match the color set (unordered) to one of the 8 canonical corners.
  const sorted = [...triple].sort().join('');
  for (let i = 0; i < CORNER_COLORS.length; i++) {
    if ([...CORNER_COLORS[i]].sort().join('') === sorted) return i;
  }
  return -1;
}

function findEdgeCubie(pair: readonly Color[]): number {
  const sorted = [...pair].sort().join('');
  for (let i = 0; i < EDGE_COLORS.length; i++) {
    if ([...EDGE_COLORS[i]].sort().join('') === sorted) return i;
  }
  return -1;
}

export function decode(state: CubeState): CubieDecoding | null {
  const cornerPerm: number[] = [];
  const cornerOri: number[] = [];
  for (let slot = 0; slot < 8; slot++) {
    const [i0, i1, i2] = CORNER_SLOTS[slot];
    const triple = [state[i0], state[i1], state[i2]];
    const cubie = findCornerCubie(triple);
    if (cubie === -1) return null;
    // Orientation: find where U or D sits in the triple (position 0, 1, or 2).
    const udIdx = triple.findIndex((c) => c === 'U' || c === 'D');
    if (udIdx === -1) return null;
    cornerPerm.push(cubie);
    cornerOri.push(udIdx);
  }

  const edgePerm: number[] = [];
  const edgeOri: number[] = [];
  for (let slot = 0; slot < 12; slot++) {
    const [i0, i1] = EDGE_SLOTS[slot];
    const pair = [state[i0], state[i1]];
    const cubie = findEdgeCubie(pair);
    if (cubie === -1) return null;
    // Edge orientation rule (Reid/standard): an edge is "good" (0) if its
    // U/D sticker (or F/B sticker for middle-layer edges) is on the U/D face
    // (or F/B face) in the current position. Concretely: the first facelet
    // of the slot should hold the first color of the cubie's canonical pair
    // for orientation 0.
    const expectedFirst = EDGE_COLORS[cubie][0];
    edgePerm.push(cubie);
    edgeOri.push(pair[0] === expectedFirst ? 0 : 1);
  }

  return { cornerPerm, cornerOri, edgePerm, edgeOri };
}

function permutationParity(perm: readonly number[]): 0 | 1 {
  // Count inversions mod 2.
  let count = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) count++;
    }
  }
  return (count % 2) as 0 | 1;
}

export type ValidationResult =
  | { ok: true }
  | { ok: false; reason: string };

export function validate(state: CubeState): ValidationResult {
  if (state.length !== 54) return { ok: false, reason: 'Wrong length' };

  // Each color must appear exactly 9 times.
  const counts: Partial<Record<Color, number>> = {};
  for (const c of state) counts[c] = (counts[c] ?? 0) + 1;
  for (const c of ['U', 'D', 'L', 'R', 'F', 'B'] as const) {
    if (counts[c] !== 9) {
      return { ok: false, reason: `Color ${c} appears ${counts[c] ?? 0} times (expected 9)` };
    }
  }

  // Centers must be their canonical color (centers never move on a physical cube).
  const centers: Array<[Color, number]> = [
    ['U', FACE_BASES.U + 4],
    ['R', FACE_BASES.R + 4],
    ['F', FACE_BASES.F + 4],
    ['D', FACE_BASES.D + 4],
    ['L', FACE_BASES.L + 4],
    ['B', FACE_BASES.B + 4],
  ];
  for (const [color, idx] of centers) {
    if (state[idx] !== color) {
      return { ok: false, reason: `Center at index ${idx} is ${state[idx]}, expected ${color}` };
    }
  }

  const dec = decode(state);
  if (!dec) return { ok: false, reason: 'Sticker triple/pair does not match any valid cubie' };

  // Every cubie must appear exactly once.
  const cornerSeen = new Set(dec.cornerPerm);
  if (cornerSeen.size !== 8) return { ok: false, reason: 'Duplicate or missing corner cubie' };
  const edgeSeen = new Set(dec.edgePerm);
  if (edgeSeen.size !== 12) return { ok: false, reason: 'Duplicate or missing edge cubie' };

  // Corner orientation sum ≡ 0 (mod 3).
  const coriSum = dec.cornerOri.reduce((a, b) => a + b, 0) % 3;
  if (coriSum !== 0) {
    return { ok: false, reason: `Corner orientation sum = ${coriSum} (mod 3); expected 0 (a single corner is twisted)` };
  }

  // Edge orientation sum ≡ 0 (mod 2).
  const eoriSum = dec.edgeOri.reduce((a, b) => a + b, 0) % 2;
  if (eoriSum !== 0) {
    return { ok: false, reason: 'Odd number of flipped edges (one edge is flipped)' };
  }

  // Permutation parity must match.
  if (permutationParity(dec.cornerPerm) !== permutationParity(dec.edgePerm)) {
    return { ok: false, reason: 'Two pieces are swapped (permutation parity mismatch)' };
  }

  return { ok: true };
}
