import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { SimLink, type Command, type CommandResult } from '@pentolino/device';
import { importRecipes, validateRecipe, type Recipe } from '@pentolino/recipe';
import { CookSession, type CookEvent, type CookOptions, type CookProgress } from '../src/index';

const load = (): Recipe => {
  const r = validateRecipe(readFileSync(new URL('../../recipe/test/fixtures/suppe.json', import.meta.url), 'utf8'));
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

  it('kocht das mitgelieferte Beispiel durch, ohne es zu versalzen', async () => {
    const r = validateRecipe(readFileSync(new URL('../../../examples/kuerbis-ingwer-suppe.json', import.meta.url), 'utf8')).recipe!;
    const { s, link, events } = await cook(r);
    expect(s.phase).toBe('finished');
    const salt = events.find((e) => e.type === 'announce' && e.code === 'season');
    // Fertige Brühe bringt rund 9 g Salz je Liter mit. Zusammen sollen es 0,7 bis 1 % sein.
    const total = Number(salt?.type === 'announce' && salt.params.amount) + 500 * 0.009;
    expect(total / link.sim.trueContentG).toBeGreaterThan(0.007);
    expect(total / link.sim.trueContentG).toBeLessThan(0.01);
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

  it('erkennt Turbo auch, wenn nur am Gerät gedrückt wird', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'Test', servings: 1, ingredients: [], steps: [{ type: 'turbo', time_s: 2 }] }, link);
    await s.start();
    expect(s.phase).toBe('ready');
    await link.send({ kind: 'turbo', time_s: 2 });
    expect(s.phase).toBe('running');
    link.tick(5);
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

describe('Waage: Toleranz', () => {
  const recipe: Recipe = {
    schema: 'mc-compact-recipe/1', title: 'T', servings: 1,
    ingredients: [{ id: 'mehl', name: 'Mehl', amount: 50, unit: 'g' }, { id: 'zucker', name: 'Zucker', amount: 100, unit: 'g' }],
    steps: [{ type: 'weigh', ingredient: 'mehl' }, { type: 'weigh', ingredient: 'zucker' }],
  };
  async function start(o: CookOptions = {}) {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const warnings: unknown[] = [];
    const s = new CookSession(recipe, link, { ...o, onEvent: (e) => { if (e.type === 'announce' && e.code === 'too_much') warnings.push(e.params.excess); } });
    await s.start();
    const add = (g: number) => link.hands((sim) => sim.addContent(g));
    const wait = (n: number) => { for (let i = 0; i < n; i++) link.tick(1); };
    return { s, link, add, wait, warnings };
  }

  it('wartet, bis die Waage ruhig steht, und schaltet dann weiter', async () => {
    const { s, add, wait } = await start();
    add(50);
    wait(2);
    expect(s).toMatchObject({ index: 0, phase: 'settling' });
    wait(4);
    expect(s.index).toBe(1);
  });

  it('5 g zu viel bei 50 g sind in Ordnung', async () => {
    const { s, add, wait, warnings } = await start();
    add(55);
    wait(6);
    expect(s.index).toBe(1);
    expect(warnings).toEqual([]);
  });

  it('6 g zu viel: warnt einmal, bleibt im Schritt und geht nach dem Reduzieren weiter', async () => {
    const { s, add, wait, warnings } = await start();
    add(56);
    wait(60);
    expect(s).toMatchObject({ index: 0, phase: 'over' });
    expect(s.view().excess).toBe(6);
    expect(warnings).toEqual([6]);
    add(-1); // auch ein einzelnes Gramm zählt
    wait(6);
    expect(s.index).toBe(1);
  });

  it('warnt nach jedem neuen Zuviel, nicht nur beim ersten Mal', async () => {
    const { s, add, wait, warnings } = await start();
    add(60); wait(6);
    add(-20); wait(6);
    expect(s.phase).toBe('filling');
    add(20); wait(20);
    expect(warnings).toEqual([10, 10]);
    add(-4); wait(20); // weniger, aber immer noch zu viel
    expect(warnings).toEqual([10, 10, 6]);
  });

  it('kurz in den erlaubten Bereich und wieder zu viel: warnt auch dann neu', async () => {
    const { add, wait, warnings } = await start();
    add(60); wait(6);
    add(-8); wait(1);
    add(8); wait(20);
    expect(warnings).toEqual([10, 10]);
  });

  /** 50 g Mehl sind drin, Zucker ist dran. */
  async function second() {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const said: string[] = [];
    const s = new CookSession(recipe, link, { onEvent: (e) => { if (e.type === 'announce') said.push(`${e.code} ${e.params.grams ?? e.params.amount ?? ''}`.trim()); } });
    await s.start();
    const add = (g: number) => link.hands((sim) => sim.addContent(g));
    const wait = (n: number) => { for (let i = 0; i < n; i++) link.tick(1); };
    add(50); wait(6);
    expect(s.index).toBe(1);
    said.length = 0;
    const lid = (on: boolean) => link.hands((sim) => sim.setLid(on));
    return { s, lid, add, wait, said };
  }

  it('etwas herausgenommen: zählt von selbst neu ab 0, damit nicht zu viel nachgefüllt wird', async () => {
    const { s, add, wait, said } = await second();
    add(-20); wait(6);
    expect(s.view()).toMatchObject({ index: 1, got: 0, target: 100, removed: 20, phase: 'filling' });
    expect(said).toEqual(['removed 20']);
    add(-10); wait(6); // noch ein Löffel
    expect(s.view()).toMatchObject({ got: 0, removed: 30 });
    add(100); wait(2);
    expect(s.view().got).toBe(100);
    wait(6);
    expect(s.phase).toBe('finished');
  });

  it('Deckel ab zum Einfüllen und wieder drauf: gilt nicht als herausgenommen und nicht als eingefüllt', async () => {
    const { s, lid, add, wait, said } = await second();
    lid(true); wait(4);
    expect(s.view()).toMatchObject({ index: 1, got: 0, phase: 'filling' });
    lid(false); wait(4);
    expect(s.view()).toMatchObject({ index: 1, got: 0, phase: 'filling' });
    expect(s.view().removed).toBeUndefined();
    expect(s.view().potOff).toBeUndefined();
    expect(said).toEqual([]);
    add(60); wait(2);
    lid(true); wait(4);
    expect(s.view().got).toBe(60);
    lid(false); add(40); wait(8);
    expect(s.phase).toBe('finished');
    expect(said).not.toContain('removed 400');
  });

  it('kurzes Rütteln am Topf stellt nichts um', async () => {
    const { s, add, wait, said } = await second();
    add(-20); wait(1);
    add(20); wait(10);
    expect(s.view()).toMatchObject({ index: 1, got: 0, phase: 'filling' });
    expect(said).toEqual([]);
  });

  it('mehr herausgenommen, als hineinsoll, und wieder zurückgelegt: gilt nicht als eingefüllt', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession({ ...recipe, steps: [...recipe.steps].reverse() }, link);
    await s.start();
    const go = (g: number, n: number) => { link.hands((sim) => sim.addContent(g)); for (let i = 0; i < n; i++) link.tick(1); };
    go(100, 6); // Zucker ist drin, 50 g Mehl sind dran
    go(-80, 6);
    go(80, 8);
    expect(s.view()).toMatchObject({ index: 1, got: 0, phase: 'filling' });
    go(50, 6);
    expect(s.phase).toBe('finished');
  });

  it('herausgenommen und „Zurück“: Der vorige Schritt zeigt, was wirklich drin ist', async () => {
    for (const rest of [1, 6]) { // vor und nach dem Umstellen
      const { s, add, wait } = await second();
      add(-20); wait(rest);
      await s.back();
      expect(s.view()).toMatchObject({ index: 0, got: 30, target: 50 });
    }
  });

  it('Schwanken der Waage ist kein Herausnehmen', async () => {
    const { s, add, wait, said } = await second();
    add(-2); wait(20);
    expect(s.view()).toMatchObject({ got: 0 });
    expect(said).toEqual([]);
  });

  it('6 g zu viel: „Trotzdem weiter“ bestätigt', async () => {
    const { s, add, wait } = await start();
    add(56);
    wait(5);
    await s.confirm();
    expect(s.index).toBe(1);
  });

  it('zu viel herausgenommen: zählt wieder mit', async () => {
    const { s, add, wait } = await start();
    add(60);
    wait(5);
    add(-30);
    expect(s.phase).toBe('filling');
  });

  it('Toleranz ist einstellbar, auch während des Kochens', async () => {
    const { s, add, wait } = await start({ weighTolerancePct: 0 });
    add(55);
    wait(5);
    expect(s.phase).toBe('over');
    s.configure({ weighTolerancePct: 20 });
    wait(6);
    expect(s.index).toBe(1);
  });

  it('ohne Automatik wartet die App auf „Weiter“', async () => {
    const { s, add, wait } = await start({ autoAdvance: false });
    add(50);
    wait(60);
    expect(s).toMatchObject({ index: 0, phase: 'ready' });
    await s.confirm();
    expect(s.index).toBe(1);
  });
});

describe('Verbindung weg', () => {
  it('zeigt nie „angehalten“, wenn Pause oder STOPP nicht ankamen', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const events: CookEvent[] = [];
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [{ type: 'cook', time_s: 60, speed: 1 }] }, link, { onEvent: (e) => events.push(e) });
    await s.start();
    await s.confirm();
    const lost: CommandResult = { ok: false, reason: 'not_connected' };
    link.send = async (_: Command) => lost;
    await s.pause();
    await s.skip();
    expect(await s.emergencyStop()).toEqual(lost);
    expect(s).toMatchObject({ index: 0, phase: 'running' });
    expect(events.filter((e) => e.type === 'rejected')).toHaveLength(2);
  });

  it('startet bei Doppeltippen nur einmal', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const sent: string[] = [];
    const send = link.send.bind(link);
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [{ type: 'cook', time_s: 60, speed: 1 }] }, link);
    await s.start();
    link.send = (c: Command) => { sent.push(c.kind); return send(c); };
    await Promise.all([s.confirm(), s.confirm()]);
    expect(sent).toEqual(['set', 'start']);
  });
});

