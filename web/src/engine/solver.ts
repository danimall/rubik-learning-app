// End-to-end solver composing all 7 beginner-method stages.
//
// Given a cube state, the Solver reports:
//   - which stage the learner is currently on
//   - the next teaching step (moves + reason + mnemonic)
//   - overall progress (completed stages / total stages)
//
// Callers advance one step at a time by applying the returned moves and
// re-querying, or walk through the full solve by repeatedly calling
// `nextStep` until `isSolved` is true.

import type { CubeState } from './state';
import { isSolved } from './state';
import type { Move } from './moves';
import { applyMoves } from './moves';
import { DEFAULT_COLOR_SCHEME, type ColorScheme } from './colorScheme';
import type { SolveStage, StageStep } from './stages/types';
import { createWhiteCrossStage } from './stages/whiteCross';
import { createWhiteCornersStage } from './stages/whiteCorners';
import { createMiddleEdgesStage } from './stages/middleEdges';
import { createYellowCrossStage } from './stages/yellowCross';
import { createYellowFaceStage } from './stages/yellowFace';
import { createCornerPermStage } from './stages/cornerPerm';
import { createEdgePermStage } from './stages/edgePerm';

export type SolverProgress = {
  /** 0..totalStages. The first unfinished stage's index. */
  currentStageIndex: number;
  totalStages: number;
  currentStage: SolveStage | null; // null when fully solved
  completedStages: SolveStage[];
  step: StageStep | null; // null when fully solved
};

export type SolverOptions = {
  scheme?: ColorScheme;
};

export class Solver {
  readonly stages: readonly SolveStage[];

  constructor(opts: SolverOptions = {}) {
    const scheme = opts.scheme ?? DEFAULT_COLOR_SCHEME;
    this.stages = [
      createWhiteCrossStage({ scheme }),
      createWhiteCornersStage({ scheme }),
      createMiddleEdgesStage({ scheme }),
      createYellowCrossStage({ scheme }),
      createYellowFaceStage({ scheme }),
      createCornerPermStage({ scheme }),
      createEdgePermStage({ scheme }),
    ];
  }

  /** Identify the current stage and compute the next teaching step. */
  progress(state: CubeState): SolverProgress {
    const completed: SolveStage[] = [];
    for (let i = 0; i < this.stages.length; i++) {
      const stage = this.stages[i];
      if (stage.isComplete(state)) {
        completed.push(stage);
        continue;
      }
      return {
        currentStageIndex: i,
        totalStages: this.stages.length,
        currentStage: stage,
        completedStages: completed,
        step: stage.nextStep(state),
      };
    }
    return {
      currentStageIndex: this.stages.length,
      totalStages: this.stages.length,
      currentStage: null,
      completedStages: completed,
      step: null,
    };
  }

  /** Convenience: just the next step, or null if solved. */
  nextStep(state: CubeState): StageStep | null {
    return this.progress(state).step;
  }

  /**
   * Fully solve: iteratively apply next steps until solved or an iteration cap
   * is hit. Returns the list of steps executed and the final state.
   */
  solve(state: CubeState, maxIterations = 100): { steps: StageStep[]; final: CubeState; moves: Move[] } {
    const steps: StageStep[] = [];
    const moves: Move[] = [];
    let current = state;
    for (let i = 0; i < maxIterations; i++) {
      if (isSolved(current)) break;
      const step = this.nextStep(current);
      if (!step) break;
      steps.push(step);
      moves.push(...step.moves);
      current = applyMoves(current, step.moves);
    }
    return { steps, final: current, moves };
  }
}
