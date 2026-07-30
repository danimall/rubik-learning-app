// 3D cube renderer with animated face turns.
//
// How animation works:
//   - `useApp` exposes a `pendingMoves` queue. When the queue is non-empty
//     and we're not already animating, we dequeue the head move, group the
//     9 affected cubies under a pivot Group, and tween that group's rotation
//     over ANIMATION_MS.
//   - Crucially, during animation we render cubies from the PREVIOUS state
//     (the Zustand `cubeState`), not any intermediate. On animation-complete
//     we call `commitMove` which updates `cubeState` to reflect the finished
//     turn; the static render then matches the visual position.

import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CUBIE_POSITIONS,
  STICKER_PLACEMENTS,
  cubieKey,
  FACE_NORMAL,
  type FaceDir,
} from '../engine/rendering';
import type { Color, CubeState, Face, Move } from '../engine';
import { useApp } from '../store';

const FACE_COLOR: Record<Color, string> = {
  U: '#F7D038',
  D: '#F5F5F5',
  F: '#2FA84F',
  B: '#1E6AC7',
  R: '#D13B3B',
  L: '#F08A1F',
};

const CUBIE_SIZE = 0.96;
const STICKER_SIZE = 0.82;
const STICKER_INSET = CUBIE_SIZE / 2 + 0.001;

const ANIMATION_MS = 260;

// For each face, which (axis, layer-coord) defines the rotating slab,
// and which Three.js axis to rotate around. Rotation sign for a CW turn
// (as seen from outside that face): for +axis faces (U, R, F) the CW rotation
// is around -axis; for -axis faces (D, L, B) it's around +axis. We capture
// that by `signForCW` below.
type FaceGeometry = {
  axis: 'x' | 'y' | 'z';
  layerValue: -1 | 0 | 1;
  signForCW: 1 | -1;
};

const FACE_GEOMETRY: Record<Face, FaceGeometry> = {
  U: { axis: 'y', layerValue: 1, signForCW: -1 },
  D: { axis: 'y', layerValue: -1, signForCW: 1 },
  R: { axis: 'x', layerValue: 1, signForCW: -1 },
  L: { axis: 'x', layerValue: -1, signForCW: 1 },
  F: { axis: 'z', layerValue: 1, signForCW: -1 },
  B: { axis: 'z', layerValue: -1, signForCW: 1 },
};

type StickerWithIndex = { face: FaceDir; color: Color; stickerIndex: number };

type CubieProps = {
  position: readonly [number, number, number];
  stickers: ReadonlyArray<StickerWithIndex>;
  highlightIndices: Set<number>;
};

function Cubie({ position, stickers, highlightIndices }: CubieProps) {
  return (
    <group position={position as [number, number, number]}>
      <RoundedBox args={[CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE]} radius={0.08} smoothness={3}>
        <meshStandardMaterial color="#15161A" roughness={0.7} />
      </RoundedBox>
      {stickers.map((s) => (
        <Sticker
          key={s.face}
          face={s.face}
          color={s.color}
          highlighted={highlightIndices.has(s.stickerIndex)}
        />
      ))}
    </group>
  );
}

function Sticker({ face, color, highlighted }: { face: FaceDir; color: Color; highlighted: boolean }) {
  const [nx, ny, nz] = FACE_NORMAL[face];
  const pos: [number, number, number] = [nx * STICKER_INSET, ny * STICKER_INSET, nz * STICKER_INSET];
  const rotation = useMemo<[number, number, number]>(() => {
    switch (face) {
      case 'F': return [0, 0, 0];
      case 'B': return [0, Math.PI, 0];
      case 'U': return [-Math.PI / 2, 0, 0];
      case 'D': return [Math.PI / 2, 0, 0];
      case 'R': return [0, Math.PI / 2, 0];
      case 'L': return [0, -Math.PI / 2, 0];
    }
  }, [face]);

  const pulseRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!pulseRef.current || !highlighted) return;
    const t = performance.now() / 500;
    const s = 1 + 0.06 * Math.sin(t);
    pulseRef.current.scale.set(s, s, 1);
  });

  return (
    <mesh ref={pulseRef} position={pos} rotation={rotation}>
      <planeGeometry args={[STICKER_SIZE, STICKER_SIZE]} />
      <meshStandardMaterial
        color={FACE_COLOR[color]}
        roughness={0.5}
        side={THREE.DoubleSide}
        emissive={highlighted ? FACE_COLOR[color] : '#000000'}
        emissiveIntensity={highlighted ? 0.55 : 0}
      />
    </mesh>
  );
}

function buildCubieStickerMap(state: CubeState): Map<string, StickerWithIndex[]> {
  const map = new Map<string, StickerWithIndex[]>();
  for (const p of STICKER_PLACEMENTS) {
    const k = cubieKey(p.cubie);
    let arr = map.get(k);
    if (!arr) {
      arr = [];
      map.set(k, arr);
    }
    arr.push({ face: p.face, color: state[p.stickerIndex], stickerIndex: p.stickerIndex });
  }
  return map;
}

