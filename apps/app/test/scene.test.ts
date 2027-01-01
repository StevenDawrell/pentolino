import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CookSession, type CookView } from '@pentolino/cook';
import { SimLink } from '@pentolino/device';
import { withGear, type Recipe, type Step } from '@pentolino/recipe';
import { lidAfter, sceneOf, SCENES } from '../src/scene';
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
    const keys = new Set((JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { nodes: { name?: string }[] }).nodes.map((n) => n.name));
    for (const [, k] of stage.matchAll(/key: '(\w+)'/g)) expect(keys.has(`taste_${k}`), k).toBe(true);
    for (const s of [...SCENES, 'pair']) expect(existsSync(new URL(`../src/assets/steps/${s}-still.webp`, import.meta.url)), s).toBe(true);
  });

  it('zeigt vor dem Start den nächsten Handgriff, im Lauf nichts', () => {
    expect(scene(cook, { lid: false })).toBe('lid-on');
    expect(scene(cook)).toBe('stir');
    expect(scene({ ...cook, cup: 'off' })).toBe('cup-off');
    expect(scene(cook, { phase: 'armed' })).toBe('start');
    // Die Werte gehen gleich von selbst hinaus: kein kurzes Bild dazwischen.
    expect(scene(cook, { sending: true })).toBe('start');
    expect(scene({ type: 'turbo', time_s: 3 }, { sending: true })).toBe('turbo');
    expect(scene(cook, { sending: true, lid: false })).toBe('lid-on');
    expect(scene({ type: 'turbo', time_s: 3 }, { phase: 'armed' })).toBe('turbo');
    expect(scene(cook, { phase: 'running', running: true })).toBeNull();
    expect(scene(cook, { phase: 'ready', running: true })).toBeNull();
    expect(scene(cook, { phase: 'done' })).toBeNull();
    expect(scene(cook, { phase: 'paused', lid: false })).toBe('lid-on');
  });

  it('dämpft dort, wohin die Zutat kam', () => {
    const steam: Step = { type: 'steam', time_s: 900 };
    const at = (where: 'basket' | 'steamer') => sceneOf(view(steam, { index: 2 }), [{ ...weigh, where }, weigh, steam]);
    // Im Kocheinsatz wird vorher gewogen, er steckt also schon. Der Aufsatz steht noch daneben.
    expect([at('basket'), at('steamer'), scene(steam)]).toEqual(['steam-basket', 'steamer', 'basket']);
  });

  it('zeigt beim Wiegen erst den Handgriff, dann den Topf', () => {
    expect(scene(weigh)).toBe('lid-off');
    expect(scene(weigh, { lid: false })).toBeNull();
    expect(scene(weigh, { got: 40 })).toBeNull();
    expect(scene(weigh, { potOff: true })).toBeNull();
    expect(scene({ ...weigh, where: 'aside' })).toBeNull();
    expect(scene({ ...weigh, where: 'steamer' })).toBe('steamer-fill');
    // Fehlt der Einsatz noch, kommt er zuerst. Steckt er schon, geht es gleich ans Wiegen.
    expect(scene({ ...weigh, where: 'basket' }, { lid: false })).toBe('basket');
    expect(sceneOf(view({ ...weigh, where: 'basket' }, { index: 1, lid: false }), [{ type: 'manual', text: 'Kocheinsatz einsetzen.' }, { ...weigh, where: 'basket' }])).toBeNull();
    expect(scene(weigh, { measurable: false })).toBe('add');
  });

  it('erkennt Handgriffe, rät aber nicht', () => {
    expect(scene({ type: 'manual', text: 'Suppe umfüllen.', empties: true })).toBe('pour');
    expect(scene({ type: 'manual', text: 'Rühraufsatz einsetzen.' })).toBe('whisk');
    expect(scene({ type: 'manual', text: 'Brot rösten.' })).toBeNull();
    expect(scene({ type: 'manual', text: 'Den Kocheinsatz in den Mixbehälter einsetzen.' })).toBe('basket');
    expect(scene({ type: 'manual', text: 'Den Deckel abnehmen.' })).toBe('lid-off');
    expect(scene({ type: 'manual', text: 'Den Deckel abnehmen.' }, { lid: false })).toBeNull();
  });
});

describe('Tasten am Gerät', () => {
  const cook: Step = { type: 'cook', time_s: 600, speed: 2, ramp_to: 6 };
  it('zeigt die Taste, sobald jemand sie drücken muss', () => {
    const at = (v: Partial<CookView>, status: object) => sceneOf({ ...view(cook, v), status: { lidClosed: true, running: false, ...status } } as unknown as CookView, [cook]);
    expect(at({ phase: 'armed' }, { awaitingStart: true })).toBe('start');
    expect(at({ phase: 'running', raiseTo: 6 }, { running: true })).toBe('speed');
    // Das Gerät wartet nicht mehr: Erst überträgt die App noch einmal, dann hilft die Taste wieder.
    expect(at({ phase: 'armed' }, { awaitingStart: false })).toBe('stir');
    expect(at({ phase: 'armed' }, { awaitingStart: true, lidClosed: false })).toBe('lid-on');
  });
});

