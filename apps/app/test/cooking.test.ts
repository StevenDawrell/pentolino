import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CookSession, type CookProgress } from '@pentolino/cook';
import { checkCommand, SimLink, type DeviceStatus } from '@pentolino/device';
import { createI18n, LOCALES } from '@pentolino/i18n';
import { LIMITS, maxSpeed, validateRecipe, weighWindow, type Step } from '@pentolino/recipe';
import { fillState, ownTone, ToneOf, WeighCue } from '../src/cues';
import { lacking, QUICK, quickHand, underway } from '../src/quick';
import { secondsLeft, steadyEnd } from '../src/recipeInfo';
import { CookKeeper, KEEP_MS, outdated, readSaved, type SavedCook } from '../src/resume';
import { leftS, MAX_TIMERS, readTimers, TimerClock, type Timer } from '../src/timers';

const recipe = validateRecipe(JSON.parse(readFileSync(new URL('../../../examples/kuerbis-ingwer-suppe.json', import.meta.url), 'utf8'))).recipe!;
const MIN = 60_000;

describe('Endzeit', () => {
  const steps: Step[] = [{ type: 'manual', text: 'Schneiden' }, { type: 'cook', time_s: 600, temp_c: 90, speed: 1 }, { type: 'steam', time_s: 900 }, { type: 'manual', text: 'Anrichten' }];
  const at = (index: number, o: { phase?: 'ready' | 'running' | 'done'; remainingS?: number } = {}, status: Partial<DeviceStatus> = {}) =>
    ({ index, phase: 'ready', ...o, status: { timerS: 0, tempC: 20, ...status } as DeviceStatus }) as const;

  it('zählt, was noch kommt: Handgriffe, Maschine und beim Dampfgaren das Aufheizen', () => {
    expect(secondsLeft(steps, at(0))).toBe(30 + 600 + 1500 + 30);
    expect(secondsLeft(steps, at(3))).toBe(30);
    expect(secondsLeft(steps, at(4))).toBe(0);
  });

  it('nimmt im laufenden Schritt die Restzeit vom Gerät', () => {
    expect(secondsLeft(steps, at(1, { phase: 'running', remainingS: 120 }, { timerS: 600 }))).toBe(120 + 1500 + 30);
    expect(secondsLeft(steps, at(1, { phase: 'done' }))).toBe(1500 + 30);
  });

  it('Dampfgaren: Solange die Zeit steht, fehlt je nach Temperatur noch Aufheizen', () => {
    const s = (tempC: number, remainingS: number) => secondsLeft(steps, at(2, { phase: 'running', remainingS }, { timerS: 900, tempC }));
    expect(s(20, 900)).toBe(900 + 600 + 30);
    expect(s(70, 900)).toBe(900 + 300 + 30);
    expect(s(120, 900)).toBe(900 + 60 + 30);
    expect(s(120, 600)).toBe(600 + 30);
  });

  it('rechnet im Zeitraffer nur die Maschine schneller', () => {
    expect(secondsLeft(steps, at(0), 10)).toBe(30 + 60 + 150 + 30);
  });

  it('lässt die Uhrzeit nicht springen, folgt aber einer echten Verspätung', () => {
    expect(steadyEnd(0, 1_000_000)).toBe(1_000_000);
    expect(steadyEnd(1_000_000, 1_020_000)).toBe(1_000_000);
    expect(steadyEnd(1_000_000, 1_060_000)).toBe(1_060_000);
  });

  it('schreibt die Uhrzeit in jeder Sprache mit 24 Stunden', () => {
    const t = new Date(2026, 0, 5, 16, 46).getTime();
    for (const l of LOCALES) expect(createI18n(l.code).clock(t), l.code).toMatch(/^16[:.h ]+46$/);
  });
});

