import { describe, expect, it } from 'vitest';
import { SOLVED } from './state';
import { STICKER_PLACEMENTS, CUBIE_POSITIONS, cubieKey, placementsByCubie } from './rendering';

describe('rendering mapping', () => {
  it('has 54 sticker placements', () => {
    expect(STICKER_PLACEMENTS.length).toBe(54);
  });

  it('assigns each sticker a unique (cubie, face) pair', () => {
    const seen = new Set<string>();
    for (const p of STICKER_PLACEMENTS) {
      const key = `${cubieKey(p.cubie)}:${p.face}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBe(54);
  });

  it('uses 26 unique cubie positions (all surface cubies)', () => {
    const cubieKeys = new Set(STICKER_PLACEMENTS.map((p) => cubieKey(p.cubie)));
    expect(cubieKeys.size).toBe(26);
    expect(CUBIE_POSITIONS.length).toBe(26);
  });

  it('no sticker is placed at the hidden center', () => {
    for (const p of STICKER_PLACEMENTS) {
      expect(p.cubie).not.toEqual([0, 0, 0]);
    }
  });

  it('each face has one center cubie with exactly one sticker on that face', () => {
    const byCubie = placementsByCubie(SOLVED);
    // Centers live at the face-axis unit vectors:
    //   U: (0, 1, 0), D: (0, -1, 0)
    //   F: (0, 0, 1), B: (0, 0, -1)
    //   R: (1, 0, 0), L: (-1, 0, 0)
    const centers = [
      { pos: [0, 1, 0], face: 'U', color: 'U' },
      { pos: [0, -1, 0], face: 'D', color: 'D' },
      { pos: [0, 0, 1], face: 'F', color: 'F' },
      { pos: [0, 0, -1], face: 'B', color: 'B' },
      { pos: [1, 0, 0], face: 'R', color: 'R' },
      { pos: [-1, 0, 0], face: 'L', color: 'L' },
    ] as const;
    for (const c of centers) {
      const p = byCubie.get(cubieKey(c.pos as unknown as [number, number, number]));
      expect(p).toBeDefined();
      expect(p!.length).toBe(1);
      expect(p![0].face).toBe(c.face);
      expect(p![0].color).toBe(c.color);
    }
  });

  it('corner cubies have exactly 3 stickers; edge cubies have 2', () => {
    const byCubie = placementsByCubie(SOLVED);
    for (const pos of CUBIE_POSITIONS) {
      const nonZero = pos.filter((v) => v !== 0).length;
      const stickers = byCubie.get(cubieKey(pos))!;
      // Number of outward-facing stickers = number of non-zero coords.
      expect(stickers.length).toBe(nonZero);
    }
  });
});