describe('Ein ganzes Rezept', () => {
  const settled = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  /** In diesen Schritten war in der App „Start“ oder „Erledigt“ zu tippen. */
  const taps: number[] = [];
  /** Spielt ein Rezept im Simulator durch, der wie das Gerät auf seine Tasten wartet. Gibt die Bilder je Schritt zurück. */
  async function film(steps: Step[]): Promise<string[]> {
    const recipe: Recipe = {
      schema: 'mc-recipe/1', title: 'Probe', servings: 1, steps,
      ingredients: [{ id: 'reis', name: 'Reis', amount: 120, unit: 'g' }, { id: 'salz', name: 'Salz', amount: 0.5, unit: 'tsp' }, { id: 'wasser', name: 'Wasser', amount: 800, unit: 'ml' }],
    };
    const link = new SimLink({ autoTick: false, keys: true });
    await link.connect();
    const s = new CookSession(withGear(recipe), link);
    let v!: CookView;
    const out: string[] = [];
    taps.length = 0;
    const note = () => {
      const is = `${v.index + 1} ${sceneOf(v, s.steps) ?? (v.kind === 'weigh' ? 'wiegen' : '–')}`;
      if (v.phase !== 'finished' && v.phase !== 'done' && v.phase !== 'settling' && out.at(-1) !== is) out.push(is);
      return is.split(' ')[1]!;
    };
    s.onChange((x) => { v = x; });
    await s.start();
    for (let i = 0; i < 400 && v.phase !== 'finished'; i++) {
      const now = note() as (typeof SCENES)[number];
      if (v.phase === 'armed' && now === 'start') link.hands((x) => x.pressStart());
      else if (now === 'lid-on' || now === 'lid-off') link.hands((x) => x.setLid(now === 'lid-on'));
      else if (v.kind === 'weigh' && v.measurable) {
        if ((v.got ?? 0) < v.target!) link.hands((x) => x.addContent(v.target! - (v.got ?? 0)));
        link.tick(1);
      } else if (v.phase === 'running' || v.phase === 'done') link.tick(30);
      else {
        // Vor einem Programm tippt niemand, solange die App selbst weiterkommt.
        if (v.kind === 'machine') { link.tick(6); await settled(); if (v.phase !== 'ready') continue; }
        const lid = lidAfter(v.kind, SCENES.includes(now) ? now : null);
        if (lid !== undefined) link.hands((x) => x.setLid(lid));
        taps.push(v.index + 1);
        await s.confirm();
      }
    }
    s.dispose();
    return out;
  }

  const insert: Step = { type: 'manual', text: 'Den Kocheinsatz einsetzen.' };
  const rice: Step = { type: 'weigh', ingredient: 'reis', where: 'basket' };
  const rest: Step[] = [{ type: 'weigh', ingredient: 'salz' }, { type: 'weigh', ingredient: 'wasser' }, { type: 'cook', time_s: 900, temp_c: 100, speed: 1 }, { type: 'manual', text: 'Den Kocheinsatz mit dem Spatel herausnehmen.' }];
  const right = ['1 basket', '2 wiegen', '3 add', '4 wiegen', '5 lid-on', '5 start', '5 –', '6 basket-out'];

  it('setzt den Kocheinsatz einmal ein, und zwar vor dem Einfüllen', async () => {
    expect(await film([insert, rice, ...rest])).toEqual(right);
    // Vor dem Garen reicht der Deckel, dann nur noch die Taste am Gerät.
    expect(taps).toEqual([1, 3, 6]);
  });
  it('rückt das Einsetzen nach vorn oder ergänzt es', async () => {
    expect(await film([rice, insert, ...rest])).toEqual(right);
    expect(await film([rice, ...rest])).toEqual(right);
  });
  it('kommt auch mit dem Dampfgaraufsatz ohne Deckel bis zum Ende', async () => {
    const on: Step = { type: 'manual', text: 'Den Dampfgaraufsatz aufsetzen.' };
    const off: Step = { type: 'manual', text: 'Den Dampfgaraufsatz abnehmen.' };
    expect(await film([{ type: 'weigh', ingredient: 'wasser' }, on, { type: 'steam', time_s: 1200 }, off])).toEqual(
      ['1 lid-off', '1 wiegen', '2 steamer', '3 start', '3 –', '4 steamer-off']);
    expect(taps).toEqual([2, 4]);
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
