// Debug tests — narrow down which face cycle is misconfigured.
import { describe, expect, it } from 'vitest';
import { SOLVED, isSolved } from './state';
import { applyMoves, parseMoves as parse } from './moves';

// Any sexy-like commutator applied 6 times should = identity on a solved cube,
// for any face pair that commutes the same way (R/U, L/U, F/R, etc.).
describe('commutator identities across all face pairs', () => {
  // Each (A, B) pair below should satisfy (A B A' B')^6 = identity only if
  // A and B are adjacent (share an edge). Non-adjacent faces (opposite faces
  // like R/L, U/D, F/B) commute — their commutator is trivial (identity after
  // 1 application). So we only test adjacent pairs.
  const adjacentPairs: Array<[string, string]> = [
    ['R', 'U'], ['R', 'D'], ['R', 'F'], ['R', 'B'],
    ['L', 'U'], ['L', 'D'], ['L', 'F'], ['L', 'B'],
    ['F', 'U'], ['F', 'D'],
    ['B', 'U'], ['B', 'D'],
  ];

  for (const [a, b] of adjacentPairs) {
    it(`(${a} ${b} ${a}' ${b}')^6 = solved`, () => {
      const comm = parse(`${a} ${b} ${a}' ${b}'`);
      const moves = Array(6).fill(comm).flat();
      expect(isSolved(applyMoves(SOLVED, moves))).toBe(true);
    });
  }
});

describe('opposite faces commute', () => {
  it('R L R\' L\' = solved', () => {
    expect(isSolved(applyMoves(SOLVED, parse("R L R' L'")))).toBe(true);
  });
  it('U D U\' D\' = solved', () => {
    expect(isSolved(applyMoves(SOLVED, parse("U D U' D'")))).toBe(true);
  });
  it('F B F\' B\' = solved', () => {
    expect(isSolved(applyMoves(SOLVED, parse("F B F' B'")))).toBe(true);
  });
});
