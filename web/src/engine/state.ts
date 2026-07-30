// Cube state representation.
//
// We use a flat 54-sticker array. Faces are indexed in URFDLB order (the
// Kociemba-standard enumeration) so external tools can interop later.
//
// Each face is stored row-major (0..8) as seen when looking AT the face from
// outside the cube. Orientation conventions (which edge of a face borders which
// neighbor) are fixed as follows:
//
//   U face: oriented with B along the top row (U[0,1,2] border B[0,1,2]).
//           F borders the bottom row (U[6,7,8] border F[0,1,2]).
//   D face: oriented with F along the top row (D[0,1,2] border F[6,7,8]).
//           B borders the bottom row (D[6,7,8] border B[6,7,8]).
//   F, R, B, L: oriented with U on top (face[0,1,2] border U).
//       F: left col borders L[2,5,8]; right col borders R[0,3,6].
//       R: left col borders F[2,5,8]; right col borders B[6,3,0].
//       B: left col borders R[2,5,8]; right col borders L[6,3,0].
//       L: left col borders B[2,5,8]; right col borders F[0,3,6].
//
// These conventions are internal — the tests in moves.test.ts verify that they
// compose into physically-correct cube behavior (R^4 = solved, sexy^6 = solved,
// etc.). If a convention is ever changed, the tests must still pass.

export type Color = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export type CubeState = readonly Color[]; // length 54

export const FACE_SIZE = 9;
export const NUM_STICKERS = 54;

// Base indices for each face in the flat array.
export const U = 0;
export const R = 9;
export const F = 18;
export const D = 27;
export const L = 36;
export const B = 45;

export const FACE_BASES = { U, R, F, D, L, B } as const;
export type Face = keyof typeof FACE_BASES;

export const SOLVED: CubeState = Object.freeze([
  ...Array<Color>(FACE_SIZE).fill('U'),
  ...Array<Color>(FACE_SIZE).fill('R'),
  ...Array<Color>(FACE_SIZE).fill('F'),
  ...Array<Color>(FACE_SIZE).fill('D'),
  ...Array<Color>(FACE_SIZE).fill('L'),
  ...Array<Color>(FACE_SIZE).fill('B'),
]);

export function isSolved(state: CubeState): boolean {
  for (let i = 0; i < NUM_STICKERS; i++) {
    if (state[i] !== SOLVED[i]) return false;
  }
  return true;
}

export function equals(a: CubeState, b: CubeState): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function clone(state: CubeState): Color[] {
  return state.slice();
}

// Get the color at a given face + local position (0..8).
export function sticker(state: CubeState, face: Face, pos: number): Color {
  return state[FACE_BASES[face] + pos];
}
