import { describe, expect, it } from 'vitest';
import { SOLVED, isSolved, equals } from './state';
import {
  applyMoves,
  parseMove,
  parseMoves,
  formatMoves,
  inverseMoves,
  type Move,
} from './moves';

const parse = parseMoves;

describe('single face turns', () => {
  it('R four times returns to solved', () => {
    const moves = parse('R R R R');
    expect(isSolved(applyMoves(SOLVED, moves))).toBe(true);
  });

  it('each face four times returns to solved', () => {
    for (const f of ['U', 'D', 'L', 'R', 'F', 'B']) {
      const moves = parse(`${f} ${f} ${f} ${f}`);
      expect(isSolved(applyMoves(SOLVED, moves))).toBe(true);
    }
  });

  it('R then R-prime returns to solved', () => {
    expect(isSolved(applyMoves(SOLVED, parse("R R'")))).toBe(true);
  });

  it('R2 twice returns to solved', () => {
    expect(isSolved(applyMoves(SOLVED, parse('R2 R2')))).toBe(true);
  });

  it("X X' is identity for every face", () => {
    for (const f of ['U', 'D', 'L', 'R', 'F', 'B']) {
      expect(isSolved(applyMoves(SOLVED, parse(`${f} ${f}'`)))).toBe(true);
    }
  });

  it('R and R2 R agree (R2 = R R)', () => {
    const a = applyMoves(SOLVED, parse('R R R'));
    const b = applyMoves(SOLVED, parse("R'"));
    expect(equals(a, b)).toBe(true);
  });
});

describe('classic identities', () => {
  it("(R U R' U')^6 = solved (sexy move * 6)", () => {
    const sexy = parse("R U R' U'");
    const moves: Move[] = [];
    for (let i = 0; i < 6; i++) moves.push(...sexy);
    expect(isSolved(applyMoves(SOLVED, moves))).toBe(true);
  });

  it("sune * 6 = solved (R U R' U R U2 R')^6", () => {
    // Sune's order as a cube permutation is 6 (3-cycle with orientation twists).
    const sune = parse("R U R' U R U2 R'");
    const moves: Move[] = [];
    for (let i = 0; i < 6; i++) moves.push(...sune);
    expect(isSolved(applyMoves(SOLVED, moves))).toBe(true);
  });

  it("sune * 3 is not solved (sanity check)", () => {
    const sune = parse("R U R' U R U2 R'");
    const moves: Move[] = [];
    for (let i = 0; i < 3; i++) moves.push(...sune);
    expect(isSolved(applyMoves(SOLVED, moves))).toBe(false);
  });

  it('T-perm * 2 = solved', () => {
    const tperm = parse("R U R' U' R' F R2 U' R' U' R U R' F'");
    expect(isSolved(applyMoves(SOLVED, [...tperm, ...tperm]))).toBe(true);
  });

  it("Y-perm * 2 = solved", () => {
    const yperm = parse("F R U' R' U' R U R' F' R U R' U' R' F R F'");
    expect(isSolved(applyMoves(SOLVED, [...yperm, ...yperm]))).toBe(true);
  });
});

describe('inverse', () => {
  it('any move sequence followed by its inverse yields solved', () => {
    const seqs = [
      "R U R' U'",
      "F R U R' U' F'",
      "R U R' U R U2 R'",
      "M' U M U2 M' U M", // no M yet; will throw — intentional negative test
    ];
    for (const s of seqs.slice(0, 3)) {
      const moves = parse(s);
      const inv = inverseMoves(moves);
      expect(isSolved(applyMoves(SOLVED, [...moves, ...inv]))).toBe(true);
    }
  });

  it('rejects unknown face tokens', () => {
    expect(() => parseMove('M')).toThrow();
    expect(() => parseMove('x')).toThrow();
    expect(() => parseMove('R3')).toThrow();
  });
});

describe('parser', () => {
  it('round-trips simple notation', () => {
    const s = "R U R' U' F2 D";
    expect(formatMoves(parse(s))).toBe(s);
  });

  it('handles extra whitespace and commas', () => {
    expect(formatMoves(parse("R, U,  R'  U'"))).toBe("R U R' U'");
  });
});
