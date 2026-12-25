import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const v = (x: number, y: number, z: number): T.Vector3 => new T.Vector3(x, y, z);
export const curve = (points: T.Vector3[]): T.CatmullRomCurve3 => new T.CatmullRomCurve3(points, false, 'centripetal');

export const YOU = '#ffc62e';
export const THEM = '#7fd0ff';

export const box = (w: number, h: number, d: number, r = 0.05): T.BufferGeometry =>
  r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new T.BoxGeometry(w, h, d);
export const cyl = (r: number, h: number, seg = 24, top = r): T.BufferGeometry => new T.CylinderGeometry(top, r, h, seg);

export const mat = (color: string, roughness = 0.8, metalness = 0, more: T.MeshStandardMaterialParameters = {}): T.MeshStandardMaterial =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...more });
/** A lamp: bright enough to pass the bloom threshold. */
export const lamp = (color: string, power = 2): T.MeshBasicMaterial =>
  new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });

/** Collects shapes and merges them into one mesh per material, to keep draw calls low. */
export class Model {
  readonly group = new T.Group();
  private readonly parts = new Map<T.Material, T.BufferGeometry[]>();

  add(geo: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new T.Matrix4().compose(v(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), v(1, 1, 1)));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const list = this.parts.get(material);
    if (list) list.push(g); else this.parts.set(material, [g]);
    return this;
  }

  rod(a: T.Vector3, b: T.Vector3, r: number, material: T.Material, seg = 8): this {
    const d = b.clone().sub(a);
    const g = new T.CylinderGeometry(r, r, d.length(), seg).applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize()));
    const c = a.clone().add(b).multiplyScalar(0.5);
    return this.add(g, material, c.x, c.y, c.z);
  }

  build(cast = true, receive = true): T.Group {
    for (const [material, list] of this.parts) {
      const mesh = new T.Mesh(mergeGeometries(list), material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      this.group.add(mesh);
    }
    this.parts.clear();
    return this.group;
  }
}

/** Many copies of one shape. `place` runs once per copy. */
export function many(
  geo: T.BufferGeometry, material: T.Material, count: number,
  place: (dummy: T.Object3D, i: number) => T.ColorRepresentation | void, cast = true,
): T.InstancedMesh {
  const mesh = new T.InstancedMesh(geo, material, count);
  const dummy = new T.Object3D(), color = new T.Color();
  for (let i = 0; i < count; i++) {
    dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    const tint = place(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (tint !== undefined) mesh.setColorAt(i, color.set(tint));
  }
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function drawing(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): { texture: T.CanvasTexture; redraw: (d: typeof draw) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser has no 2D canvas');
  draw(g);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, redraw: (d) => { g.clearRect(0, 0, w, h); d(g); texture.needsUpdate = true; } };
}

export const HEAD = '"Big Shoulders Variable", "Arial Narrow", sans-serif';
export const BODY = '"Hanken Grotesk Variable", "Segoe UI", sans-serif';

/** A flat sign with text on it. */
export function sign(text: string, w: number, h: number, ink = '#ffffff', ground: string | null = null): T.Mesh {
  const px = 128, { texture } = drawing(w * px, h * px, (g) => {
    if (ground) { g.fillStyle = ground; g.fillRect(0, 0, w * px, h * px); }
    g.fillStyle = ink;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = h * px * 0.74;
    g.font = `800 ${size}px ${HEAD}`;
    size *= Math.min(1, (w * px * 0.9) / g.measureText(text).width);
    g.font = `800 ${size}px ${HEAD}`;
    g.fillText(text, (w * px) / 2, (h * px) * 0.53);
  });
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texture, transparent: ground === null, toneMapped: false }));
}

/** Ticket outline with a bite out of each end. */
export function ticketShape(w = 1.5, h = 0.8, bite = 0.14): T.Shape {
  const s = new T.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, -bite);
  s.absarc(x, 0, bite, -Math.PI / 2, Math.PI / 2, true);
  s.lineTo(x, y); s.lineTo(-x, y); s.lineTo(-x, bite);
  s.absarc(-x, 0, bite, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(-x, -y);
  return s;
}
export const ticketGeometry = (w = 1.5, h = 0.8, depth = 0.07): T.BufferGeometry =>
  new T.ExtrudeGeometry(ticketShape(w, h, h * 0.18), { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -depth / 2);
