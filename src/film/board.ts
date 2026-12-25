import * as T from 'three';
import { randomFrom } from '../sim/sale';
import { smooth } from '../story';
import { Model, THEM, YOU, box, cyl, lamp, many, mat, sign, v } from './kit';

export const BOARD_Y = -200;
export const GATES = [-9, 1, 11] as const;
export const LANE = { you: 0, them: -9 } as const;
const QUESTIONS = ['Signed in?', 'Right price?', 'Not a repeat?'] as const;

export interface Board { group: T.Group; update: (you: number, them: number) => void }

/** The inside of one machine, as a low flight over its circuit board. */
export function buildBoard(): Board {
  const group = new T.Group(), rnd = randomFrom(21), m = new Model();
  group.position.y = BOARD_Y;
  const green = mat('#0f5a45', 0.8, 0), copper = mat('#e09a55', 0.6, 0.5), chip = mat('#1c2023', 0.5, 0.2), metal = mat('#dfe3e2', 0.25, 0.95), tin = mat('#b9c0c2', 0.35, 0.9);
  m.add(box(130, 1, 90, 0), green, 5, -0.5, -18);
  // Two lanes the requests travel along.
  for (const [z, color] of [[LANE.you, YOU], [LANE.them, THEM]] as const) {
    m.add(box(90, 0.06, 1.5, 0), copper, 0, 0.03, z);
    m.add(box(90, 0.03, 0.12, 0), lamp(color, 1.2), 0, 0.08, z);
  }
  // Traces: straight runs with corners, never over a lane.
  group.add(many(new T.BoxGeometry(1, 0.05, 1), copper, 420, (o, i) => {
    const row = i % 60, z = 7 - row * 0.62, busy = [LANE.you, LANE.them].some((l) => Math.abs(z - l) < 1.3), len = 3 + rnd() * 16;
    o.position.set(-46 + rnd() * 96, busy ? -2 : 0.02, z); o.scale.set(len, 1, 0.14);
    if (i % 7 === 0) o.scale.set(0.14, 1, 2 + rnd() * 4);
  }, false));
  group.add(many(cyl(0.16, 0.08, 14), tin, 240, (o) => { const z = 7 - rnd() * 34; o.position.set(-40 + rnd() * 84, Math.abs(z) < 1.2 || Math.abs(z - LANE.them) < 1.2 ? -2 : 0.05, z); }, false));
  const chips: ReadonlyArray<readonly [number, number, number, number]> = [[-20, 5, 4, 2.6], [-14, -4.6, 3.4, 3], [-4, -4.4, 5, 2.6], [6, -4.6, 3, 3], [16, -4.4, 4.4, 2.8], [-5, 5, 3, 2.4], [5.5, 5.2, 4.4, 2.2], [-27, -14.5, 5, 4], [2, -14, 6, 3.6], [22, -14, 5, 4]];
  for (const [x, z, w, d] of chips) {
    m.add(box(w, 0.7, d, 0.08), chip, x, 0.45, z);
    for (let k = -w / 2 + 0.3; k < w / 2; k += 0.42) for (const s of [-1, 1]) m.add(box(0.18, 0.12, 0.5, 0), tin, x + k, 0.12, z + s * (d / 2 + 0.15));
  }
  for (let i = 0; i < 26; i++) {
    const x = -34 + i * 2.9 + rnd(), z = i % 2 ? -12.2 : 3.2 + rnd() * 0.6, h = 1 + rnd() * 0.9;
    if (chips.some(([cx, cz, w, d]) => Math.abs(cx - x) < w / 2 + 0.8 && Math.abs(cz - z) < d / 2 + 0.9)) continue;
    m.add(cyl(0.48, h, 24), mat('#28506b', 0.4, 0.4), x, h / 2, z);
    m.add(cyl(0.44, 0.06, 24), metal, x, h + 0.02, z);
  }
  // Memory sticks and heat sink towers form the skyline.
  for (let i = 0; i < 10; i++) {
    m.add(box(15, 4.6, 0.28, 0.03), mat('#14694f', 0.5), -16, 2.6, -20 - i * 1.7);
    for (let k = 0; k < 6; k++) m.add(box(1.7, 2.2, 0.4, 0.05), chip, -22 + k * 2.4, 2.9, -19.9 - i * 1.7);
  }
  for (let i = 0; i < 22; i++) m.add(box(0.22, 8, 13, 0), metal, 10 + i * 0.8, 4.3, -27);
  m.add(box(19, 0.8, 14, 0.1), copper, 18.4, 0.6, -27);
  // The processor at the end of the lanes.
  m.add(box(13, 0.7, 17, 0.1), mat('#0b4736', 0.6), 27, 0.35, -4.5);
  m.add(box(10.4, 1.1, 14, 0.4), metal, 27, 1.1, -4.5);
  group.add(m.build());
  const name = sign('Processor', 9, 2.4, '#5c6668');
  name.rotation.x = -Math.PI / 2;
  name.position.set(27, 1.67, -2.2);
  group.add(name);

  const frame = mat('#cfc8b8', 0.6), gates: Array<{ x: number; you: boolean; left: T.Object3D; right: T.Object3D; tick: T.Mesh; ask: T.Mesh }> = [];
  for (const [n, x] of GATES.entries()) for (const who of ['you', 'them'] as const) {
    const g = new T.Group(), p = new Model();
    g.position.set(x, 0, LANE[who]);
    for (const s of [-1, 1]) p.add(box(0.5, 4.2, 0.5, 0.12), frame, 0, 2.1, s * 1.9);
    p.add(box(0.6, 1.3, 4.9, 0.14), frame, 0, 4.4, 0);
    g.add(p.build());
    const text = QUESTIONS[n] ?? '';
    const ask = sign(text, 4.4, 1.04, '#2a0713', '#f5f1e8'), tick = sign(`${text.replace('?', '')} ✓`, 4.4, 1.04, '#ffffff', '#12805c');
    for (const s of [ask, tick]) { s.position.set(-0.32, 4.4, 0); s.rotation.y = -Math.PI / 2; g.add(s); }
    const flap = (s: number): T.Object3D => {
      const hinge = new T.Group(), leaf = new T.Mesh(box(0.14, 1.7, 1.5, 0.06), mat('#d2453d', 0.4));
      leaf.position.z = -s * 0.78; leaf.castShadow = true;
      hinge.position.set(0, 1.3, s * 1.62); hinge.add(leaf); g.add(hinge);
      return hinge;
    };
    gates.push({ x, you: who === 'you', left: flap(1), right: flap(-1), tick, ask });
    group.add(g);
  }
  return {
    group,
    update: (you, them) => {
      for (const g of gates) {
        const open = smooth(g.you ? you : them, g.x - 3.4, g.x - 1);
        g.left.rotation.y = open * 1.45; g.right.rotation.y = -open * 1.45;
        g.tick.visible = open > 0.6; g.ask.visible = !g.tick.visible;
      }
    },
  };
}
export const boardPoint = (x: number, z: number): T.Vector3 => v(x, BOARD_Y + 1.35, z);
