import type { Vector3 } from 'three';
import { HALL_Y } from './hall';
import { BOARD_Y } from './board';

type Triple = readonly [number, number, number];
interface Key { readonly f: number; readonly eye: Triple; readonly aim: Triple; readonly fov?: number }

/** Every shot runs without a cut. The film cuts only where one shot ends and the next begins. */
const B = BOARD_Y, H = HALL_Y;
export const SHOTS: ReadonlyArray<readonly Key[]> = [
  [
    { f: 0, eye: [-6.5, 3.4, 20], aim: [3, 5.3, 0], fov: 38 },
    { f: 0.45, eye: [-2.5, 4.6, 15], aim: [1.5, 4.6, 1], fov: 38 },
    { f: 0.95, eye: [8, 9, 27], aim: [15, 8, -4], fov: 42 },
    { f: 1.45, eye: [32, 14, 21], aim: [41, 12.5, -3], fov: 42 },
    { f: 1.7, eye: [45, 3, 25], aim: [49, 0.5, 2], fov: 42 },
    { f: 2.08, eye: [76, 1.5, 34], aim: [84, -5, 0], fov: 44 },
    { f: 2.32, eye: [100, -10, 22], aim: [109, -16, -2], fov: 46 },
    { f: 2.62, eye: [130, -14.2, 13], aim: [141, -17, -4], fov: 48 },
    { f: 2.86, eye: [166, -8, 19], aim: [176, -14, 0], fov: 46 },
    { f: 3.02, eye: [197, 5, 34], aim: [206, 0.5, 0], fov: 44 },
    { f: 3.3, eye: [222, 7, 31], aim: [229, 3.4, -2], fov: 42 },
    { f: 3.6, eye: [236, 6.4, 22], aim: [240, 3.8, -2], fov: 42 },
    { f: 3.86, eye: [246.8, 3.8, 9], aim: [248.8, 3.4, -2], fov: 40 },
    { f: 4, eye: [248.6, 3.4, 1.6], aim: [248.8, 3.4, -3], fov: 40 },
  ],
  [
    { f: 4, eye: [-31, B + 5.6, 9], aim: [-16, B + 1.6, -3], fov: 44 },
    { f: 4.3, eye: [-23, B + 5, 10.5], aim: [-7, B + 2.2, -3], fov: 44 },
    { f: 4.65, eye: [-9, B + 5, 11.5], aim: [6, B + 2.2, -3], fov: 44 },
    { f: 5, eye: [6, B + 6, 11.5], aim: [21, B + 1.8, -3.5], fov: 44 },
  ],
  [
    { f: 5, eye: [-3, H + 9, 7], aim: [0, H + 9.5, -24], fov: 52 },
    { f: 5.28, eye: [-2.2, H + 9, -9], aim: [-2.6, H + 7.6, -27], fov: 46 },
    { f: 5.5, eye: [-2.4, H + 9.2, -16.8], aim: [-2.8, H + 7.7, -27.2], fov: 42 },
    { f: 5.78, eye: [-1, H + 9, -17.6], aim: [-2.8, H + 7.7, -27.2], fov: 40 },
    { f: 6, eye: [0.6, H + 10, -13], aim: [-2.4, H + 7.7, -27.2], fov: 42 },
  ],
  [
    { f: 6, eye: [258, 12, 34], aim: [240, 7, 0], fov: 44 },
    { f: 6.2, eye: [222, 17, 36], aim: [204, 11, -2], fov: 48 },
    { f: 6.45, eye: [132, 17, 34], aim: [116, 11, -4], fov: 52 },
    { f: 6.65, eye: [54, 15, 31], aim: [42, 11, -2], fov: 48 },
    { f: 6.84, eye: [0, 6, 22], aim: [3, 5.2, 0], fov: 40 },
    { f: 7, eye: [-5.6, 4.6, 20], aim: [3, 5.2, 0], fov: 39 },
  ],
  [
    { f: 7, eye: [237.5, 9.5, 37], aim: [244, 5.2, 0], fov: 40 },
    { f: 9, eye: [237.5, 9.5, 37], aim: [244, 5.2, 0], fov: 40 },
  ],
];
export const CUTS: readonly number[] = SHOTS.slice(1).map((shot) => shot[0]?.f ?? 0);

const hermite = (a: number, b: number, ma: number, mb: number, t: number): number => {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * b + (t3 - t2) * mb;
};

/** Writes the camera position and aim for film position f, and returns the field of view. */
export function shoot(f: number, eye: Vector3, aim: Vector3): number {
  const shot = SHOTS.findLast((s) => (s[0]?.f ?? 0) <= f) ?? SHOTS[0];
  if (!shot) return 40;
  let i = shot.findLastIndex((k) => k.f <= f);
  i = Math.max(0, Math.min(shot.length - 2, i));
  const a = shot[i], b = shot[i + 1];
  if (!a || !b) return 40;
  const before = shot[i - 1] ?? a, after = shot[i + 2] ?? b, d = b.f - a.f, t = Math.min(1, Math.max(0, (f - a.f) / d));
  const mix = (get: (k: Key) => number): number => {
    const slope = (p: Key, q: Key): number => (p === q ? 0 : ((get(q) - get(p)) / (q.f - p.f)) * d);
    return hermite(get(a), get(b), slope(before, b), slope(a, after), t);
  };
  eye.set(mix((k) => k.eye[0]), mix((k) => k.eye[1]), mix((k) => k.eye[2]));
  aim.set(mix((k) => k.aim[0]), mix((k) => k.aim[1]), mix((k) => k.aim[2]));
  return mix((k) => k.fov ?? 42);
}