describe('Unterbrochenes Rezept', () => {
  const progress: CookProgress = { index: 3, servings: 4, factor: 1.1, contentG: 120, filled: [{ step: 0, got: 100, factor: 1 }], ran: false };
  const saved: SavedCook = { v: 1, at: 1_000 * MIN, id: 'r-1', recipe, demo: false, progress };
  const read = (change: object = {}, now = saved.at + MIN) => readSaved(JSON.stringify({ ...saved, ...change }), now);

  it('kommt vollständig wieder', () => {
    expect(read()).toEqual(saved);
  });

  it('zählt aus der Demo nicht mehr, sobald ein echtes Gerät verbunden ist', () => {
    expect(outdated({ demo: true }, true)).toBe(true);
    expect(outdated({ demo: true }, false)).toBe(false);
    expect(outdated({ demo: false }, true)).toBe(false);
    expect(outdated(null, true)).toBe(false);
  });

  it('verfällt nach vier Stunden, und eine verstellte Uhr macht nichts ewig haltbar', () => {
    expect(read({}, saved.at + KEEP_MS)).not.toBeNull();
    expect(read({}, saved.at + KEEP_MS + 1)).toBeNull();
    expect(read({}, saved.at - 10 * MIN)).toBeNull();
  });

  it('verwirft Kaputtes still', () => {
    for (const raw of [null, '', '{', 'null', '7', '[]', '"x"', '{"v":1}']) expect(readSaved(raw, saved.at)).toBeNull();
    expect(read({ v: 2 })).toBeNull();
    expect(read({ id: 5 })).toBeNull();
    expect(read({ demo: undefined })).toBeNull();
    expect(read({ at: 'gestern' })).toBeNull();
    expect(read({ recipe: { ...recipe, steps: [] } })).toBeNull();
    expect(read({ progress: null })).toBeNull();
    for (const p of [{ index: 13 }, { index: -1 }, { index: 1.5 }, { servings: 0 }, { factor: 0 }, { factor: null }, { contentG: 1e9 }, { contentG: 'viel' }, { ran: 1 },
      { filled: {} }, { filled: [null] }, { filled: [{ step: 99, got: 1, factor: 1 }] }, { filled: [{ step: 0, got: -5, factor: 1 }] }]) {
      expect(read({ progress: { ...progress, ...p } }), JSON.stringify(p)).toBeNull();
    }
  });

  it('jeder Stand, den die Koch-Engine liefert, lässt sich auch wieder lesen', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    const s = new CookSession(recipe, link, { servings: 6 });
    await s.start();
    const seen = new Set<number>();
    for (let n = 0; n < 9000 && s.phase !== 'finished'; n++) {
      const v = s.view();
      if (v.target && (v.phase === 'filling' || v.phase === 'settling') && (v.got ?? 0) < v.target) link.hands((x) => x.addContent(Math.min(40, v.target! - (v.got ?? 0))));
      else if (v.phase === 'ready') await s.confirm();
      link.tick(1);
      const p = s.progress();
      if (!p) continue;
      seen.add(p.index);
      expect(readSaved(JSON.stringify({ ...saved, progress: p }), saved.at)?.progress).toEqual(p);
    }
    expect(s.phase).toBe('finished');
    expect(seen.size).toBe(recipe.steps.length);
  });

  it('schreibt neue Schritte sofort, Gewicht höchstens jede Sekunde und löscht am Ende', () => {
    const wrote: (string | null)[] = [];
    const k = new CookKeeper((t) => wrote.push(t));
    const step = (p: Partial<CookProgress>, now: number) => k.update({ id: 'r', recipe, demo: true, progress: { ...progress, ...p } }, now);
    step({}, 1000);
    step({ contentG: 130 }, 1300);
    expect(wrote).toHaveLength(1);
    step({ contentG: 150 }, 2100);
    step({ contentG: 150 }, 5000);
    expect(wrote).toHaveLength(2);
    step({ index: 4 }, 5100);
    step({ index: 4, ran: true }, 5200);
    expect(wrote).toHaveLength(4);
    step({ index: 4, ran: true }, 5200 + MIN); // Lebenszeichen, sonst verfällt der Stand bei einem langen Garschritt
    expect(wrote).toHaveLength(5);
    expect(readSaved(wrote[4]!, 5200 + MIN)?.progress).toMatchObject({ index: 4, ran: true });
    k.update({ id: 'r', recipe, demo: true, progress: null });
    expect(wrote.at(-1)).toBeNull();
  });
});

