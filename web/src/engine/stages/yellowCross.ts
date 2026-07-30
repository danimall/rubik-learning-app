// Stage 4: the yellow (U-color) cross.
//
// Goal: the four U-layer edges have their U-color sticker on top, forming a
// "+" on the U face. This stage only cares about EDGE ORIENTATION on U — not
// their permutation (that's the next stage).
//
// The four possible starting patterns:
//   1. Dot:    no edges flipped correctly (all 4 pointing sideways)
//   2. L-shape: 2 adjacent edges up (an "L" of U-color stickers)
//   3. Line:   2 opposite edges up (a horizontal bar of U-color)
//   4. Cross:  all 4 edges up — done.
//
// One algorithm: F R U R' U' F'  (the "FRUR'U'F'" transition).
// Dot → L-shape → Line → Cross (applying it up to 3 times).
// Actually: applying once takes Dot to either L or Line depending on rotation,
// applying again takes L/Line to Cross. We rotate U to align first.
//
// Teaching nickname: "FURURF" or "Fur-Ur-Ef". The alg flips the two or four
// edges that are NOT currently facing up.

import type { CubeState } from '../state';
import { decode } from '../cubies';
import { applyMoves, parseMoves, formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import type { SolveStage, StageStep } from './types';

// U-layer edge slots: UR=0, UF=1, UL=2, UB=3.
// An edge is "oriented correctly" if its U-color sticker is on the U face.
// Using our cubie decoding: U-slot edge orientation 0 means U-color is up.

function orientedEdgesOnU(state: CubeState): [boolean, boolean, boolean, boolean] {
  const dec = decode(state);
  if (!dec) return [false, false, false, false];
  const out: boolean[] = [];
  for (let slot = 0; slot <= 3; slot++) {
    const cubie = dec.edgePerm[slot];
    // The U-layer edge cubies are the ones with U-color in their canonical
    // first position (cubies 0..3 are UR, UF, UL, UB). If the cubie at this
    // slot isn't a U-layer cubie, the "oriented" check doesn't apply — but
    // we still need to know if the U-color is on top.
    // Simpler: look at the U-face sticker index for this slot and check if
    // it's the U color.
    //   UR: U[5], UF: U[7], UL: U[3], UB: U[1]
    const uIdx = slot === 0 ? 5 : slot === 1 ? 7 : slot === 2 ? 3 : 1;
    out.push(state[uIdx] === 'U');
    void cubie;
  }
  return out as [boolean, boolean, boolean, boolean];
}

type CrossPattern = 'dot' | 'l-shape' | 'line' | 'cross';

function classifyPattern(oriented: readonly boolean[]): CrossPattern {
  const count = oriented.filter(Boolean).length;
  if (count === 4) return 'cross';
  if (count === 0) return 'dot';
  if (count === 2) {
    // Line = opposite pairs oriented (UR+UL or UF+UB).
    if ((oriented[0] && oriented[2]) || (oriented[1] && oriented[3])) return 'line';
    return 'l-shape';
  }
  // 1 or 3 oriented shouldn't happen (edge orientation is always even).
  throw new Error(`unexpected edge orientation count: ${count}`);
}

function uMoves(n: number): Move[] {
  n = ((n % 4) + 4) % 4;
  if (n === 0) return [];
  if (n === 1) return parseMoves('U');
  if (n === 2) return parseMoves('U2');
  return parseMoves("U'");
}

const YCROSS_ALG = parseMoves("F R U R' U' F'");

// For the L-shape: the alg must be applied with the L oriented in the
// back-left. Which U-turn (0..3) puts the L in the right position?
// The L-shape has two adjacent oriented edges. We want the two UN-oriented
// edges at UF and UR (so the alg flips them to finish the cross).
// Equivalently: the two ORIENTED edges should be at UL and UB.
//
// For the line: the two unoriented edges must be at UF and UB (so the line
// of oriented edges is horizontal UR-UL). Equivalently: oriented at UR and UL,
// which means oriented[0] && oriented[2].

function uTurnsToAlignLShape(oriented: readonly boolean[]): number {
  // We want oriented[2] (UL) && oriented[3] (UB) to be true.
  // Check each rotation.
  for (let n = 0; n < 4; n++) {
    if (rotate(oriented, n)[2] && rotate(oriented, n)[3]) return n;
  }
  throw new Error('L-shape alignment not found');
}

function uTurnsToAlignLine(oriented: readonly boolean[]): number {
  // We want oriented[0] && oriented[2] (UR and UL) — horizontal line.
  for (let n = 0; n < 4; n++) {
    const r = rotate(oriented, n);
    if (r[0] && r[2]) return n;
  }
  throw new Error('line alignment not found');
}

function rotate<T>(arr: readonly T[], uTurnsCW: number): T[] {
  // A U CW turn cycles the slots: 0 → 1 → 2 → 3 → 0 (per empirical uCWnext).
  // So the cubie that was at slot 0 ends up at slot 1. That means to
  // express "after n U-turns, what's the orientation array?", we shift the
  // values right by n: newArr[i] = oldArr[(i - n + 4) % 4].
  const n = ((uTurnsCW % 4) + 4) % 4;
  const out: T[] = [];
  for (let i = 0; i < arr.length; i++) out.push(arr[(i - n + 4) % 4]);
  return out;
}

export type YellowCrossOptions = {
  scheme?: ColorScheme;
};

export function createYellowCrossStage(opts: YellowCrossOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'yellow-cross',
    name: `${capitalize(scheme.U)} cross`,
    description: `Form a cross on top. Only one algorithm: F R U R' U' F' — pronounce it "Fur-Ur-Ef." Whatever pattern of ${scheme.U} stickers you see on top (dot, L, or line), this alg advances you one step: dot → L → line → cross.`,

    isComplete(state: CubeState): boolean {
      const or = orientedEdgesOnU(state);
      return or.every(Boolean);
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const or = orientedEdgesOnU(state);
      const pat = classifyPattern(or);

      switch (pat) {
        case 'cross':
          return null;
        case 'dot': {
          // From dot, one application of the alg gives an L or a line (depending
          // on orientation). We just apply it once — the next call will classify
          // whatever pattern results and handle it.
          const moves = YCROSS_ALG.slice();
          return {
            moves,
            targetPiece: `${scheme.U} cross (dot → L/line)`,
            caseName: `dot — no ${scheme.U} edges oriented yet (need 2 applications)`,
            reason: `You're on the "dot" case: none of the four top edges show their ${scheme.U} sticker on top. The alg F R U R' U' F' flips a pattern of edges; applied from dot it produces an L-shape or a line, and one more application (next step) will complete the cross. Moves: ${formatMoves(moves)}.`,
            mnemonic: `"Fur-Ur-Ef" = F R U R' U' F'. Apply from dot → L/line → cross.`,
            highlight: [1, 3, 5, 7], // top-face edge stickers
          };
        }
        case 'l-shape': {
          const uTurns = uTurnsToAlignLShape(or);
          const moves = [...uMoves(uTurns), ...YCROSS_ALG];
          return {
            moves,
            targetPiece: `${scheme.U} cross (L → cross)`,
            caseName: `L-shape — two adjacent ${scheme.U} edges oriented; rotate so the L sits in back-left, then apply the alg`,
            reason: `You have an L-shape: two adjacent edges show ${scheme.U} on top. ${uTurns > 0 ? `First rotate U ${uTurns === 2 ? 'twice' : uTurns === 1 ? 'once' : 'counterclockwise'} to put the L into the back-left corner. ` : 'The L is already aligned in the back-left corner. '}Then F R U R' U' F' flips the other two edges up, completing the cross. Moves: ${formatMoves(moves)}.`,
            mnemonic: `L-shape: position so the ${scheme.U} stickers form an L in the top-left/top-back corner, then "Fur-Ur-Ef".`,
            highlight: [1, 3, 5, 7],
          };
        }
        case 'line': {
          const uTurns = uTurnsToAlignLine(or);
          const moves = [...uMoves(uTurns), ...YCROSS_ALG];
          return {
            moves,
            targetPiece: `${scheme.U} cross (line → cross)`,
            caseName: `line — two opposite ${scheme.U} edges oriented horizontally (left-to-right); apply the alg`,
            reason: `You have a horizontal line of ${scheme.U} stickers across the top. ${uTurns > 0 ? `First rotate U ${uTurns === 1 ? 'once' : "counterclockwise"} so the line runs left-to-right. ` : 'The line is already horizontal. '}Then F R U R' U' F' flips the two vertical edges up, completing the cross. Moves: ${formatMoves(moves)}.`,
            mnemonic: `Line: orient horizontal, then "Fur-Ur-Ef".`,
            highlight: [1, 3, 5, 7],
          };
        }
      }
    },
  };
}

export const yellowCrossStage = createYellowCrossStage();

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Safety: ensure applyMoves is actually used (TS may otherwise complain in
// strict unused-import mode — kept for potential future goal-checking).
void applyMoves;
