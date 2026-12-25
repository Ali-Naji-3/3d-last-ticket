import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp } from '../story';
import { randomFrom } from '../sim/sale';
import { Model, box, cyl, mat, many, v } from './kit';
import { CUT, SHORE, groundAt } from './land';

const TOP = -0.9;

export interface Sea { group: T.Group; update: (time: number, inside: number) => void }

export function buildSea(cable: T.Curve<T.Vector3>): Sea {
  const group = new T.Group(), rnd = randomFrom(5);
  const x0 = SHORE.homeOut, x1 = SHORE.farOut, width = x1 - x0;

  // Surface.
  const waves = new T.PlaneGeometry(width, 98, 90, 44).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, TOP, CUT - 49);
  const surface = new T.Mesh(waves, new T.MeshStandardMaterial({ color: '#1c8f94', roughness: 0.42, metalness: 0, transparent: true, opacity: 0.86, side: T.DoubleSide }));
  group.add(surface);

  // The cut side of the water, like the wall of an aquarium.
  const face = new T.BufferGeometry(), p: number[] = [], c: number[] = [], ix: number[] = [];
  const pale = new T.Color('#3fb9b2'), deep = new T.Color('#0a4654'), k = new T.Color();
  for (let i = 0; i <= 90; i++) {
    const x = x0 + (width * i) / 90, bottom = Math.min(TOP - 0.01, groundAt(x, CUT));
    for (let j = 0; j <= 8; j++) {
      const y = lerp(TOP, bottom, j / 8);
      p.push(x, y, CUT - 0.02);
      k.copy(pale).lerp(deep, Math.min(1, (TOP - y) / 17));
      c.push(k.r, k.g, k.b, lerp(0.42, 0.8, Math.min(1, (TOP - y) / 17)));
      if (i < 90 && j < 8) { const a = i * 9 + j; ix.push(a, a + 1, a + 9, a + 9, a + 1, a + 10); }
    }
  }
  face.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  face.setAttribute('color', new T.Float32BufferAttribute(c, 4));
  face.setIndex(ix);
  const pane = new T.Mesh(face, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  pane.renderOrder = 3;
  group.add(pane);

  // Light shafts.
  const shaftMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, power: { value: 0 } },
    vertexShader: 'varying vec2 u; varying float s; void main(){ u = uv; s = position.x * .37 + position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 u; varying float s; uniform float time, power; void main(){ float edge = smoothstep(0., .5, u.x) * smoothstep(1., .5, u.x); float a = edge * pow(u.y, 1.5) * (.6 + .4 * sin(time * .5 + s)); gl_FragColor = vec4(.55, .95, .88, a * power * .32); }',
  });
  const shafts = Array.from({ length: 17 }, (_, i) => {
    const g = new T.PlaneGeometry(3 + rnd() * 5, 21);
    return g.rotateZ(-0.22).translate(92 + i * 5.2 + rnd() * 2, -11, -4 - rnd() * 26);
  });
  const light = new T.Mesh(mergeGeometries(shafts), shaftMat);
  light.renderOrder = 4;
  group.add(light);

  // Cable: black jacket, with the glass core glowing through repeaters every so often.
  const jacket = new T.Mesh(new T.TubeGeometry(cable, 260, 0.24, 10), mat('#26222b', 0.55));
  jacket.castShadow = true;
  group.add(jacket);
  const gear = new Model(), brass = mat('#d9a05b', 0.35, 0.8);
  for (let i = 0; i < 9; i++) {
    const t = 0.3 + i * 0.052, at = cable.getPointAt(t), dir = cable.getTangentAt(t);
    if (at.y > -6) continue;
    gear.rod(at.clone().addScaledVector(dir, -0.85), at.clone().addScaledVector(dir, 0.85), 0.42, brass, 18);
    for (const s of [-1, 1]) gear.rod(at.clone().addScaledVector(dir, s * 0.8), at.clone().addScaledVector(dir, s * 1.35), 0.32, mat('#26222b', 0.55), 14);
  }

  // Rocks, coral and weed.
  const rock = mat('#ffffff', 1);
  const bottom = (x: number, z: number): number => groundAt(x, z);
  group.add(many(new T.IcosahedronGeometry(1, 1), rock, 130, (o) => {
    const x = 92 + rnd() * 88, z = 5 - rnd() * 44, s = 0.25 + rnd() ** 3 * 2.6;
    const clear = Math.abs(z - 1.5) < 2.2 + s ? -4.5 - rnd() * 6 : 0;
    o.position.set(x, bottom(x, z + clear) + s * 0.2, z + clear);
    o.scale.set(s, s * (0.5 + rnd() * 0.5), s * (0.7 + rnd() * 0.5)); o.rotation.y = rnd() * 6;
    return ['#8d7f6c', '#76705f', '#a08a6e', '#6b7a72'][Math.floor(rnd() * 4)];
  }));
  const branch = mergeGeometries([0, 1, 2, 3, 4].map((i) => cyl(0.11, 1.5 + (i % 3) * 0.4, 7, 0.05).translate(0, 0.75, 0).rotateZ((i - 2) * 0.33).rotateY(i * 1.3)));
  group.add(many(branch, mat('#ffffff', 0.9), 110, (o) => {
    const x = 92 + rnd() * 88; let z = 5.5 - rnd() * 28;
    if (Math.abs(z - 1.5) < 1.8) z -= 5;
    o.position.set(x, bottom(x, z), z); o.scale.setScalar(0.6 + rnd() * 1.2); o.rotation.y = rnd() * 6;
    return ['#ef7a5f', '#f2a65a', '#d9567c', '#c9d17a'][Math.floor(rnd() * 4)];
  }));
  group.add(gear.build());

  // Fish.
  const fishGeo = mergeGeometries([
    new T.SphereGeometry(0.3, 10, 8).scale(1.5, 0.8, 0.4).toNonIndexed(),
    new T.ConeGeometry(0.24, 0.4, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.58, 0, 0).toNonIndexed(),
  ]);
  const N = 150, fish = many(fishGeo, mat('#ffffff', 0.4, 0.2), N, (_, i) => (i < 90 ? '#ffb25c' : '#e8f4ee'), false);
  fish.frustumCulled = false;
  group.add(fish);
  const seeds = Array.from({ length: N }, () => ({ a: rnd() * 6.28, r: 3 + rnd() * 5, y: (rnd() - 0.5) * 5, w: rnd() * 6 }));

  // Whale.
  const skin = mat('#4d7f8c', 0.6), belly = mat('#d6e6e0', 0.7), whale = new Model();
  const shape = [[0, -7], [0.25, -6.2], [0.5, -4.6], [1.1, -2.4], [1.65, 0], [1.8, 2], [1.6, 3.8], [1.05, 5.2], [0, 5.9]].map(([r, y]) => new T.Vector2(r, y));
  whale.add(new T.LatheGeometry(shape, 28).rotateZ(-Math.PI / 2), skin);
  whale.add(new T.LatheGeometry(shape, 28).rotateZ(-Math.PI / 2).scale(0.86, 0.8, 0.9), belly, 0.75, -0.42, 0);
  for (const s of [-1, 1]) {
    whale.add(new T.SphereGeometry(1, 12, 8).scale(0.7, 0.1, 2), skin, 1.8, -0.9, s * 2.4, s * 0.35, s * 0.5, 0);
    whale.add(new T.SphereGeometry(1, 12, 8).scale(0.6, 0.08, 1.35), skin, -7.3, 0.1, s * 1.05, 0, s * -0.6, 0);
    whale.add(new T.SphereGeometry(0.11, 8, 8), mat('#101c22', 0.2), 4.2, 0.1, s * 1.36);
  }
  const giant = whale.build();
  group.add(giant);

  // Container ship on the surface.
  const ship = new Model(), hull = new T.Shape();
  hull.moveTo(-7, 0); hull.lineTo(7.6, 0); hull.lineTo(6.4, -1.7); hull.lineTo(-6.6, -1.7); hull.lineTo(-7, 0);
  ship.add(new T.ExtrudeGeometry(hull, { depth: 3, bevelEnabled: false }).translate(0, 0, -1.5), mat('#a9303c', 0.7), 0, 1);
  ship.add(box(1.5, 2.4, 2.4), mat('#f6ece2', 0.7), -5.6, 2.2);
  const tints = ['#e8a33d', '#2f7f86', '#d8d1c4', '#c2503f'].map((x) => mat(x, 0.8));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2 + (i % 2); j++) for (const z of [-0.72, 0.72]) {
    const tint = tints[(i + j * 2 + (z > 0 ? 1 : 0)) % 4];
    if (tint) ship.add(box(1.5, 0.75, 1.32, 0.03), tint, -3.4 + i * 1.62, 1.4 + j * 0.78, z);
  }
  const boat = ship.build();
  group.add(boat);

  // Drifting specks.
  const S = 420, specks = new Float32Array(S * 3);
  for (let i = 0; i < S; i++) specks.set([90 + rnd() * 92, -2 - rnd() * 18, 7 - rnd() * 22], i * 3);
  const dust = new T.BufferGeometry();
  dust.setAttribute('position', new T.BufferAttribute(specks, 3));
  const snow = new T.Points(dust, new T.PointsMaterial({ color: '#c9f2e6', size: 0.07, transparent: true, opacity: 0.7, depthWrite: false }));
  group.add(snow);

  const o = new T.Object3D(), wavePos = waves.getAttribute('position'), next = v(0, 0, 0);
  return {
    group,
    update: (time, inside) => {
      for (let i = 0; i < wavePos.count; i++) {
        const x = wavePos.getX(i), z = wavePos.getZ(i);
        wavePos.setY(i, TOP + 0.16 * Math.sin(x * 0.55 + time) + 0.13 * Math.sin(z * 0.7 - time * 1.2 + x * 0.2));
      }
      wavePos.needsUpdate = true;
      waves.computeVertexNormals();
      pane.visible = inside < 0.98;
      pane.material.opacity = 1 - inside;
      snow.visible = inside > 0.02;
      const uniforms = shaftMat.uniforms;
      if (uniforms.time && uniforms.power) { uniforms.time.value = time; uniforms.power.value = 0.35 + inside * 0.65; }
      seeds.forEach((s, i) => {
        const far = i < 90, cx = far ? 128 : 158, cz = far ? -7 : -4, cy = far ? -11 : -9.5;
        const path = (t: number): T.Vector3 => next.set(cx + Math.cos(t) * s.r * 1.9, cy + s.y + 0.5 * Math.sin(t * 2 + s.w), cz + Math.sin(t) * s.r * 0.8);
        const t = s.a + time * (0.16 + 0.05 * Math.sin(s.w));
        o.position.copy(path(t));
        o.lookAt(path(t + 0.05));
        o.rotateY(-Math.PI / 2 + 0.2 * Math.sin(time * 7 + s.w));
        o.updateMatrix();
        fish.setMatrixAt(i, o.matrix);
      });
      fish.instanceMatrix.needsUpdate = true;
      giant.position.set(142 + Math.sin(time * 0.05) * 6, -7.6 + Math.sin(time * 0.4) * 0.5, -17);
      giant.rotation.z = Math.sin(time * 0.4 + 1) * 0.06;
      boat.position.set(112 + time * 0.12, -0.5 + Math.sin(time * 0.9) * 0.1, -14);
      boat.rotation.z = Math.sin(time * 0.7) * 0.02;
      snow.position.x = Math.sin(time * 0.1) * 1.5;
    },
  };
}
