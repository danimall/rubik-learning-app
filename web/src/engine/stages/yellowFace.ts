// Stage 5: orient the yellow (U-color) face.
//
// Goal: all four U-layer corners show their U-color sticker on top, so the
// entire U face is a solid color. This stage cares only about corner
// ORIENTATION (not permutation — that's the next stage).
//
// Algorithm: "Sune" = R U R' U R U2 R'. Applied from the right pre-rotation
// of U, it cycles 3 corners' orientations while leaving the 4th alone.
//
// Cases (based on which corners already show U on top):
//   0 up:  "H" (headlights-less) — apply sune twice (with a U realignment).
//   1 up:  rotate so the solved corner is in the front-left, apply sune once.
//   2 up:  "line" (adjacent pair on one side) or "diagonal" (opposite corners).
//          Both resolve by applying sune (with specific U-alignment) and
//          re-classifying.
//   4 up:  done.
//
// Simplified strategy (teach-first): we always apply sune after correctly
// aligning U. This produces a deterministic solve for any starting case —
// it may take more sune applications than optimal (up to 3), but that
// matches how a beginner actually learns.

import type { CubeState } from '../state';
import { applyMoves, parseMoves, formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import type { SolveStage, StageStep } from './types';

const SUNE = parseMoves("R U R' U R U2 R'");

// U-face corner stickers (which facelets on U belong to each top corner):
//   URF (slot 0): U[8]
//   UFL (slot 1): U[6]
//   ULB (slot 2): U[0]
//   UBR (slot 3): U[2]
const U_CORNER_STICKERS = [8, 6, 0, 2] as const;

function topCornersOriented(state: CubeState): [boolean, boolean, boolean, boolean] {
  const out: boolean[] = [];
  for (const s of U_CORNER_STICKERS) out.push(state[s] === 'U');
  return out as [boolean, boolean, boolean, boolean];
}

function countOriented(oriented: readonly boolean[]): number {
  return oriented.filter(Boolean).length;
}

function uMoves(n: number): Move[] {
  n = ((n % 4) + 4) % 4;
  if (n === 0) return [];
  if (n === 1) return parseMoves('U');
  if (n === 2) return parseMoves('U2');
  return parseMoves("U'");
}

type FaceCase = 'solved' | 'one-up' | 'two-line' | 'two-diagonal' | 'zero-up';

function classify(oriented: readonly boolean[]): FaceCase {
  const n = countOriented(oriented);
  if (n === 4) return 'solved';
  if (n === 1) return 'one-up';
  if (n === 0) return 'zero-up';
  // n === 2 — adjacent (line) or opposite (diagonal)
  // Corners indexed 0=URF, 1=UFL, 2=ULB, 3=UBR (clockwise from front-right).
  // Adjacent pairs: (0,1), (1,2), (2,3), (3,0). Diagonal: (0,2), (1,3).
  if ((oriented[0] && oriented[2]) || (oriented[1] && oriented[3])) return 'two-diagonal';
  return 'two-line';
}

// For each case, find a U-turn such that applying sune (plus future sunes on
// re-classify) moves toward completion. The key insight: sune's orientation
// effect is cyclic — 3 applications from the same U-alignment = identity, so
// we must realign between applications.
//
// We do a shallow BFS over (U-turn, sune) pairs up to 3 deep. Any OLL
// corner case resolves in ≤3 such moves.
function pickAlignment(state: CubeState): { uTurns: number; moves: Move[] } {
  // BFS: each node is a state; each edge is "apply uTurns (0..3) then sune".
  // We want the shortest path to "all 4 corners oriented".
  type Node = { state: CubeState; firstMove: { uTurns: number; moves: Move[] } | null };
  let frontier: Node[] = [{ state, firstMove: null }];
  const isGoal = (s: CubeState) => topCornersOriented(s).every(Boolean);

  for (let depth = 0; depth < 3; depth++) {
    const next: Node[] = [];
    for (const node of frontier) {
      for (let u = 0; u < 4; u++) {
        const step = [...uMoves(u), ...SUNE];
        const newState = applyMoves(node.state, step);
        const firstMove = node.firstMove ?? { uTurns: u, moves: step };
        if (isGoal(newState)) return firstMove;
        next.push({ state: newState, firstMove });
      }
    }
    frontier = next;
  }

  // Fallback: return a single sune with no alignment (shouldn't reach here for
  // valid cases after F2L + yellow-cross).
  return { uTurns: 0, moves: SUNE.slice() };
}

export type YellowFaceOptions = {
  scheme?: ColorScheme;
};

export function createYellowFaceStage(opts: YellowFaceOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'yellow-face',
    name: `${capitalize(scheme.U)} face`,
    description: `Orient the four top corners so the entire top face is ${scheme.U}. One algorithm does it all: Sune = R U R' U R U2 R'. You may need to apply it 1–3 times depending on the pattern — rotate U between applications so the "already-oriented" corner (or pattern) is in the right spot.`,

    isComplete(state: CubeState): boolean {
      return topCornersOriented(state).every(Boolean);
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const oriented = topCornersOriented(state);
      const c = classify(oriented);
      const { uTurns, moves } = pickAlignment(state);
      const notation = formatMoves(moves);
      const prefix =
        uTurns === 0
          ? 'No U-turn needed — the state is already aligned'
          : uTurns === 1
            ? 'One U turn'
            : uTurns === 2
              ? 'A U2'
              : "One U' turn";

      const caseDetails: Record<FaceCase, { name: string; reason: string }> = {
        solved: { name: 'done', reason: '' },
        'one-up': {
          name: `one corner oriented — "sune" case, align and apply once`,
          reason: `One of the four top corners already shows ${scheme.U} on top. ${prefix} puts that corner in the front-left so Sune (R U R' U R U2 R') cycles the other three corners into correct orientation, finishing the ${scheme.U} face. Moves: ${notation}.`,
        },
        'two-line': {
          name: `two adjacent corners oriented ("line"/"bowtie") — needs a sune + re-check`,
          reason: `Two adjacent corners show ${scheme.U} on top. ${prefix}, then Sune flips the pattern toward completion. Depending on which variant you have, one more Sune may be needed — the next step will re-classify and guide you. Moves so far: ${notation}.`,
        },
        'two-diagonal': {
          name: `two diagonal corners oriented — "cross-case"; apply sune, re-check`,
          reason: `Two corners on opposite diagonals show ${scheme.U} on top. This is the "cross case" — one Sune never solves it alone, but advances toward a simpler pattern. ${prefix}, then Sune (R U R' U R U2 R') changes the state; the next step will re-classify and finish the face. Moves: ${notation}.`,
        },
        'zero-up': {
          name: `no corners oriented yet — apply sune first to break the symmetry`,
          reason: `None of the top corners show ${scheme.U} yet. ${prefix}, then Sune twists three corners at once — one will land oriented, giving us the "one-up" case for the next step. Moves: ${notation}.`,
        },
      };

      const detail = caseDetails[c];
      return {
        moves,
        targetPiece: `${scheme.U} face`,
        caseName: detail.name,
        reason: detail.reason,
        mnemonic: `"Sune" = R U R' U R U2 R'. Memorize this one alg; the yellow face always falls in 1–3 applications.`,
        highlight: [0, 2, 6, 8], // U-face corner stickers
      };
    },
  };
}

export const yellowFaceStage = createYellowFaceStage();

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
