// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { CubeNet } from './CubeNet';
import { SOLVED, type CubeState, type Color, FACE_BASES } from '../engine';
import { useState } from 'react';

function Harness({ initial }: { initial: CubeState }) {
  const [state, setState] = useState<CubeState>(initial);
  return (
    <div>
      <CubeNet state={state} onChange={setState} />
      <div data-testid="current" data-state={state.join('')} />
    </div>
  );
}

function currentState(): CubeState {
  const s = screen.getByTestId('current').getAttribute('data-state')!;
  return s.split('') as Color[];
}

describe('<CubeNet />', () => {
  afterEach(cleanup);

  it('renders 54 sticker buttons (6 faces × 9 positions)', () => {
    render(<Harness initial={SOLVED} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(54);
  });

  it('centers are disabled (cannot be edited)', () => {
    render(<Harness initial={SOLVED} />);
    // The center of each face is the 5th sticker (index 4, 1-indexed = 5th).
    // Pick one center explicitly:
    const buttons = screen.getAllByRole('button');
    // Find buttons whose aria-label mentions "position 4" — that's the center.
    const centers = buttons.filter((b) => b.getAttribute('aria-label')?.includes('position 4'));
    expect(centers.length).toBe(6);
    for (const c of centers) expect(c).toBeDisabled();
  });

  it('clicking a non-center sticker cycles its color', () => {
    render(<Harness initial={SOLVED} />);
    // U[0] starts as 'U' color; click it once → should become 'R'.
    const u0 = screen.getByLabelText(/U face, position 0, color U/i);
    fireEvent.click(u0);
    const s1 = currentState();
    expect(s1[FACE_BASES.U + 0]).toBe('R');

    // Click 5 more times to cycle all the way back.
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByLabelText(/U face, position 0/));
    const s2 = currentState();
    expect(s2[FACE_BASES.U + 0]).toBe('U');
  });

  it('clicking a center does not change state', () => {
    render(<Harness initial={SOLVED} />);
    const center = screen.getByLabelText(/U face, position 4/);
    fireEvent.click(center);
    const s = currentState();
    expect(s[FACE_BASES.U + 4]).toBe('U');
  });
});

