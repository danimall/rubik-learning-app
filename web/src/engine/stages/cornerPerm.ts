// Stage 6: permute the last-layer corners (OLL corners already oriented from
// stage 5, so we only need to move them around).
//
// Goal: each U-layer corner is in its home position. Orientation is already
// correct (preserved: all corners' U-stickers face up). Permutation must become
// identity.
//
// Case recognition: look at the top-layer corners from the side. A "headlight"
// is two corners on one side that share the same side-color — meaning those
// two corners belong on that side. After OLL-corners, one of three things is
// true:
//   (a) all 4 corners are already home (done)
//   (b) exactly one pair of opposite sides has headlights — one side has a
//       solved pair, the other 3 sides each have two mismatched corners.
//       This is the standard A-perm case, solvable with one alg application
//       after a U-alignment.
//   (c) no headlights on any side — "E-perm" case (diagonal swap), needs one
//       application of the alg from any U-alignment which shifts to case (b),
//       then one more application to finish.
//
// Algorithm: A-perm (Aa) = R' F R' B2 R F' R' B2 R2. This cycles three corners
// CCW when executed with the solved pair (headlights) in the back.
//
// Strategy: if case (a), done. Otherwise try each of the 4 U-alignments and
// each of 1 or 2 A-perm applications until the corners are home.

import type { CubeState } from '../state';
import { decode } from '../cubies';
import { applyMoves, parseMoves, formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import type { SolveStage, StageStep } from './types';

const A_PERM = parseMoves("R' F R' B2 R F' R' B2 R2");

function cornersPermuted(state: CubeState): boolean {
  const dec = decode(state);
  if (!dec) return false;
  // All 4 top corners must be in their home slot AND correctly oriented.
  // But orientation is already handled by stage 5; we check both to be safe.
  for (let slot = 0; slot <= 3; slot++) {
    if (dec.cornerPerm[slot] !== slot || dec.cornerOri[slot] !== 0) return false;
  }
  return true;
}

function uMoves(n: number): Move[] {
  n = ((n % 4) + 4) % 4;
  if (n === 0) return [];
  if (n === 1) return parseMoves('U');
  if (n === 2) return parseMoves('U2');
  return parseMoves("U'");
}

// Find the sequence of (U-turn prefix) + (A-perm) [× 1, 2, or 3] that solves.
// The diagonal-swap (E-perm) case can require 3 A-perms separated by U-turns.
function findSolution(state: CubeState): Move[] | null {
  for (let u1 = 0; u1 < 4; u1++) {
    const attempt1 = [...uMoves(u1), ...A_PERM];
    if (cornersPermuted(applyMoves(state, attempt1))) return attempt1;
  }
  for (let u1 = 0; u1 < 4; u1++) {
    for (let u2 = 0; u2 < 4; u2++) {
      const attempt2 = [...uMoves(u1), ...A_PERM, ...uMoves(u2), ...A_PERM];
      if (cornersPermuted(applyMoves(state, attempt2))) return attempt2;
    }
  }
  for (let u1 = 0; u1 < 4; u1++) {
    for (let u2 = 0; u2 < 4; u2++) {
      for (let u3 = 0; u3 < 4; u3++) {
        const attempt3 = [
          ...uMoves(u1), ...A_PERM,
          ...uMoves(u2), ...A_PERM,
          ...uMoves(u3), ...A_PERM,
        ];
        if (cornersPermuted(applyMoves(state, attempt3))) return attempt3;
      }
    }
  }
  return null;
}

// Detect whether any side has "headlights" — two corners on the same side
// sharing a color. The side stickers of U-layer corners are at well-known
// indices.
function sideWithHeadlights(state: CubeState): number | null {
  // Side-face U-layer corner stickers (for F, R, B, L respectively):
  //   F: F[0] (UFL), F[2] (URF)
  //   R: R[0] (URF), R[2] (UBR)
  //   B: B[0] (UBR), B[2] (ULB)
  //   L: L[0] (ULB), L[2] (UFL)
  const pairs = [
    { face: 'F', a: 18 + 0, b: 18 + 2 },
    { face: 'R', a: 9 + 0, b: 9 + 2 },
    { face: 'B', a: 45 + 0, b: 45 + 2 },
    { face: 'L', a: 36 + 0, b: 36 + 2 },
  ];
  for (let i = 0; i < pairs.length; i++) {
    if (state[pairs[i].a] === state[pairs[i].b]) return i;
  }
  return null;
}

export type CornerPermOptions = {
  scheme?: ColorScheme;
};

export function createCornerPermStage(opts: CornerPermOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'corner-permutation',
    name: 'Top corner positions',
    description: `Put the top corners in their correct slots. They're all oriented correctly already (${scheme.U} on top), so we just need to cycle them around. One algorithm — A-perm: R' F R' B2 R F' R' B2 R2 — handles every case in one or two applications.`,

    isComplete(state: CubeState): boolean {
      return cornersPermuted(state);
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const solution = findSolution(state);
      if (!solution) {
        // Fallback: single A-perm with no alignment, next step will re-classify.
        const moves = A_PERM.slice();
        return {
          moves,
          targetPiece: `top corners`,
          caseName: 'unusual corner permutation — applying A-perm to simplify',
          reason: `The corner permutation doesn't match a standard case we can solve in two A-perms. Applying one A-perm unaligned (${formatMoves(moves)}) will shift the corners into a recognisable case for the next step.`,
          mnemonic: `A-perm = R' F R' B2 R F' R' B2 R2`,
          highlight: [0, 2, 6, 8],
        };
      }

      const sideIdx = sideWithHeadlights(state);
      const sideName = sideIdx !== null ? ['front', 'right', 'back', 'left'][sideIdx] : null;
      const oneApplication = solution.length <= A_PERM.length + 2;
      const notation = formatMoves(solution);

      let reason: string;
      let caseName: string;
      if (sideName !== null && oneApplication) {
        caseName = `headlights on the ${sideName} — one A-perm aligned cycles the other three corners`;
        reason = `You have "headlights" on the ${sideName} — the two corners on that side share a color, meaning they're already a matched pair and the other three corners need to cycle. Rotate U so the headlights sit in the back (rotating brings the solved pair behind you), then A-perm (R' F R' B2 R F' R' B2 R2) cycles the other three corners into place. Moves: ${notation}.`;
      } else if (oneApplication) {
        caseName = `one A-perm from this alignment solves the corners`;
        reason = `Applying the A-perm alg from a specific U-alignment cycles three corners into place. Moves: ${notation}.`;
      } else {
        caseName = `no headlights — the diagonal case; needs two A-perms`;
        reason = `No side shows matching "headlights" (two corners on one face with the same color). This is the diagonal-swap case — the A-perm alg can't solve it in one shot. We apply A-perm once to convert to a headlights case, then rotate U and apply A-perm again to finish. Moves: ${notation}.`;
      }

      return {
        moves: solution,
        targetPiece: 'top corners',
        caseName,
        reason,
        mnemonic: `A-perm = R' F R' B2 R F' R' B2 R2. Look for headlights (two corners sharing a color on one side) — that's the side you rotate to the BACK before applying.`,
        highlight: [0, 2, 6, 8],
      };
    },
  };
}

export const cornerPermStage = createCornerPermStage();