describe('Echtes Gerät: Start per Taste', () => {
  it('wartet nach „Start“, läuft nach dem Tastendruck und erkennt eine Pause am Gerät', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const send = link.send.bind(link);
    // Wie der Compact: Der Startbefehl überträgt nur, losgehen muss es am Gerät.
    link.send = async (c: Command) => (c.kind === 'start' ? { ok: true, confirm: true } : send(c));
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [{ type: 'cook', time_s: 60, speed: 1 }] }, link);
    await s.start();
    await s.confirm();
    link.tick(5);
    expect(s).toMatchObject({ index: 0, phase: 'armed' });
    await send({ kind: 'start' });
    expect(s.phase).toBe('running');
    link.tick(10);
    await send({ kind: 'pause' });
    expect(s.phase).toBe('paused');
    const left = s.view().remainingS!;
    expect(left).toBeLessThan(60);
    // Fortsetzen, auch ein zweites Mal: bis zum Tastendruck steht die Restzeit da, nicht die volle Zeit.
    const sent: string[] = [];
    const armed = link.send;
    link.send = async (c: Command) => { sent.push(c.kind); return armed(c); };
    for (let i = 0; i < 2; i++) {
      await s.confirm();
      expect(s.view()).toMatchObject({ phase: 'armed', remainingS: left });
      expect(s.view().progress).toBeGreaterThan(0);
    }
    expect(sent).toEqual(['start', 'start']);
    await send({ kind: 'start' });
    link.tick(60);
    link.tick(2);
    expect(s.phase).toBe('finished');
  });

  it('bittet einmal, die Stufe am Gerät zu erhöhen, wenn es sie im Lauf nicht annimmt', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const send = link.send.bind(link);
    link.send = async (c: Command): Promise<CommandResult> => (c.kind === 'set' && link.status.running ? { ok: false, reason: 'unsupported' } : send(c));
    const events: CookEvent[] = [];
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [{ type: 'blend', time_s: 40, speed: 4, ramp_to: 7 }] }, link, { onEvent: (e) => events.push(e) });
    await s.start();
    await s.confirm();
    for (let i = 0; i < 20; i++) { link.tick(1); await Promise.resolve(); }
    expect(events.filter((e) => e.type === 'announce' && e.code === 'raise_speed')).toHaveLength(1);
    expect(s.view().raiseTo).toBe(7);
    await send({ kind: 'set', speed: 7 }); // am Gerät hochgestellt
    expect(s.view().raiseTo).toBeUndefined();
  });

  it('erkennt das Ende auch, wenn „steht“ vor „Zeit abgelaufen“ gemeldet wird', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [{ type: 'cook', time_s: 60, speed: 1 }] }, link);
    await s.start();
    await s.confirm();
    link.tick(59);
    await link.send({ kind: 'pause' });
    expect(s.phase).toBe('paused');
    await link.send({ kind: 'set', time_s: 0 });
    expect(s.phase).toBe('done');
    link.tick(3);
    expect(s.phase).toBe('finished');
  });
});

