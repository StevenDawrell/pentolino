import {
  ACESFilmicToneMapping, BufferGeometry, CapsuleGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Box3, Group, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Scene as World, ShadowMaterial, Texture, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { starteCompact, type Anzeige } from '../../../assets/3d/preview/compact.mjs';
import type { Gear } from '@pentolino/recipe';
import type { Scene, Shot } from './scene';
import type { Fitted, StageGl, View } from './stage';
import { MeshoptDecoder } from './vendor/meshopt-decoder.js';

/** Das Gerät in echtem 3D. Dieses Modul lädt `stage.ts` erst, wenn ein Bild gebraucht wird, denn three.js ist groß. */

type Vec = [number, number, number];
interface Cam { at: Vec; to: Vec; fov: number; /** Für so breite Bilder ausgelegt. In schmaleren rückt die Kamera ab, statt an den Seiten abzuschneiden. */ wide?: number }
/** Ein Finger drückt `key` bei Sekunde `at` und hält sie `hold` Sekunden. */
interface Press { key: string; at: number; hold: number }
interface Clip {
  clip?: string;
  /** Tasten am Gerät statt eines Ablaufs, in dieser Reihenfolge. */
  keys?: Press[];
  cam: Cam;
  /** Sekunde für das Standbild. */
  still: number;
  /** Deckel durchscheinend, damit man in den Topf sieht. */
  clear?: boolean;
  /** Den Dampfgaraufsatz zerlegt zeigen, er steht noch neben dem Gerät. */
  kit?: true;
  /** Der Kocheinsatz ist gefüllt. */
  full?: true;
}

const cam = (at: Vec, to: Vec, fov = 26): Cam => ({ at, to, fov });
const FRONT = cam([0.27, 0.8, 0.98], [0, 0.172, 0], 25);
/** Mit Platz für den Deckel, der daneben liegt. */
const WIDE = cam([0.27, 0.8, 0.98], [-0.03, 0.17, 0], 27);
const TOP = cam([0.1, 1.04, 0.6], [0, 0.13, 0.03], 26);
/** Das ganze Bedienfeld formatfüllend, damit die eine Taste nicht zu übersehen ist. */
const KEYS: Cam = { ...cam([0, 0.56, 0.5], [0, 0.064, 0.14], 17.5), wide: 1.45 };
const BOWL = cam([0.36, 0.56, 0.8], [0.006, 0.132, 0.024], 25);
/** Auch mit Deckel ganz im Bild. */
const WHOLE = cam([0.36, 0.6, 0.84], [0.006, 0.142, 0.02], 26.5);
const TOWER = cam([0.42, 0.7, 1.3], [0, 0.245, 0], 31);

const SCENES: Record<Shot, Clip> = {
  'lid-on': { clip: 'deckel_aufsetzen', cam: FRONT, still: 2 },
  'lid-off': { clip: 'deckel_abnehmen', cam: FRONT, still: 2 },
  'cup-on': { clip: 'messbecher_aufsetzen', cam: FRONT, still: 1.3 },
  'cup-off': { clip: 'messbecher_abnehmen', cam: FRONT, still: 1.3 },
  basket: { clip: 'kocheinsatz_einsetzen', cam: WIDE, still: 1.8 },
  'basket-out': { clip: 'kocheinsatz_herausheben', cam: WIDE, still: 3.2 },
  steamer: { clip: 'dampfgarer_aufsetzen', cam: TOWER, still: 3.4 },
  'steamer-off': { clip: 'dampfgarer_abnehmen', cam: TOWER, still: 1.2 },
  'steamer-fill': { kit: true, cam: cam([0.5, 0.86, 1.05], [0, 0.37, 0], 19), still: 0 },
  add: { clip: 'gemuese_einfuellen', cam: FRONT, still: 1.75 },
  whisk: { clip: 'ruehraufsatz_aufstecken', cam: WIDE, still: 1.35 },
  'whisk-off': { clip: 'ruehraufsatz_abnehmen', cam: WIDE, still: 1.85 },
  saute: { clip: 'anbraten', cam: TOP, still: 0.5, clear: true },
  stir: { clip: 'ruehren', cam: TOP, still: 0.5, clear: true },
  blades: { clip: 'messer_rechtslauf', cam: TOP, still: 0.1, clear: true },
  pour: { clip: 'umfuellen', cam: cam([0.3, 0.66, 1.72], [0.08, 0.19, 0.02]), still: 4.2 },
  'steam-basket': { clip: 'messer_rechtslauf', cam: TOP, still: 0.1, clear: true, full: true },
  'steam-tower': { clip: 'dampfgaren', cam: TOWER, still: 1.5 },
  start: { keys: [{ key: 'start_stop', at: 0.9, hold: 0.3 }], cam: KEYS, still: 0.45 },
  turbo: { keys: [{ key: 'turbo', at: 0.9, hold: 2 }], cam: KEYS, still: 0.45 },
  pair: { keys: [{ key: 'menue', at: 0.9, hold: 3 }], cam: cam([-0.03, 0.56, 0.5], [-0.045, 0.06, 0.158], 9.5), still: 0.45 },
  speed: { keys: [{ key: 'geschwindigkeit', at: 0.9, hold: 0.3 }, { key: 'auf', at: 2.3, hold: 0.25 }, { key: 'auf', at: 3.1, hold: 0.25 }, { key: 'auf', at: 3.9, hold: 0.25 }], cam: KEYS, still: 0.45 },
};
/** Diese Teile stehen für das Zubehör im Modell. */
const PARTS: Record<Gear, string[]> = { basket: ['kocheinsatz'], whisk: ['ruehraufsatz'], steamer: ['dampfgarer_tief', 'dampfgarer_flach', 'dampfgarer_deckel'] };
/** Was diese Szenen selbst bewegen, steckt noch nicht oder nicht mehr im Topf. */
const MOVES: Partial<Record<Scene, Gear>> = { basket: 'basket', 'basket-out': 'basket', steamer: 'steamer', 'steamer-off': 'steamer', 'steamer-fill': 'steamer', 'steam-tower': 'steamer', whisk: 'whisk', 'whisk-off': 'whisk' };
/** Teile des Dampfgaraufsatzes und wie weit sie auseinanderschweben, in Metern. */
const KIT: [part: string, lift: number][] = [['dampfgarer_tief', 0], ['dampfgarer_flach', 0.06], ['dampfgarer_deckel', 0.12]];
const KIT_S = 7;

/** Am Ende kurz stehen bleiben, bevor die Bewegung von vorn beginnt. */
const REST_S = 1.4;
/** Danach hält das Bild an, damit ein liegen gelassenes Handy nicht weiter rechnet. */
const TIRED_S = 90;
/** So lange geht das letzte Bild in den neuen Anfang über. */
const FADE_MS = 350;
const FRAME_S = 1 / 31;
const EASE_S = 0.45;
/** Zur Taste hin fährt die Kamera langsamer, damit klar bleibt, wo am Gerät sie sitzt. */
const EASE_KEY_S = 1.1;
/** Der Finger: so weit hebt er ab, so lange senkt er sich, so tief gibt die Taste nach. */
const FINGER = { radius: 0.0075, length: 0.05, lift: 0.03, move: 0.45, depth: 0.0014, aside: 0.0055 };
const TURN_MAX = 0.9;

const COLORS = { low: new Color('#f0a24a'), ok: new Color('#38b466'), over: new Color('#d9731f'), off: new Color('#f0a24a') };
const WATER = new Color(0x5aa9dd);

/**
 * Bilder im Modell direkt dekodieren. three.js nähme sonst `blob:`-Adressen, die die Content-Security-Policy sperrt.
 * Der Name ersetzt den eingebauten Lader für WebP, der sonst zuerst drankäme.
 */
const directImages = (parser: GLTFParser) => ({
  name: 'EXT_texture_webp',
  async loadTexture(index: number): Promise<Texture> {
    const json = parser.json as { textures: { source?: number; extensions?: { EXT_texture_webp?: { source: number } } }[]; images: { bufferView: number; mimeType: string }[] };
    const tex = json.textures[index]!;
    const image = json.images[tex.extensions?.EXT_texture_webp?.source ?? tex.source ?? 0]!;
    const bytes = (await parser.getDependency('bufferView', image.bufferView)) as ArrayBuffer;
    const out = new Texture(await createImageBitmap(new Blob([bytes], { type: image.mimeType })));
    out.flipY = false;
    out.needsUpdate = true;
    return out;
  },
});

/** Gefäß, in dem beim Wiegen etwas steigt: Topf oder Kocheinsatz. Unten und oben je eine Ellipse, Maße in Metern. */
interface Vessel { /** Was davon zu sehen ist und vorne aufgeschnitten wird. */ parts: string[]; bottom: [y: number, rx: number, rz: number]; top: [y: number, rx: number, rz: number]; cam: Cam }

/** Nur diese Teile der Gefäße werden aufgeschnitten, der Griff bleibt ganz. */
const CUT = ['edelstahl', 'kunststoff_teil'];

const AROUND = 48;
/** Inhalt als Kegelstumpf, dessen Höhe dem Gewicht folgt. Die Seiten brauchen eigene Punkte, sonst verschwimmt die Kante oben. */
class Food {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly line: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor(private readonly center: Vector3) {
    const geo = new BufferGeometry();
    const index: number[] = [];
    const n = AROUND + 1;
    for (let i = 0; i < AROUND; i++) index.push(i, n + i, i + 1, i + 1, n + i, n + i + 1, 2 * n + i, 3 * n, 2 * n + i + 1);
    geo.setAttribute('position', new Float32BufferAttribute(new Float32Array((3 * n + 1) * 3), 3));
    geo.setAttribute('normal', new Float32BufferAttribute(new Float32Array((3 * n + 1) * 3), 3));
    geo.setIndex(index);
    this.mesh = new Mesh(geo, new MeshStandardMaterial({ roughness: 0.55 }));
    this.line = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: DoubleSide }));
    this.line.renderOrder = 5;
    for (const m of [this.mesh, this.line]) m.frustumCulled = false;
  }

  private ring({ bottom, top }: Vessel, share: number): [y: number, rx: number, rz: number] {
    return [0, 1, 2].map((k) => bottom[k]! + (top[k]! - bottom[k]!) * share) as [number, number, number];
  }

  /** Füllhöhe 0–1. */
  fill(v: Vessel, share: number): void {
    const low = this.ring(v, 0);
    const high = this.ring(v, share);
    const pos = this.mesh.geometry.getAttribute('position');
    const nor = this.mesh.geometry.getAttribute('normal');
    const { x, z } = this.center;
    const n = AROUND + 1;
    for (let i = 0; i < n; i++) {
      const a = (i / AROUND) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      pos.setXYZ(i, x + low[1] * c, low[0], z + low[2] * s);
      for (const row of [n, 2 * n]) pos.setXYZ(row + i, x + high[1] * c, high[0], z + high[2] * s);
      nor.setXYZ(i, c, 0, s);
      nor.setXYZ(n + i, c, 0, s);
      nor.setXYZ(2 * n + i, 0, 1, 0);
    }
    pos.setXYZ(3 * n, x, high[0], z);
    nor.setXYZ(3 * n, 0, 1, 0);
    pos.needsUpdate = nor.needsUpdate = true;
    this.mesh.visible = share > 0.004;
  }

  /** Gestrichelte Ziellinie rund um das Gefäß. */
  mark(v: Vessel, share: number): void {
    const [y, rx, rz] = this.ring(v, share);
    const { x, z } = this.center;
    const out: number[] = [];
    const [grow, half, dashes, parts] = [0.0025, 0.0014, 28, 4];
    for (let d = 0; d < dashes; d++) {
      for (let k = 0; k < parts; k++) {
        const [a, b] = [k, k + 1].map((q) => ((d + (q / parts) * 0.58) / dashes) * Math.PI * 2) as [number, number];
        const at = (w: number, h: number) => [x + (rx + grow) * Math.cos(w), y + h, z + (rz + grow) * Math.sin(w)];
        out.push(...at(a, -half), ...at(b, -half), ...at(b, half), ...at(a, -half), ...at(b, half), ...at(a, half));
      }
    }
    this.line.geometry.setAttribute('position', new Float32BufferAttribute(out, 3));
  }
}

