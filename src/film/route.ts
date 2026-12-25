import * as T from 'three';
import { lerp, smooth, span } from '../story';
import { boardPoint, LANE } from './board';
import { DESK, rackAt } from './centre';
import { MAST } from './home';
import { curve, v } from './kit';
import { CUT, groundAt } from './land';

export const YOUR_RACK = 4, THEIR_RACK = 1;

/** Cable from the foot of the mast, along the seabed, to the data centre floor. */
export function cablePath(): T.CatmullRomCurve3 {
  const p = [v(MAST.x, 0.3, MAST.z + 1.2), v(MAST.x + 1, -0.8, CUT - 0.5), v(MAST.x + 4, -2, CUT + 0.12)];
  for (let x = 52; x <= 76; x += 6) p.push(v(x, groundAt(x, CUT) - 2, CUT + 0.12));
  p.push(v(82, groundAt(82, CUT) - 0.6, CUT + 0.05));
  for (let x = 90; x <= 180; x += 6) p.push(v(x, groundAt(x, 1.5) + 0.3, 1.5 + 1.1 * Math.sin(x * 0.12)));
  p.push(v(188, groundAt(188, CUT) - 0.4, CUT));
  for (let x = 195; x <= 219; x += 6) p.push(v(x, groundAt(x, CUT) - 2, CUT + 0.12));
  p.push(v(223, -1.6, CUT + 0.12), v(224.6, 0.2, CUT - 1.5), v(DESK.x, 2.7, 2));
  return curve(p);
}

type Pace = ReadonlyArray<readonly [f: number, x: number]>;
/** Film position against distance along the coast, so a request keeps pace with the camera. */
const OUT: Pace = [[1.62, 44.5], [1.75, 52], [2.08, 83], [2.32, 108], [2.62, 140], [2.86, 175], [3.02, 205], [3.24, 224], [3.36, 225.5]];
const BACK: Pace = [[6.04, 248], [6.2, 203], [6.45, 113], [6.65, 41], [6.76, 14], [6.84, 0]];

/** Wraps a curve whose x only ever goes one way, and finds the point for a given film position. */
function paced(curve: T.Curve<T.Vector3>, pace: Pace): (f: number) => T.Vector3 {
  const samples = Array.from({ length: 401 }, (_, i) => ({ k: i / 400, x: curve.getPointAt(i / 400).x }));
  const sign = (samples.at(-1)?.x ?? 0) > (samples[0]?.x ?? 0) ? 1 : -1;
  return (f) => {
    const n = Math.max(1, pace.findIndex(([at]) => f <= at)), a = pace[n - 1], b = pace[n];
    if (!a || !b || f > (pace.at(-1)?.[0] ?? 0)) return curve.getPointAt(1);
    const x = lerp(a[1], b[1], span(f, a[0], b[0])) * sign;
    const i = samples.findIndex((s) => s.x * sign >= x), p = samples[i - 1], q = samples[i];
    if (i === 0) return curve.getPointAt(0);
    return curve.getPointAt(p && q ? lerp(p.k, q.k, span(x, p.x * sign, q.x * sign)) : 1);
  };
}

export interface Pose { readonly at: T.Vector3; readonly size: number }

export class Route {
  readonly cable = cablePath();
  private readonly air: Record<'you' | 'them', T.Curve<T.Vector3>>;
  private readonly hop: Record<'you' | 'them', T.Curve<T.Vector3>>;
  private readonly home: Record<'you' | 'them', (f: number) => T.Vector3>;
  private readonly entry: Record<'you' | 'them', T.Curve<T.Vector3>>;

  private readonly onCable = paced(this.cable, OUT);

  constructor(seat: T.Vector3) {
    const top = v(MAST.x, 15.6, MAST.z + 1);
    this.air = {
      you: curve([v(0.2, 1.9, 2.9), v(0.9, 3.2, 6.2), v(6, 7.5, 7.5), v(20, 13, 6), v(34, 16.2, 3), top]),
      them: curve([v(17, 2.3, -12.6), v(17.6, 4, -9), v(23, 9, -5), v(32, 14.5, -2), top]),
    };
    const jump = (rack: number, lift: number): T.Curve<T.Vector3> => {
      const end = rackAt(rack);
      return curve([v(DESK.x, 2.7, 2), v(DESK.x + 1.5, 4.2 + lift, 3), v((DESK.x + end.x) / 2, 5.2 + lift, 3.6), v(end.x - 0.6, 4, 2.4), v(end.x, 3.4, -0.1)]);
    };
    this.hop = { you: jump(YOUR_RACK, 0.6), them: jump(THEIR_RACK, -0.6) };
    const flight = (x: number, y: number, z: number): ((f: number) => T.Vector3) => paced(curve([
      v(248, 6, 5), v(236, 11, 9), v(205, 15, 10), v(150, 17, 9), v(95, 15.5, 9), v(48, 17, 7), v(22, 11, 8), v(x + 3, y + 4, z + 4), v(x, y, z)]), BACK);
    this.home = { you: flight(0.1, 5, 3), them: flight(17, 5.3, -12.4) };
    this.entry = {
      you: curve([v(seat.x + 26, seat.y + 6, seat.z + 14), v(seat.x + 13, seat.y + 6.5, seat.z + 11), v(seat.x + 4, seat.y + 4, seat.z + 5), v(seat.x, seat.y + 1.35, seat.z + 0.25)]),
      them: curve([v(seat.x - 27, seat.y + 6, seat.z + 14), v(seat.x - 13, seat.y + 6.5, seat.z + 10), v(seat.x - 4.4, seat.y + 3, seat.z + 4.4), v(seat.x - 1.55, seat.y + 1.5, seat.z + 0.9)]),
    };
  }

  /** Where a request is at film position f, or null while it is off stage. */
  at(who: 'you' | 'them', f: number): Pose | null {
    const lag = who === 'you' ? 0 : 0.035, t = f - lag;
    const on = (c: T.Curve<T.Vector3>, k: number, size = 1): Pose => ({ at: c.getPointAt(Math.min(1, Math.max(0, k))), size });
    if (t < 0.36) return null;
    if (t < 1.5) return on(this.air[who], smooth(t, 0.36, 1.5) * 0.35 + span(t, 0.36, 1.5) * 0.65, smooth(t, 0.36, 0.5));
    if (t < 1.62) return { at: v(MAST.x, lerp(15.6, 0.3, smooth(t, 1.5, 1.62)), MAST.z + 1.2), size: 0.7 };
    if (t < 3.36) return { at: this.onCable(t).add(who === 'you' ? v(0, 0.7, 0.5) : v(0, 1.35, -0.2)), size: 0.95 };
    if (f < 4) return t > 3.86 ? null : on(this.hop[who], smooth(t, 3.42, 3.84), 1);
    if (f < 5) return { at: boardPoint(lerp(-22, 21.5, span(f - lag * 1.6, 4, 4.95)), LANE[who]), size: 1 };
    if (f < 6) {
      if (who === 'you') return on(this.entry.you, smooth(f, 5.05, 5.36), 0.72);
      const hit = this.entry.them, k = smooth(f, 5.07, 5.47), away = smooth(f, 5.47, 5.72);
      if (away >= 1) return null;
      const p = hit.getPointAt(k);
      return { at: p.add(v(-2.6 * away, 1.7 * Math.sin(away * Math.PI) - 0.8 * away, 1.8 * away)), size: 0.72 * (1 - away) };
    }
    if (f >= 7) return null;
    return t < 6.04 || t >= 6.84 ? null : { at: this.home[who](t), size: 1.3 - 0.5 * smooth(t, 6.5, 6.84) };
  }
}
