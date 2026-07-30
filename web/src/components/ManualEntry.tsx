// Manual cube-state entry modal.
//
// User-flow:
//   1. Open from the side panel ("Enter cube state" button).
//   2. Modal shows a 2D net prefilled with the current cube state.
//   3. User clicks stickers to cycle colors until the net matches their real
//      cube.
//   4. On submit we validate; if valid, set the store's cube state. If not,
//      display the validator's reason and keep the modal open.

import { useState } from 'react';
import { CubeNet } from './CubeNet';
import { SOLVED, validate, type CubeState } from '../engine';
import { useApp } from '../store';

export type ManualEntryProps = {
  open: boolean;
  onClose: () => void;
};

export function ManualEntry({ open, onClose }: ManualEntryProps) {
  const currentState = useApp((s) => s.cubeState);
  const setCubeState = useApp((s) => s.setCubeState);

  const [draft, setDraft] = useState<CubeState>(currentState);
  const [error, setError] = useState<string | null>(null);

  // Sync the draft whenever the modal opens from a fresh cube state.
  // (Re-runs when `open` or `currentState` changes.)
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setDraft(currentState);
      setError(null);
    }
  }

  if (!open) return null;

  const handleSubmit = () => {
    const result = validate(draft);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    setCubeState(draft);
    onClose();
  };

  const handleReset = () => {
    setDraft(SOLVED);
    setError(null);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="manual-entry-title">
      <div className="modal">
        <header className="modal-header">
          <h2 id="manual-entry-title">Enter cube state</h2>
          <button className="btn-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="modal-body">
          <p className="modal-instructions">
            Click a sticker to cycle its color. Centers are fixed — they define
            the color scheme. When the net matches your real cube, click Apply.
          </p>

          <CubeNet state={draft} onChange={setDraft} />

          {error && (
            <div className="modal-error" role="alert">
              <strong>Invalid cube state:</strong> {error}
            </div>
          )}
        </div>

        <footer className="modal-footer">
          <button onClick={handleReset} className="btn-secondary">
            Reset to solved
          </button>
          <button onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button onClick={handleSubmit} className="btn-primary">
            Apply
          </button>
        </footer>
      </div>
    </div>
  );
}
