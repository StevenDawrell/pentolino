import { readFileSync } from 'node:fs';
import { Mesh, Texture, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { starteCompact, type Compact } from '../../../assets/3d/preview/compact.mjs';
import { MeshoptDecoder } from '../src/vendor/meshopt-decoder.js';

/** Lage, Größe und Verformung aller Teile. Was unsichtbar klein ist, darf stehen, wo es will. */
function pose(scene: Object3D): Map<string, number[]> {
  const out = new Map<string, number[]>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o.matrixWorld.elements;
    const size = Math.hypot(m[0]!, m[1]!, m[2]!);
    out.set(o.name || o.uuid, size < 0.01 ? [0] : [...m, ...(o instanceof Mesh ? o.morphTargetInfluences ?? [] : [])]);
  });
  return out;
}
/** Teile, die zwischen zwei Posen mehr als einen halben Millimeter springen. */
const jumps = (a: Map<string, number[]>, b: Map<string, number[]>, limit = 0.0005) =>
  [...a].filter(([name, x]) => { const y = b.get(name)!; return x.length !== y.length || x.some((v, i) => Math.abs(v - y[i]!) > limit); }).map(([name]) => name);

describe('Bewegungen in 3D', () => {
  let scene: Object3D;
  let device: Compact;

  beforeAll(async () => {
    const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 0 }) : () => pen), set: () => true }) as object;
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
    vi.stubGlobal('Path2D', class {});
    const file = readFileSync(new URL('../../../assets/3d/models/compact-lite.glb', import.meta.url));
    const noImages = () => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new Texture()) });
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(noImages).parseAsync(new Uint8Array(file).buffer, '');
    scene = gltf.scene;
    device = starteCompact(gltf);
  });

  it('fangen von vorn an, ohne dass zwischendurch etwas in die Grundstellung springt', () => {
    const found: Record<string, string[]> = {};
    for (const [name, clip] of Object.entries(device.clips)) {
      device.zeige(name, 0);
      const first = pose(scene);
      device.spiele(name);
      device.update(clip.duration + 1);
      device.spiele(name);
      const bad = jumps(pose(scene), first);
      if (bad.length) found[name] = bad;
    }
    expect(found).toEqual({});
  });

  it('laufen in Schleifen ohne Naht', () => {
    const found: Record<string, string[]> = {};
    for (const [name, clip] of Object.entries(device.clips)) {
      if (!(clip.userData as { schleife?: boolean }).schleife) continue;
      device.zeige(name, 0);
      const first = pose(scene);
      device.zeige(name, clip.duration);
      const bad = jumps(pose(scene), first, 0.005);
      if (bad.length) found[name] = bad;
    }
    expect(found).toEqual({});
  });
});
