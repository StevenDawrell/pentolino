import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CookView } from '@pentolino/cook';
import type { DeviceStatus } from '@pentolino/device';
import { createI18n } from '@pentolino/i18n';
import { Joiner, Watch, type Live } from '../src/live';

const idle: DeviceStatus = {
  connected: true, transport: 'ble', lidClosed: true, cupOn: null, scaleG: 0, tempC: 24, targetTempC: null, speed: 0, turbo: false,
  reverse: false, mode: 'normal', running: false, timerS: 0, remainingS: 0, error: null, clockS: 0,
};
const steam = (p: Partial<CookView> = {}, s: Partial<DeviceStatus> = {}): CookView => ({
  index: 2, total: 7, kind: 'machine', phase: 'running', step: { type: 'steam', time_s: 1500 } as unknown as CookView['step'], progress: 0, measurable: false,
  returned: false, canBack: true, factor: 1, servings: 2, contentG: 0, prep: [], upcoming: [], remainingS: 420,
  status: { ...idle, running: true, mode: 'steam', tempC: 120, timerS: 1500, remainingS: 420, ...s }, ...p,
});

let shown: (Live | null)[];
let told: string[];
let watch: Watch;
let scale: number;
const cook = (v: CookView | null, status: DeviceStatus = v?.status ?? idle) => watch.update({ cook: v, status, recipe: 'Testgemüse' });
const hand = (s: Partial<DeviceStatus>) => cook(null, { ...idle, ...s });
const last = () => shown.at(-1);

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  shown = [];
  told = [];
  scale = 1;
  const i18n = createI18n('de');
  watch = new Watch({ i18n: () => i18n, show: (l) => shown.push(l), tell: (t) => told.push(t), scale: () => scale });
});
afterEach(() => vi.useRealTimers());

describe('Status beim Kochen', () => {
  it('zeigt Schritt, Restzeit und Ende', () => {
    cook(steam());
    expect(last()).toMatchObject({ title: 'Dampfgaren · noch 7 min', text: 'Schritt 3 von 7 · Testgemüse', minutes: 7, percent: 70, endsAt: 1_420_000 });
  });

  it('meldet sich nur, wenn sich etwas ändert', () => {
    for (let left = 420; left > 300; left--) {
      cook(steam({ remainingS: left }));
      vi.advanceTimersByTime(1000);
    }
    expect(shown.map((l) => l?.minutes)).toEqual([7, 7, 6, 6]); // je Minute, dazu rückt der Balken auf 75 und 80 %
  });

  it('sagt „gleich fertig“, statt bei 1 min stehen zu bleiben', () => {
    cook(steam({ remainingS: 25 }));
    expect(last()?.title).toBe('Dampfgaren · gleich fertig');
  });

  it('zählt beim Aufheizen nicht herunter', () => {
    cook(steam({ heating: true, remainingS: 1500 }, { tempC: 86 }));
    expect(last()).toEqual({ title: 'Dampfgaren', text: '86 °C · heizt auf', short: '86 °C', percent: undefined });
  });

  it('verspricht im Zeitraffer kein Ende', () => {
    scale = 10;
    cook(steam());
    expect(last()?.minutes).toBe(7);
    expect(last()?.endsAt).toBeUndefined();
  });

  it('nennt, worauf es wartet', () => {
    cook(steam({ phase: 'armed' }));
    expect(last()?.text).toBe('Drücke jetzt die blinkende Start-Taste am Gerät.');
    cook(steam({ phase: 'paused' }, { running: false }));
    expect(last()?.text).toBe('Angehalten');
    cook(steam({ kind: 'weigh', phase: 'filling', target: 200, ingredient: { id: 'z', name: 'Zwiebeln', unit: 'g', scaled: 200 } as unknown as CookView['ingredient'] }));
    expect(last()?.title).toBe('200 g Zwiebeln');
  });

  it('bleibt nach dem Ende noch kurz stehen, damit die Ansage durchkommt', () => {
    cook(steam());
    cook(steam({ phase: 'finished' }));
    expect(last()?.title).toBe('Testgemüse');
    vi.advanceTimersByTime(35_000);
    expect(last()).toBeNull();
  });

  it('verschwindet beim Beenden sofort', () => {
    cook(steam());
    cook(null);
    expect(last()).toBeNull();
    expect(told).toEqual([]);
  });

  it('gibt nach 30 min ohne Zutun auf und kommt beim Weiterkochen wieder', () => {
    cook(steam({ phase: 'ready' }, { running: false }));
    vi.advanceTimersByTime(31 * 60_000);
    expect(last()).toBeNull();
    cook(steam());
    expect(last()?.minutes).toBe(7);
  });

  it('erneuert das Lebenszeichen, auch wenn sich nichts ändert', () => {
    cook(steam({ phase: 'ready' }, { running: false }));
    vi.advanceTimersByTime(6 * 60_000);
    expect(shown.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Ohne Rezept', () => {
  it('meldet das Ende der Zeit', () => {
    for (const remainingS of [3, 2, 1]) hand({ running: true, timerS: 300, remainingS, tempC: 100, speed: 1 });
    expect(last()).toMatchObject({ title: 'Compact · gleich fertig', text: '100 °C · Stufe 1' });
    hand({});
    expect(told).toEqual(['Fertig. Die Zeit ist um.']);
  });

  it('schweigt, wenn man selbst stoppt', () => {
    hand({ running: true, timerS: 300, remainingS: 200 });
    hand({});
    expect(told).toEqual([]);
    expect(last()).toBeNull();
  });

  it('hält beim Pausieren den Status', () => {
    hand({ running: true, timerS: 300, remainingS: 200 });
    hand({ timerS: 300, remainingS: 200 });
    expect(last()).toMatchObject({ title: 'Compact', text: 'Angehalten' });
  });
});

describe('Störungen', () => {
  it('meldet eine verlorene Verbindung nach 15 s und wenn sie wieder da ist', () => {
    cook(steam());
    const off = { connected: false, error: 'link_lost' as const };
    cook(steam({}, off));
    vi.advanceTimersByTime(10_000);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(20_000);
    expect(told).toEqual(['Keine Verbindung zum Compact. Ich versuche es weiter.']);
    cook(steam());
    expect(told[1]).toBe('Wieder mit dem Compact verbunden.');
  });

  it('übergeht kurze Aussetzer', () => {
    cook(steam());
    cook(steam({}, { connected: false, error: 'link_lost' }));
    vi.advanceTimersByTime(5000);
    cook(steam());
    expect(told).toEqual([]);
  });

  it('meldet einen Gerätefehler einmal', () => {
    cook(steam());
    cook(steam({}, { error: 'dry' }));
    cook(steam({}, { error: 'dry' }));
    expect(told).toHaveLength(1);
  });
});

describe('Joiner', () => {
  it('fügt zusammen, was kurz nacheinander kommt', () => {
    const j = new Joiner();
    expect(j.add('Fertig.', 0)).toEqual({ text: 'Fertig.', silent: false });
    expect(j.add('Jetzt Zwiebeln.', 3000)).toEqual({ text: 'Fertig. Jetzt Zwiebeln.', silent: true });
    expect(j.add('Deckel zu.', 60_000)).toEqual({ text: 'Deckel zu.', silent: false });
    j.clear();
    expect(j.add('Start.', 61_000)).toEqual({ text: 'Start.', silent: false });
  });
});
