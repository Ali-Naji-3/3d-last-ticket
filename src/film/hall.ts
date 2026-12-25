import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { randomFrom } from '../sim/sale';
import { Model, box, cyl, lamp, many, mat, sign, ticketGeometry, v } from './kit';

export const HALL_Y = -400;
const ROWS = 13, OURS = { row: 6, index: 14 } as const;
const radius = (row: number): number => 15 + row * 2.05;
const rise = (row: number): number => 0.6 + row * 0.86 + row * row * 0.02;

export interface Hall { group: T.Group; seat: T.Vector3; update: (jar: number, saved: number, time: number) => void }

/** The database, drawn as what it is protecting: a full house with one seat left. */
export function buildHall(): Hall {
  const group = new T.Group(), rnd = randomFrom(8), m = new Model();
  group.position.y = HALL_Y;
  const spots: Array<{ x: number; y: number; z: number; a: number; ours: boolean }> = [];
  for (let row = 0; row < ROWS; row++) {
    const r = radius(row), n = Math.floor((r * 1.75) / 1.42), step = 1.42 / r;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * step;
      if (Math.abs(Math.abs(a) - 0.42) < 0.75 / r) continue; // aisles
      spots.push({ x: Math.sin(a) * r, y: rise(row), z: -Math.cos(a) * r, a, ours: row === OURS.row && i === OURS.index });
    }
  }
  const ours = spots.find((s) => s.ours);
  if (!ours) throw new Error('Seat K14 is missing from the hall');

  const velvet = mat('#c01f3e', 0.9), gold = mat('#d9a04a', 0.35, 0.75), wood = mat('#4a1a20', 0.7);
  const back = box(1.12, 1.35, 0.26, 0.12).translate(0, 1.15, -0.42).rotateX(-0.08), pad = box(1.05, 0.28, 0.95, 0.12).translate(0, 0.56, 0.1);
  const arms = mergeGeometries([-1, 1].map((s) => box(0.12, 0.75, 0.9, 0.05).translate(s * 0.63, 0.5, 0)));
  const put = (o: T.Object3D, i: number): void => { const s = spots[i]; if (s) { o.position.set(s.x, s.y, s.z); o.rotation.y = -s.a; } };
  group.add(many(mergeGeometries([back, pad]), velvet, spots.length, put), many(arms, wood, spots.length, put));
  // A ticket on every seat that is already sold.
  const sold = spots.filter((s) => !s.ours);
  group.add(many(ticketGeometry(0.72, 0.4, 0.04), mat('#d8b9a4', 0.9), sold.length, (o, i) => {
    const s = sold[i];
    if (s) { o.position.set(s.x, s.y + 1.05, s.z); o.rotation.set(-0.12, -s.a, (rnd() - 0.5) * 0.16); o.translateZ(-0.12); }
  }));

  // Curved steps under the rows.
  const step = (r0: number, r1: number, y: number): T.BufferGeometry => {
    const s = new T.Shape();
    s.absarc(0, 0, r1, Math.PI / 2 - 1.02, Math.PI / 2 + 1.02, false);
    s.absarc(0, 0, r0, Math.PI / 2 + 1.02, Math.PI / 2 - 1.02, true);
    return new T.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false, curveSegments: 48 }).rotateX(-Math.PI / 2).translate(0, y - 1.4, 0);
  };
  const carpet = mat('#5e1226', 1), edge = lamp('#ffb25a', 1.3);
  for (let row = 0; row < ROWS; row++) {
    m.add(step(radius(row) - 1.05, radius(row) + 1.0, rise(row)), carpet);
    for (const a of [-0.42, 0.42]) m.add(box(0.8, 0.05, 0.08, 0), edge, Math.sin(a) * (radius(row) - 1.03), rise(row) - 0.08, -Math.cos(a) * (radius(row) - 1.03), 0, -a, 0);
  }
  // Wall, balcony and lamps.
  const wall = 45, wine = mat('#7d1a31', 0.95, 0, { side: T.DoubleSide });
  m.add(new T.CylinderGeometry(wall, wall, 34, 72, 1, true, Math.PI - 1.35, 2.7), wine, 0, 14, 0);
  m.add(new T.CylinderGeometry(39.5, 38.8, 2.4, 72, 1, true, Math.PI - 1.2, 2.4), mat('#e7c9a0', 0.6, 0.1, { side: T.DoubleSide }), 0, 17.4, 0);
  m.add(new T.TorusGeometry(39.6, 0.2, 10, 90, 2.4).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + 1.2 - Math.PI / 2 + Math.PI / 2 - Math.PI / 2), gold, 0, 18.7, 0);
  const bulb = lamp('#ffcf8a', 2);
  for (let i = 0; i < 19; i++) {
    const a = -1.1 + (i / 18) * 2.2, x = Math.sin(a), z = -Math.cos(a);
    m.add(cyl(0.55, 30, 14), gold, x * (wall - 0.6), 12, z * (wall - 0.6));
    m.add(new T.SphereGeometry(0.3, 12, 10), bulb, x * 38.5, 17.2, z * 38.5);
    m.add(box(1.5, 0.45, 0.3, 0.1), gold, x * 38.7, 16.6, z * 38.7, 0, -a, 0);
  }
  group.add(m.build(false));

  // Chandelier.
  const crown = new Model();
  for (const [r, y, n] of [[5, 0, 34], [3.4, 1.4, 24], [1.7, 2.6, 12]] as const) {
    crown.add(new T.TorusGeometry(r, 0.09, 8, 60).rotateX(Math.PI / 2), gold, 0, y, 0);
    for (let i = 0; i < n; i++) crown.add(new T.SphereGeometry(0.15, 8, 6), bulb, Math.cos((i / n) * 6.283) * r, y + 0.22, Math.sin((i / n) * 6.283) * r);
  }
  const chandelier = crown.build(false);
  chandelier.position.set(0, 27, -24);
  group.add(chandelier);

  const glowA = new T.PointLight('#ffb878', 330, 80, 1.7), glowB = new T.PointLight('#ff9f7a', 70, 60, 1.7);
  glowA.position.set(0, 22, -20); glowB.position.set(0, 7, -2);
  const seat = v(ours.x, ours.y, ours.z);
  const spot = new T.SpotLight('#fff0cf', 520, 60, 0.075, 0.55, 1.7);
  spot.position.set(seat.x * 0.3, 26, -4);
  spot.target.position.copy(seat);
  group.add(glowA, glowB, spot, spot.target);
  const reach = spot.position.distanceTo(seat);
  const beam = new T.Mesh(new T.CylinderGeometry(0.12, 1.9, reach, 40, 1, true).translate(0, -reach / 2, 0), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 u; varying vec3 n, e; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 u; varying vec3 n, e; void main(){ float soft = pow(abs(dot(normalize(n), normalize(e))), 1.6); gl_FragColor = vec4(1., .86, .6, soft * mix(.1, .3, u.y)); }',
  }));
  beam.position.copy(spot.position);
  beam.quaternion.setFromUnitVectors(v(0, -1, 0), seat.clone().sub(spot.position).normalize());
  group.add(beam);

  const label = sign('K14', 0.62, 0.34, '#2a0713', '#f0c169');
  label.position.copy(seat).add(v(0, 0.16, 0.72));
  label.rotation.y = -ours.a;
  group.add(label);

  // The lock: a glass bell that comes down over the seat.
  const glass = new T.MeshPhysicalMaterial({ color: '#eaffff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.24, clearcoat: 1, side: T.DoubleSide, depthWrite: false });
  const jar = new T.Group();
  const profile = [new T.Vector2(1.12, 0)];
  for (let i = 0; i <= 14; i++) profile.push(new T.Vector2(1.12 * Math.cos((i / 14) * Math.PI / 2), 1.66 + 1.12 * Math.sin((i / 14) * Math.PI / 2)));
  jar.add(new T.Mesh(new T.LatheGeometry(profile, 48), glass));
  const trim = new Model();
  trim.add(new T.TorusGeometry(1.13, 0.06, 10, 60).rotateX(Math.PI / 2), gold, 0, 0.05, 0);
  trim.add(new T.SphereGeometry(0.16, 16, 12), gold, 0, 2.9, 0);
  jar.add(trim.build(false));
  group.add(jar);
  return {
    group, seat: seat.clone().add(v(0, HALL_Y, 0)),
    update: (drop, saved, time) => {
      const fall = drop < 1 ? 11 * (1 - drop * drop) : 0;
      jar.position.set(seat.x, seat.y + 0.02 + fall + saved * 9, seat.z + 0.05);
      jar.visible = drop > 0.01 && saved < 0.99;
      chandelier.rotation.y = time * 0.03;
    },
  };
}
