// Shared types for the step-by-step solver stages.
//
// A SolveStage represents one phase of the beginner's layer-by-layer method
// (white cross, white corners, middle layer, yellow cross, yellow edges,
// corner position, corner orientation). Each stage knows whether a state
// already satisfies it and can produce the next teaching step.

import type { CubeState } from '../state';
import type { Move } from '../moves';

export type StageStep = {
  /** Moves to execute for this step. */
  moves: Move[];
  /** Human-readable name of the piece being placed, e.g. "white-green edge". */
  targetPiece: string;
  /** A recognised pattern name, e.g. "Edge on bottom, white side-facing". */
  caseName: string;
  /** Plain-English explanation of what the moves accomplish and why. */
  reason: string;
  /** Optional mnemonic or nickname for the algorithm (e.g. "sexy move"). */
  mnemonic?: string;
  /** Sticker indices to highlight in the UI while this step is pending. */
  highlight: number[];
};

export interface SolveStage {
  /** Stable identifier, e.g. "white-cross". */
  readonly id: string;
  /** Display name, e.g. "White cross". */
  readonly name: string;
  /** One-line description shown at the top of this stage in the UI. */
  readonly description: string;
  /** True when the state satisfies this stage's goal. */
  isComplete(state: CubeState): boolean;
  /** Next teaching step to advance toward completion, or null if complete. */
  nextStep(state: CubeState): StageStep | null;
}
