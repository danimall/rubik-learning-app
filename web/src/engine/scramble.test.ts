import { describe, expect, it } from 'vitest';
import { SOLVED, isSolved } from './state';
import { applyMoves, inverseMoves } from './moves';
import { scramble } from './scramble';
import { validate } from './cubies';

describe('scrambler', () => {
  it('produces the requested number of moves', () => {
    expect(scramble(25).length).toBe(25);
    expect(scramble(10).length).toBe(10);
  });

  it('never repeats the same face twice in a row', () => {
    for (let trial = 0; trial < 20; trial++) {
      const moves = scramble(50);
      for (let i = 1; i < moves.length; i++) {
        expect(moves[i].face).not.toBe(moves[i - 1].face);
      }
    }
  });

  it('produces a solvable state', () => {
    for (let trial = 0; trial < 20; trial++) {
      const state = applyMoves(SOLVED, scramble(25));
      const result = validate(state);
      if (!result.ok) {
        throw new Error(`Scramble produced invalid state: ${result.reason}`);
      }
    }
  });

  it('state un-scrambles via inverse', () => {
    for (let trial = 0; trial < 10; trial++) {
      const moves = scramble(25);
      const scrambled = applyMoves(SOLVED, moves);
      const unscrambled = applyMoves(scrambled, inverseMoves(moves));
      expect(isSolved(unscrambled)).toBe(true);
    }
  });
});
