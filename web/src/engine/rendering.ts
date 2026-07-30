// Mapping from flat sticker state to 3D-renderable cubie data.
//
// The 3D scene renders 27 cubies in a 3×3×3 grid at integer positions
// (x, y, z) ∈ {-1, 0, 1}^3. For each visible sticker on a cubie we need to
// know (a) which flat-state index it maps to, and (b) which outward face it
// sits on. The UI then colors each sticker based on the current CubeState.
//
// Coordinate conventions for the 3D scene:
//   +Y = up (U face),  -Y = down (D face)
//   +Z = front (F face), -Z = back (B face)
//   +X = right (R face), -X = left (L face)
//
// Within a face, we need to consistently map the 3×3 sticker grid (indices 0..8
// in state.ts) to 3D positions. The sticker state is row-major as viewed from
// outside the cube (see state.ts comments). The mapping below encodes those
// conventions.

import type { CubeState } from './state';
import { FACE_BASES } from './state';

export type Axis = 'x' | 'y' | 'z';
export type FaceDir = 'U' | 'D' | 'F' | 'B' | 'R' | 'L';

export type StickerPlacement = {
  /** Cubie position in the 3×3×3 grid, each coordinate in {-1, 0, 1}. */
  cubie: readonly [number, number, number];
  /** Which outward face this sticker sits on. */
  face: FaceDir;
  /** Index into the CubeState array for this sticker. */
  stickerIndex: number;
};

/**
 * Enumerate the 54 stickers with their 3D position and flat-state index.
 * The UI iterates over these to render visible squares on each cubie.
 */
export const STICKER_PLACEMENTS: readonly StickerPlacement[] = (() => {
  const out: StickerPlacement[] = [];

  // U face (y = +1). Indices 0..8, row-major viewed from above with B on top.
  //   U[0,1,2]: back row   (z = -1), left→right (x = -1, 0, +1)
  //   U[3,4,5]: middle row (z =  0)
  //   U[6,7,8]: front row  (z = +1)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push({
        cubie: [c - 1, 1, r - 1],
        face: 'U',
        stickerIndex: FACE_BASES.U + r * 3 + c,
      });
    }
  }

  // D face (y = -1). Indices 0..8, row-major viewed from BELOW with F on top.
  //   D[0,1,2]: front row  (z = +1)
  //   D[3,4,5]: middle row (z =  0)
  //   D[6,7,8]: back row   (z = -1)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push({
        cubie: [c - 1, -1, 1 - r],
        face: 'D',
        stickerIndex: FACE_BASES.D + r * 3 + c,
      });
    }
  }

  // F face (z = +1). Viewed with U on top.
  //   F[0,1,2]: top row    (y = +1), left→right (x = -1, 0, +1)
  //   F[3,4,5]: middle row (y =  0)
  //   F[6,7,8]: bottom row (y = -1)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push({
        cubie: [c - 1, 1 - r, 1],
        face: 'F',
        stickerIndex: FACE_BASES.F + r * 3 + c,
      });
    }
  }

  // B face (z = -1). Viewed with U on top BUT from behind the cube.
  //   B[0,1,2]: top row, left→right as seen from behind ⇒ x = +1, 0, -1 in world coords.
  //   B[6,7,8]: bottom row, left→right as seen from behind.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push({
        cubie: [1 - c, 1 - r, -1],
        face: 'B',
        stickerIndex: FACE_BASES.B + r * 3 + c,
      });
    }
  }

  // R face (x = +1). Viewed with U on top, from the right side of the cube.
  //   R[0,1,2]: top row, left→right as seen from the right ⇒ z goes +1 (F) to -1 (B).
  //   R[6,7,8]: bottom row.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push({
        cubie: [1, 1 - r, 1 - c],
        face: 'R',
        stickerIndex: FACE_BASES.R + r * 3 + c,
      });
    }
  }

  // L face (x = -1). Viewed with U on top, from the left side of the cube.
  //   L[0,1,2]: top row, left→right as seen from the left ⇒ z goes -1 (B) to +1 (F).
  //   L[6,7,8]: bottom row.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push({
        cubie: [-1, 1 - r, c - 1],
        face: 'L',
        stickerIndex: FACE_BASES.L + r * 3 + c,
      });
    }
  }

  return out;
})();

/** Enumerate the 26 visible cubie positions (all except the invisible center). */
export const CUBIE_POSITIONS: ReadonlyArray<readonly [number, number, number]> = (() => {
  const out: Array<[number, number, number]> = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        out.push([x, y, z]);
      }
    }
  }
  return out;
})();

/** Group placements by cubie position for per-cubie rendering. */
export function placementsByCubie(
  state: CubeState,
): Map<string, Array<{ face: FaceDir; color: string }>> {
  const out = new Map<string, Array<{ face: FaceDir; color: string }>>();
  for (const p of STICKER_PLACEMENTS) {
    const key = cubieKey(p.cubie);
    let arr = out.get(key);
    if (!arr) {
      arr = [];
      out.set(key, arr);
    }
    arr.push({ face: p.face, color: state[p.stickerIndex] });
  }
  return out;
}

export function cubieKey(p: readonly [number, number, number]): string {
  return `${p[0]},${p[1]},${p[2]}`;
}

/** The outward normal direction for each face, in world-space axes. */
export const FACE_NORMAL: Record<FaceDir, readonly [number, number, number]> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
  R: [1, 0, 0],
  L: [-1, 0, 0],
};
