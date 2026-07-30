// Stage 1 of the beginner's method: the white cross.
//
// Goal: the four edges of the D layer (DF, DR, DL, DB) are in their home slots,
// correctly oriented, so the bottom face shows a "+" of the D-color and each
// edge's side sticker matches its adjacent center.
//
// We solve one edge at a time in a fixed teaching order: DF → DR → DB → DL.
// For each step we:
//   1. Locate the target edge and classify its position into a named case.
//   2. Use BFS to find the shortest sequence that places it home without
//      disturbing previously-placed cross edges.
//   3. If BFS's sequence matches a canonical beginner pattern (F2, "belt
//      extraction", "flipped-insert"), label it; otherwise describe it as an
//      optimized path for this case.

import type { CubeState, Face } from '../state';
import { EDGE_SLOTS, decode } from '../cubies';
import { formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import { bfs } from './search';
import type { SolveStage, StageStep } from './types';

// Edge enumeration (from cubies.ts):
//   UR=0 UF=1 UL=2 UB=3 DR=4 DF=5 DL=6 DB=7 FR=8 FL=9 BL=10 BR=11

type Target = {
  cubie: number;
  slot: number;
  /** The side face this edge belongs to (e.g., 'F' for DF edge). */
  sideFace: Face;
};

const TARGET_ORDER: readonly Target[] = [
  { cubie: 5, slot: 5, sideFace: 'F' }, // DF
  { cubie: 4, slot: 4, sideFace: 'R' }, // DR
  { cubie: 7, slot: 7, sideFace: 'B' }, // DB
  { cubie: 6, slot: 6, sideFace: 'L' }, // DL
];

function edgeName(target: Target, scheme: ColorScheme): string {
  return `${scheme.D}-${scheme[target.sideFace]} edge`;
}

function isEdgePlaced(state: CubeState, slotIdx: number, cubieIdx: number): boolean {
  const dec = decode(state);
  if (!dec) return false;
  return dec.edgePerm[slotIdx] === cubieIdx && dec.edgeOri[slotIdx] === 0;
}

function findEdgeLocation(
  state: CubeState,
  cubieIdx: number,
): { slot: number; orientation: number } | null {
  const dec = decode(state);
  if (!dec) return null;
  for (let slot = 0; slot < dec.edgePerm.length; slot++) {
    if (dec.edgePerm[slot] === cubieIdx) {
      return { slot, orientation: dec.edgeOri[slot] };
    }
  }
  return null;
}

// Case classification for white-cross insertions.
// Naming follows beginner-method pedagogy: we describe WHERE the piece is and
// WHICH ORIENTATION it's in, using terms a learner can see on the cube.
type CaseCategory =
  | 'home-correct' // piece is already placed correctly (shouldn't reach nextStep)
  | 'home-flipped' // in correct slot but flipped — needs extract + reinsert
  | 'bottom-wrong-slot' // on D layer but wrong position
  | 'top-aligned-good' // on U above target slot, white facing up → F2 drop
  | 'top-aligned-flipped' // on U above target slot, white sideways → flipped insert
  | 'top-misaligned-good' // on U, good orientation, needs U-turn first
  | 'top-misaligned-flipped' // on U, flipped, needs U-turn first
  | 'middle-belt'; // in one of the 4 middle-layer (E-slice) slots

// Return which U-layer slot sits directly above a given D-slot.
// Slot pairings: DR↔UR(0), DF↔UF(1), DL↔UL(2), DB↔UB(3).
const ABOVE: Record<number, number> = { 4: 0, 5: 1, 6: 2, 7: 3 };

function classify(target: Target, loc: { slot: number; orientation: number }): CaseCategory {
  const { slot, orientation } = loc;
  if (slot === target.slot) return orientation === 0 ? 'home-correct' : 'home-flipped';
  if (slot >= 4 && slot <= 7) return 'bottom-wrong-slot';
  if (slot >= 0 && slot <= 3) {
    const aligned = slot === ABOVE[target.slot];
    if (aligned) return orientation === 0 ? 'top-aligned-good' : 'top-aligned-flipped';
    return orientation === 0 ? 'top-misaligned-good' : 'top-misaligned-flipped';
  }
  return 'middle-belt';
}

// Human-readable case names, using color names from the scheme.
function describeCase(
  cat: CaseCategory,
  scheme: ColorScheme,
): string {
  switch (cat) {
    case 'home-flipped':
      return `piece in its correct slot but flipped upside-down (${scheme.D} sticker facing outward instead of down)`;
    case 'bottom-wrong-slot':
      return `piece already on the bottom, but in the wrong slot`;
    case 'top-aligned-good':
      return `piece on the top layer directly above its home slot, with the ${scheme.D} sticker already facing up — ready to drop in with a single double-turn`;
    case 'top-aligned-flipped':
      return `piece on the top layer above its home slot, but flipped (the ${scheme.D} sticker points sideways instead of up)`;
    case 'top-misaligned-good':
      return `piece on the top layer with the ${scheme.D} sticker facing up, but not yet above its home slot`;
    case 'top-misaligned-flipped':
      return `piece on the top layer, flipped, and not yet above its home slot`;
    case 'middle-belt':
      return `piece tucked in the middle-layer "belt" — neither on top nor bottom`;
    case 'home-correct':
      return `piece already solved (shouldn't be showing this step)`;
  }
}

// Case-specific reasoning, tailored to the actual BFS-computed moves for this
// step. We explain WHY the moves work, matched to the case.
function explainMoves(
  cat: CaseCategory,
  target: Target,
  moves: Move[],
  scheme: ColorScheme,
  alreadyPlacedCount: number,
): { reason: string; mnemonic?: string } {
  const sideColor = scheme[target.sideFace];
  const sideFace = target.sideFace;
  const notation = formatMoves(moves);
  const preserveClause =
    alreadyPlacedCount > 0
      ? ` The sequence keeps the ${alreadyPlacedCount} cross edge${alreadyPlacedCount > 1 ? 's' : ''} already solved in place.`
      : '';

  // Detect canonical patterns to label with mnemonics.
  const isSingleDouble =
    moves.length === 1 && moves[0].face === sideFace && moves[0].direction === '180';

  switch (cat) {
    case 'top-aligned-good': {
      if (isSingleDouble) {
        return {
          reason: `The ${scheme.D}-${sideColor} edge is sitting on top, ${scheme.D} side up, directly above its home slot. A single ${sideFace}2 rotates the ${sideColor} face 180°, which carries the edge straight down into place without changing its orientation.${preserveClause}`,
          mnemonic: `"${sideFace}2 drop" — when the ${scheme.D} sticker is up and the piece is lined up, one double-turn of the matching side face drops it home.`,
        };
      }
      return {
        reason: `Optimal path for this case: ${notation}. Normally an aligned-top edge with ${scheme.D} facing up drops in with just ${sideFace}2, but the search found a shorter route given the other pieces currently in the way.${preserveClause}`,
      };
    }

    case 'top-aligned-flipped': {
      return {
        reason: `The ${scheme.D}-${sideColor} edge is on top and above its home, but the ${scheme.D} sticker is pointing sideways, not up. A simple double-turn would put the ${scheme.D} sticker facing out — wrong. Instead we "thread" the edge in: ${notation} rotates the piece around so the ${scheme.D} sticker ends up on the bottom face where it belongs.${preserveClause}`,
        mnemonic: `"Thread the flipped edge" — never use a double-turn on a flipped top edge; always route it around so the ${scheme.D} sticker finishes down.`,
      };
    }

    case 'top-misaligned-good': {
      return {
        reason: `The ${scheme.D}-${sideColor} edge is on top with the ${scheme.D} sticker already facing up — the easy case. First we rotate the U layer to bring the edge above its home slot, then drop it in with a double-turn. Moves: ${notation}.${preserveClause}`,
        mnemonic: `"U until aligned, then drop" — whenever the ${scheme.D} sticker is up, you only need U-turns plus one double-turn of the side face.`,
      };
    }

    case 'top-misaligned-flipped': {
      return {
        reason: `The ${scheme.D}-${sideColor} edge is on top but flipped. We can't simply align and drop — a double-turn on a flipped edge leaves the ${scheme.D} sticker on the wrong face. ${notation} first positions the piece above one of the side faces, then uses that side's "flipped insert" to route the edge home with ${scheme.D} finishing on the bottom.${preserveClause}`,
      };
    }

    case 'bottom-wrong-slot': {
      return {
        reason: `The ${scheme.D}-${sideColor} edge is already on the bottom, but in the wrong position (or flipped). We first extract it to the top layer, then re-insert it into the correct slot. Extracting is cheap — one turn of whatever side face owns that slot sends it up. Moves: ${notation}.${preserveClause}`,
      };
    }

    case 'middle-belt': {
      return {
        reason: `The ${scheme.D}-${sideColor} edge is stuck in the middle layer. One quarter-turn of the side face containing it lifts the edge to the top, and from there we use a top-layer insertion. Moves: ${notation}.${preserveClause}`,
      };
    }

    case 'home-flipped': {
      return {
        reason: `The ${scheme.D}-${sideColor} edge is in its home slot but upside-down — the ${scheme.D} sticker is pointing out to the side instead of down. We extract it with one turn of the ${sideColor} face, then re-insert it flipped the other way. Moves: ${notation}.${preserveClause}`,
      };
    }

    case 'home-correct':
      return { reason: '' };
  }
}

function whiteCrossHighlight(targetSlot: number): number[] {
  return [...EDGE_SLOTS[targetSlot]];
}

export type WhiteCrossOptions = {
  scheme?: ColorScheme;
};

export function createWhiteCrossStage(opts: WhiteCrossOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'white-cross',
    name: `${capitalize(scheme.D)} cross`,
    description: `Place the four ${scheme.D} edges on the bottom, each matching its side center. You can move freely at the start — nothing is solved yet. As you place more edges, later moves need to avoid disturbing the ones already home.`,

    isComplete(state: CubeState): boolean {
      return TARGET_ORDER.every(({ cubie, slot }) => isEdgePlaced(state, slot, cubie));
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const alreadyPlacedSlots: number[] = [];
      const stillToPlace: Target[] = [];
      for (const target of TARGET_ORDER) {
        if (isEdgePlaced(state, target.slot, target.cubie)) {
          alreadyPlacedSlots.push(target.slot);
        } else {
          stillToPlace.push(target);
        }
      }

      const target = stillToPlace[0];
      const loc = findEdgeLocation(state, target.cubie);
      if (!loc) return null;

      const cat = classify(target, loc);

      const goal = (s: CubeState): boolean => {
        if (!isEdgePlaced(s, target.slot, target.cubie)) return false;
        for (const slot of alreadyPlacedSlots) {
          const cubieForSlot = TARGET_ORDER.find((t) => t.slot === slot)!.cubie;
          if (!isEdgePlaced(s, slot, cubieForSlot)) return false;
        }
        return true;
      };

      const moves = bfs(state, goal, 8);
      if (!moves) {
        throw new Error(
          `white cross: could not place ${edgeName(target, scheme)} within 8 moves`,
        );
      }

      const { reason, mnemonic } = explainMoves(
        cat,
        target,
        moves,
        scheme,
        alreadyPlacedSlots.length,
      );

      return {
        moves,
        targetPiece: edgeName(target, scheme),
        caseName: describeCase(cat, scheme),
        reason,
        mnemonic,
        highlight: whiteCrossHighlight(target.slot),
      };
    },
  };
}

// Default export: US-scheme white cross. The factory above is what callers
// use once they know the user's color scheme (e.g., after camera scan).
export const whiteCrossStage = createWhiteCrossStage();

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
