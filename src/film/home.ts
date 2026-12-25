import * as T from 'three';
import { randomFrom } from '../sim/sale';
import { BODY, HEAD, THEM, YOU, Model, box, cyl, drawing, lamp, many, mat, v } from './kit';
import { groundAt } from './land';

export type Screen = 'buy' | 'sending' | 'won' | 'lost';
export const MAST = v(43, 17.6, 1);

function drawScreen(g: CanvasRenderingContext2D, screen: Screen, accent: string): void {
  const W = 540, H = 1140, mid = W / 2;
  const text = (s: string, y: number, size: number, color = '#ffffff', font = HEAD, weight = 800): void => {
    g.fillStyle = color; g.font = `${weight} ${size}px ${font}`; g.fillText(s, mid, y);
  };
  g.textAlign = 'center';
  g.fillStyle = screen === 'lost' ? '#2c2430' : '#5b0f2a';
  g.fillRect(0, 0, W, H);
  if (screen === 'won') { g.fillStyle = accent; g.fillRect(0, 0, W, H); }
  if (screen === 'buy' || screen === 'sending') {
    // Poster: a spotlight on an empty stage.
    const beam = g.createLinearGradient(0, 60, 0, 640);
    beam.addColorStop(0, '#ffb3a0'); beam.addColorStop(1, '#8e1c3f');
    g.fillStyle = beam;
    g.beginPath(); g.moveTo(mid - 34, 60); g.lineTo(mid + 34, 60); g.lineTo(mid + 210, 620); g.lineTo(mid - 210, 620); g.fill();
    g.fillStyle = '#ffd9b8'; g.beginPath(); g.ellipse(mid, 620, 212, 42, 0, 0, 7); g.fill();
    g.fillStyle = '#5b0f2a'; g.fillRect(mid - 5, 420, 10, 196);
    g.beginPath(); g.ellipse(mid, 400, 22, 32, 0, 0, 7); g.fill();
    g.fillRect(mid - 46, 610, 92, 10);
    text('THE FINAL', 206, 104); text('NIGHT', 306, 116);
    text('Seat K14', 762, 82); text('1 ticket left', 822, 40, '#ffd9b8', BODY, 600);
    g.fillStyle = screen === 'buy' ? accent : '#ffffff';
    g.beginPath(); g.roundRect(54, 892, W - 108, 134, 24); g.fill();
    text(screen === 'buy' ? 'Buy' : 'Sending', 983, 78, '#2a0713');
  } else if (screen === 'won') {
    text('YOU’RE IN', 330, 128, '#2a0713');
    g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(48, 420, W - 96, 470, 26); g.fill();
    g.fillStyle = accent; for (const x of [48, W - 48]) { g.beginPath(); g.arc(x, 690, 30, 0, 7); g.fill(); }
    text('K14', 600, 190, '#2a0713'); text('The Final Night', 660, 38, '#2a0713', BODY, 600);
    g.fillStyle = '#2a0713';
    for (let x = 100, i = 0; x < W - 104; i++) { const w = 3 + ((i * 7) % 4) * 3; g.fillRect(x, 740, w, 108); x += w + 4 + ((i * 5) % 3) * 3; }
  } else {
    text('SOLD OUT', 540, 124); text('Seat K14 just went', 610, 40, '#cbbccb', BODY, 600);
  }
}

export interface Phone { group: T.Group; show: (screen: Screen) => void; press: (depth: number) => void }

