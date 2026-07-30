import { beforeEach, describe, expect, it } from 'vitest';
import { useApp } from './store';
import {
  SOLVED,
  applyMoves,
  isSolved,
  parseMoves,
  type Move,
} from './engine';

// Zustand stores persist across tests in the same module; reset before each.
function resetStore() {
  useApp.setState({
    cubeState: SOLVED,
    pendingMoves: [],
    isAnimating: false,
    highlightIndices: new Set<number>(),
  });
}

describe('useApp store', () => {
  beforeEach(resetStore);

  describe('initial state', () => {
    it('starts on the solved cube with empty queue and no highlights', () => {
      const s = useApp.getState();
      expect(s.cubeState).toEqual(SOLVED);
      expect(s.pendingMoves).toEqual([]);
      expect(s.isAnimating).toBe(false);
      expect(s.highlightIndices.size).toBe(0);
    });

    it('currentStep returns null on solved state', () => {
      expect(useApp.getState().currentStep()).toBeNull();
    });
  });

  describe('scramble', () => {
    it('produces a non-solved state', () => {
      useApp.getState().scramble();
      expect(isSolved(useApp.getState().cubeState)).toBe(false);
    });

    it('populates highlights from the solver\'s first step', () => {
      useApp.getState().scramble();
      const s = useApp.getState();
      // After scrambling, the solver should have something for us to do.
      expect(s.currentStep()).not.toBeNull();
      // Highlights come from the first step's highlight array, which must be
      // non-empty for a non-trivial stage.
      expect(s.highlightIndices.size).toBeGreaterThan(0);
    });

    it('clears any pending moves', () => {
      useApp.setState({ pendingMoves: parseMoves('R U R') });
      useApp.getState().scramble();
      expect(useApp.getState().pendingMoves).toEqual([]);
    });
  });

  describe('reset', () => {
    it('returns to solved state and clears queue + highlights', () => {
      useApp.getState().scramble();
      useApp.getState().reset();
      const s = useApp.getState();
      expect(s.cubeState).toEqual(SOLVED);
      expect(s.pendingMoves).toEqual([]);
      expect(s.highlightIndices.size).toBe(0);
    });
  });

  describe('applyNextSolverStep', () => {
    it('is a no-op when the cube is already solved', () => {
      useApp.getState().applyNextSolverStep();
      expect(useApp.getState().pendingMoves).toEqual([]);
    });

    it('enqueues moves from the solver step on a non-solved state', () => {
      useApp.getState().scramble();
      const queueBefore = useApp.getState().pendingMoves.length;
      useApp.getState().applyNextSolverStep();
      expect(useApp.getState().pendingMoves.length).toBeGreaterThan(queueBefore);
    });
  });

  describe('applyAllRemaining', () => {
    it('enqueues a sequence that fully solves the current state', () => {
      useApp.getState().scramble();
      const scrambled = useApp.getState().cubeState;
      useApp.getState().applyAllRemaining();
      const final = applyMoves(scrambled, useApp.getState().pendingMoves);
      expect(isSolved(final)).toBe(true);
    });

    it('is a no-op on a solved state', () => {
      useApp.getState().applyAllRemaining();
      expect(useApp.getState().pendingMoves).toEqual([]);
    });
  });

  describe('enqueueMoves', () => {
    it('appends to the queue without replacing', () => {
      const first: Move[] = parseMoves('R U');
      const second: Move[] = parseMoves("R' U'");
      useApp.getState().enqueueMoves(first);
      useApp.getState().enqueueMoves(second);
      expect(useApp.getState().pendingMoves).toEqual([...first, ...second]);
    });
  });

  describe('setAnimating', () => {
    it('toggles isAnimating', () => {
      useApp.getState().setAnimating(true);
      expect(useApp.getState().isAnimating).toBe(true);
      useApp.getState().setAnimating(false);
      expect(useApp.getState().isAnimating).toBe(false);
    });
  });

  describe('commitMove', () => {
    it('applies the move and pops it from the queue', () => {
      const moves = parseMoves("R U R' U'");
      useApp.setState({
        cubeState: SOLVED,
        pendingMoves: moves,
      });
      useApp.getState().commitMove(moves[0]);
      const s = useApp.getState();
      expect(s.pendingMoves).toEqual(moves.slice(1));
      expect(s.cubeState).toEqual(applyMoves(SOLVED, [moves[0]]));
    });

    it('keeps highlights stable while queue has remaining moves', () => {
      useApp.getState().scramble();
      const step = useApp.getState().currentStep();
      if (!step) throw new Error('expected a next step after scramble');
      // Queue a multi-move step, set a known highlights value, commit the
      // first move — highlights should NOT change since more are queued.
      useApp.setState({ pendingMoves: step.moves, highlightIndices: new Set([42]) });
      useApp.getState().commitMove(step.moves[0]);
      // Only assert when there were ≥2 moves in the step (otherwise the queue
      // drained and highlights would legitimately recompute).
      if (step.moves.length >= 2) {
        expect(useApp.getState().highlightIndices.has(42)).toBe(true);
      }
    });

    it('recomputes highlights when the queue drains', () => {
      // Queue a single move, with stale highlights. After commit, highlights
      // should reflect the solver's step for the new state.
      const move: Move = parseMoves('R')[0];
      useApp.setState({
        cubeState: SOLVED,
        pendingMoves: [move],
        highlightIndices: new Set([42]),
      });
      useApp.getState().commitMove(move);
      const s = useApp.getState();
      expect(s.pendingMoves).toEqual([]);
      // Stale highlight (42) should have been cleared; new highlights reflect
      // the first teaching step from the post-R state.
      expect(s.highlightIndices.has(42)).toBe(false);
    });
  });

  describe('setCubeState', () => {
    it('replaces the cube state, clears queue, refreshes highlights + snapshot', () => {
      // Start with a stale queue and stale highlights.
      useApp.setState({
        pendingMoves: parseMoves('R U'),
        highlightIndices: new Set([42]),
      });
      const scrambled = applyMoves(SOLVED, parseMoves("R U R' U'"));
      useApp.getState().setCubeState(scrambled);
      const s = useApp.getState();
      expect(s.cubeState).toEqual(scrambled);
      expect(s.pendingMoves).toEqual([]);
      // Stale highlight should be gone.
      expect(s.highlightIndices.has(42)).toBe(false);
      // Snapshot should reflect the new state.
      expect(s.progressSnapshot.currentStageIndex).toBeGreaterThanOrEqual(0);
    });
  });

  describe('currentStep', () => {
    it('returns null while moves are pending (mid-animation)', () => {
      useApp.setState({ pendingMoves: parseMoves('R') });
      expect(useApp.getState().currentStep()).toBeNull();
    });

    it('returns the solver step when idle on a non-solved state', () => {
      useApp.getState().scramble();
      const step = useApp.getState().currentStep();
      expect(step).not.toBeNull();
      expect(step!.reason.length).toBeGreaterThan(0);
    });
  });

  describe('displayedProgress (regression: no mid-sequence rewind)', () => {
    // Bug reproduction: the solver's white-corners stage extracts a wrongly-
    // placed corner by running a full sexy move at that slot. Mid-sequence,
    // the cross edge on that side is temporarily displaced. If the UI reads
    // progress directly off cubeState, it appears to revert to stage 1.
    //
    // Fix contract: displayedProgress.currentStageIndex must be monotonic
    // while pendingMoves is non-empty — it reflects the stage we were on when
    // the sequence was queued, not whatever transient state the cube is in
    // right now.
    it('does not regress while a multi-move step is partially applied', () => {
      const { scramble: doScramble, applyNextSolverStep, commitMove } = useApp.getState();

      // Scramble and advance through cross + first corner placement so the
      // corner stage is active and some cross edges are already solved.
      doScramble();
      // Drain stages 1 and 2 step-by-step to reach a point where the corner
      // stage is in progress with at least one corner still to place.
      let guard = 0;
      while (guard++ < 50) {
        const { solver, cubeState } = useApp.getState();
        const p = solver.progress(cubeState);
        if (p.currentStageIndex >= 1 && p.completedStages.length >= 1) break;
        if (!p.step) break;
        // Apply the step's moves in full (skip animation).
        useApp.setState({ cubeState: applyMoves(cubeState, p.step.moves) });
      }

      // Now we're on the corners stage. Queue the next step and apply
      // half of its moves one-by-one, checking progress after each.
      applyNextSolverStep();
      const queued = [...useApp.getState().pendingMoves];
      if (queued.length < 2) return; // trivial case, no partial regression possible

      const stageAtQueueTime = useApp.getState().solver.progress(
        useApp.getState().cubeState,
      ).currentStageIndex;

      for (let i = 0; i < Math.floor(queued.length / 2); i++) {
        commitMove(queued[i]);
        const displayed = useApp.getState().displayedProgress();
        // The currently-shown stage must not regress below where we were
        // when the sequence started. (It may advance if a sub-sequence
        // completes an earlier stage, but it must not go backward.)
        expect(displayed.currentStageIndex).toBeGreaterThanOrEqual(stageAtQueueTime);
      }
    });
  });
});
