// Stage 2 of the beginner's method: the white corners.
//
// Goal: the four D-layer corners (DFR, DLF, DBL, DRB) are in their home slots
// with the D-color sticker on the bottom face.
//
// Strategy (scripted, not BFS — corner insertion via "sexy move" is
// deterministic and can produce long sequences that BFS can't find in
// reasonable time):
//
//   For each target corner in teaching order:
//     1. If it's in the D layer but wrong slot/orientation: extract it with
//        one R' (or equivalent) so it lands on U.
//     2. Rotate U so the corner sits directly above its home slot.
//     3. Apply the correct "sexy-move" insertion based on current orientation:
//        - D-sticker on right side → sexy 1x   (R U R' U')
//        - D-sticker on front      → sexy 5x   (five reps)
//        - D-sticker on top        → sexy 3x   (three reps)
//
// This produces the classic beginner solve: readable, teachable, and matches
// the mnemonic the user will memorize.

import type { CubeState, Face } from '../state';
import { CORNER_SLOTS, decode } from '../cubies';
import { applyMoves, parseMoves, formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import type { SolveStage, StageStep } from './types';

// Corner enumeration: URF=0 UFL=1 ULB=2 UBR=3 DFR=4 DLF=5 DBL=6 DRB=7

type Target = {
  cubie: number;
  slot: number;
  /** The U-layer slot directly above the home slot. */
  aboveSlot: number;
  /** The two side faces the corner touches, in (left, right) order
   *  when viewed from outside. E.g., DFR is between F (left) and R (right). */
  leftFace: Face;
  rightFace: Face;
};

const TARGETS: Record<number, Target> = {
  4: { cubie: 4, slot: 4, aboveSlot: 0, leftFace: 'F', rightFace: 'R' }, // DFR above URF
  5: { cubie: 5, slot: 5, aboveSlot: 1, leftFace: 'L', rightFace: 'F' }, // DLF above UFL
  6: { cubie: 6, slot: 6, aboveSlot: 2, leftFace: 'B', rightFace: 'L' }, // DBL above ULB
  7: { cubie: 7, slot: 7, aboveSlot: 3, leftFace: 'R', rightFace: 'B' }, // DRB above UBR
};

const TARGET_ORDER = [4, 5, 6, 7].map((k) => TARGETS[k]);

function cornerName(target: Target, scheme: ColorScheme): string {
  return `${scheme.D}-${scheme[target.leftFace]}-${scheme[target.rightFace]} corner`;
}

function isCornerPlaced(state: CubeState, slot: number, cubie: number): boolean {
  const dec = decode(state);
  if (!dec) return false;
  return dec.cornerPerm[slot] === cubie && dec.cornerOri[slot] === 0;
}

function findCornerLocation(
  state: CubeState,
  cubie: number,
): { slot: number; orientation: number } | null {
  const dec = decode(state);
  if (!dec) return null;
  for (let slot = 0; slot < dec.cornerPerm.length; slot++) {
    if (dec.cornerPerm[slot] === cubie) {
      return { slot, orientation: dec.cornerOri[slot] };
    }
  }
  return null;
}

// U-slot index (0..3) to the next U-slot when rotating U CW (as seen from above).
// Our U-slot numbering: URF=0, UFL=1, ULB=2, UBR=3.
// Empirically (verified in _debug.test.ts): after one U CW, the cubie at slot 0
// lands in slot 1, so the cycle is 0 → 1 → 2 → 3 → 0.
function uCWnext(slot: number): number {
  return (slot + 1) % 4;
}

/** How many U-CW turns move `from` to `to`? (0..3) */
function uTurnsFromTo(from: number, to: number): number {
  let cur = from;
  for (let n = 0; n < 4; n++) {
    if (cur === to) return n;
    cur = uCWnext(cur);
  }
  return 0;
}

function uMoves(n: number): Move[] {
  n = ((n % 4) + 4) % 4;
  if (n === 0) return [];
  if (n === 1) return parseMoves('U');
  if (n === 2) return parseMoves('U2');
  return parseMoves("U'");
}

// Apply the "sexy move" around the target slot's right side: right U right' U'.
function sexyMoves(rightFace: Face, reps: number): Move[] {
  const unit = parseMoves(`${rightFace} U ${rightFace}' U'`);
  const out: Move[] = [];
  for (let i = 0; i < reps; i++) out.push(...unit);
  return out;
}

/** Extract a corner from the D layer to the U layer *without breaking the
 *  ${scheme.D} cross*. We do that by applying one full "sexy move" at that
 *  slot's right face: the R and R' pair up so the cross edge on that side is
 *  undisturbed, but the corner gets lifted to U.
 */
function extractionFromDSlot(dSlot: number): Move[] {
  const t = TARGETS[dSlot];
  return parseMoves(`${t.rightFace} U ${t.rightFace}' U'`);
}

type CaseCategory =
  | 'already-placed'
  | 'in-u-layer'
  | 'in-d-layer-wrong-slot'
  | 'in-d-layer-twisted'; // home slot, twisted

function classifyCase(loc: { slot: number; orientation: number }, target: Target): CaseCategory {
  if (loc.slot === target.slot) {
    return loc.orientation === 0 ? 'already-placed' : 'in-d-layer-twisted';
  }
  if (loc.slot >= 0 && loc.slot <= 3) return 'in-u-layer';
  return 'in-d-layer-wrong-slot';
}

/**
 * Build the move plan for inserting this corner. Returns the moves and a
 * description of the U-layer orientation at insertion time (for reason text).
 */
function planInsertion(
  state: CubeState,
  target: Target,
): { moves: Move[]; caseCat: CaseCategory; finalOri: number | null } {
  const loc = findCornerLocation(state, target.cubie);
  if (!loc) throw new Error(`corner ${target.cubie} not found`);

  const cat = classifyCase(loc, target);

  if (cat === 'already-placed') {
    return { moves: [], caseCat: cat, finalOri: null };
  }

  const moves: Move[] = [];
  let s = state;

  // Step 1: get the corner to the U layer if needed.
  if (cat === 'in-d-layer-wrong-slot' || cat === 'in-d-layer-twisted') {
    const extract = extractionFromDSlot(loc.slot);
    moves.push(...extract);
    s = applyMoves(s, extract);
  }

  // Step 2: find the corner on U and rotate U to bring it above home.
  const newLoc = findCornerLocation(s, target.cubie);
  if (!newLoc || newLoc.slot < 0 || newLoc.slot > 3) {
    throw new Error(`after extraction, corner not on U layer (slot=${newLoc?.slot})`);
  }
  const uTurns = uTurnsFromTo(newLoc.slot, target.aboveSlot);
  const uAlign = uMoves(uTurns);
  moves.push(...uAlign);
  s = applyMoves(s, uAlign);

  // Step 3: read orientation and apply sexy-move the right number of times.
  const alignedLoc = findCornerLocation(s, target.cubie);
  if (!alignedLoc || alignedLoc.slot !== target.aboveSlot) {
    throw new Error(`corner didn't land above home slot`);
  }

  // Orientation 0 = D sticker on top; 1 = D sticker on the "front" side
  // (one of the two side-face stickers); 2 = D sticker on the other side.
  // After alignment, orientation relative to the insertion:
  //   ori === 0: D on top — needs sexy * 3 (classic "corner on top" case)
  //   ori === 1 or 2: D on one of the sides — sexy * 1 or sexy * 5 depending
  //     which side. We try 1 rep, check if placed, else 5.
  const reps =
    alignedLoc.orientation === 0
      ? 3
      : isCornerPlaced(
          applyMoves(s, sexyMoves(target.rightFace, 1)),
          target.slot,
          target.cubie,
        )
        ? 1
        : 5;
  const insertion = sexyMoves(target.rightFace, reps);
  moves.push(...insertion);
  s = applyMoves(s, insertion);

  // Post-condition check.
  if (!isCornerPlaced(s, target.slot, target.cubie)) {
    throw new Error(
      `corner insertion failed: target=${target.cubie} slot=${target.slot} plan=${formatMoves(moves)}`,
    );
  }

  return { moves, caseCat: cat, finalOri: alignedLoc.orientation };
}

function describeCase(cat: CaseCategory, scheme: ColorScheme, finalOri: number | null): string {
  switch (cat) {
    case 'already-placed':
      return 'corner already in place';
    case 'in-u-layer':
      if (finalOri === 0) return `corner on top, ${scheme.D} sticker pointing up (toughest — needs sexy ×3)`;
      return `corner on top, ${scheme.D} sticker facing to the side (easy — sexy ×1 or ×5)`;
    case 'in-d-layer-wrong-slot':
      return 'corner is already in the bottom layer but in the wrong slot — extract first, then insert';
    case 'in-d-layer-twisted':
      return 'corner is in the correct slot but twisted — extract and re-insert';
  }
}

function buildReason(
  target: Target,
  cat: CaseCategory,
  moves: Move[],
  scheme: ColorScheme,
  finalOri: number | null,
  alreadyPlacedCount: number,
): string {
  const preserveClause =
    alreadyPlacedCount > 0
      ? ` The sequence keeps the ${alreadyPlacedCount} first-layer corner${alreadyPlacedCount > 1 ? 's' : ''} (and the ${scheme.D} cross) already solved.`
      : ` The ${scheme.D} cross stays untouched because "sexy move" only disturbs one corner slot at a time.`;

  const sexyUnit = `${target.rightFace} U ${target.rightFace}' U'`;
  const notation = formatMoves(moves);
  const piece = `${scheme.D}-${scheme[target.leftFace]}-${scheme[target.rightFace]} corner`;

  switch (cat) {
    case 'already-placed':
      return '';
    case 'in-u-layer': {
      const reps = finalOri === 0 ? 3 : moves.length / 4 >= 5 ? 5 : 1;
      const preamble = (() => {
        // If we started aligned, no U-turn prefix.
        const hasUPrefix = moves.length > reps * 4;
        if (hasUPrefix) {
          return `First rotate U to bring the ${piece} above its home slot, then apply "sexy move" (${sexyUnit})`;
        }
        return `The ${piece} is already above its home slot, so apply "sexy move" (${sexyUnit})`;
      })();
      const whyReps = (() => {
        if (reps === 1) return `once — the ${scheme.D} sticker is on the right side, so a single sexy move rotates it to the bottom.`;
        if (reps === 3) return `three times — the ${scheme.D} sticker is pointing up, which is the worst case. Three sexies cycle the corner through all three orientations until ${scheme.D} finishes down.`;
        return `five times — the ${scheme.D} sticker is on the front side, which needs five sexies to rotate down (equivalent to one "anti-sexy" but we keep it consistent for the learner).`;
      })();
      return `${preamble} ${whyReps}${preserveClause} Full sequence: ${notation}.`;
    }
    case 'in-d-layer-wrong-slot':
      return `The ${piece} is already in the bottom layer but in the wrong slot. One turn of ${target.rightFace} lifts it to the top; from there we rotate U to align it above its true home, and finish with a "sexy move" insertion. Full sequence: ${notation}.${preserveClause}`;
    case 'in-d-layer-twisted':
      return `The ${piece} is in its home slot but twisted the wrong way. One turn of ${target.rightFace} pops it up to the top layer, we rotate U to change which orientation it presents, then sexy-move it back down with ${scheme.D} now on the bottom. Full sequence: ${notation}.${preserveClause}`;
  }
}

export type WhiteCornersOptions = {
  scheme?: ColorScheme;
};

export function createWhiteCornersStage(opts: WhiteCornersOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'white-corners',
    name: `${capitalize(scheme.D)} corners`,
    description: `Place the four ${scheme.D} corners on the bottom, completing the first layer. The key tool is the "sexy move" (R U R' U' — or its equivalent at whichever slot you're inserting into). Apply it 1, 3, or 5 times depending on which way the ${scheme.D} sticker is facing, and the corner twists into place without disturbing anything else.`,

    isComplete(state: CubeState): boolean {
      return TARGET_ORDER.every((t) => isCornerPlaced(state, t.slot, t.cubie));
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const alreadyPlaced: number[] = [];
      const stillToPlace: Target[] = [];
      for (const t of TARGET_ORDER) {
        if (isCornerPlaced(state, t.slot, t.cubie)) alreadyPlaced.push(t.slot);
        else stillToPlace.push(t);
      }

      const target = stillToPlace[0];
      const { moves, caseCat, finalOri } = planInsertion(state, target);

      return {
        moves,
        targetPiece: cornerName(target, scheme),
        caseName: describeCase(caseCat, scheme, finalOri),
        reason: buildReason(target, caseCat, moves, scheme, finalOri, alreadyPlaced.length),
        mnemonic:
          caseCat === 'in-u-layer'
            ? `"Sexy move" = ${target.rightFace} U ${target.rightFace}' U'. Apply 1, 3, or 5 times depending on orientation.`
            : undefined,
        highlight: [...CORNER_SLOTS[target.slot]],
      };
    },
  };
}

export const whiteCornersStage = createWhiteCornersStage();

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
