import { describe, expect, it } from 'vitest';
import { SOLVED, isSolved } from './state';
import { applyMoves, formatMoves } from './moves';
import { scramble } from './scramble';
import { Solver } from './solver';

describe('Solver', () => {
  const solver = new Solver();

  it('reports "solved" status on a solved cube', () => {
    const p = solver.progress(SOLVED);
    expect(p.currentStage).toBeNull();
    expect(p.step).toBeNull();
    expect(p.completedStages.length).toBe(p.totalStages);
  });

  it('solves 50 random scrambles end-to-end', () => {
    for (let trial = 0; trial < 50; trial++) {
      const scrambled = applyMoves(SOLVED, scramble(25));
      const { final, steps } = solver.solve(scrambled);
      expect(isSolved(final)).toBe(true);
      // Every step should have a non-empty reason and target.
      for (const s of steps) {
        expect(s.reason.length).toBeGreaterThan(20);
        expect(s.targetPiece.length).toBeGreaterThan(0);
      }
    }
  });

  it('dumps one full solve for inspection', () => {
    const scrambleMoves = scramble(25);
    const scrambled = applyMoves(SOLVED, scrambleMoves);
    const { steps, moves } = solver.solve(scrambled);
    console.log(`\nScramble: ${formatMoves(scrambleMoves)}`);
    console.log(`Total solution moves: ${moves.length}`);
    console.log(`Steps: ${steps.length}`);
    steps.forEach((s, i) => {
      console.log(`\n[${i + 1}] ${s.targetPiece} — ${s.caseName}`);
      console.log(`    Moves: ${formatMoves(s.moves)}`);
      if (s.mnemonic) console.log(`    Mnemonic: ${s.mnemonic}`);
      console.log(`    Reason: ${s.reason.slice(0, 200)}${s.reason.length > 200 ? '…' : ''}`);
    });
  });
});
