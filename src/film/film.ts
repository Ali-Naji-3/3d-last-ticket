import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clamp, lerp, smooth, span } from '../story';
import { buildBoard } from './board';
import { type Centre, buildCentre } from './centre';
import { buildHall } from './hall';
import { buildHome } from './home';
import { THEM, YOU, sign, ticketGeometry, v } from './kit';
import { buildLand } from './land';
import { Route, THEIR_RACK, YOUR_RACK } from './route';
import { buildSea } from './sea';
import { shoot } from './shots';

/** Where the picture's centre sits, in pixels, so captions never cover the subject. */
export interface Frame { readonly x: number; readonly y: number }

const TRAIL = 80;
const SKY = {
  dusk: ['#2a1a4a', '#a8436b', '#ff9a5e'], day: ['#1f73bd', '#64b2e4', '#d3ecf2'], deep: ['#1a9a98', '#0c6770', '#08404e'],
  board: ['#04211b', '#0a3a30', '#1a6b57'], hall: ['#1d060e', '#2c0914', '#3c0d1b'],
} as const;
type Mood = keyof typeof SKY;

class Tracer {
  readonly head: T.Mesh;
  readonly trail: T.InstancedMesh;
  private readonly dummy = new T.Object3D();
  constructor(private readonly who: 'you' | 'them', color: string, scene: T.Scene) {
    const bright = new T.Color(color).multiplyScalar(1.15);
    this.head = new T.Mesh(ticketGeometry(), new T.MeshBasicMaterial({ color: bright, side: T.DoubleSide }));
    this.trail = new T.InstancedMesh(new T.SphereGeometry(0.17, 8, 6), new T.MeshBasicMaterial({ color: bright }), TRAIL);
    this.trail.frustumCulled = false;
    const name = sign('K14', 1, 0.5, '#2a0713');
    for (const s of [1, -1]) { const n = name.clone(); n.position.z = 0.07 * s; n.rotation.y = s < 0 ? Math.PI : 0; this.head.add(n); }
    scene.add(this.head, this.trail);
  }
  update(route: Route, f: number, time: number, camera: T.Camera): void {
    const now = route.at(this.who, f);
    this.head.visible = now !== null && now.size > 0.02;
    if (now) {
      this.head.position.copy(now.at);
      this.head.quaternion.copy(camera.quaternion);
      this.head.rotateY(0.45 * Math.sin(time * 1.7)); this.head.rotateZ(0.12 * Math.sin(time * 2.3));
      this.head.scale.setScalar(now.size);
    }
    const chapter = Math.floor(f);
    for (let i = 0; i < TRAIL; i++) {
      const g = f - (i + 1) * 0.0021, p = Math.floor(g) >= chapter || chapter < 4 ? route.at(this.who, g) : null;
      const still = !p || !now || p.at.distanceToSquared(now.at) < 0.3 * now.size ** 2;
      this.dummy.position.copy(p ? p.at : this.head.position);
      this.dummy.scale.setScalar(still || !p ? 0 : (1 - i / TRAIL) * p.size);
      this.dummy.updateMatrix();
      this.trail.setMatrixAt(i, this.dummy.matrix);
    }
    this.trail.instanceMatrix.needsUpdate = true;
  }
}

