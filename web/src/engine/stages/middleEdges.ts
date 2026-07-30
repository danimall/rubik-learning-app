// Stage 3 of the beginner's method: the middle-layer edges (F2L without D).
//
// Goal: the four middle-layer edges (FR, FL, BL, BR) are in their home slots
// with correct orientation — so the first two layers are entirely solved.
//
// Strategy (scripted): we solve one edge at a time in a fixed order
// FR → FL → BL → BR. For each target edge:
//   1. If it's already stuck in a middle-layer slot (but wrong), extract it
//      with a throwaway "right insert" at its current slot to bring it to U.
//   2. If it's on the U layer, rotate U so its side sticker matches its
//      destination side center. This tells us which middle slot and which
//      insert direction to use.
//   3. Apply the canonical "right insert" or "left insert" algorithm.
//
// Canonical algorithms (from the beginner's method):
//   Right insert: U R U' R' U' F' U F   (for front-right-ish slots)
//   Left insert:  U' L' U L U F U' F'   (for front-left-ish slots)
//
// We always frame the insertion relative to the destination slot's faces, so
// the algorithm is named consistently regardless of which slot we're filling.

import type { CubeState, Face } from '../state';
import { EDGE_SLOTS, decode } from '../cubies';
import { applyMoves, parseMoves, formatMoves, type Move } from '../moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from '../colorScheme';
import type { SolveStage, StageStep } from './types';

// Edge enumeration: UR=0 UF=1 UL=2 UB=3 DR=4 DF=5 DL=6 DB=7 FR=8 FL=9 BL=10 BR=11

type MiddleTarget = {
  cubie: number;
  slot: number;
  /** Left and right faces of this middle slot, viewed from outside the cube. */
  leftFace: Face;
  rightFace: Face;
};

const TARGETS: Record<number, MiddleTarget> = {
  8: { cubie: 8, slot: 8, leftFace: 'F', rightFace: 'R' }, // FR
  9: { cubie: 9, slot: 9, leftFace: 'L', rightFace: 'F' }, // FL
  10: { cubie: 10, slot: 10, leftFace: 'B', rightFace: 'L' }, // BL
  11: { cubie: 11, slot: 11, leftFace: 'R', rightFace: 'B' }, // BR
};

const TARGET_ORDER = [8, 9, 10, 11].map((k) => TARGETS[k]);

function edgeName(t: MiddleTarget, scheme: ColorScheme): string {
  return `${scheme[t.leftFace]}-${scheme[t.rightFace]} edge`;
}

function isEdgePlaced(state: CubeState, slot: number, cubie: number): boolean {
  const dec = decode(state);
  if (!dec) return false;
  return dec.edgePerm[slot] === cubie && dec.edgeOri[slot] === 0;
}

function findEdgeLocation(state: CubeState, cubie: number) {
  const dec = decode(state);
  if (!dec) return null;
  for (let slot = 0; slot < dec.edgePerm.length; slot++) {
    if (dec.edgePerm[slot] === cubie) {
      return { slot, orientation: dec.edgeOri[slot] };
    }
  }
  return null;
}

// Right-insert alg: moves to fill the FR-style slot (where "F" is on the left
// and "R" is on the right from the viewer's POV). Generic form: U R U' R' U' F' U F.
// Parameterize by the slot's left and right faces.
function rightInsert(leftFace: Face, rightFace: Face): Move[] {
  return parseMoves(
    `U ${rightFace} U' ${rightFace}' U' ${leftFace}' U ${leftFace}`,
  );
}

// Left-insert alg: same slot filled from the other direction (used when edge
// on U has the left-face color forward). Generic form: U' L' U L U F U' F'.
// Here "L" means the slot's left face in the LEFT-insert convention:
//   left insert into slot with faces (L, F) means use L as the "L" face.
// So for slot FR (leftFace=F, rightFace=R), left-insert uses F as the "L" arg.
function leftInsert(slotLeftFace: Face, slotRightFace: Face): Move[] {
  return parseMoves(
    `U' ${slotLeftFace}' U ${slotLeftFace} U ${slotRightFace} U' ${slotRightFace}'`,
  );
}

