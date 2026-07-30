// Bounded BFS over face turns, used by stages to plan the shortest sequence
// that reaches a goal state.
//
// We keep the branching down by pruning two kinds of trivially redundant
// successors:
//   - Same face twice in a row (e.g., R followed by R' or R2).
//   - Two commuting opposite-face turns where the second reverses a move we
//     already made with the same opposite pair on the previous two moves
//     (e.g., R L R is redundant only if it produces no net change; we only
//     prune strict same-face repeats here, which is sufficient to keep BFS
//     fast at the depths we care about).
//
// The search is breadth-first, so the first path found is shortest.

import { applyMove, type Move, type Direction } from '../moves';
import type { CubeState, Face } from '../state';

const FACES: readonly Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const DIRECTIONS: readonly Direction[] = ['CW', 'CCW', '180'];

const ALL_MOVES: readonly Move[] = FACES.flatMap((face) =>
  DIRECTIONS.map((direction) => ({ face, direction })),
);

export type GoalPredicate = (state: CubeState) => boolean;

/**
 * Find the shortest move sequence from `start` that satisfies `goal`.
 * Returns null if no sequence of length ≤ maxDepth exists.
 *
 * We encode visited states by their 54-char sticker string. At depth ≤ 7 this
 * fits comfortably in memory for a single-piece insertion.
 */
export function bfs(
  start: CubeState,
  goal: GoalPredicate,
  maxDepth = 8,
): Move[] | null {
  if (goal(start)) return [];

  const key = (s: CubeState) => s.join('');

  type Node = { state: CubeState; path: Move[] };
  let frontier: Node[] = [{ state: start, path: [] }];
  const visited = new Set<string>([key(start)]);

  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: Node[] = [];
    for (const node of frontier) {
      const lastFace = node.path.length > 0 ? node.path[node.path.length - 1].face : null;
      for (const move of ALL_MOVES) {
        if (move.face === lastFace) continue; // skip same-face consecutive turns
        const newState = applyMove(node.state, move);
        const k = key(newState);
        if (visited.has(k)) continue;
        visited.add(k);
        const newPath = [...node.path, move];
        if (goal(newState)) return newPath;
        next.push({ state: newState, path: newPath });
      }
    }
    frontier = next;
    if (frontier.length === 0) return null;
  }
  return null;
}