export class Film {
  readonly centre: Centre;
  private readonly renderer: T.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly scene = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(40, 1, 0.3, 420);
  private readonly fog = new T.Fog('#ffffff', 40, 200);
  private readonly sun = new T.DirectionalLight('#ffffff', 2);
  private readonly rim = new T.DirectionalLight('#ffffff', 0);
  private readonly fill = new T.HemisphereLight('#ffffff', '#ffffff', 1);
  private readonly sky: T.Mesh<T.SphereGeometry, T.ShaderMaterial>;
  private readonly home = buildHome();
  private readonly land = buildLand();
  private readonly hall = buildHall();
  private readonly board = buildBoard();
  private readonly route = new Route(this.hall.seat);
  private readonly sea = buildSea(this.route.cable);
  private readonly tracers: Tracer[];
  private readonly eye = v(0, 0, 0);
  private readonly aim = v(0, 0, 0);
  private readonly ray = new T.Raycaster();
  private readonly colors = { top: new T.Color(), mid: new T.Color(), low: new T.Color(), other: new T.Color() };
  private time = 0;
  private slowFrames = 0;
  private quality = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    const pmrem = new T.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.fog = this.fog;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.bias = -0.0006;
    Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 });
    this.sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: this.colors.top }, mid: { value: this.colors.mid }, low: { value: this.colors.low }, sun: { value: v(0, 0, -1) }, glow: { value: 0 }, stars: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, mid, low, sun; uniform float glow, stars;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
        void main(){ vec3 n = normalize(d); float h = n.y;
          vec3 c = mix(low, mid, smoothstep(-.02, .2, h)); c = mix(c, top, smoothstep(.14, .62, h));
          float s = max(dot(n, normalize(sun)), 0.);
          c += glow * (vec3(1., .72, .42) * pow(s, 90.) * .55 + vec3(1.6, 1.3, .9) * smoothstep(.9988, .9992, s));
          vec3 cell = floor(n * 130.); float r = hash(cell); vec3 q = fract(n * 130.) - .5;
          c += stars * step(.985, r) * smoothstep(.32, .0, length(q)) * smoothstep(.12, .5, h);
          gl_FragColor = vec4(c, 1.); }`,
    }));
    this.sky.frustumCulled = false;
    this.centre = buildCentre();
    this.scene.add(this.camera, this.sky, this.sun, this.sun.target, this.rim, this.rim.target, this.fill, this.land, this.home.group, this.sea.group, this.centre.group, this.board.group, this.hall.group);
    this.tracers = [new Tracer('you', YOU, this.scene), new Tracer('them', THEM, this.scene)];

    const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.3, 0.5, 1);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
  }

  /** Compiles every material up front, so no chapter stutters the first time it appears. */
  async warmUp(): Promise<void> {
    for (const g of [this.board.group, this.hall.group, this.centre.group, this.sea.group, this.home.group]) g.visible = true;
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2) * this.quality;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
  }

  /** Which machine is under the pointer, if any. */
  serverAt(clientX: number, clientY: number): number | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new T.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.camera);
    const server: unknown = this.ray.intersectObjects(this.centre.doors, false)[0]?.object.userData.server;
    return typeof server === 'number' ? server : null;
  }

  render(f: number, dt: number, frame: Frame, look: { x: number; y: number }): void {
    this.time += dt;
    this.watchSpeed(dt);
    const time = this.time, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const world = f < 4 || f >= 6, board = f >= 4 && f < 5, hall = f >= 5 && f < 6, control = f >= 7;

    const fov = shoot(f, this.eye, this.aim), camera = this.camera;
    // Narrow screens see less from side to side, so step back to keep the subject whole.
    const room = Math.min(1, ((w - 2 * Math.abs(frame.x - w / 2)) / h) * (control ? 0.62 : 1.05));
    const back = control ? 1 / Math.max(0.3, room) : 1 + (1 / Math.max(0.42, room) - 1) * 0.62;
    camera.position.copy(this.eye).sub(this.aim).multiplyScalar(back);
    const reach = camera.position.length();
    camera.position.applyAxisAngle(v(0, 1, 0), -look.x * 0.09);
    camera.position.y += look.y * reach * 0.05;
    camera.position.add(this.aim);
    if (world && f < 6 && f > 2.3 && f < 2.8) camera.position.y = Math.max(camera.position.y, -18.5);
    camera.lookAt(this.aim);
    camera.fov = fov;
    camera.setViewOffset(w, h, w / 2 - frame.x, h / 2 - frame.y, w, h);

    const x = this.aim.x, east = smooth(x, 95, 190), inside = f < 4 ? smooth(f, 2.12, 2.36) * (1 - smooth(f, 2.8, 2.98)) : 0;
    this.home.group.visible = world && x < 125;
    this.centre.group.visible = world && x > 150;
    this.sea.group.visible = world && x > 24 && x < 236;
    this.land.visible = world;
    this.board.group.visible = board;
    this.hall.group.visible = hall;

    if (this.home.group.visible) {
      const done = f >= 6;
      this.home.you.show(done ? (f > 6.82 ? 'won' : 'sending') : f < 0.3 ? 'buy' : 'sending');
      this.home.them.show(done ? (f > 6.84 ? 'lost' : 'sending') : f < 0.3 ? 'buy' : 'sending');
      this.home.you.press(done ? 0 : span(f, 0.24, 0.42));
      this.home.them.press(done ? 0 : span(f, 0.24, 0.42));
      this.home.update(time, done ? 0 : smooth(f, 0.9, 1.3) * (1 - smooth(f, 1.7, 2)));
    }
    if (this.sea.group.visible) this.sea.update(time, inside);
    if (this.centre.group.visible) {
      this.centre.highlight(YOUR_RACK, THEIR_RACK, control ? 0 : smooth(f, 3.72, 3.9) * (f < 4 ? 1 : 0));
      this.centre.update(time, dt, control);
    }
    if (board) {
      const lane = (lag: number): number => lerp(-22, 21.5, span(f - lag, 4, 4.95));
      this.board.update(lane(0), lane(0.056));
    }
    if (hall) this.hall.update(span(f, 5.36, 5.45), smooth(f, 5.86, 5.98), time);
    for (const t of this.tracers) t.update(this.route, f, time, camera);

    this.light(board ? 'board' : hall ? 'hall' : null, east, inside);
    this.composer.render(dt);
  }

  private light(room: 'board' | 'hall' | null, east: number, inside: number): void {
    const { top, mid, low, other } = this.colors, u = this.sky.material.uniforms;
    const blend = (a: Mood, b: Mood, t: number): void => {
      [top, mid, low].forEach((c, i) => c.set(SKY[a][i] ?? '#000').lerp(other.set(SKY[b][i] ?? '#000'), t));
    };
    const { sun, rim, fill, fog, aim } = this;
        this.sky.position.copy(this.camera.position);
    if (room === 'board') {
      blend('board', 'board', 0);
      fog.near = 26; fog.far = 85;
      sun.color.set('#ffe9c9'); sun.intensity = 1.7; sun.position.set(aim.x - 18, aim.y + 30, aim.z + 20);
      rim.color.set('#7ff0d0'); rim.intensity = 0.8; rim.position.set(aim.x + 30, aim.y + 12, aim.z - 40);
      fill.color.set('#bff5e2'); fill.groundColor.set('#0b3a2d'); fill.intensity = 0.35;
      this.scene.environmentIntensity = 0.3;
    } else if (room === 'hall') {
      blend('hall', 'hall', 0);
      fog.near = 40; fog.far = 110;
      sun.color.set('#ffb98a'); sun.intensity = 0.25; sun.position.set(aim.x + 8, aim.y + 30, aim.z + 30);
      rim.intensity = 0;
      fill.color.set('#ffb9a0'); fill.groundColor.set('#40101c'); fill.intensity = 0.3;
      this.scene.environmentIntensity = 0.1;
    } else {
      blend('dusk', 'day', east);
      for (const [i, c] of [top, mid, low].entries()) c.lerp(other.set(SKY.deep[i] ?? '#000'), inside);
      fog.near = lerp(lerp(50, 120, east), 8, inside); fog.far = lerp(lerp(190, 520, east), 74, inside);
      sun.color.set('#ff9a62').lerp(other.set('#fff3dc'), east).lerp(other.set('#c8fff0'), inside);
      sun.intensity = lerp(lerp(2.1, 2.3, east), 1.9, inside);
      sun.position.set(aim.x + lerp(-26, 22, east) * (1 - inside), aim.y + lerp(20, 44, Math.max(east, inside)), aim.z + lerp(30, 30, east));
      rim.color.set('#ff6f7d'); rim.intensity = 1.3 * (1 - smooth(aim.x, 20, 42)); // it would flare on the sea
      rim.position.set(aim.x + 30, aim.y + 14, aim.z - 40);
      fill.color.set('#c58ad0').lerp(other.set('#d9efff'), east).lerp(other.set('#7fe3d6'), inside);
      fill.groundColor.set('#7a3b4d').lerp(other.set('#c7c9a8'), east).lerp(other.set('#1b5a5c'), inside);
      fill.intensity = lerp(lerp(0.75, 0.6, east), 1.0, inside);
      this.scene.environmentIntensity = lerp(lerp(0.2, 0.22, east), 0.15, inside);
      if (u.glow && u.stars) { u.glow.value = (1 - inside) * lerp(1, 0.25, east); u.stars.value = (1 - inside) * (1 - smooth(east, 0, 0.5)); }
    }
    if (room && u.glow && u.stars) u.glow.value = u.stars.value = 0;
    if (u.sun) (u.sun.value as T.Vector3).set(lerp(-0.34, 0.5, east), lerp(0.1, 0.62, east), -1);
    fog.color.copy(low).lerp(mid, room ? 0 : 0.35);
    sun.target.position.copy(aim); rim.target.position.copy(aim);
  }

  /** Lowers the resolution, then drops the glow, when a device can't keep up. */
  private watchSpeed(dt: number): void {
    if (document.hidden || dt <= 0) return;
    this.slowFrames = clamp(this.slowFrames + (dt > 1 / 32 ? 1 : -0.6), 0, 60);
    if (this.slowFrames < 60 || this.quality <= 0.5) return;
    this.slowFrames = 0;
    this.quality -= 0.25;
    if (this.quality <= 0.5) this.bloom.enabled = false;
    this.resize();
  }
}
