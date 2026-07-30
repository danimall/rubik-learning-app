import { describe, expect, it } from 'vitest';
import { SOLVED } from '../state';
import { applyMoves } from '../moves';
import { scramble } from '../scramble';
import { whiteCrossStage } from './whiteCross';
import { whiteCornersStage } from './whiteCorners';

function runStage(
  initial: ReturnType<typeof applyMoves>,
  stage: typeof whiteCrossStage,
  maxSteps = 10,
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

describe('whiteCorners stage', () => {
  it('is complete on solved state', () => {
    expect(whiteCornersStage.isComplete(SOLVED)).toBe(true);
  });

  it('solves the first layer from 25 random scrambles (cross + corners)', () => {
    for (let trial = 0; trial < 25; trial++) {
      const scrambled = applyMoves(SOLVED, scramble(25));
      const afterCross = runStage(scrambled, whiteCrossStage);
      expect(whiteCrossStage.isComplete(afterCross)).toBe(true);
      const afterCorners = runStage(afterCross, whiteCornersStage);
      expect(whiteCornersStage.isComplete(afterCorners)).toBe(true);
      // Cross must still hold.
      expect(whiteCrossStage.isComplete(afterCorners)).toBe(true);
    }
  });
});