describe('Andere Portionenzahl', () => {
  it('rechnet Texte und das Zielgewicht beim Einkochen mit um', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const recipe = {
      schema: 'mc-compact-recipe/1', title: 'T', servings: 4, ingredients: [{ id: 'k', name: 'Knoblauchzehen', amount: 1, unit: 'pc' }],
      steps: [{ type: 'weigh', ingredient: 'k', text: '1 Knoblauchzehe schälen.' }, { type: 'reduce', target_g: 1200, time_s: 60, temp_c: 100, speed: 1 }],
    } as const;
    const s = new CookSession(structuredClone(recipe) as never, link, { servings: 2 });
    await s.start();
    expect(s.steps).toMatchObject([{ text: '½ Knoblauchzehe schälen.' }, { target_g: 600 }]);
    link.hands((x) => x.addContent(700));
    await s.confirm();
    expect(s.view()).toMatchObject({ kind: 'machine', phase: 'ready' }); // vorher: „500 g Wasser auffüllen“
  });
});

describe('Schritt zurück', () => {
  const recipe = (): Recipe => validateRecipe(JSON.stringify({
    ...load(),
    ingredients: [
      { id: 'a', name: 'Kürbis', amount: 300, unit: 'g', base: true },
      { id: 'b', name: 'Möhren', amount: 100, unit: 'g' },
    ],
    steps: [
      { type: 'weigh', ingredient: 'a' },
      { type: 'weigh', ingredient: 'b' },
      { type: 'cook', temp_c: 60, time_s: 60, speed: 1 },
      { type: 'manual', text: 'Umrühren.' },
    ],
  })).recipe!;
  const setup = async (o: CookOptions = {}) => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const events: CookEvent[] = [];
    const s = new CookSession(recipe(), link, { ...o, onEvent: (e) => events.push(e) });
    await s.start();
    const wait = (n: number) => { for (let i = 0; i < n; i++) link.tick(1); };
    const add = (g: number) => link.hands((x) => x.addContent(g));
    return { s, link, events, wait, add };
  };

  it('im ersten Schritt geht es nicht weiter zurück', async () => {
    const { s } = await setup();
    expect(s.view().canBack).toBe(false);
    await s.back();
    expect(s.index).toBe(0);
  });

  it('versehentlich weiter: zählt dort weiter, wo man war, und schaltet dann wieder selbst', async () => {
    const { s, wait, add } = await setup();
    add(120);
    wait(1);
    await s.skip();
    await s.back();
    expect(s.index).toBe(0);
    expect(s.view().got).toBeCloseTo(120, -1);
    wait(20);
    expect(s.index).toBe(0);
    add(180);
    wait(8);
    expect(s.index).toBe(1);
    expect(s.view().got).toBeCloseTo(0, -1);
  });

  it('schon Gewogenes bleibt erhalten, und nichts läuft von selbst wieder vor', async () => {
    const { s, wait, add, events } = await setup();
    add(300);
    wait(8);
    add(100);
    wait(8);
    expect(s.index).toBe(2);
    await s.back();
    await s.back();
    expect(s.index).toBe(0);
    expect(s.view().got).toBeCloseTo(300, -1);
    wait(60);
    expect(s.index).toBe(0);
    expect(s.phase).toBe('ready');
    const said = events.length;
    await s.confirm();
    expect(s.index).toBe(1);
    expect(s.view().got).toBeCloseTo(100, -1);
    // Die Möhren sind schon drin, also keine Aufforderung zum Einfüllen.
    expect(events.slice(said).some((e) => e.type === 'announce' && e.code === 'weigh')).toBe(false);
  });

  it('korrigierte Hauptzutat rechnet neu um, auch zurück auf die geplante Menge', async () => {
    const { s, wait, add } = await setup({ weighTolerancePct: 30 });
    add(360);
    wait(8);
    expect(s.factor).toBeCloseTo(1.2, 1);
    await s.back();
    expect(s.factor).toBe(1);
    await s.skip();
    expect(s.factor).toBeCloseTo(1.2, 1);
    await s.back();
    add(-60);
    wait(8);
    await s.confirm();
    expect(s.factor).toBe(1);
    expect(s.view().target).toBe(100);
  });

  it('hält das laufende Gerät an und startet nichts von selbst', async () => {
    const { s, link, wait } = await setup();
    await s.skip();
    await s.skip();
    await s.confirm();
    wait(5);
    expect(link.status.running).toBe(true);
    await s.back();
    expect(s.index).toBe(1);
    expect(link.status.running).toBe(false);
    await s.skip();
    await s.skip();
    expect(s.index).toBe(3);
    await s.back();
    wait(30);
    expect(s.index).toBe(2);
    expect(s.phase).toBe('ready');
    expect(link.status.running).toBe(false);
  });

  it('bleibt im Schritt, wenn der Stopp nicht ankommt', async () => {
    const { s, link, wait } = await setup();
    await s.skip();
    await s.skip();
    await s.confirm();
    wait(2);
    const send = link.send.bind(link);
    link.send = async (c: Command): Promise<CommandResult> => (c.kind === 'stop' ? { ok: false, reason: 'not_connected' } : send(c));
    await s.back();
    expect(s.index).toBe(2);
    expect(s.phase).toBe('running');
  });

  it('geht auch vom Ende zum letzten Schritt zurück', async () => {
    const { s } = await setup();
    for (let i = 0; i < 4; i++) await s.skip();
    expect(s.phase).toBe('finished');
    await s.back();
    expect(s.index).toBe(3);
    expect(s.phase).toBe('ready');
  });

  it('Automatik aus: wartet am Programmende, und der Schalter wirkt sofort', async () => {
    const { s, wait } = await setup({ autoAdvance: false });
    await s.skip();
    await s.skip();
    await s.confirm();
    wait(120);
    expect(s.index).toBe(2);
    expect(s.phase).toBe('done');
    s.configure({ autoAdvance: true });
    wait(3);
    expect(s.index).toBe(3);
  });

  it('Automatik aus und an beim Wiegen wirkt sofort', async () => {
    const { s, wait, add } = await setup({ autoAdvance: false });
    add(300);
    wait(20);
    expect(s.phase).toBe('ready');
    s.configure({ autoAdvance: true });
    wait(3);
    expect(s.index).toBe(1);
  });
});

