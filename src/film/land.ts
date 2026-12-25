import * as T from 'three';
import { lerp, smooth } from '../story';
import { mat } from './kit';

/** The world is a long model cut open along z = CUT, so the cable in the ground stays in view. */
export const CUT = 8;
export const SHORE = { homeOut: 68, homeDeep: 98, farDeep: 172, farOut: 198 } as const;
const LEFT = -90, RIGHT = 340, BACK = -90, FLOOR = -40;

const seaAt = (x: number): number => smooth(x, SHORE.homeOut, SHORE.homeDeep) * (1 - smooth(x, SHORE.farDeep, SHORE.farOut));

export function groundAt(x: number, z: number): number {
  const sea = seaAt(x);
  const hills = (1 - sea) * smooth(-z, 30, 80) * (7 + 5 * Math.sin(x * 0.07) + 3 * Math.sin(x * 0.19 + 1));
  const floor = -21 + 1.5 * Math.sin(x * 0.13) + 1.1 * Math.sin(z * 0.22 + x * 0.06) + 5 * smooth(-z, 24, 60);
  return lerp(0, floor, sea) + hills;
}

export function buildLand(): T.Group {
  const group = new T.Group();
  const nx = 260, nz = 44;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const dusk = new T.Color('#5d4356'), grass = new T.Color('#86ab58'), sand = new T.Color('#dcb98a'), bed = new T.Color('#c9b083'), c = new T.Color();
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    const x = lerp(LEFT, RIGHT, i / nx), z = lerp(CUT, BACK, (k / nz) ** 1.4), y = groundAt(x, z);
    pos.push(x, y, z);
    c.copy(x < 135 ? dusk : grass).lerp(sand, smooth(-y, 0.05, 1.4)).lerp(bed, smooth(-y, 3, 9));
    if (y > 2) c.multiplyScalar(1 - 0.25 * smooth(y, 2, 12));
    col.push(c.r, c.g, c.b);
  }
  const w = nz + 1;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const a = i * w + k, b = a + 1, d = a + w, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const top = new T.BufferGeometry();
  top.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  top.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  top.setIndex(idx);
  top.computeVertexNormals();
  const surface = new T.Mesh(top, mat('#ffffff', 0.95, 0, { vertexColors: true }));
  surface.receiveShadow = true;
  group.add(surface);

  // The cut face: hard-edged layers of soil and rock.
  const layers: ReadonlyArray<readonly [number, string]> = [[0, '#6e4238'], [0.7, '#a65c3e'], [3.1, '#c98a55'], [6.4, '#8a5248'], [10.5, '#5d3b45'], [16, '#432c3a']];
  layers.forEach(([depth, color], n) => {
    const next = layers[n + 1]?.[0];
    const p: number[] = [], ix: number[] = [];
    for (let i = 0; i <= nx; i++) {
      const x = lerp(LEFT, RIGHT, i / nx), g = groundAt(x, CUT);
      const wave = (d: number): number => (d === 0 ? 0 : 0.35 * Math.sin(x * 0.11 + d) + 0.2 * Math.sin(x * 0.29 + d * 2));
      p.push(x, g - depth - wave(depth), CUT, x, next === undefined ? FLOOR : g - next - wave(next), CUT);
      if (i < nx) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    const face = new T.Mesh(g, mat(color, 1));
    face.receiveShadow = true;
    group.add(face);
  });
  return group;
}
