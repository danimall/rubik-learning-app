// 2D cube "net" layout for manual color entry.
//
// Standard beginner-friendly unfolded view:
//
//         +---+
//         | U |
//   +---+---+---+---+
//   | L | F | R | B |
//   +---+---+---+---+
//         +---+
//         | D |
//         +---+
//
// Each face is a 3×3 grid of 9 stickers. The user clicks a sticker to cycle
// its color through U → R → F → D → L → B → U. Centers can't be cycled
// (they define the color scheme).

import { type Color, type CubeState, FACE_BASES } from '../engine';

const FACE_COLOR: Record<Color, string> = {
  U: '#F7D038',
  D: '#F5F5F5',
  F: '#2FA84F',
  B: '#1E6AC7',
  R: '#D13B3B',
  L: '#F08A1F',
};

const COLOR_ORDER: readonly Color[] = ['U', 'R', 'F', 'D', 'L', 'B'];

function nextColor(c: Color): Color {
  const i = COLOR_ORDER.indexOf(c);
  return COLOR_ORDER[(i + 1) % COLOR_ORDER.length];
}

type FaceKey = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

const FACES: FaceKey[] = ['U', 'R', 'F', 'D', 'L', 'B'];

type FaceGridProps = {
  face: FaceKey;
  state: CubeState;
  onStickerClick: (globalIndex: number) => void;
  disabled?: boolean;
};

function FaceGrid({ face, state, onStickerClick, disabled }: FaceGridProps) {
  const base = FACE_BASES[face];
  return (
    <div className="net-face" data-face={face}>
      {Array.from({ length: 9 }, (_, i) => {
        const globalIdx = base + i;
        const color = state[globalIdx];
        const isCenter = i === 4;
        return (
          <button
            key={i}
            className={`net-sticker${isCenter ? ' center' : ''}`}
            style={{ background: FACE_COLOR[color] }}
            disabled={disabled || isCenter}
            onClick={() => onStickerClick(globalIdx)}
            aria-label={`${face} face, position ${i}, color ${color}`}
            data-color={color}
          />
        );
      })}
    </div>
  );
}

export type CubeNetProps = {
  state: CubeState;
  onChange: (next: CubeState) => void;
  disabled?: boolean;
};

export function CubeNet({ state, onChange, disabled }: CubeNetProps) {
  const cycleSticker = (globalIdx: number) => {
    const next = state.slice() as Color[];
    next[globalIdx] = nextColor(state[globalIdx]);
    onChange(next);
  };

  return (
    <div className="cube-net">
      <div className="net-row net-row-top">
        <FaceGrid face="U" state={state} onStickerClick={cycleSticker} disabled={disabled} />
      </div>
      <div className="net-row net-row-middle">
        {(['L', 'F', 'R', 'B'] as FaceKey[]).map((f) => (
          <FaceGrid key={f} face={f} state={state} onStickerClick={cycleSticker} disabled={disabled} />
        ))}
      </div>
      <div className="net-row net-row-bottom">
        <FaceGrid face="D" state={state} onStickerClick={cycleSticker} disabled={disabled} />
      </div>
    </div>
  );
}

// Re-export for testing convenience.
export { FACES as NET_FACES };