describe('Dampfgaren: erst aufheizen, dann zählen', () => {
  const setup = async (type: 'steam' | 'cook' = 'steam', ambientC = 22) => {
    const link = new SimLink({ autoTick: false, ambientC });
    await link.connect();
    link.hands((x) => x.addContent(1000));
    const events: CookEvent[] = [];
    const step = type === 'steam' ? { type, time_s: 600 } as const : { type, time_s: 600, temp_c: 100, speed: 1 } as const;
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps: [step] }, link, { onEvent: (e) => events.push(e) });
    await s.start();
    await s.confirm();
    const said = (code: string) => events.filter((e) => e.type === 'announce' && e.code === code).length;
    const run = (seconds: number) => { for (let i = 0; i < seconds; i++) link.tick(1); };
    return { link, s, said, run };
  };

  it('sagt, dass die Zeit noch steht, und meldet sich einmal, wenn sie losläuft', async () => {
    const { s, said, run } = await setup();
    run(3);
    expect(s.view().heating).toBeUndefined();
    run(60);
    expect(s.view()).toMatchObject({ phase: 'running', heating: true, remainingS: 600 });
    expect([said('steam_heating'), said('steam_ready')]).toEqual([1, 0]);
    while (s.view().heating) run(1);
    expect(s.view().remainingS).toBeLessThan(600);
    run(60);
    expect([said('steam_heating'), said('steam_ready')]).toEqual([1, 1]);
    run(600);
    expect(s.phase).toBe('finished');
  });

  it('Wasser kocht schon: Zählt die Zeit gleich, gibt es keinen Hinweis', async () => {
    const { s, said, run } = await setup('steam', 99.4);
    run(30);
    expect(s.view().remainingS).toBeLessThan(600);
    expect(s.view().heating).toBeUndefined();
    expect([said('steam_heating'), said('steam_ready')]).toEqual([0, 0]);
  });

  it('andere Programme bekommen den Hinweis nie', async () => {
    const { s, said, run } = await setup('cook');
    run(120);
    expect(s.view().heating).toBeUndefined();
    expect(said('steam_heating')).toBe(0);
  });

  it('nach einer Pause oder einem Verbindungsabbruch beginnt das Warten neu', async () => {
    const { link, s, said, run } = await setup();
    run(10);
    expect(s.view().heating).toBe(true);
    await s.pause();
    expect(s.view().heating).toBeUndefined();
    await s.confirm();
    run(2);
    expect(s.view().heating).toBeUndefined();
    run(5);
    expect(s.view().heating).toBe(true);
    await link.disconnect();
    expect(s.view().heating).toBeUndefined();
    await link.connect();
    expect(s.view().heating).toBeUndefined();
    expect(said('steam_ready')).toBe(0);
  });
});

