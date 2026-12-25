import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { CookView } from '@pentolino/cook';
import type { Step } from '@pentolino/recipe';
import { sceneOf, SCENES } from '../src/scene';
import { isSoftware } from '../src/stage-gl';

const view = (step: Step, v: Partial<CookView> & { lid?: boolean; running?: boolean } = {}): CookView => {
  const { lid = true, running = false, ...rest } = v;
  const kind = step.type === 'weigh' || step.type === 'season' || step.type === 'manual' ? step.type : 'machine';
  return { index: 0, kind, step, phase: kind === 'machine' ? 'ready' : 'filling', measurable: true, got: 0, target: 100, status: { lidClosed: lid, running }, ...rest } as unknown as CookView;
};
const scene = (...a: Parameters<typeof view>) => sceneOf(view(...a), [a[0]]);

describe('Bild zum Kochschritt', () => {
  const cook: Step = { type: 'cook', time_s: 600, temp_c: 100, speed: 1 };
  const weigh: Step = { type: 'weigh', ingredient: 'a' };

  it('zu jeder Szene gibt es ein Standbild und den Ablauf im 3D-Modell', () => {
    const glb = readFileSync(new URL('../../../assets/3d/models/compact-lite.glb', import.meta.url));
    const { animations } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { animations: { name: string }[] };
    const clips = new Set(animations.map((a) => a.name));
    const stage = readFileSync(new URL('../src/stage-gl.ts', import.meta.url), 'utf8');
    const used = [...stage.matchAll(/clip: '(\w+)'/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(10);
    for (const c of used) expect(clips.has(c), c).toBe(true);
    for (const s of SCENES) expect(existsSync(new URL(`../src/assets/steps/${s}-still.webp`, import.meta.url)), s).toBe(true);
  });

  it('zeigt vor dem Start den nächsten Handgriff, im Lauf nichts', () => {
    expect(scene(cook, { lid: false })).toBe('lid-on');
    expect(scene(cook)).toBe('stir');
    expect(scene(cook, { cup: 'off' })).toBe('cup-off');
    expect(scene(cook, { phase: 'armed' })).toBe('start');
    expect(scene({ type: 'turbo', time_s: 3 }, { phase: 'armed' })).toBe('turbo');
    expect(scene(cook, { phase: 'running', running: true })).toBeNull();
    expect(scene(cook, { phase: 'ready', running: true })).toBeNull();
    expect(scene(cook, { phase: 'done' })).toBeNull();
    expect(scene(cook, { phase: 'paused', lid: false })).toBe('lid-on');
  });

  it('dämpft dort, wohin die Zutat kam', () => {
    const steam: Step = { type: 'steam', time_s: 900 };
    const at = (where: 'basket' | 'steamer') => sceneOf(view(steam, { index: 2 }), [{ ...weigh, where }, weigh, steam]);
    expect([at('basket'), at('steamer'), scene(steam)]).toEqual(['basket', 'steamer', 'basket']);
  });

  it('zeigt beim Wiegen erst den Handgriff, dann den Topf', () => {
    expect(scene(weigh)).toBe('lid-off');
    expect(scene(weigh, { lid: false })).toBeNull();
    expect(scene(weigh, { got: 40 })).toBeNull();
    expect(scene(weigh, { potOff: true })).toBeNull();
    expect(scene({ ...weigh, where: 'aside' })).toBeNull();
    expect(scene({ ...weigh, where: 'steamer' })).toBe('steamer');
    expect(scene({ ...weigh, where: 'steamer' }, { got: 40 })).toBeNull();
    expect(scene(weigh, { measurable: false })).toBe('add');
  });

  it('erkennt Handgriffe, rät aber nicht', () => {
    expect(scene({ type: 'manual', text: 'Suppe umfüllen.', empties: true })).toBe('pour');
    expect(scene({ type: 'manual', text: 'Rühraufsatz einsetzen.' })).toBe('whisk');
    expect(scene({ type: 'manual', text: 'Brot rösten.' })).toBeNull();
  });
});

describe('3D nur mit echter Grafik', () => {
  it('erkennt Zeichnen mit dem Prozessor', () => {
    for (const gpu of [
      'Android Emulator OpenGL ES Translator (Google SwiftShader)',
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)',
      'Apple Software Renderer',
    ]) expect(isSoftware(gpu), gpu).toBe(true);
  });
  it('lässt echte Grafikchips durch', () => {
    for (const gpu of ['Adreno (TM) 740', 'Mali-G78', 'PowerVR Rogue GE8320', 'Apple GPU', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)']) {
      expect(isSoftware(gpu), gpu).toBe(false);
    }
  });
});