type CubiesProps = {
  state: CubeState;
  excludedIndices: Set<number>;
  highlightIndices: Set<number>;
};

function Cubies({ state, excludedIndices, highlightIndices }: CubiesProps) {
  const byCubie = useMemo(() => buildCubieStickerMap(state), [state]);
  return (
    <>
      {CUBIE_POSITIONS.map((pos, idx) => {
        if (excludedIndices.has(idx)) return null;
        const stickers = byCubie.get(cubieKey(pos)) ?? [];
        return (
          <Cubie
            key={cubieKey(pos)}
            position={pos}
            stickers={stickers}
            highlightIndices={highlightIndices}
          />
        );
      })}
    </>
  );
}

type TurnAnimation = {
  move: Move;
  /** Cubie indices (into CUBIE_POSITIONS) that are rotating. */
  animatedIndices: number[];
  /** Target rotation angle. */
  targetAngle: number;
  /** Axis to rotate around, in world space. */
  axis: 'x' | 'y' | 'z';
  startedAt: number;
};

/** Build a TurnAnimation for a given move, reading from the state that was
 *  active when the move was queued (we don't need the state in practice —
 *  the layer is defined by cubie world position). */
function planAnimation(move: Move): TurnAnimation {
  const geom = FACE_GEOMETRY[move.face];
  const animatedIndices: number[] = [];
  for (let i = 0; i < CUBIE_POSITIONS.length; i++) {
    const p = CUBIE_POSITIONS[i];
    const coord = geom.axis === 'x' ? p[0] : geom.axis === 'y' ? p[1] : p[2];
    if (coord === geom.layerValue) animatedIndices.push(i);
  }
  const quarter = Math.PI / 2;
  const magnitude =
    move.direction === '180' ? Math.PI : move.direction === 'CW' ? quarter : -quarter;
  const targetAngle = magnitude * geom.signForCW;
  return {
    move,
    animatedIndices,
    targetAngle,
    axis: geom.axis,
    startedAt: performance.now(),
  };
}

function PivotGroup({
  animation,
  state,
  highlightIndices,
  onComplete,
}: {
  animation: TurnAnimation;
  state: CubeState;
  highlightIndices: Set<number>;
  onComplete: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const byCubie = useMemo(() => buildCubieStickerMap(state), [state]);

  useFrame(() => {
    if (!groupRef.current) return;
    const elapsed = performance.now() - animation.startedAt;
    const t = Math.min(1, elapsed / ANIMATION_MS);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const angle = animation.targetAngle * eased;
    groupRef.current.rotation[animation.axis] = angle;
    if (t >= 1) onComplete();
  });

  return (
    <group ref={groupRef}>
      {animation.animatedIndices.map((idx) => {
        const pos = CUBIE_POSITIONS[idx];
        const stickers = byCubie.get(cubieKey(pos)) ?? [];
        return (
          <Cubie
            key={cubieKey(pos)}
            position={pos}
            stickers={stickers}
            highlightIndices={highlightIndices}
          />
        );
      })}
    </group>
  );
}

function Scene() {
  const cubeState = useApp((s) => s.cubeState);
  const pendingMoves = useApp((s) => s.pendingMoves);
  const highlightIndices = useApp((s) => s.highlightIndices);
  const commitMove = useApp((s) => s.commitMove);
  const setAnimating = useApp((s) => s.setAnimating);

  const [animation, setAnimation] = useState<TurnAnimation | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (animation) return;
    if (pendingMoves.length === 0) return;
    const move = pendingMoves[0];
    const frameId = requestAnimationFrame(() => {
      doneRef.current = false;
      setAnimation(planAnimation(move));
      setAnimating(true);
    });
    return () => cancelAnimationFrame(frameId);
  }, [pendingMoves, animation, setAnimating]);

  const excluded = useMemo(() => {
    if (!animation) return new Set<number>();
    return new Set(animation.animatedIndices);
  }, [animation]);

  const handleComplete = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    const finishedMove = animation!.move;
    setAnimation(null);
    commitMove(finishedMove);
    setAnimating(false);
  };

  return (
    <>
      <color attach="background" args={['#0E0F13']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 8, 5]} intensity={0.9} />
      <directionalLight position={[-5, -2, -3]} intensity={0.35} />
      <Cubies state={cubeState} excludedIndices={excluded} highlightIndices={highlightIndices} />
      {animation && (
        <PivotGroup
          animation={animation}
          state={cubeState}
          highlightIndices={highlightIndices}
          onComplete={handleComplete}
        />
      )}
      <OrbitControls enablePan={false} minDistance={5} maxDistance={14} rotateSpeed={0.8} />
    </>
  );
}

export function Cube3D() {
  return (
    <Canvas camera={{ position: [4.5, 4, 5.5], fov: 38 }} dpr={[1, 2]}>
      <Scene />
    </Canvas>
  );
}