describe('Kneten', () => {
  it('zeigt und startet höchstens 1:30 min, auch bei alten Rezepten', async () => {
    const link = new SimLink({ autoTick: false, scaleNoiseG: 0 });
    await link.connect();
    const s = new CookSession({
      schema: 'mc-compact-recipe/1', title: 'Teig', servings: 1,
      ingredients: [{ id: 'mehl', name: 'Mehl', amount: 200, unit: 'g' }],
      steps: [{ type: 'knead', time_s: 1200 }, { type: 'mix', time_s: 1200, speed: 1 }],
    }, link);
    await s.start();
    expect(s.steps.map((x) => 'time_s' in x && x.time_s)).toEqual([90, 1200]);
    await s.confirm();
    link.tick(1);
    expect(link.status.remainingS).toBeLessThanOrEqual(90);
  });
});

describe('Nach einem Abbruch der App fortsetzen', () => {
  const recipe: Recipe = {
    schema: 'mc-compact-recipe/1', title: 'T', servings: 2,
    ingredients: [
      { id: 'a', name: 'Kürbis', amount: 300, unit: 'g', base: true },
      { id: 'b', name: 'Möhren', amount: 100, unit: 'g' },
      { id: 'c', name: 'Salz', amount: 5, unit: 'g' },
    ],
    steps: [
      { type: 'weigh', ingredient: 'a' },
      { type: 'weigh', ingredient: 'b' },
      { type: 'cook', time_s: 600, temp_c: 90, speed: 1 },
      { type: 'season', ingredient: 'c', percent: 1 },
      { type: 'mix', time_s: 10, speed: 2 },
    ],
  };
  const drive = async (o: CookOptions = {}, link = new SimLink({ autoTick: false })) => {
    await link.connect();
    const said: string[] = [];
    const sent: string[] = [];
    const send = link.send.bind(link);
    link.send = (c: Command) => { sent.push(c.kind); return send(c); };
    const s = new CookSession(recipe, link, { servings: 4, ...o, onEvent: (e) => { if (e.type === 'announce') said.push(e.code); } });
    const add = (g: number) => link.hands((x) => x.addContent(g));
    const wait = (n: number) => { for (let i = 0; i < n; i++) link.tick(1); };
    return { s, link, said, sent, add, wait };
  };
  /** Die App ist weg: Das Gerät bleibt, wie es ist, eine neue Sitzung übernimmt den gespeicherten Stand. */
  const reopen = async (from: { s: CookSession; link: SimLink }, meanwhile?: () => Promise<unknown>) => {
    const p = JSON.parse(JSON.stringify(from.s.progress())) as CookProgress;
    from.s.dispose();
    await meanwhile?.();
    const next = await drive({}, from.link);
    next.sent.length = 0;
    await next.s.resume(p);
    return { ...next, p };
  };

  it('mitten im Wiegen: zählt dort weiter, wo man war, mit Portionen und Faktor', async () => {
    const one = await drive();
    await one.s.start();
    one.add(720); // 20 % mehr als die 600 g für vier Portionen
    one.wait(5);
    await one.s.confirm();
    one.add(90);
    one.wait(1);
    const { s, sent, add, wait, p } = await reopen(one);
    expect(p).toMatchObject({ index: 1, servings: 4, contentG: 810, ran: false });
    expect(s.view()).toMatchObject({ index: 1, phase: 'filling', got: 90, target: 240, contentG: 810, resumed: 'step' });
    expect(sent).toEqual(['tare']);
    wait(60);
    expect(s.index).toBe(1);
    add(150);
    wait(1);
    expect(s.view().resumed).toBeUndefined();
    wait(6);
    expect(s.index).toBe(2);
    await s.back();
    await s.back();
    expect(s.view()).toMatchObject({ index: 0, got: 720 }); // auch frühere Schritte kennt sie noch
  });

  it('bleibt bei der Portionsgröße, mit der gekocht wird', async () => {
    const small = { servings: 1, ingredients: recipe.ingredients.map((g) => ({ ...g, amount: g.amount / 2 })), steps: [{ type: 'manual' as const, text: 'Kleiner Topf.' }, ...recipe.steps] };
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession({ ...recipe, sizes: [small] }, link, { servings: 1 });
    await s.start();
    await s.confirm();
    expect(s.recipe).toMatchObject({ servings: 1, steps: { 0: { text: 'Kleiner Topf.' } } });
    expect(s.recipe.sizes).toBeUndefined();
    const before = s.view();
    expect(before).toMatchObject({ index: 1, total: small.steps.length });
    const again = new CookSession(JSON.parse(JSON.stringify(s.recipe)) as Recipe, link, { servings: 1 });
    await again.resume(s.progress()!);
    expect(again.view()).toMatchObject({ index: 1, total: before.total, target: 150, servings: 1 });
  });

  it('wartet wie am Gerät auf Start- und Turbo-Taste und geht danach weiter', async () => {
    const link = new SimLink({ autoTick: false, keys: true });
    await link.connect();
    const said: string[] = [];
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'Test', servings: 1, ingredients: [], steps: [{ type: 'turbo', time_s: 3 }, { type: 'blend', time_s: 60, speed: 4, ramp_to: 6 }] }, link,
      { onEvent: (e) => { if (e.type === 'announce') said.push(e.code); } });
    await s.start();
    await s.confirm();
    expect(s).toMatchObject({ index: 0, phase: 'armed' });
    link.hands((x) => x.holdTurbo(3));
    expect(s.phase).toBe('running');
    link.tick(4); link.tick(2);
    expect(s).toMatchObject({ index: 1, phase: 'ready' });
    await s.confirm();
    expect(s.phase).toBe('armed');
    link.hands((x) => x.pressStart());
    for (let i = 0; i < 15; i++) { link.tick(1); await Promise.resolve(); }
    // Im Lauf nimmt das Gerät keine Stufe an. Dann bittet die App darum, bis sie am Gerät eingestellt ist.
    expect(s.view().raiseTo).toBe(6);
    link.hands((x) => { x.turnSpeed(1); x.turnSpeed(1); });
    expect(s.view().raiseTo).toBeUndefined();
    expect(said).toEqual(expect.arrayContaining(['hold_turbo', 'press_next', 'raise_speed']));
    for (let i = 0; i < 60 && s.phase !== 'finished'; i++) link.tick(1);
    expect(s.phase).toBe('finished');
  });

  it('schaltet nicht von selbst weiter, wenn die Menge beim Abbruch schon stimmte', async () => {
    const one = await drive();
    await one.s.start();
    one.add(600);
    one.wait(1);
    const { s, wait } = await reopen(one);
    wait(60);
    expect(s).toMatchObject({ index: 0, phase: 'ready' });
    await s.confirm();
    expect(s.index).toBe(1);
  });

  it('Programm lief: landet davor, schickt nichts und fasst das laufende Gerät nicht an', async () => {
    const one = await drive();
    await one.s.start();
    one.add(600); one.wait(6);
    one.add(200); one.wait(6);
    await one.s.confirm();
    one.wait(60);
    const { s, link, sent, said, wait } = await reopen(one);
    expect(s.view()).toMatchObject({ index: 2, phase: 'ready', resumed: 'program' });
    expect(said).toEqual(['check_device']);
    expect(link.status.running).toBe(true);
    await s.confirm(); // auch ein Tipp auf „Start“ bringt das laufende Programm nicht durcheinander
    wait(5);
    expect(sent).toEqual(['tare']);
    expect(s).toMatchObject({ index: 2, phase: 'ready' });
    // Noch ein Abbruch: Der Hinweis gilt weiter.
    expect(s.progress()).toMatchObject({ index: 2, ran: true });
    await s.skip();
    expect(link.status.running).toBe(false);
    expect(s.view()).toMatchObject({ index: 3, target: 8 }); // 1 % von 800 g, die vor dem Abbruch gewogen wurden
  });

  it('steht das Gerät schon, startet erst ein Tipp das Programm von vorn', async () => {
    const one = await drive();
    await one.s.start();
    await one.s.skip();
    await one.s.skip();
    await one.s.confirm();
    one.wait(60);
    const { s, link, wait } = await reopen(one, () => one.link.send({ kind: 'stop' }));
    wait(120);
    expect(link.status.running).toBe(false);
    await s.confirm();
    expect(s.view()).toMatchObject({ phase: 'running', remainingS: 600 });
    expect(s.view().resumed).toBeUndefined();
  });

  it('Programm war fertig, nur noch nicht weitergeschaltet: weiter mit dem nächsten Schritt', async () => {
    const one = await drive({ autoAdvance: false });
    await one.s.start();
    await one.s.skip();
    await one.s.skip();
    await one.s.confirm();
    one.wait(605);
    expect(one.s.phase).toBe('done');
    expect(one.s.progress()).toMatchObject({ index: 3, ran: false });
    await one.s.confirm();
    await one.s.skip();
    await one.s.confirm();
    one.wait(12);
    expect(one.s.progress()).toBeNull(); // der letzte Schritt ist durch, es gibt nichts mehr fortzusetzen
  });

  it('merkt sich nicht das Gewicht eines Topfs, der gerade nicht auf dem Gerät steht', async () => {
    const { s, add, wait, link } = await drive();
    await s.start();
    add(300);
    wait(1);
    const status = link.status;
    const off = vi.spyOn(link, 'status', 'get').mockReturnValue({ ...status, scaleG: -1400 });
    link.hands(() => {});
    expect(s.view().potOff).toBe(true);
    expect(s.progress()).toMatchObject({ contentG: 300, filled: [{ step: 0, got: 300 }] });
    off.mockRestore();
  });
});

