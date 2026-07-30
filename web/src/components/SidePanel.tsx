// Side panel: stage progress, current teaching step, controls.

import { useState } from 'react';
import { useApp } from '../store';
import { formatMoves, isSolved } from '../engine';
import { ManualEntry } from './ManualEntry';

export function SidePanel() {
  const cubeState = useApp((s) => s.cubeState);
  const solver = useApp((s) => s.solver);
  const pendingMoves = useApp((s) => s.pendingMoves);
  const isAnimating = useApp((s) => s.isAnimating);
  const progressSnapshot = useApp((s) => s.progressSnapshot);
  const scramble = useApp((s) => s.scramble);
  const reset = useApp((s) => s.reset);
  const applyNextSolverStep = useApp((s) => s.applyNextSolverStep);
  const applyAllRemaining = useApp((s) => s.applyAllRemaining);

  const [manualEntryOpen, setManualEntryOpen] = useState(false);

  const busy = isAnimating || pendingMoves.length > 0;
  // Use the stable snapshot while a sequence is animating so multi-move
  // steps don't cause the displayed stage to appear to regress. When idle,
  // the snapshot is already up-to-date (updated on queue drain / scramble /
  // reset), so we can trust it directly.
  const progress = progressSnapshot;
  const solved = isSolved(cubeState) && pendingMoves.length === 0;

  return (
    <aside className="side-panel">
      <header>
        <h1>Rubik's Cube Tutor</h1>
        <p className="subtitle">Beginner's layer-by-layer method</p>
      </header>

      <section className="progress">
        <div className="progress-label">
          Stage {Math.min(progress.currentStageIndex + 1, progress.totalStages)} of {progress.totalStages}
        </div>
        <div className="progress-bar">
          <div
            className="progress-bar-fill"
            style={{ width: `${(progress.completedStages.length / progress.totalStages) * 100}%` }}
          />
        </div>
        <ol className="stage-list">
          {solver.stages.map((stage, i) => {
            const state =
              progress.completedStages.includes(stage)
                ? 'done'
                : progress.currentStage === stage
                  ? 'active'
                  : 'pending';
            return (
              <li key={stage.id} className={`stage-item ${state}`}>
                <span className="stage-number">{i + 1}</span>
                <span className="stage-name">{stage.name}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {solved ? (
        <section className="step-card success">
          <h2>Solved!</h2>
          <p>The cube is done. Scramble to try another solve.</p>
        </section>
      ) : progress.currentStage && progress.step ? (
        <section className="step-card">
          <div className="step-heading">
            <span className="stage-label">{progress.currentStage.name}</span>
            <span className="case-label">{progress.step.caseName}</span>
          </div>
          <div className="target">
            Placing: <strong>{progress.step.targetPiece}</strong>
          </div>
          <p className="reason">{progress.step.reason}</p>
          {progress.step.mnemonic && (
            <div className="mnemonic">
              <span className="mnemonic-label">Mnemonic</span>
              <p>{progress.step.mnemonic}</p>
            </div>
          )}
          <div className="notation">
            <span className="notation-label">
              Moves <span className="move-count">({progress.step.moves.length})</span>
            </span>
            <code>{formatMoves(progress.step.moves)}</code>
          </div>
        </section>
      ) : (
        <section className="step-card">
          <p>No next step available. Try scrambling.</p>
        </section>
      )}

      <section className="controls">
        <button onClick={scramble} disabled={busy} className="btn-secondary">
          Scramble
        </button>
        <button onClick={reset} disabled={busy} className="btn-secondary">
          Reset
        </button>
        <button
          onClick={applyNextSolverStep}
          disabled={busy || solved}
          className="btn-primary"
        >
          Apply next step
        </button>
        <button
          onClick={applyAllRemaining}
          disabled={busy || solved}
          className="btn-ghost"
          title="Queue all remaining moves and play them back-to-back"
        >
          Solve the rest
        </button>
        <button
          onClick={() => setManualEntryOpen(true)}
          disabled={busy}
          className="btn-ghost"
          title="Enter the state of a physical cube by clicking stickers"
        >
          Enter cube state…
        </button>
      </section>

      <ManualEntry open={manualEntryOpen} onClose={() => setManualEntryOpen(false)} />
    </aside>
  );
}
