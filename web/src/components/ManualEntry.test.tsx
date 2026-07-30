// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { ManualEntry } from './ManualEntry';
import { useApp } from '../store';
import { SOLVED, applyMoves, parseMoves, type Color, FACE_BASES } from '../engine';

function resetStore() {
  useApp.setState({
    cubeState: SOLVED,
    pendingMoves: [],
    isAnimating: false,
    highlightIndices: new Set<number>(),
  });
}

function Harness({ open = true }: { open?: boolean }) {
  return <ManualEntry open={open} onClose={() => undefined} />;
}

describe('<ManualEntry />', () => {
  beforeEach(() => {
    cleanup();
    resetStore();
  });
  afterEach(cleanup);

  it('does not render when closed', () => {
    render(<Harness open={false} />);
    expect(screen.queryByText(/enter cube state/i)).toBeNull();
  });

  it('renders the net and header when open', () => {
    render(<Harness />);
    expect(screen.getByRole('heading', { name: /enter cube state/i })).toBeInTheDocument();
    const stickers = screen.getAllByRole('button').filter((b) =>
      b.getAttribute('aria-label')?.match(/position \d, color [URFDLB]/),
    );
    expect(stickers.length).toBe(54);
  });

  it('applies a valid cube state to the store', () => {
    // Pre-seed the store with a scrambled state so Apply has something to do.
    const scrambled = applyMoves(SOLVED, parseMoves("R U R' U'"));
    useApp.setState({ cubeState: scrambled });

    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /^apply$/i }));

    expect(useApp.getState().cubeState).toEqual(scrambled);
  });

  it('rejects an invalid cube state with a visible reason', () => {
    render(<Harness />);
    // Break solvability: click a non-center white/D sticker once so the
    // color counts go off.
    const d0 = screen.getByLabelText(/D face, position 0/);
    act(() => fireEvent.click(d0));

    fireEvent.click(screen.getByRole('button', { name: /^apply$/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('alert').textContent).toMatch(/invalid cube state/i);
    // Store should NOT have been updated — it retains the initial state.
    const dAfter = useApp.getState().cubeState[FACE_BASES.D + 0];
    expect(dAfter).toBe<Color>('D');
  });

  it('Reset button fills the net with the solved state', () => {
    render(<Harness />);
    // Nudge draft away from solved
    const u0 = screen.getByLabelText(/U face, position 0/);
    act(() => fireEvent.click(u0));
    // Click reset
    fireEvent.click(screen.getByRole('button', { name: /reset to solved/i }));
    // U[0] sticker should be back to 'U' color.
    expect(screen.queryByLabelText(/U face, position 0, color U/)).toBeInTheDocument();
  });
});
