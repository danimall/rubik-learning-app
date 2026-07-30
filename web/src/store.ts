// App-wide state (Zustand).
//
// Holds the current cube state, a shared Solver instance, and the action
// queue for animated moves. Components subscribe to whatever slice they need.

import { create } from 'zustand';
import {
  SOLVED,
  applyMoves,
  scramble,
  Solver,
  type CubeState,
  type Move,
  type StageStep,
} from './engine';
import type { SolveStage } from './engine';

/** A snapshot of the solver's view of the cube, captured at the moment the
 *  animation queue was empty. The UI renders from this snapshot while moves
 *  are pending so transient mid-sequence states don't cause the stage display
 *  to appear to regress. */
export type DisplayedProgress = {
  currentStageIndex: number;
  totalStages: number;
  currentStage: SolveStage | null;
  completedStages: SolveStage[];
  step: StageStep | null;
};

export type AppState = {
  cubeState: CubeState;
  solver: Solver;

  // Action queue: moves pending animation. The 3D component plays these one
  // by one; completing each one calls `commitMove` which updates cubeState.
  pendingMoves: Move[];
  isAnimating: boolean;

  /** Sticker indices to highlight in the 3D scene. Driven by the current
   *  teaching step so the learner can see which piece we're placing. */
  highlightIndices: Set<number>;

  /** Stable snapshot of stage/step for the UI — see DisplayedProgress. */
  progressSnapshot: DisplayedProgress;

  /** Getter for the current teaching step that respects the animation queue. */
  currentStep(): StageStep | null;

  /** Getter for the progress view that should be rendered. Returns the
   *  snapshot while moves are pending; recomputes fresh when idle. */
  displayedProgress(): DisplayedProgress;

  scramble: () => void;
  reset: () => void;
  applyNextSolverStep: () => void;
  applyAllRemaining: () => void;
  enqueueMoves: (moves: Move[]) => void;
  setAnimating: (a: boolean) => void;
  commitMove: (move: Move) => void;
  /** Replace the cube state wholesale (e.g., from manual entry or scan).
   *  Caller is responsible for validating the state first. */
  setCubeState: (state: CubeState) => void;
};

function highlightsFor(solver: Solver, state: CubeState): Set<number> {
  const step = solver.nextStep(state);
  if (!step) return new Set();
  return new Set(step.highlight);
}

function snapshotProgress(solver: Solver, state: CubeState): DisplayedProgress {
  const p = solver.progress(state);
  return {
    currentStageIndex: p.currentStageIndex,
    totalStages: p.totalStages,
    currentStage: p.currentStage,
    completedStages: p.completedStages,
    step: p.step,
  };
}

const initialSolver = new Solver();

export const useApp = create<AppState>((set, get) => ({
  cubeState: SOLVED,
  solver: initialSolver,
  pendingMoves: [],
  isAnimating: false,
  highlightIndices: new Set<number>(),
  progressSnapshot: snapshotProgress(initialSolver, SOLVED),

  currentStep() {
    const { pendingMoves, solver, cubeState } = get();
    // While moves are pending we're mid-animation on that very step; no
    // component should be trying to render "the next step" in that window.
    // Return null as a clear signal; SidePanel reads from progressSnapshot
    // directly instead.
    if (pendingMoves.length > 0) return null;
    return solver.nextStep(cubeState);
  },

  displayedProgress() {
    const { pendingMoves, progressSnapshot, solver, cubeState } = get();
    if (pendingMoves.length > 0) return progressSnapshot;
    return snapshotProgress(solver, cubeState);
  },

  scramble() {
    const moves = scramble(25);
    const newState = applyMoves(SOLVED, moves);
    const { solver } = get();
    set({
      cubeState: newState,
      pendingMoves: [],
      highlightIndices: highlightsFor(solver, newState),
      progressSnapshot: snapshotProgress(solver, newState),
    });
  },

  reset() {
    const { solver } = get();
    set({
      cubeState: SOLVED,
      pendingMoves: [],
      highlightIndices: new Set(),
      progressSnapshot: snapshotProgress(solver, SOLVED),
    });
  },

  applyNextSolverStep() {
    const { solver, cubeState, enqueueMoves } = get();
    const step = solver.nextStep(cubeState);
    if (!step) return;
    enqueueMoves(step.moves);
  },

  applyAllRemaining() {
    const { solver, cubeState, enqueueMoves } = get();
    const { moves } = solver.solve(cubeState);
    if (moves.length > 0) enqueueMoves(moves);
  },

  enqueueMoves(moves) {
    // Freeze the progress view at the moment the sequence starts. If the
    // caller is already partway through a queue we don't overwrite — the
    // snapshot represents "what stage are we on right now from the user's
    // POV", not "which step is queued." When the queue fully drains, commit
    // refreshes both the snapshot and the highlights.
    set((s) => {
      const startingFresh = s.pendingMoves.length === 0;
      return {
        pendingMoves: [...s.pendingMoves, ...moves],
        progressSnapshot: startingFresh
          ? snapshotProgress(s.solver, s.cubeState)
          : s.progressSnapshot,
      };
    });
  },

  setAnimating(a) {
    set({ isAnimating: a });
  },

  setCubeState(state) {
    const { solver } = get();
    set({
      cubeState: state,
      pendingMoves: [],
      isAnimating: false,
      highlightIndices: highlightsFor(solver, state),
      progressSnapshot: snapshotProgress(solver, state),
    });
  },

  commitMove(move) {
    const { cubeState, pendingMoves, solver, highlightIndices, progressSnapshot } = get();
    const next = applyMoves(cubeState, [move]);
    const remaining = pendingMoves.slice(1);
    // Recompute UI-visible things only when the queue drains. Until then we
    // keep showing the snapshot captured at queue-start, so mid-sequence
    // transient states (e.g., temporarily broken cross during a sexy-move
    // extraction) don't cause the stage display to regress.
    const queueDrained = remaining.length === 0;
    set({
      cubeState: next,
      pendingMoves: remaining,
      highlightIndices: queueDrained ? highlightsFor(solver, next) : highlightIndices,
      progressSnapshot: queueDrained ? snapshotProgress(solver, next) : progressSnapshot,
    });
  },
}));
