// Random-move scrambler.
// Avoids trivially-redundant sequences: no two consecutive turns on the same
// face, and no turn on a face whose opposite was the last move when the move
// before that was also on this face (prevents R L R-pattern which is non-
// redundant but visually noisy for scrambles). 25 moves is the WCA-ish length
// used for random-move scrambles; not random-state, which requires a solver.

import type { Face } from './state';
import type { Direction, Move } from './moves';

const FACES: readonly Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const OPPOSITE: Record<Face, Face> = {
  U: 'D', D: 'U', L: 'R', R: 'L', F: 'B', B: 'F',
};
const DIRECTIONS: readonly Direction[] = ['CW', 'CCW', '180'];

export type Rng = () => number;

export function scramble(length = 25, rng: Rng = Math.random): Move[] {
  const moves: Move[] = [];
  let prev: Face | null = null;
  let prevPrev: Face | null = null;

  for (let i = 0; i < length; i++) {
    let face: Face;
    do {
      face = FACES[Math.floor(rng() * FACES.length)];
    } while (
      face === prev ||
      (face === OPPOSITE[prev ?? 'U'] && prev === prevPrev)
    );
    const direction = DIRECTIONS[Math.floor(rng() * DIRECTIONS.length)];
    moves.push({ face, direction });
    prevPrev = prev;
    prev = face;
  }
  return moves;
}
