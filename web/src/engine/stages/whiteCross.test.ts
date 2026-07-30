import { describe, expect, it } from 'vitest';
import { SOLVED } from '../state';
import { applyMoves, formatMoves } from '../moves';
import { scramble } from '../scramble';
import { whiteCrossStage } from './whiteCross';

function solveWhiteCross(initial: ReturnType<typeof applyMoves>): {
  steps: ReturnType<typeof whiteCrossStage.nextStep>[];
  final: ReturnType<typeof applyMoves>;
} {
  const steps: ReturnType<typeof whiteCrossStage.nextStep>[] = [];
  let state = initial;
  // Hard cap to catch infinite loops defensively.
  for (let i = 0; i < 8; i++) {
    if (whiteCrossStage.isComplete(state)) break;
    const step = whiteCrossStage.nextStep(state);
    if (!step) break;
    steps.push(step);
    state = applyMoves(state, step.moves);
  }
  return { steps, final: state };
}

describe('whiteCross stage', () => {
  it('is complete on solved state', () => {
    expect(whiteCrossStage.isComplete(SOLVED)).toBe(true);
    expect(whiteCrossStage.nextStep(SOLVED)).toBe(null);
  });

  it('solves the white cross from 50 random scrambles', () => {
    let totalMoves = 0;
    let maxMoves = 0;
    let maxSteps = 0;
    for (let trial = 0; trial < 50; trial++) {
      const scrambled = applyMoves(SOLVED, scramble(25));
      const { steps, final } = solveWhiteCross(scrambled);
      expect(whiteCrossStage.isComplete(final)).toBe(true);
      const moveCount = steps.reduce((acc, s) => acc + (s?.moves.length ?? 0), 0);
      totalMoves += moveCount;
      maxMoves = Math.max(maxMoves, moveCount);
      maxSteps = Math.max(maxSteps, steps.length);
    }
    // Sanity: beginner-style white cross is typically 6-10 moves total; we
    // allow up to 32 here (4 edges × 8-move bound).
    expect(totalMoves / 50).toBeLessThan(20);
    // Each stage invocation must return a non-null step with at least one move
    // until complete.
    expect(maxSteps).toBeLessThanOrEqual(4);
  });

  it('every step includes a reason and target piece name', () => {
    const scrambled = applyMoves(SOLVED, scramble(25));
    const { steps } = solveWhiteCross(scrambled);
    for (const step of steps) {
      expect(step).not.toBeNull();
      expect(step!.reason.length).toBeGreaterThan(20);
      expect(step!.targetPiece.length).toBeGreaterThan(0);
      expect(step!.caseName.length).toBeGreaterThan(0);
      expect(step!.highlight.length).toBeGreaterThan(0);
    }
  });

  it('dumps 3 example solves for tone review', () => {
    // Not an assertion — prints example reasoning to test output so we can
    // judge the pedagogy voice.
    for (let trial = 0; trial < 3; trial++) {
      const scrambleMoves = scramble(25);
      const scrambled = applyMoves(SOLVED, scrambleMoves);
      const { steps } = solveWhiteCross(scrambled);
      console.log(`\n--- Example ${trial + 1} ---`);
      console.log(`Scramble: ${formatMoves(scrambleMoves)}`);
      steps.forEach((s, i) => {
        if (!s) return;
        console.log(`\nStep ${i + 1}: ${formatMoves(s.moves)}`);
        console.log(`  Target: ${s.targetPiece}`);
        console.log(`  Case:   ${s.caseName}`);
        console.log(`  Reason: ${s.reason}`);
      });
    }
  });
});
