// @vitest-environment jsdom
//
// Component-level tests for the side panel. Uses jsdom + React Testing Library.
// Other component tests should opt into jsdom with the same directive at the
// top of the file; engine tests stay on the default node environment.

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { SidePanel } from './SidePanel';
import { useApp } from '../store';
import { SOLVED, parseMoves } from '../engine';

function resetStore() {
  useApp.setState({
    cubeState: SOLVED,
    pendingMoves: [],
    isAnimating: false,
    highlightIndices: new Set<number>(),
  });
}

describe('<SidePanel />', () => {
  beforeEach(() => {
    cleanup();
    resetStore();
  });

  it('renders the title and subtitle', () => {
    render(<SidePanel />);
    expect(screen.getByRole('heading', { level: 1, name: /rubik/i })).toBeInTheDocument();
    expect(screen.getByText(/beginner's layer-by-layer/i)).toBeInTheDocument();
  });

  it('shows the "Solved!" card on a solved state', () => {
    render(<SidePanel />);
    expect(screen.getByRole('heading', { level: 2, name: /solved/i })).toBeInTheDocument();
    expect(screen.getByText(/scramble to try another solve/i)).toBeInTheDocument();
  });

  it('disables "Apply next step" and "Solve the rest" when solved', () => {
    render(<SidePanel />);
    expect(screen.getByRole('button', { name: /apply next step/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /solve the rest/i })).toBeDisabled();
  });

  it('enables "Apply next step" once the cube is scrambled', () => {
    render(<SidePanel />);
    act(() => useApp.getState().scramble());
    expect(screen.getByRole('button', { name: /apply next step/i })).not.toBeDisabled();
  });

  it('renders the current step card after scrambling', () => {
    render(<SidePanel />);
    act(() => useApp.getState().scramble());
    expect(screen.getByText(/placing:/i)).toBeInTheDocument();
    // The notation section labels its block with "Moves" and includes a move
    // count badge. We look for that specific container class.
    expect(document.querySelector('.notation .notation-label')).toBeTruthy();
    expect(document.querySelector('.notation code')?.textContent?.length).toBeGreaterThan(0);
  });

  it('disables every action button while animation is in progress', () => {
    render(<SidePanel />);
    act(() => useApp.getState().scramble());
    act(() => {
      useApp.setState({
        pendingMoves: parseMoves('R U'),
        isAnimating: true,
      });
    });
    for (const label of ['Scramble', 'Reset', 'Apply next step', 'Solve the rest']) {
      expect(screen.getByRole('button', { name: new RegExp(label, 'i') })).toBeDisabled();
    }
  });

  it('clicking Scramble updates the cube state', () => {
    render(<SidePanel />);
    const before = useApp.getState().cubeState;
    fireEvent.click(screen.getByRole('button', { name: /scramble/i }));
    const after = useApp.getState().cubeState;
    expect(after).not.toEqual(before);
  });

  it('clicking Reset returns to solved state from a scrambled one', () => {
    render(<SidePanel />);
    act(() => useApp.getState().scramble());
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));
    expect(useApp.getState().cubeState).toEqual(SOLVED);
  });

  it('shows progress indicator with all 7 stages', () => {
    render(<SidePanel />);
    // 7 stage list items rendered.
    const stageItems = screen.getAllByText(/\b(cross|corners|edges|face|positions)\b/i, {
      selector: '.stage-name',
    });
    expect(stageItems.length).toBe(7);
  });
});
