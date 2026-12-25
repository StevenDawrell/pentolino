import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import type { CookView } from '@pentolino/cook';
import type { Step } from '@pentolino/recipe';
import { pictureOf, SCENES } from '../src/scene';

const view = (step: Step, v: Partial<CookView> & { lid?: boolean; running?: boolean } = {}): CookView => {
  const { lid = true, running = false, ...rest } = v;
  const kind = step.type === 'weigh' || step.type === 'season' || step.type === 'manual' ? step.type : 'machine';
  return { index: 0, kind, step, phase: kind === 'machine' ? 'ready' : 'filling', measurable: true, got: 0, target: 100, status: { lidClosed: lid, running }, ...rest } as unknown as CookView;
};
const scene = (...a: Parameters<typeof view>) => pictureOf(view(...a), [a[0]])?.scene ?? null;

describe('Bild zum Kochschritt', () => {
  const cook: Step = { type: 'cook', time_s: 600, temp_c: 100, speed: 1 };
  const weigh: Step = { type: 'weigh', ingredient: 'a' };

  it('zu jeder Szene gibt es Animation und Standbild', () => {
    for (const s of SCENES) for (const f of [s, `${s}-still`]) expect(existsSync(new URL(`../src/assets/steps/${f}.webp`, import.meta.url)), f).toBe(true);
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
    const at = (where: 'basket' | 'steamer') => pictureOf(view(steam, { index: 2 }), [{ ...weigh, where }, weigh, steam])?.scene;
    expect([at('basket'), at('steamer'), scene(steam)]).toEqual(['basket', 'steamer', 'basket']);
  });

  it('lässt beim Wiegen den Topf das Hauptbild sein', () => {
    expect(pictureOf(view(weigh), [weigh])).toEqual({ scene: 'lid-off', small: true });
    expect(scene(weigh, { lid: false })).toBeNull();
    expect(scene(weigh, { got: 40 })).toBeNull();
    expect(scene({ ...weigh, where: 'aside' })).toBeNull();
    expect(pictureOf(view({ ...weigh, where: 'basket' }), [weigh])).toEqual({ scene: 'basket', small: true });
    expect(pictureOf(view(weigh, { measurable: false }), [weigh])).toEqual({ scene: 'add', small: false });
  });

  it('erkennt Handgriffe, rät aber nicht', () => {
    expect(scene({ type: 'manual', text: 'Suppe umfüllen.', empties: true })).toBe('pour');
    expect(scene({ type: 'manual', text: 'Rühraufsatz einsetzen.' })).toBe('whisk');
    expect(scene({ type: 'manual', text: 'Brot rösten.' })).toBeNull();
  });
});
