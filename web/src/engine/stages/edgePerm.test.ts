import { describe, expect, it } from 'vitest';
import { SOLVED, isSolved } from '../state';
import { applyMoves } from '../moves';
import { scramble } from '../scramble';
import { whiteCrossStage } from './whiteCross';
import { whiteCornersStage } from './whiteCorners';
import { middleEdgesStage } from './middleEdges';
import { yellowCrossStage } from './yellowCross';
import { yellowFaceStage } from './yellowFace';
import { cornerPermStage } from './cornerPerm';
import { edgePermStage } from './edgePerm';

function runStage(
  initial: ReturnType<typeof applyMoves>,
  stage: typeof whiteCrossStage,
  maxSteps = 15,
): ReturnType<typeof applyMoves> {
  let state = initial;
  for (let i = 0; i < maxSteps; i++) {
    if (stage.isComplete(state)) break;
    const step = stage.nextStep(state);
    if (!step) break;
    state = applyMoves(state, step.moves);
  }
  return state;
}

describe('edgePerm stage (end-to-end solve)', () => {
  it('is complete on solved state', () => {
    expect(edgePermStage.isComplete(SOLVED)).toBe(true);
  });

  it('fully solves 20 random scrambles via all 7 stages', () => {
    for (let trial = 0; trial < 20; trial++) {
      const scrambled = applyMoves(SOLVED, scramble(25));
      let state = runStage(scrambled, whiteCrossStage);
      state = runStage(state, whiteCornersStage);
      state = runStage(state, middleEdgesStage);
      state = runStage(state, yellowCrossStage, 6);
      state = runStage(state, yellowFaceStage, 15);
      state = runStage(state, cornerPermStage, 6);
      state = runStage(state, edgePermStage, 6);
      expect(isSolved(state)).toBe(true);
    }
  });
});
