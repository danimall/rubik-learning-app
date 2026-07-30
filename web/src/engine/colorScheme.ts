// Color-name mapping used for pedagogy text.
//
// The engine itself is colorblind — faces are named by position (U, D, F, R,
// L, B). The ColorScheme maps each face to a human-readable color nickname
// for teaching text ("the white-green edge"). Phase 4's camera scan will
// auto-populate this from the user's actual cube.

import type { Face } from './state';

export type ColorScheme = Readonly<Record<Face, string>>;

// US speedcubing convention (white on bottom / D, yellow on top / U).
export const DEFAULT_COLOR_SCHEME: ColorScheme = {
  U: 'yellow',
  D: 'white',
  F: 'green',
  R: 'red',
  L: 'orange',
  B: 'blue',
};
