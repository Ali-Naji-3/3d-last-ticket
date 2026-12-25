import * as T from 'three';
import { randomFrom } from '../sim/sale';
import { Model, YOU, box, cyl, lamp, many, mat, sign, ticketGeometry, v } from './kit';
import { CUT } from './land';

export const SERVERS = 8;
export const DESK = v(225, 2.3, 0.5);
export const DOOR = v(269.5, 3, -1);
export const rackAt = (i: number): T.Vector3 => v(232.4 + i * 4.1, 3.4, 0.2);
const LEDS = 56, POOL = 260, QUEUE = 240;

export type Trip = 'in' | 'sold' | 'double' | 'soldOut';
export interface Centre {
  group: T.Group;
  doors: T.Mesh[];
  setPower: (server: number, on: boolean) => void;
  setQueue: (n: number) => void;
  send: (trip: Trip, server: number) => void;
  clear: () => void;
  highlight: (server: number, rival: number, amount: number) => void;
  update: (time: number, dt: number, inRoom: boolean) => void;
}

export function buildCentre(): Centre {
  const group = new T.Group(), rnd = randomFrom(3), m = new Model();
  const white = mat('#c9d2d3', 0.8), pale = mat('#aebcc0', 0.7), floor = mat('#93a4a8', 0.3, 0.1), dark = mat('#20252b', 0.35, 0.5), steel = mat('#aab4b6', 0.4, 0.8);
  const X0 = 216, X1 = 274, mid = (X0 + X1) / 2, W = X1 - X0;

  // Shell, open towards the viewer.
  m.add(box(W, 0.4, 20, 0.05), floor, mid, 0.05, CUT - 10.2);
  m.add(box(W, 10.5, 0.5, 0), white, mid, 5.2, -12);
  for (const x of [X0, X1]) m.add(box(0.5, 10.5, 20, 0.05), white, x, 5.2, CUT - 10.2);
  m.add(box(W + 1, 0.7, 13, 0.1), pale, mid, 10.7, -6);
  for (let x = X0 + 3; x < X1; x += 7.4) {
    m.add(box(0.28, 0.5, 19, 0.03), steel, x, 10.1, CUT - 10.2);
    m.add(box(0.36, 10, 0.36, 0.04), pale, x, 5, -11.4);
  }
  const tube = lamp('#ffffff', 1.25);
  for (let x = X0 + 6; x < X1 - 3; x += 7.4) m.add(box(4.4, 0.1, 0.3, 0.04), tube, x, 9.75, -3);
  // Yellow fibre tray over the machines.
  m.add(box(40, 0.16, 0.9, 0.04), mat('#f2b632', 0.6), 247, 7.7, -0.6);
  for (let i = 0; i < SERVERS; i++) m.add(cyl(0.09, 1.1, 10), mat('#f2b632', 0.6), rackAt(i).x, 7.2, -0.6);
  // Roof fans.
  for (let i = 0; i < 6; i++) {
    m.add(box(4.6, 1.5, 4.6, 0.15), pale, X0 + 7 + i * 9, 11.7, -6);
    m.add(cyl(1.75, 0.3, 32), dark, X0 + 7 + i * 9, 12.5, -6);
  }
  // Machines.
  const door = mat('#14181d', 0.18, 0.4);
  for (let i = 0; i < SERVERS; i++) {
    const p = rackAt(i);
    m.add(box(3, 6.5, 2.8, 0.12), dark, p.x, 3.5, -1.6);
    m.add(box(2.66, 5.3, 0.1, 0.05), door, p.x, 3.15, -0.18);
    for (let u = 0; u < 9; u++) m.add(box(2.4, 0.05, 0.06, 0.01), steel, p.x, 0.9 + u * 0.55, -0.12);
  }
  // Quieter rows behind.
  for (let x = X0 + 4; x < X1 - 3; x += 2.5) m.add(box(2.3, 5.6, 2, 0.08), mat('#9aa7ab', 0.5, 0.3), x, 3.05, -9);
  // Front desk.
  m.add(box(3.6, 2, 2.4, 0.3), mat('#d9d3c6', 0.6), DESK.x, 1.2, -0.6);
  m.add(box(3.9, 0.2, 2.7, 0.1), mat('#d2453d', 0.5), DESK.x, 2.3, -0.6);
  m.add(cyl(0.1, 3.4, 12), steel, DESK.x, 4, -1.2);
  // Red curtain door to the seats.
  const velvet = mat('#a3152f', 0.95), gold = mat('#e0aa50', 0.35, 0.8);
  m.add(box(0.7, 7.4, 6.6, 0.1), gold, DOOR.x + 2.6, 3.8, -1.4);
  for (let i = 0; i < 9; i++) m.add(cyl(0.42, 6.6, 12), velvet, DOOR.x + 2.1, 3.4, -4 + i * 0.66);
  // Outside: trees and a fence.
  group.add(m.build());
  group.add(many(new T.IcosahedronGeometry(1, 2), mat('#ffffff', 1), 80, (o) => {
    const left = rnd() < 0.4, x = left ? 201 + rnd() * 12 : 278 + rnd() * 46, z = 6 - rnd() * 34, s = 0.7 + rnd() * 1.1;
    o.position.set(x, s * 1.2, z); o.scale.set(s, s * 1.3, s);
    return ['#6f9a48', '#86ad52', '#5b8a4a'][Math.floor(rnd() * 3)];
  }));
  // Clouds.
  const puff = mat('#ffffff', 1, 0, { emissive: '#ffffff', emissiveIntensity: 0.12 });
  group.add(many(new T.IcosahedronGeometry(1, 2), puff, 48, (o, i) => {
    const n = Math.floor(i / 6), s = 2 + rnd() * 2.6;
    o.position.set(186 + n * 21 + rnd() * 9, 25 + (n % 3) * 4 + rnd() * 1.5, -48 - (n % 2) * 14 + rnd() * 3); o.scale.set(s * 1.5, s * 0.8, s);
  }, false));

  const desk = sign('Front desk', 3.4, 0.8, '#ffffff', '#d2453d');
  desk.position.set(DESK.x, 5.7, -1.1);
  const seats = sign('Seats', 3, 1, '#5b0f2a', '#f0c169');
  seats.position.set(DOOR.x + 0.4, 8.4, 2);
  group.add(desk, seats);
  const doors = Array.from({ length: SERVERS }, (_, i) => {
    const p = rackAt(i), number = sign(String(i + 1), 1.1, 0.72, '#ffffff', '#20252b');
    number.position.set(p.x, 6.24, -0.17);
    const hit = new T.Mesh(new T.PlaneGeometry(3.4, 7), new T.MeshBasicMaterial({ visible: false }));
    hit.position.set(p.x, 3.4, 0.1);
    hit.userData.server = i;
    group.add(number, hit);
    return hit;
  });

  // Status lights.
  const slots = Array.from({ length: SERVERS * LEDS }, () => ({ rate: 1 + rnd() * 7, phase: rnd() * 6, busy: rnd() }));
  const leds = many(new T.PlaneGeometry(0.13, 0.13), new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.4, 2.4) }), SERVERS * LEDS, (o, i) => {
    const s = Math.floor(i / LEDS), k = i % LEDS;
    o.position.set(rackAt(s).x - 0.95 + (k % 7) * 0.29 + (k % 7 > 3 ? 0.15 : 0), 0.65 + Math.floor(k / 7) * 0.55 + 0.28, -0.1);
    return '#5fe0b0';
  }, false);
  leds.receiveShadow = false;
  group.add(leds);
  const power = new Array<boolean>(SERVERS).fill(true), load = new Float32Array(SERVERS);

  // Requests on the move.
  const flyers = many(ticketGeometry(0.62, 0.36, 0.05), new T.MeshBasicMaterial({ color: new T.Color(1.25, 1.25, 1.25) }), POOL, (o) => { o.scale.setScalar(0); return '#fff'; }, false);
  flyers.frustumCulled = false;
  const trips = Array.from({ length: POOL }, () => ({ t: 1, from: v(0, 0, 0), to: v(0, 0, 0), lift: 1, speed: 1, tint: '#fff' }));
  let slot = 0;
  const line = many(ticketGeometry(0.62, 0.36, 0.05), mat('#ffc62e', 0.6), QUEUE, (o, i) => {
    const col = Math.floor(i / 30);
    o.position.set(222.7 - Math.floor(col / 2) * 0.9, 0.32 + (i % 30) * 0.075, (col % 2) * 0.75 + 1.2);
    o.rotation.set(-Math.PI / 2, 0, (rnd() - 0.5) * 0.3);
  });
  line.count = 0;
  group.add(flyers, line);
  const TINT: Record<Trip, string> = { in: YOU, sold: YOU, double: '#ff3a30', soldOut: '#8b979b' };

  // Story spotlights on the two machines that get the requests.
  const glow = [YOU, '#7fd0ff'].map((color) => {
    const frame = new T.Mesh(new T.PlaneGeometry(2.7, 5.35), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(1.4), transparent: true, opacity: 0, depthWrite: false }));
    group.add(frame);
    return frame;
  });

  const o = new T.Object3D(), color = new T.Color();
  let tick = 0;
  return {
    group, doors,
    setPower: (server, on) => { power[server] = on; },
    setQueue: (n) => { line.count = Math.min(QUEUE, Math.ceil(n / 8)); },
    send: (trip, server) => {
      const s = trips[slot++ % POOL];
      if (!s) return;
      const rack = rackAt(server), jitter = (): number => (Math.random() - 0.5) * 0.8;
      s.t = 0; s.tint = TINT[trip];
      if (trip === 'in') { s.from.copy(DESK).add(v(jitter(), 0.4, 0.6)); s.to.copy(rack).add(v(jitter(), jitter() * 2, 0.1)); s.lift = 1.4; s.speed = 2.6; }
      else {
        s.from.copy(rack).add(v(jitter(), jitter(), 0.3));
        if (trip === 'soldOut') { s.to.set(rack.x + jitter() * 2, 0.35, 6.4 + jitter()); s.lift = 0.6; s.speed = 1.7; }
        else { s.to.copy(DOOR).add(v(1.4, jitter(), jitter() * 2)); s.lift = 1.8; s.speed = 1.5; }
      }
      load[server] = Math.min(1, (load[server] ?? 0) + 0.12);
    },
    clear: () => { for (const s of trips) s.t = 1; line.count = 0; load.fill(0); },
    highlight: (server, rival, amount) => glow.forEach((g, i) => {
      g.position.set(rackAt(i ? rival : server).x, 3.15, -0.08);
      g.material.opacity = amount * 0.42; g.visible = amount > 0.01;
    }),
    update: (time, dt, inRoom) => {
      if ((tick = (tick + 1) % 4) === 0) {
        slots.forEach((s, i) => {
          const n = Math.floor(i / LEDS), busy = load[n] ?? 0;
          const on = Math.sin(time * s.rate * (1 + busy * 2) + s.phase) > -0.2 + s.busy * 0.6;
          if (inRoom && !power[n]) color.set(i % LEDS === 45 ? '#ff2a1f' : '#0b0d10');
          else color.set(on ? (s.busy < busy ? '#ffc62e' : '#5fe0b0') : '#1d3a34');
          leds.setColorAt(i, color);
        });
        if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
      }
      for (let i = 0; i < SERVERS; i++) load[i] = (load[i] ?? 0) * Math.exp(-dt * 2.5);
      trips.forEach((s, i) => {
        s.t = Math.min(1, s.t + dt * s.speed);
        const e = s.t * s.t * (3 - 2 * s.t);
        o.position.lerpVectors(s.from, s.to, e);
        o.position.y += Math.sin(e * Math.PI) * s.lift;
        o.position.z += Math.sin(e * Math.PI) * 1.4;
        o.rotation.set(0.2, 0, Math.sin(e * 6 + i) * 0.4);
        o.scale.setScalar(s.t >= 1 ? 0 : Math.min(1, (1 - s.t) * 6));
        o.updateMatrix();
        flyers.setMatrixAt(i, o.matrix);
        flyers.setColorAt(i, color.set(s.tint));
      });
      flyers.instanceMatrix.needsUpdate = true;
      if (flyers.instanceColor) flyers.instanceColor.needsUpdate = true;
    },
  };
}