/** Zeichnet nur der Prozessor? Dann stünde beim Laden die ganze Seite still, auch STOPP. Manche Systeme melden das nicht von selbst. */
export const isSoftware = (gpu: string) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);

/** Hat der Ablauf eine eigene Bewegung für den Rühraufsatz? */
const tracksWhisk = (s: Clip) => /ruehraufsatz|messer_/.test(s.clip ?? '');

const pause = () => new Promise((done) => setTimeout(done));

/** Baut die Bühne auf. Wirft einen Fehler, wenn der Browser kein (schnelles) WebGL hat. */
export async function createStage(model: ArrayBuffer, lost: () => void): Promise<StageGl> {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  if (isSoftware(gpu)) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw new Error(`zeichnet nur mit dem Prozessor (${gpu})`);
  }
  canvas.addEventListener('webglcontextlost', lost, { once: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.localClippingEnabled = true;
  // Die Prüfung wartet auf die Grafik und hielte solange die ganze Seite an, auch STOPP.
  renderer.debug.checkShaderErrors = false;

  // Zwischen den langen Schritten kommen wartende Tipper an die Reihe.
  await pause();
  const world = new World();
  const camera = new PerspectiveCamera(26, 1, 0.05, 20);
  lightUp(world, renderer);
  await pause();
  const floor = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(directImages).parseAsync(model, '');
  gltf.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as Material;
    o.castShadow = o.receiveShadow = !m.transparent;
    o.frustumCulled = false;
    if (m.name === 'klarkunststoff') o.renderOrder = 2;
  });
  world.add(gltf.scene);
  const device = starteCompact(gltf, { dampf: 0x8e979f });
  const node = (name: string) => device.knoten(name)!;
  for (const name of ['netzkabel', 'netzstecker', 'kabelaufwicklung']) node(name).visible = false;

  // Maße des Topfinhalts stehen im Modell: leer und voll (1,5 l).
  const box = (liter: number) => { device.fuellstand(liter); world.updateMatrixWorld(true); return new Box3().setFromObject(node('fluessigkeit'), true); };
  const full = box(1.5);
  const center = full.getCenter(new Vector3());
  const wide = (full.max.x - full.min.x) / 2;
  const rim = 0.246;
  const vessels = {
    bowl: { parts: ['mixbehaelter'], bottom: [0.1036, 0.0685, 0.0685], top: [full.max.y, wide, wide], cam: BOWL },
    basket: { parts: ['mixbehaelter', 'kocheinsatz'], bottom: [0.179, 0.069, 0.069], top: [0.24, 0.0765, 0.0765], cam: BOWL },
  } satisfies Record<string, Vessel>;
  const food = new Food(center);
  world.add(food.mesh, food.line);

  // Die Wand, die zur Kamera zeigt, wird weggeschnitten, damit man den Inhalt sieht.
  const cut = new Plane(new Vector3(0, 0, -1), 0);
  const solid = new Map<Mesh, Material>();
  const sliced = new Map<Mesh, Material>();
  const open = (parts: readonly string[]) => {
    for (const [mesh, m] of solid) mesh.material = m;
    for (const name of parts) {
      node(name).traverse((o) => {
        if (!(o instanceof Mesh) || !CUT.includes((solid.get(o) ?? (o.material as Material)).name)) return;
        if (!solid.has(o)) {
          const m = o.material as Material;
          const c = m.clone();
          c.side = DoubleSide;
          c.clippingPlanes = [cut];
          solid.set(o, m);
          sliced.set(o, c);
        }
        o.material = sliced.get(o)!;
      });
    }
  };

  const kitBase = new Map(KIT.map(([name]) => [name, node(name).position.y]));
  /** 0 = zusammengesetzt, 1 = auseinandergezogen. */
  const spread = (share: number) => { for (const [name, lift] of KIT) node(name).position.y = kitBase.get(name)! + lift * share; };

  // Ein Finger zeigt, welche Taste gemeint ist, und drückt sie.
  const finger = new Mesh(new CapsuleGeometry(FINGER.radius, FINGER.length, 12, 28), new MeshStandardMaterial({ color: 0xf2eee8, roughness: 0.55 }));
  /** Vom Bedienfeld weg, und vom Finger zur Hand. */
  const out = new Vector3(0, 1, 0.428).normalize();
  const lean = new Vector3(0.5, 0.5, 0.7).normalize();
  /** Er trifft die Taste unten rechts, damit ihre Beschriftung lesbar bleibt. */
  const aside = new Vector3(FINGER.aside, -FINGER.aside * 0.3, FINGER.aside * 0.9);
  finger.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), lean);
  finger.castShadow = true;
  finger.visible = false;
  world.add(finger);
  interface Key { node: Object3D; rest: Vector3; down: Vector3; top: Vector3 }
  const keys = new Map<string, Key>();
  const keyOf = (name: string): Key => {
    let k = keys.get(name);
    if (!k) {
      const it = node(`taste_${name}`);
      const at = it.getWorldPosition(new Vector3());
      const local = (v: Vector3) => it.parent!.worldToLocal(v);
      k = { node: it, rest: it.position.clone(), down: local(at.clone().addScaledVector(out, -FINGER.depth)).sub(local(at.clone())), top: new Box3().setFromObject(it).getCenter(new Vector3()) };
      keys.set(name, k);
    }
    return k;
  };
  const soft = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const lasts = (list: readonly Press[]) => list.at(-1)!.at + list.at(-1)!.hold + FINGER.move + REST_S / 2;
  /** Finger, Tasten und Leuchten zur Sekunde `t`. */
  const press = (list: readonly Press[], t: number) => {
    const n = list.findIndex((p) => t < p.at + p.hold + FINGER.move);
    const now = list[n < 0 ? list.length - 1 : n]!;
    const from = keyOf((list[n - 1] ?? now).key).top;
    const { node: it, rest, down, top } = keyOf(now.key);
    const since = n > 0 ? list[n - 1]!.at + list[n - 1]!.hold + FINGER.move : 0;
    const touch = t < now.at ? soft((t - now.at + FINGER.move) / FINGER.move) : 1 - soft((t - now.at - now.hold) / FINGER.move);
    const way = soft((t - since) / Math.max(0.01, now.at - FINGER.move / 2 - since));
    finger.position.lerpVectors(from, top, way).add(aside).addScaledVector(out, FINGER.radius).addScaledVector(lean, FINGER.length / 2 + FINGER.lift * (1 - touch));
    for (const { key } of list) if (key !== now.key) device.leuchte(key, 0);
    device.leuchte(now.key, Math.max(touch, 0.5 - 0.5 * Math.cos(t * 7)));
    it.position.copy(rest).addScaledVector(down, touch > 0.85 ? (touch - 0.85) / 0.15 : 0);
  };
  const release = (list: readonly Press[]) => { for (const { key } of list) { device.leuchte(key, 0); const k = keyOf(key); k.node.position.copy(k.rest); } finger.visible = false; };

  /** Zutaten, die in den Topf fallen. Steckt der Kocheinsatz darin, landen sie eine Etage höher. */
  const pieces = new Group();
  node('zwiebel').parent!.add(pieces);
  for (const name of ['zwiebel', ...[1, 2, 3, 4, 5, 6].map((n) => `kuerbis_${n}`), ...[1, 2, 3, 4].map((n) => `kartoffel_${n}`)]) pieces.add(node(name));

  const target = { at: new Vector3(), to: new Vector3(), fov: 26 };
  let fitWide = 0;
  const now = { at: new Vector3(), to: new Vector3(), fov: 0 };
  let turn = 0;
  let view: View | null = null;
  let mode: 'clip' | 'key' | 'fill' | 'kit' = 'clip';
  let scene: Clip = SCENES['lid-on'];
  let vessel: Vessel = vessels.bowl;
  let level = 0;
  let goal = 0;
  let paused = false;
  let calm = false;
  let clock = 0;
  let played = 0;
  let looking = false;
  let ease = EASE_S;
  /** Ob das Bild zuletzt als Standbild verlangt war. */
  let asked = false;
  /** Stufe des Messers beim Mitlaufen, 0 = steht. */
  let spin = 0;
  let frame = 0;
  let last = 0;

  const aim = () => {
    const { at, to } = now;
    const [x, z, c, s] = [at.x - to.x, at.z - to.z, Math.cos(turn), Math.sin(turn)];
    camera.position.set(to.x + x * c + z * s, at.y, to.z - x * s + z * c);
    const half = Math.tan((now.fov * Math.PI) / 360) * Math.max(1, fitWide / camera.aspect);
    camera.fov = (Math.atan(half) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    camera.lookAt(to);
    const n = new Vector3(camera.position.x - center.x, 0, camera.position.z - center.z).normalize();
    cut.normal.copy(n).negate();
    cut.constant = n.dot(center) + 0.006;
  };
  const look = (c: Cam, jump: boolean, slow = EASE_S) => {
    ease = slow;
    target.at.set(...c.at);
    target.to.set(...c.to);
    target.fov = c.fov;
    fitWide = c.wide ?? 0;
    looking = !jump && now.fov > 0;
    if (!looking) { now.at.copy(target.at); now.to.copy(target.to); now.fov = target.fov; }
    turn = 0;
    aim();
  };
  const draw = () => renderer.render(world, camera);

  const el = document.createElement('div');
  el.className = 'stage-gl';
  el.append(canvas);
  const ghost = document.createElement('canvas');
  let fading: Animation[] = [];
  const endFade = () => { for (const a of fading) a.cancel(); fading = []; ghost.remove(); };
  /** Legt das letzte Bild über den neuen Anfang und blendet es aus. Was sich nicht bewegt, bleibt dabei unverändert stehen. */
  const fade = () => {
    endFade();
    ghost.width = canvas.width;
    ghost.height = canvas.height;
    draw(); // lesbar ist das Bild nur direkt nach dem Zeichnen
    ghost.getContext('2d')?.drawImage(canvas, 0, 0);
    el.append(ghost);
    fading = [ghost.animate({ opacity: [1, 0] }, FADE_MS), canvas.animate({ opacity: [0, 1] }, FADE_MS)];
    fading[0]!.onfinish = endFade;
  };
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };

  /** Einen Schritt weiter. `false` = es bewegt sich nichts mehr, dann ruht auch das Zeichnen. */
  const step = (dt: number): boolean => {
    let busy = false;
    if (looking) {
      const k = 1 - Math.exp((-dt * 4) / ease);
      now.at.lerp(target.at, k);
      now.to.lerp(target.to, k);
      now.fov += (target.fov - now.fov) * k;
      looking = now.at.distanceTo(target.at) > 0.002;
      aim();
      busy = true;
    }
    if (mode === 'fill') {
      const d = goal - level;
      level = Math.abs(d) < 0.002 ? goal : level + d * Math.min(1, dt * 6);
      food.fill(vessel, level);
      if (!spin || paused) return busy || level !== goal;
      played += dt;
      paused = played > TIRED_S;
      device.update(dt * (0.4 + 0.3 * Math.abs(spin)));
      return true;
    }
    if (paused) return busy;
    clock += dt;
    played += dt;
    if (played > TIRED_S) { paused = true; if (scene.keys) press(scene.keys, scene.still); return busy; }
    if (mode === 'kit') spread(Math.max(0, Math.min(1, 0.5 - 0.8 * Math.cos((clock / KIT_S) * Math.PI * 2))));
    else if (mode === 'key') {
      if (clock > lasts(scene.keys!)) { clock = 0; if (scene.keys!.length > 1) fade(); }
      press(scene.keys!, clock);
    } else {
      const { duration, userData } = device.clips[scene.clip!]!;
      device.update(dt);
      // Beim Rühren dreht der Rühraufsatz mit dem Messer.
      if (!tracksWhisk(scene)) node('ruehraufsatz').quaternion.copy(node('messereinsatz').quaternion);
      if (!(userData as { schleife?: boolean }).schleife && clock > duration + REST_S) { clock = 0; fade(); device.spiele(scene.clip!); }
    }
    return true;
  };
  function tick(t: number): void {
    // Gerade nicht zu sehen, etwa hinter einem anderen Regler am Handy. `resize` weckt sie wieder.
    if (!canvas.clientWidth) { frame = 0; return; }
    const dt = (t - last) / 1000;
    if (dt < FRAME_S) { frame = requestAnimationFrame(tick); return; }
    last = t;
    const more = step(Math.min(0.1, dt));
    draw();
    frame = more ? requestAnimationFrame(tick) : 0;
  }

  /** Räumt weg, was das vorige Bild eingestellt hat. */
  const clear = () => {
    spin = 0;
    open([]);
    spread(0);
    if (scene.keys) release(scene.keys);
    device.ruhelage();
    device.fuellstand(0);
    for (const name of Object.values(PARTS).flat()) device.sichtbar(name, false);
    device.sichtbar('messbecher', true);
    pieces.position.y = 0;
    clock = played = 0;
    paused = calm;
  };
  /** Stellt dazu, was schon im Topf steckt. */
  const fit = ({ gear = [], cup = true }: Fitted, moved?: Gear) => {
    for (const g of gear) if (g !== moved) for (const part of PARTS[g]) device.sichtbar(part, true);
    if (gear.includes('steamer') && moved !== 'steamer') device.sichtbar('deckel', false);
    device.sichtbar('messbecher', cup);
  };
  const program = (p: Anzeige | undefined) => device.anzeige({ temperatur: 0, zeit: '00:00', tempo: 0, ...p });
  const play = (next: Extract<View, { kind: 'scene' }>) => {
    const s = (scene = SCENES[next.scene]);
    mode = s.keys ? 'key' : s.kit ? 'kit' : 'clip';
    device.durchsicht(s.clear ? 0.16 : 1);
    for (const name of ['mixbehaelter', 'deckel']) device.sichtbar(name, true);
    fit({ ...next, cup: next.cup || next.scene.startsWith('cup') }, MOVES[next.scene]);
    pieces.position.y = next.scene === 'add' && next.gear?.includes('basket') ? 0.062 : 0;
    if (s.full) { food.fill(vessels.basket, 0.5); food.mesh.material.color.copy(COLORS.low); food.mesh.material.opacity = 1; }
    if (s.keys) { finger.visible = true; press(s.keys, calm ? s.still : 0); }
    else if (s.kit) {
      for (const [name] of KIT) device.sichtbar(name, true);
      spread(calm ? 0.6 : 0);
    } else if (calm) device.zeige(s.clip!, s.still);
    else device.spiele(s.clip!);
    program(next.program);
  };

  const show = (next: View, still: boolean): void => {
    const before = view;
    view = next;
    const fitted = (v: View | null) => JSON.stringify([v?.gear ?? [], v?.cup ?? true]);
    const same = fitted(before) === fitted(next) && asked === still;
    asked = still;
    if (next.kind === 'scene' && before?.kind === 'scene' && before.scene === next.scene && same) {
      // Nur die Anzeige am Gerät zählt weiter, die Bewegung läuft durch.
      program(next.program);
      draw();
      return wake();
    }
    calm = still;
    endFade();
    const kit = next.kind === 'scene' && !!SCENES[next.scene].kit;
    for (const name of ['grundgeraet', 'mixbehaelter', 'deckel']) node(name).visible = !kit;
    el.classList.toggle('near', next.kind === 'scene' && !!SCENES[next.scene].keys);
    floor.position.y = kit ? rim : 0;
    food.mesh.visible = food.line.visible = next.kind === 'fill';
    if (next.kind === 'fill') {
      const where = vessels[next.where ?? 'bowl'];
      goal = next.level;
      if (before?.kind !== 'fill' || !same || before.where !== next.where || (before.lid === undefined) !== (next.lid === undefined)) {
        const kept = before?.kind === 'fill' && before.where === next.where ? level : 0;
        clear();
        device.durchsicht(next.lid === undefined ? 1 : 0.16);
        fit(next);
        if (next.where === 'basket') device.sichtbar('kocheinsatz', true);
        vessel = where;
        open([...where.parts, ...(next.gear?.includes('basket') ? ['kocheinsatz'] : [])]);
        look(next.lid === undefined ? where.cam : WHOLE, still || !before);
        level = kept;
      }
      device.sichtbar('deckel', !!next.lid);
      if (next.line !== undefined) food.mark(where, next.line);
      const turning = still ? 0 : (next.speed ?? 0);
      if (Math.sign(turning) !== Math.sign(spin)) {
        device.ruhelage();
        played = 0;
        paused = false;
        if (turning) device.spiele(turning > 0 ? 'messer_rechtslauf' : 'messer_linkslauf');
      }
      spin = turning;
      // Läuft das Messer, scheint es durch den Inhalt.
      const { material } = food.mesh;
      if (material.transparent !== !!spin) { material.transparent = !!spin; material.needsUpdate = true; }
      material.opacity = spin ? 0.55 : 1;
      mode = 'fill';
      if (still) level = goal;
      food.fill(vessel, level);
      food.mesh.material.color.copy(next.water && next.state === 'low' ? WATER : COLORS[next.state]);
      device.sichtbar('mixbehaelter', next.state !== 'off');
      food.line.visible = next.line !== undefined && next.state !== 'off';
      device.anzeige(next.display ? { temperatur: 0, tempo: 0, ...next.display } : { gewicht: Math.round(next.grams), zeit: '00:00', tempo: '' });
    } else {
      clear();
      play(next);
      // Vor einer Taste erst das ganze Gerät, dann hinunter zum Bedienfeld.
      if (scene.keys && !before && !still) look(FRONT, true);
      look(scene.cam, still || (!before && !scene.keys), scene.keys ? EASE_KEY_S : EASE_S);
    }
    draw();
    wake();
  };

  // Erst zeigen, wenn die Grafik alles vorbereitet hat. Das läuft nebenher.
  look(FRONT, true);
  await renderer.compileAsync(world, camera);

  return {
    el,
    show,
    turn(rad) { turn = Math.max(-TURN_MAX, Math.min(TURN_MAX, turn + rad)); aim(); wake(); },
    toggle() {
      paused = !paused;
      played = 0;
      if (!paused && calm) { calm = false; clock = 0; if (mode === 'clip') device.spiele(scene.clip!); }
      wake();
      return paused;
    },
    resize() {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      aim();
      if (view) { draw(); wake(); }
    },
    leave() { endFade(); cancelAnimationFrame(frame); frame = 0; view = null; },
    dispose() { cancelAnimationFrame(frame); renderer.dispose(); },
  };
}

/** Spiegelungen kommen aus ein paar Leuchtflächen, nicht aus einem fremden Umgebungsfoto. */
function lightUp(world: World, renderer: WebGLRenderer): void {
  const room = new World();
  room.background = new Color(0x6d7075);
  const panels: [w: number, h: number, x: number, y: number, z: number, bright: number][] = [
    [5, 3, -5, 5, 3.5, 7], [2.4, 4.4, 6, 2.6, 2.4, 5], [6, 3, 0, 7, -2, 4], [1.4, 4, -6, 1.5, -2.5, 4], [5, 0.7, 1, 2.2, 7, 2.6],
  ];
  for (const [w, h, x, y, z, k] of panels) {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(k, k, k * 1.02), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  }
  const maker = new PMREMGenerator(renderer);
  world.environment = maker.fromScene(room, 0.015).texture;
  maker.dispose();
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-0.35, 1.8, 0.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.004;
  Object.assign(sun.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 0.3, far: 4 });
  world.add(sun);
}
