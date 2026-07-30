// Stage 7 (final): permute the last-layer edges.
//
// Goal: the four U-layer edges are in their home positions. Everything else
// is already solved, so if this stage completes, the cube is solved.
//
// Cases after corner-permutation:
//   (a) Already solved — we're done.
//   (b) Ua-perm: 3 edges cycle counterclockwise (viewed from U).
//       Alg: R U' R U R U R U' R' U' R2
//   (c) Ub-perm: 3 edges cycle clockwise.
//       Alg: R2 U R U R' U' R' U' R' U R'
//   (d) H-perm / Z-perm: 2 pairs swap — but at the beginner level this is
//       rare and can be solved by applying a U-perm, then another.
//
// Strategy: try each of the two U-perms (with 4 possible U-alignments); if
// none solves in one application, apply one (to convert H/Z into a U-perm
// case) and the next step will finish it.

import type { CubeState } from '../state';
import { decode } from '../cubies';
import { applyMoves, parseMoves, formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import type { SolveStage, StageStep } from './types';

const U_PERM_A = parseMoves("R U' R U R U R U' R' U' R2"); // Ua-perm (CCW)
const U_PERM_B = parseMoves("R2 U R U R' U' R' U' R' U R'"); // Ub-perm (CW)

function edgesPermuted(state: CubeState): boolean {
  const dec = decode(state);
  if (!dec) return false;
  for (let slot = 0; slot <= 3; slot++) {
    if (dec.edgePerm[slot] !== slot || dec.edgeOri[slot] !== 0) return false;
  }
  return true;
}

/**
 * True if BOTH corner and edge permutations on U are identity. A U-perm alg
 * preserves corner permutation, but a U-turn prefix rotates corners too, so
 * the outer search must confirm corners end up home as well.
 */
function topLayerFullySolved(state: CubeState): boolean {
  const dec = decode(state);
  if (!dec) return false;
  for (let slot = 0; slot <= 3; slot++) {
    if (dec.edgePerm[slot] !== slot || dec.edgeOri[slot] !== 0) return false;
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

type Solution =
  | { kind: 'u-perm'; variant: 'Ua' | 'Ub'; moves: Move[] }
  | { kind: 'double'; moves: Move[] };

function findSolution(state: CubeState): Solution | null {
  // Try single U-perm (A or B) with any U-alignment before AND after.
  // A post-U turn fixes cases where the alg leaves top rotated but otherwise
  // solved.
  for (const [variant, alg] of [
    ['Ua', U_PERM_A],
    ['Ub', U_PERM_B],
  ] as const) {
    for (let u1 = 0; u1 < 4; u1++) {
      for (let u2 = 0; u2 < 4; u2++) {
        const moves = [...uMoves(u1), ...alg, ...uMoves(u2)];
        if (topLayerFullySolved(applyMoves(state, moves))) {
          return { kind: 'u-perm', variant, moves };
        }
      }
    }
  }
  // Try double-application for H/Z cases.
  for (let u1 = 0; u1 < 4; u1++) {
    for (let u2 = 0; u2 < 4; u2++) {
      for (let u3 = 0; u3 < 4; u3++) {
        for (const alg1 of [U_PERM_A, U_PERM_B]) {
          for (const alg2 of [U_PERM_A, U_PERM_B]) {
            const moves = [...uMoves(u1), ...alg1, ...uMoves(u2), ...alg2, ...uMoves(u3)];
            if (topLayerFullySolved(applyMoves(state, moves))) {
              return { kind: 'double', moves };
            }
          }
        }
      }
    }
  }
  return null;
}

export type EdgePermOptions = {
  scheme?: ColorScheme;
};

export function createEdgePermStage(opts: EdgePermOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'edge-permutation',
    name: 'Top edge positions',
    description: `The final step: cycle the ${scheme.U}-face edges into their correct positions. Two mirror-image algorithms handle every case: Ua-perm (R U' R U R U R U' R' U' R2) cycles three edges counterclockwise, Ub-perm (R2 U R U R' U' R' U' R' U R') cycles them clockwise. Pick the one that matches, apply once, you're done.`,

    isComplete(state: CubeState): boolean {
      return edgesPermuted(state);
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const sol = findSolution(state);
      if (!sol) {
        return {
          moves: U_PERM_A.slice(),
          targetPiece: 'top edges',
          caseName: 'unusual edge permutation — applying Ua-perm to simplify',
          reason: `Applying Ua-perm (${formatMoves(U_PERM_A)}) will shift the edges into a standard cycle we can finish on the next step.`,
          mnemonic: `Ua-perm = R U' R U R U R U' R' U' R2`,
          highlight: [1, 3, 5, 7],
        };
      }

      const notation = formatMoves(sol.moves);
      if (sol.kind === 'u-perm') {
        const direction = sol.variant === 'Ua' ? 'counterclockwise' : 'clockwise';
        return {
          moves: sol.moves,
          targetPiece: 'top edges',
          caseName: `${sol.variant}-perm — three edges cycle ${direction}, one is already home`,
          reason: `One top edge is already in its correct position — the other three need to cycle ${direction} (as seen from above). ${sol.variant === 'Ua' ? "Ua-perm" : "Ub-perm"} does exactly that: ${formatMoves(sol.variant === 'Ua' ? U_PERM_A : U_PERM_B)}. Rotate U so the solved edge is in the back first, then apply. Moves: ${notation}.`,
          mnemonic: `Ua-perm = R U' R U R U R U' R' U' R2 (CCW cycle). Ub-perm = R2 U R U R' U' R' U' R' U R' (CW cycle). Solved edge goes in back.`,
          highlight: [1, 3, 5, 7],
        };
      }
      // double case
      return {
        moves: sol.moves,
        targetPiece: 'top edges',
        caseName: `H-perm or Z-perm — two pairs of edges need to swap; solved by two U-perm applications`,
        reason: `The edges form a swap pattern — no single edge is solved, so no U-perm fits directly. Applying one U-perm converts the state to a normal U-perm case, then a second U-perm finishes the solve. Moves: ${notation}.`,
        mnemonic: `No solved edge? Apply any U-perm to reduce to the standard case.`,
        highlight: [1, 3, 5, 7],
      };
    },
  };
}

export const edgePermStage = createEdgePermStage();