describe('Werte gehen von selbst ans Gerät', () => {
  type Sent = Command['kind'];
  const cookStep = { type: 'cook', time_s: 60, temp_c: 90, speed: 1 } as const;
  /** Ein Simulator, der wie das Gerät auf seine Start-Taste wartet. */
  async function kitchen(steps: Recipe['steps'], o: CookOptions & { keys?: boolean; lid?: boolean } = {}) {
    const { keys = true, lid = false, ...rest } = o;
    const link = new SimLink({ autoTick: false, keys });
    await link.connect();
    link.hands((x) => x.setLid(lid));
    const sent: Sent[] = [];
    const send = link.send.bind(link);
    link.send = (c) => { sent.push(c.kind); return send(c); };
    const said: string[] = [];
    const s = new CookSession({ schema: 'mc-compact-recipe/1', title: 'T', servings: 1, ingredients: [], steps }, link,
      { ...rest, onEvent: (e) => { if (e.type === 'announce') said.push(e.code); if (e.type === 'rejected') said.push(`! ${e.reason}`); } });
    await s.start();
    sent.length = 0;
    const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
    return {
      s, link, sent, said, settle,
      lid: (on: boolean) => link.hands((x) => x.setLid(on)),
      wait: async (sec: number) => { for (let i = 0; i < sec * 4; i++) { link.tick(0.25); await settle(); } },
      starts: () => sent.filter((k) => k === 'start').length,
    };
  }

  it('sobald der Deckel zu ist, und danach fehlt nur noch die Taste am Gerät', async () => {
    const k = await kitchen([cookStep]);
    await k.wait(30);
    expect(k.sent).toEqual([]);
    k.lid(true);
    expect(k.s.view()).toMatchObject({ phase: 'ready', sending: true });
    await k.wait(2);
    expect(k.sent).toEqual(['set', 'start']);
    expect(k.s.phase).toBe('armed');
    expect(k.link.status.running).toBe(false);
    expect(k.said).toEqual(['machine', 'press_start']);
    k.link.hands((x) => x.pressStart());
    expect(k.s.phase).toBe('running');
  });

  it('war der Deckel schon zu, kommt eine Ansage statt zwei', async () => {
    const k = await kitchen([cookStep], { lid: true });
    expect(k.said).toEqual([]);
    await k.wait(2);
    expect(k.said).toEqual(['press_next']);
    expect(k.starts()).toBe(1);
  });

  it('nur einmal, und nach jedem Schließen des Deckels wieder', async () => {
    const k = await kitchen([cookStep]);
    k.lid(true);
    await k.wait(60);
    expect(k.starts()).toBe(1);
    k.lid(false);
    await k.wait(10);
    expect(k.starts()).toBe(1);
    k.lid(true);
    await k.wait(60);
    expect(k.starts()).toBe(2);
    expect(k.s.phase).toBe('armed');
  });

  it('nie nach STOPP, nie nach „Zurück“ und nie ohne „Automatisch weiter“', async () => {
    const a = await kitchen([cookStep], { lid: true });
    await a.wait(2);
    await a.s.emergencyStop();
    a.lid(false); a.lid(true);
    await a.wait(30);
    expect(a.starts()).toBe(1);
    expect(a.link.status.awaitingStart).toBe(false);
    await a.s.confirm();
    expect(a.s.phase).toBe('armed');

    const b = await kitchen([cookStep, { type: 'manual', text: 'Umrühren.' }], { lid: true });
    await b.s.skip();
    expect(b.s.index).toBe(1);
    await b.s.back();
    b.lid(false); b.lid(true);
    await b.wait(30);
    expect(b.sent).toEqual([]);

    const c = await kitchen([cookStep], { lid: true, autoAdvance: false });
    await c.wait(30);
    expect(c.sent).toEqual([]);
    c.s.configure({ autoAdvance: true });
    await c.wait(2);
    expect(c.starts()).toBe(1);
  });

  it('nie, wenn das Gerät ohne Tastendruck losliefe', async () => {
    const k = await kitchen([cookStep], { keys: false });
    k.lid(true);
    await k.wait(30);
    expect(k.sent).toEqual([]);
    expect(k.s.view().sending).toBeUndefined();
  });

  it('nie beim Fortsetzen nach einem Abbruch der App', async () => {
    const k = await kitchen([cookStep, cookStep], { lid: true });
    const progress = k.s.progress()!;
    k.s.dispose();
    for (const ran of [true, false]) {
      const link = new SimLink({ autoTick: false, keys: true });
      await link.connect();
      const sent: Sent[] = [];
      const send = link.send.bind(link);
      link.send = (c) => { sent.push(c.kind); return send(c); };
      const s = new CookSession(k.s.recipe, link);
      await s.resume({ ...progress, ran });
      for (let i = 0; i < 60; i++) { link.tick(0.5); await k.settle(); }
      expect(sent).toEqual(['tare']);
    }
  });

  it('Schritte überspringen löst nichts aus', async () => {
    const k = await kitchen([cookStep, cookStep, cookStep], { lid: true });
    await k.s.skip();
    await k.s.skip();
    expect(k.sent).toEqual([]);
    await k.wait(2);
    expect(k.s).toMatchObject({ index: 2, phase: 'armed' });
  });

  it('wer genau beim Senden überspringt oder stoppt, lässt am Gerät keine Taste blinken', async () => {
    for (const act of ['skip', 'emergencyStop'] as const) {
      const k = await kitchen([cookStep, { type: 'manual', text: 'Umrühren.' }], { lid: true });
      const send = k.link.send;
      let now: Promise<unknown> | undefined;
      // Zwischen den Werten und dem Start tippt jemand.
      k.link.send = async (c) => { const r = await send(c); if (c.kind === 'set') now ??= k.s[act](); return r; };
      await k.wait(3);
      await now;
      expect(k.sent).toEqual(['set', 'stop']);
      expect(k.link.status.awaitingStart).toBe(false);
      expect(k.s).toMatchObject(act === 'skip' ? { index: 1 } : { index: 0, phase: 'ready' });
    }
  });

  it('am Ende des Rezepts wartet am Gerät keine Taste mehr', async () => {
    const k = await kitchen([cookStep], { lid: true });
    await k.wait(2);
    expect(k.link.status.awaitingStart).toBe(true);
    k.s.dispose();
    await k.settle();
    expect(k.link.status.awaitingStart).toBe(false);
  });

  it('lässt Zeit für den Messbecher und wartet, wenn dafür niemand am Gerät war', async () => {
    const k = await kitchen([{ ...cookStep, cup: 'off' }, { type: 'blend', time_s: 30, speed: 6, cup: 'on' }]);
    k.lid(true);
    await k.wait(4);
    expect(k.sent).toEqual([]);
    expect(k.s.view().sending).toBeUndefined();
    await k.wait(2);
    expect(k.s.phase).toBe('armed');
    k.link.hands((x) => x.pressStart());
    await k.wait(70);
    // Der Deckel blieb zu, der Messbecher ist noch ab: erst „Start“.
    expect(k.s).toMatchObject({ index: 1, phase: 'ready' });
    expect(k.starts()).toBe(1);
    await k.s.confirm();
    expect(k.s.phase).toBe('armed');
  });

  it('fehlt Zubehör, zählt erst der Deckel, der danach zugeht', async () => {
    const k = await kitchen([{ type: 'steam', time_s: 600 }], { lid: true });
    await k.wait(30);
    expect(k.sent).toEqual([]);
    k.lid(false); k.lid(true);
    await k.wait(2);
    expect(k.s.phase).toBe('armed');
  });

  it('lehnt das Gerät ab, versucht es die App nicht immer wieder', async () => {
    const k = await kitchen([cookStep], { lid: true });
    const send = k.link.send;
    k.link.send = async (c) => { const r = await send(c); return c.kind === 'start' ? { ok: false, reason: 'timeout' } : r; };
    await k.wait(30);
    expect(k.starts()).toBe(1);
    expect(k.said).toEqual(['! timeout']);
  });
});
