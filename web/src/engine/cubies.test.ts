import { describe, expect, it } from 'vitest';
import { SOLVED, clone, type Color } from './state';
import { FACE_BASES } from './state';
import { applyMoves, parseMoves } from './moves';
import { decode, validate } from './cubies';
import { scramble } from './scramble';

describe('validate', () => {
  it('solved state is valid', () => {
    const result = validate(SOLVED);
    expect(result.ok).toBe(true);
  });

  it('scrambled state is valid', () => {
    const state = applyMoves(SOLVED, parseMoves("R U R' U' F R U R' U' F'"));
    expect(validate(state).ok).toBe(true);
  });

  it('detects wrong color count', () => {
    const bad = clone(SOLVED);
    bad[0] = 'R'; // one U sticker became R
    const result = validate(bad);
    expect(result.ok).toBe(false);
  });

  it('detects a single twisted corner (orientation sum != 0 mod 3)', () => {
    // Manually twist the URF corner one CW step.
    // URF stickers are at U[8], R[0], F[2]. A CW twist rotates them:
    //   old U[8] → R[0], old R[0] → F[2], old F[2] → U[8]
    const bad = clone(SOLVED);
    const u8 = bad[FACE_BASES.U + 8];
    const r0 = bad[FACE_BASES.R + 0];
    const f2 = bad[FACE_BASES.F + 2];
    bad[FACE_BASES.R + 0] = u8;
    bad[FACE_BASES.F + 2] = r0;
    bad[FACE_BASES.U + 8] = f2;
    const result = validate(bad as Color[]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/twisted/i);
  });

  it('detects a single flipped edge', () => {
    // Flip the UF edge: U[7] ↔ F[1].
    const bad = clone(SOLVED);
    [bad[FACE_BASES.U + 7], bad[FACE_BASES.F + 1]] = [
      bad[FACE_BASES.F + 1],
      bad[FACE_BASES.U + 7],
    ];
    const result = validate(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/flipped/i);
  });

  it('accepts 100 random scrambles', () => {
    for (let i = 0; i < 100; i++) {
      const state = applyMoves(SOLVED, scramble(25));
      expect(validate(state).ok).toBe(true);
    }
  });
});

describe('decode', () => {
  it('solved state has identity permutations and zero orientation', () => {
    const dec = decode(SOLVED)!;
    expect(dec.cornerPerm).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(dec.edgePerm).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(dec.cornerOri.every((o) => o === 0)).toBe(true);
    expect(dec.edgeOri.every((o) => o === 0)).toBe(true);
  });
});
