import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SimLink } from '@pentolino/device';
import { importRecipes, validateRecipe, type Recipe } from '@pentolino/recipe';
import { CookSession, type CookEvent } from '../src/index';

const load = (): Recipe => {
  const r = validateRecipe(readFileSync(new URL('../../../examples/kuerbis-ingwer-suppe.json', import.meta.url), 'utf8'));
  if (!r.recipe) throw new Error('Beispiel ungültig');
  return r.recipe;
};

/** Spielt eine Person in der Küche: füllt ein, drückt Start, wartet. */
async function cook(recipe: Recipe, o: { overshootBase?: number; saltAdj?: number; maxMinutes?: number } = {}) {
  const link = new SimLink({ autoTick: false, scaleNoiseG: 2, random: mulberry(7) });
  await link.connect();
  const events: CookEvent[] = [];
  const s = new CookSession(recipe, link, { saltAdj: o.saltAdj ?? 0, onEvent: (e) => events.push(e) });
  await s.start();
  let seconds = 0;
  const limit = (o.maxMinutes ?? 120) * 60;
  while (s.phase !== 'finished' && seconds < limit) {
    const v = s.view();
    const pouring = v.phase === 'filling' || v.phase === 'settling';
    const wantAll = v.target !== undefined && v.ingredient?.base && o.overshootBase ? v.target * o.overshootBase : v.target;
    if (pouring && v.target !== undefined && wantAll !== undefined && (v.got ?? 0) < wantAll - 1) {
      // Zügig einfüllen, bei der Hauptzutat absichtlich zu viel.
      const want = v.ingredient?.base && o.overshootBase ? v.target * o.overshootBase : v.target;
      const add = Math.min(25, Math.max(1, want - (v.got ?? 0)));
      link.hands((sim) => sim.addContent(add));
    } else if (v.phase === 'ready') {
      await s.confirm();
    }
    link.tick(1);
    seconds++;
  }
  return { s, link, events, seconds };
}

describe('Zauberkochen im Simulator', () => {
  it('kocht die Kürbissuppe von vorn bis hinten durch', async () => {
    const { s, link, events, seconds } = await cook(load());
    expect(s.phase).toBe('finished');
    expect(seconds).toBeLessThan(60 * 60);
    // Einkochen trifft das Zielgewicht, dann kommt das Salz dazu.
    const content = link.sim.trueContentG;
    expect(content).toBeGreaterThan(1250);
    expect(content).toBeLessThan(1275);
    expect(events.filter((e) => e.type === 'finished')).toHaveLength(1);
  });

  it('rechnet um, wenn zu viel Kürbis im Topf landet', async () => {
    const { events } = await cook(load(), { overshootBase: 1.08 });
    const adapted = events.find((e) => e.type === 'adapted');
    expect(adapted).toBeDefined();
    if (adapted?.type === 'adapted') expect(adapted.factor).toBeGreaterThan(1.06);
    const weighBruehe = events.find((e) => e.type === 'announce' && e.code === 'weigh' && String(e.params.name).includes('brühe'));
    expect(weighBruehe && weighBruehe.type === 'announce' && Number(weighBruehe.params.amount)).toBeGreaterThan(640);
  });

  it('salzt nach Gewicht und nach Profil', async () => {
    const { events } = await cook(load(), { saltAdj: -0.1 });
    const salt = events.find((e) => e.type === 'announce' && e.code === 'season');
    expect(salt?.type === 'announce' && salt.params.amount).toBe(10);
  });

  it('gießt Wasser nach, wenn die Suppe vor dem Einkochen schon zu dick ist', async () => {
    const r = load();
    const reduce = r.steps.find((x) => x.type === 'reduce');
    if (reduce && 'target_g' in reduce) reduce.target_g = 1450;
    const { s, events } = await cook(r);
    expect(s.phase).toBe('finished');
    expect(events.some((e) => e.type === 'announce' && e.code === 'already_thick')).toBe(true);
  });

  it('hält an, wenn der Deckel aufgeht, und läuft danach weiter', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const events: CookEvent[] = [];
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'Test', servings: 1, ingredients: [], steps: [{ type: 'cook', time_s: 60, speed: 1 }] }, link, { onEvent: (e) => events.push(e) });
    await s.start();
    await s.confirm();
    link.tick(10);
    link.hands((sim) => sim.setLid(false));
    expect(s.phase).toBe('paused');
    link.hands((sim) => sim.setLid(true));
    await s.confirm();
    expect(s.phase).toBe('running');
    link.tick(60);
    link.tick(2);
    expect(s.phase).toBe('finished');
  });

  it('Turbo-Impulse laufen durch', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'Test', servings: 1, ingredients: [], steps: [{ type: 'turbo', time_s: 2 }] }, link);
    await s.start();
    await s.confirm();
    link.tick(5);
    link.tick(2);
    expect(s.phase).toBe('finished');
  });
});

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Not-Stopp', () => {
  it('hält das Gerät an und schaltet nicht weiter', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [{ type: 'cook', time_s: 120, temp_c: 90, speed: 1 }] }, link);
    await s.start();
    await s.confirm();
    link.tick(20);
    await s.emergencyStop();
    link.tick(30);
    expect(link.status.running).toBe(false);
    expect(s.phase).toBe('ready');
    expect(s.index).toBe(0);
  });
});

describe('Importierte Rezepte', () => {
  const read = (f: string) => importRecipes(readFileSync(new URL(f, import.meta.url), 'utf8'))[0]!.result.recipe!;

  it('kocht Text- und Schritte-Ansicht bis zum Ende', async () => {
    for (const f of ['../../../examples/kartoffel-lauch-suppe.txt', '../../recipe/test/fixtures/schritte-ansicht.txt']) {
      const { s } = await cook(read(f));
      expect(s.phase, f).toBe('finished');
    }
  });

  it('wiegt nur, was in den Topf kommt, und nutzt Teilmengen', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession(read('../../recipe/test/fixtures/schritte-ansicht.txt'), link, { servings: 4 });
    await s.start();
    await s.confirm(); // Brötchen
    expect(s.view()).toMatchObject({ measurable: false, phase: 'ready', ingredient: { id: 'milch', scaled: 480 } });
    while (s.view().ingredient?.id !== 'butter') await s.skip();
    expect(s.view()).toMatchObject({ measurable: true, target: 40 }); // 20 von 50 g, doppelte Portionen
  });
});