// Given a target middle slot and a specific U-slot where the edge currently
// sits (aligned by rotation), decide whether to use right-insert or left-insert.
// Rule (classic):
//   Edge on U above some side face. Look at its side sticker (the non-U facelet).
//   If that color matches the center of the face BEHIND the destination's
//   right face (i.e., the edge will travel forward-right), use right-insert.
//   Otherwise left-insert.
//
// Simpler: we try both inserts, pick whichever places the edge correctly.

type PlanResult =
  | { kind: 'done' }
  | { kind: 'extract'; moves: Move[]; atSlot: number }
  | { kind: 'insert'; moves: Move[]; uTurns: number; direction: 'right' | 'left' };

function planStep(state: CubeState, target: MiddleTarget, otherCrossEdges: number[]): PlanResult {
  const loc = findEdgeLocation(state, target.cubie);
  if (!loc) throw new Error(`edge ${target.cubie} not found`);

  // Case 1: already placed.
  if (loc.slot === target.slot && loc.orientation === 0) return { kind: 'done' };

  // Case 2: edge is in one of the 4 middle slots (including home but wrong orientation).
  if (loc.slot >= 8 && loc.slot <= 11) {
    const stuckSlot = loc.slot;
    const stuckTarget = TARGETS[stuckSlot];
    // Do a right-insert at that slot — this cycles the edge up to U without
    // solving it, and doesn't touch the D layer.
    const extract = rightInsert(stuckTarget.leftFace, stuckTarget.rightFace);
    return { kind: 'extract', moves: extract, atSlot: stuckSlot };
  }

  // Case 3: edge is on the U layer. Try every (u-turn, direction) combo and
  // return the first that places the edge in its home slot.
  if (loc.slot >= 0 && loc.slot <= 3) {
    for (let uTurns = 0; uTurns < 4; uTurns++) {
      const uPrefix = uMoves(uTurns);
      for (const direction of ['right', 'left'] as const) {
        const insertMoves =
          direction === 'right'
            ? rightInsert(target.leftFace, target.rightFace)
            : leftInsert(target.leftFace, target.rightFace);
        const moves = [...uPrefix, ...insertMoves];
        const trial = applyMoves(state, moves);
        if (isEdgePlaced(trial, target.slot, target.cubie)) {
          // Verify cross/corners still solid — we only care that the cross
          // edges are intact (corners are preserved by the alg structure).
          const dec = decode(trial);
          if (!dec) continue;
          let ok = true;
          for (const crossSlot of otherCrossEdges) {
            const decSolved = decode(state);
            if (!decSolved) break;
            // If cross edge was solved before, it must still be solved.
            if (
              decSolved.edgePerm[crossSlot] === (crossSlot === 4 ? 4 : crossSlot === 5 ? 5 : crossSlot === 6 ? 6 : 7) &&
              decSolved.edgeOri[crossSlot] === 0
            ) {
              // Also check remaining layers — cross edges and D-corners.
              const cubieExpected = crossSlot; // cross slots are 4,5,6,7 with cubies 4,5,6,7
              if (dec.edgePerm[crossSlot] !== cubieExpected || dec.edgeOri[crossSlot] !== 0) {
                ok = false;
                break;
              }
            }
          }
          if (ok) return { kind: 'insert', moves, uTurns, direction };
        }
      }
    }
    throw new Error(`no insertion found for ${target.cubie}`);
  }

  // Case 4: edge in D layer (shouldn't happen — yellow edges stay on top).
  // A non-yellow/non-D-cross edge in the D layer means something is wrong
  // with the D layer itself. Treat as "extract from middle" by first bringing
  // it up with a D move, but practically this shouldn't happen after stages 1-2.
  throw new Error(`middle edge ${target.cubie} found in unexpected slot ${loc.slot}`);
}