describe('Küchentimer', () => {
  let rang: string[];
  let kept: Timer[];
  const clock = (list: Timer[] = []) => new TimerClock(list, { changed: (l) => { kept = l; }, ring: (t, again) => rang.push(`${t.name}${again ? ' noch einmal' : ''}`) });
  beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); rang = []; kept = []; });
  afterEach(() => vi.useRealTimers());

  it('klingelt pünktlich, der früheste zuerst, und erinnert noch zweimal', () => {
    const c = clock();
    c.add('Ofen', 20);
    c.add('Nudeln', 8);
    expect(kept.map((t) => t.name)).toEqual(['Nudeln', 'Ofen']);
    vi.advanceTimersByTime(8 * MIN - 10);
    expect(rang).toEqual([]);
    vi.advanceTimersByTime(20);
    expect(rang).toEqual(['Nudeln']);
    vi.advanceTimersByTime(5 * MIN);
    expect(rang).toEqual(['Nudeln', 'Nudeln noch einmal', 'Nudeln noch einmal']);
  });

  it('gibt Ruhe, sobald man ihn ausschaltet', () => {
    const c = clock();
    c.add('Eier', 5);
    vi.advanceTimersByTime(5 * MIN);
    c.remove(kept[0]!.id);
    vi.advanceTimersByTime(5 * MIN);
    expect(rang).toEqual(['Eier']);
    expect(c.next()).toBeUndefined();
  });

  it('überlebt das Neuladen, weil der Zeitpunkt gespeichert ist', () => {
    clock().add('Nudeln', 8);
    const text = JSON.stringify(kept);
    vi.clearAllTimers();
    vi.setSystemTime(Date.now() + 3 * MIN);
    const again = clock(readTimers(JSON.parse(text)));
    expect(leftS(again.list[0]!)).toBe(300);
    vi.advanceTimersByTime(5 * MIN);
    expect(rang).toEqual(['Nudeln']);
  });

  it('was abgelaufen ist, während die App zu war, steht noch da, klingelt aber nicht nachträglich', () => {
    clock().add('Nudeln', 8);
    const text = JSON.stringify(kept);
    vi.clearAllTimers();
    vi.setSystemTime(Date.now() + 30 * MIN);
    const c = clock(readTimers(JSON.parse(text)));
    vi.advanceTimersByTime(5 * MIN);
    expect(c.list).toHaveLength(1);
    expect(rang).toEqual([]);
    vi.setSystemTime(Date.now() + 8 * 60 * MIN);
    expect(readTimers(JSON.parse(text))).toEqual([]);
  });

  it('hat der Rechner geschlafen, klingelt er beim Aufwachen einmal statt dreimal', () => {
    const c = clock();
    c.add('Ofen', 10);
    vi.setSystemTime(Date.now() + 40 * MIN);
    c.check();
    vi.advanceTimersByTime(5 * MIN);
    expect(rang).toEqual(['Ofen']);
  });

  it('verwirft kaputte Einträge und begrenzt Zahl, Dauer und Namen', () => {
    const now = Date.now();
    const good = { id: 'a', name: 'x', endsAt: now + MIN, lengthS: 60, rung: 0 };
    expect(readTimers(null)).toEqual([]);
    expect(readTimers({ a: 1 })).toEqual([]);
    expect(readTimers([null, 5, {}, { ...good, endsAt: 'bald' }, { ...good, endsAt: now + 1e12 }, { ...good, lengthS: 0 }, good])).toEqual([good]);
    const c = clock();
    for (let n = 0; n < MAX_TIMERS + 3; n++) c.add('Ein viel zu langer Name für einen Timer', 5000);
    expect(c.list).toHaveLength(MAX_TIMERS);
    expect(new Set(c.list.map((t) => t.id)).size).toBe(MAX_TIMERS);
    expect(c.list[0]).toMatchObject({ name: 'Ein viel zu langer N', lengthS: 36_000 });
  });
});