function buildPhone(accent: string): Phone {
  const m = new Model();
  m.add(box(4.5, 9.3, 0.55, 0.26), mat('#2b2530', 0.3, 0.8));
  m.add(box(4.62, 9.42, 0.34, 0.16), mat('#c9b7a8', 0.25, 1));
  m.add(box(0.12, 1.1, 0.2, 0.05), mat('#c9b7a8', 0.25, 1), 2.33, 1.4, 0);
  const group = m.build();
  const board = drawing(540, 1140, (g) => drawScreen(g, 'buy', accent));
  const glass = new T.Mesh(new T.PlaneGeometry(4.2, 8.87), new T.MeshBasicMaterial({ map: board.texture, color: new T.Color(0.93, 0.93, 0.93) }));
  glass.position.z = 0.285;
  group.add(glass);
  const touch = new T.Mesh(new T.RingGeometry(0.5, 0.62, 48), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  touch.position.set(0, -3.05, 0.31);
  group.add(touch);
  let now: Screen = 'buy';
  return {
    group,
    show: (screen) => { if (screen !== now) { now = screen; board.redraw((g) => drawScreen(g, screen, accent)); } },
    press: (depth) => { touch.scale.setScalar(0.6 + depth * 3.2); touch.material.opacity = depth > 0 && depth < 1 ? 1 - depth : 0; },
  };
}

export interface Home { group: T.Group; you: Phone; them: Phone; update: (time: number, signal: number) => void }

export function buildHome(): Home {
  const group = new T.Group(), rnd = randomFrom(11);
  const you = buildPhone(YOU), them = buildPhone(THEM);
  you.group.position.set(0, 4.95, 2.5);
  you.group.rotation.set(-0.05, -0.2, 0);
  them.group.position.set(17, 5.3, -13);
  them.group.rotation.set(-0.05, -0.42, 0);
  group.add(you.group, them.group);
  const plinth = new Model();
  const stone = mat('#7a5468', 0.9);
  plinth.add(cyl(4.4, 0.35, 64, 4.2), stone, 0, 0.17, 2.5);
  plinth.add(cyl(4.2, 0.7, 64, 4), stone, 17, 0.3, -13);
  group.add(plinth.build());

  // City: one window texture, scaled by building size so every window is the same size.
  const windows = drawing(256, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      if (rnd() < 0.44) continue;
      g.fillStyle = ['#ffcf87', '#ffb35e', '#ffe2b0', '#ff9d62'][Math.floor(rnd() * 4)] ?? '#ffcf87';
      g.globalAlpha = 0.35 + rnd() * 0.65;
      g.fillRect(x * 32 + 8, y * 32 + 7, 15, 19);
    }
    g.globalAlpha = 1;
  }).texture;
  windows.wrapS = windows.wrapT = T.RepeatWrapping;
  const walls = ['#6d4a66', '#85536a', '#57405f', '#9a6068'].map((color) => mat(color, 0.85, 0, { emissiveMap: windows, emissive: '#ffffff', emissiveIntensity: 1.15 }));
  const roof = mat('#4a3450', 0.9), city = new Model();
  const tower = (x: number, z: number, w: number, h: number, d: number): void => {
    const g = new T.BoxGeometry(w, h, d), uv = g.getAttribute('uv'), n = g.getAttribute('normal');
    const ox = Math.floor(rnd() * 8) / 8, oy = Math.floor(rnd() * 8) / 8, cell = 0.62 * 8;
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.5 ? d : w, flat = Math.abs(n.getY(i)) > 0.5;
      uv.setXY(i, flat ? 0 : ox + (uv.getX(i) * Math.max(1, Math.round(side / 0.62)) * 0.62) / cell, flat ? 0 : oy + (uv.getY(i) * Math.max(1, Math.round(h / 0.62)) * 0.62) / cell);
    }
    const y = groundAt(x, z), wall = walls[Math.floor(rnd() * walls.length)];
    if (!wall) return;
    city.add(g, wall, x, y + h / 2 - 0.3, z);
    city.add(new T.BoxGeometry(w + 0.16, 0.18, d + 0.16), roof, x, y + h - 0.25, z);
    if (rnd() < 0.5) city.add(new T.BoxGeometry(w * 0.36, 0.7, d * 0.36), roof, x + w * 0.15, y + h + 0.1, z);
    if (rnd() < 0.16) { city.add(cyl(0.42, 0.8, 14), roof, x - w * 0.2, y + h + 0.9, z); city.add(cyl(0.45, 0.35, 14, 0.02), roof, x - w * 0.2, y + h + 1.45, z); }
  };
  for (let row = 0; row < 8; row++) for (let x = -62 + rnd() * 3; x < 64; ) {
    const w = 2.2 + rnd() * 2.6, z = -9 - row * 5.6 - rnd() * 1.4;
    const nearThem = Math.hypot(x - 17, z + 13) < 7 || (x > 5 && x < 24 && z > -13);
    const crowd = Math.exp(-(((x - 14) / 34) ** 2));
    if (!nearThem && rnd() > 0.1) tower(x, z, w, 1.8 + rnd() * 3.4 + crowd * (2 + row * 1.1) * (0.4 + rnd()), 2.4 + rnd() * 1.6);
    x += w + 0.8 + rnd() * 1.4;
  }
  // Low houses near the cut, with pitched roofs.
  const tile = mat('#b0564f', 0.9);
  for (const [x, z] of [[24, 3], [29, -2], [52, -1], [57, 3.5], [61, -4], [-13, -2], [-19, 3], [-26, -1], [34, 4.2]] as const) {
    tower(x, z, 2.4, 1.9, 2.2);
    const prism = new T.CylinderGeometry(1.55, 1.55, 2.7, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 6 + Math.PI / 2);
    city.add(prism.scale(1, 0.72, 0.95), tile, x, 2.15, z);
  }
  // Street lights along the front.
  const post = mat('#2f2433', 0.7), warm = lamp('#ffc27a', 1.8);
  for (let x = -40; x < 66; x += 6.5) {
    if (Math.abs(x) < 6) continue;
    city.add(cyl(0.05, 2.3, 8), post, x, 1.15, 5.6);
    city.add(new T.SphereGeometry(0.15, 10, 8), warm, x, 2.35, 5.6);
  }
  // Lattice mast.
  const steel = mat('#d8c9c4', 0.5, 0.5), red = lamp('#ff3b30', 3), H = 17;
  const at = (k: number, y: number): T.Vector3 => {
    const r = 1.35 * (1 - (y / H) * 0.78), a = (k * Math.PI) / 2 + Math.PI / 4;
    return v(MAST.x + Math.cos(a) * r, y, MAST.z + Math.sin(a) * r);
  };
  for (let k = 0; k < 4; k++) {
    city.rod(at(k, 0), at(k, H), 0.08, steel);
    for (let y = 0; y < H; y += 1.7) {
      city.rod(at(k, y), at(k + 1, y + 1.7), 0.035, steel, 5);
      city.rod(at(k + 1, y), at(k, y + 1.7), 0.035, steel, 5);
      city.rod(at(k, y), at(k + 1, y), 0.035, steel, 5);
    }
  }
  const panel = mat('#f4ece6', 0.5);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    city.add(box(0.34, 1.7, 0.16, 0.05), panel, MAST.x + Math.cos(a) * 0.95, 15.4, MAST.z + Math.sin(a) * 0.95, 0, Math.PI / 2 - a, 0);
  }
  city.add(cyl(0.05, 1.6, 8), steel, MAST.x, 17.7, MAST.z);
  city.add(new T.SphereGeometry(0.17, 12, 10), red, MAST.x, 18.55, MAST.z);
  group.add(city.build());

  // Trees.
  const leaf = mat('#ffffff', 1);
  group.add(many(new T.IcosahedronGeometry(1, 1), leaf, 70, (o) => {
    const x = -60 + rnd() * 124, z = 5.4 - rnd() * 11, s = 0.4 + rnd() * 0.45;
    const clash = Math.hypot(x, z - 2.5) < 6.5 || Math.hypot(x - MAST.x, z - MAST.z) < 3;
    o.position.set(x, clash ? -9 : s * 1.1, z); o.scale.set(s, s * 1.35, s);
    return ['#4c3f55', '#5b4a52', '#46485a'][Math.floor(rnd() * 3)];
  }));
  // Cars on the front road.
  const cars = many(box(0.8, 0.12, 0.12, 0.05), lamp('#ffffff', 1), 34, (_, i) => (i % 2 ? '#ffe7bd' : '#ff5a48'), false);
  group.add(cars);
  const speeds = Array.from({ length: 34 }, () => ({ at: rnd() * 130, v: 2.5 + rnd() * 3 }));

  const rings = [0, 1, 2].map(() => {
    const ring = new T.Mesh(new T.TorusGeometry(1, 0.035, 8, 72), new T.MeshBasicMaterial({ color: '#ffe9c4', transparent: true, depthWrite: false }));
    ring.position.set(MAST.x, 15.6, MAST.z);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    return ring;
  });
  const dummy = new T.Object3D();
  return {
    group, you, them,
    update: (time, signal) => {
      rings.forEach((ring, i) => {
        const t = (time * 0.4 + i / 3) % 1;
        ring.scale.setScalar(1.2 + t * 8);
        ring.material.opacity = (1 - t) ** 2 * 0.8 * signal;
        ring.visible = signal > 0.01;
      });
      speeds.forEach((s, i) => {
        const x = (s.at + time * s.v) % 130;
        dummy.position.set(i % 2 ? -64 + x : 66 - x, 0.22, i % 2 ? -5.6 : -6.6);
        dummy.updateMatrix();
        cars.setMatrixAt(i, dummy.matrix);
      });
      cars.instanceMatrix.needsUpdate = true;
    },
  };
}