function uMoves(n: number): Move[] {
  n = ((n % 4) + 4) % 4;
  if (n === 0) return [];
  if (n === 1) return parseMoves('U');
  if (n === 2) return parseMoves('U2');
  return parseMoves("U'");
}

function buildReason(
  target: MiddleTarget,
  plan: Exclude<PlanResult, { kind: 'done' }>,
  scheme: ColorScheme,
  notation: string,
): string {
  const piece = edgeName(target, scheme);
  if (plan.kind === 'extract') {
    return `The ${piece} is stuck in the middle layer already, but in the wrong slot (or flipped). We can't just turn the middle — everything below is solved. Instead we do a throwaway "right-insert" at its current position: ${notation}. This cycles the edge up to the top layer without breaking the first two layers. Then on the next step we'll align and re-insert it correctly.`;
  }
  const uPrefix = plan.uTurns === 0 ? 'no U-turn needed' : plan.uTurns === 1 ? 'one U turn' : plan.uTurns === 2 ? 'a U2' : 'one U\' turn';
  const algName = plan.direction === 'right' ? 'right-insert' : 'left-insert';
  const algBody =
    plan.direction === 'right'
      ? `${target.rightFace} U' ${target.rightFace}' U' ${target.leftFace}' U ${target.leftFace}`
      : `${target.leftFace}' U ${target.leftFace} U ${target.rightFace} U' ${target.rightFace}'`;
  const algFlavor = plan.direction === 'right' ? 'U' : "U'";
  return `The ${piece} is on the top layer, ready to be inserted. We use the ${algName} algorithm: first ${uPrefix} to align the edge so its side color matches the correct center, then ${algFlavor} ${algBody} tucks it into place. Full sequence: ${notation}.`;
}

export type MiddleEdgesOptions = {
  scheme?: ColorScheme;
};

export function createMiddleEdgesStage(opts: MiddleEdgesOptions = {}): SolveStage {
  const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;

  return {
    id: 'middle-edges',
    name: 'Middle-layer edges',
    description: `Place the four non-${scheme.D}/non-${scheme.U} edges in the middle layer, completing the first two layers. Two mirror-image algorithms do all the work: "right-insert" (U R U' R' U' F' U F) for edges going into the right-hand slot, and "left-insert" (U' L' U L U F U' F') for the left-hand slot. If an edge is stuck in the middle with a ${scheme.U} sticker facing you, kick it out first with a throwaway insertion.`,

    isComplete(state: CubeState): boolean {
      return TARGET_ORDER.every((t) => isEdgePlaced(state, t.slot, t.cubie));
    },

    nextStep(state: CubeState): StageStep | null {
      if (this.isComplete(state)) return null;

      const alreadyPlaced: number[] = [];
      const stillToPlace: MiddleTarget[] = [];
      for (const t of TARGET_ORDER) {
        if (isEdgePlaced(state, t.slot, t.cubie)) alreadyPlaced.push(t.slot);
        else stillToPlace.push(t);
      }

      const target = stillToPlace[0];
      const plan = planStep(state, target, [4, 5, 6, 7]);
      if (plan.kind === 'done') return null;

      const notation = formatMoves(plan.moves);
      const mnemonic =
        plan.kind === 'insert'
          ? plan.direction === 'right'
            ? `"Right-insert": U R U' R' U' F' U F. Mirror of left-insert — use when the edge's side color is to the right of its destination.`
            : `"Left-insert": U' L' U L U F U' F'. Mirror of right-insert.`
          : undefined;

      return {
        moves: plan.moves,
        targetPiece: edgeName(target, scheme),
        caseName:
          plan.kind === 'extract'
            ? `edge stuck in middle layer — need to extract with a throwaway insertion`
            : plan.direction === 'right'
              ? `edge on top, inserts to the right`
              : `edge on top, inserts to the left`,
        reason: buildReason(target, plan, scheme, notation),
        mnemonic,
        highlight: [...EDGE_SLOTS[target.slot]],
      };
    },
  };
}

export const middleEdgesStage = createMiddleEdgesStage();