describe('Schnellprogramme', () => {
  const by = (id: string) => QUICK.find((q) => q.id === id)!;

  it('bleiben innerhalb der Grenzen des Geräts', () => {
    for (const q of QUICK) {
      expect(checkCommand({ kind: 'set', mode: q.mode, temp_c: q.temp_c, speed: q.speed, time_s: q.time_s }), q.id).toBeNull();
      expect(q.time_s, q.id).toBeLessThanOrEqual(q.speed >= LIMITS.fastFromSpeed ? LIMITS.fastTimeMaxS : LIMITS.timeMaxS);
      if (q.mode === 'normal') expect(q.speed, q.id).toBeLessThanOrEqual(maxSpeed(q.temp_c));
    }
    expect(by('knead').time_s).toBeLessThanOrEqual(LIMITS.kneadMaxS);
  });

  it('nehmen die Werte aus der Anleitung', () => {
    expect(by('onion')).toMatchObject({ speed: 6, time_s: 7, info: { g: 70 } }); // S. 34
    expect(by('soup')).toMatchObject({ speed: 9, time_s: 45, info: { g: 400 } }); // S. 35
    expect(by('knead')).toMatchObject({ mode: 'knead', time_s: 90 }); // S. 35
    expect(by('steam')).toMatchObject({ mode: 'steam', time_s: 900, info: { g: 400, water: 500 } }); // S. 36, 21
  });

  it('starten nicht einfach so, solange zu wenig im Topf ist', () => {
    for (const q of QUICK) expect(lacking(q, 0), q.id).toBe(q.min);
    expect(lacking(by('rinse'), 100)).toBe(400);
    expect(lacking(by('steam'), 300)).toBe(200);
    expect(lacking(by('rinse'), 495), 'die Waage darf etwas danebenliegen').toBe(0);
    expect(lacking(by('rinse'), -30), 'weniger als leer geht nicht').toBe(500);
    expect(lacking(by('onion'), 60), 'eine kleine Zwiebel').toBe(0);
    for (const q of QUICK) expect(q.goal ?? q.min, q.id).toBeGreaterThanOrEqual(q.min);
  });

  it('gelten eingestellt noch nicht als gestartet, angehalten aber schon', async () => {
    const link = new SimLink({ autoTick: false });
    await link.connect();
    await link.send({ kind: 'set', time_s: by('rinse').time_s, speed: 4 });
    expect(link.status.remainingS).toBe(30);
    expect(underway(link.status)).toBe(false);
    await link.send({ kind: 'start' });
    expect(underway(link.status)).toBe(true);
    link.tick(5);
    await link.send({ kind: 'pause' });
    expect(underway(link.status)).toBe(true);
    await link.send({ kind: 'stop' });
    expect(underway(link.status)).toBe(false);
  });

  it('zeigen den nächsten Handgriff', () => {
    expect(quickHand(by('rinse'), 0, true)).toBe('lid-off');
    expect(quickHand(by('rinse'), 200, false)).toBeNull();
    expect(quickHand(by('rinse'), 500, false)).toBe('lid-on');
    expect(quickHand(by('rinse'), 500, true)).toBeNull();
    expect(quickHand(by('steam'), 500, false)).toBe('basket');
    expect(quickHand(by('steam'), 900, false)).toBe('lid-on');
  });

  it('haben in jeder Sprache einen Hinweis ohne offene Platzhalter', () => {
    for (const l of LOCALES) for (const q of QUICK) expect(createI18n(l.code).t(`quick.${q.id}.info`, q.info), `${l.code} ${q.id}`).not.toMatch(/[{}]/);
  });
});

describe('Signaltöne', () => {
  it('nur „zu viel“ und „fertig“ haben einen Ton, und das Ende klingelt nicht doppelt', () => {
    const tone = new ToneOf();
    expect(tone.of('weigh', 0)).toBeNull();
    expect(tone.of('press_start', 0)).toBeNull();
    expect(tone.of('too_much', 0)).toBe('over');
    expect(tone.of('step_done', 10_000)).toBe('done');
    expect(tone.of('finished', 11_200)).toBeNull();
    expect(tone.of('step_done', 60_000)).toBe('done');
  });

  it('hat das System schon geklingelt, bleibt Pentolino still', () => {
    expect(ownTone('done', { shown: false, silent: false })).toBe('done');
    expect(ownTone('done', { shown: true, silent: false })).toBeNull();
    expect(ownTone('done', { shown: true, silent: true })).toBeNull();
    expect(ownTone('timer', { shown: true, silent: false })).toBeNull();
    expect(ownTone('timer', { shown: true, silent: true })).toBe('timer'); // die stille Meldung allein überhört man
    expect(ownTone(null, { shown: false, silent: false })).toBeNull();
  });

  const w = weighWindow(200);
  const run = (...points: [ms: number, g: number][]) => {
    const cue = new WeighCue();
    return points.map(([ms, g]) => cue.update(g, w, ms)).filter(Boolean);
  };

  it('„passt“ kommt einmal, auch wenn die Waage zittert', () => {
    expect(run([0, 0], [500, 90], [1000, 197], [1500, 195], [2000, 198], [2500, 201])).toEqual(['ok']);
  });

  it('„zu viel“ erst, wenn es liegen bleibt, und danach wieder „passt“', () => {
    expect(run([0, 0], [500, 260], [1000, 205])).toEqual(['ok']);
    expect(run([0, 0], [500, 260], [1000, 260], [2600, 260], [3000, 260], [5000, 210])).toEqual(['over', 'ok']);
  });

  it('meldet nicht, was beim Beginn schon dalag, aber jedes neue Mal', () => {
    expect(run([0, 200], [5000, 200])).toEqual([]);
    expect(run([0, 200], [500, 0], [1000, 200])).toEqual(['ok']);
  });

  it('Topf und Ton urteilen gleich wie die Koch-Engine', () => {
    expect([fillState(195, w), fillState(196, w), fillState(220, w), fillState(221, w)]).toEqual(['low', 'ok', 'ok', 'over']);
  });
});
