import { describe, expect, it } from 'vitest';
import { SimLink, SimulatedCompact } from '../src/index';

describe('Simulator', () => {
  it('wiegt mit Tara', () => {
    const s = new SimulatedCompact();
    s.addContent(300);
    s.command({ kind: 'tare' });
    s.addContent(125);
    expect(s.status().scaleG).toBe(125);
  });

  it('heizt einen Liter Wasser in plausibler Zeit auf 100 °C', () => {
    const s = new SimulatedCompact();
    s.addContent(1000);
    s.command({ kind: 'set', temp_c: 100, time_s: 1800, speed: 1 });
    s.command({ kind: 'start' });
    let t = 0;
    while (s.status().tempC < 99 && t < 1800) { s.advance(5); t += 5; }
    expect(t).toBeGreaterThan(5 * 60);
    expect(t).toBeLessThan(10 * 60);
  });

  it('verdampft beim Kochen ohne Messbecher deutlich mehr als mit', () => {
    const run = (cup: boolean) => {
      const s = new SimulatedCompact({ ambientC: 95 });
      s.addContent(1000);
      s.setCup(cup);
      s.command({ kind: 'set', temp_c: 100, time_s: 600, speed: 1 });
      s.command({ kind: 'start' });
      s.advance(600);
      return 1000 - s.trueContentG;
    };
    expect(run(false)).toBeGreaterThan(150);
    expect(run(true)).toBeLessThan(run(false) / 2);
  });

  it('begrenzt die Stufe bei heißem Inhalt auf 6 und sperrt Turbo', () => {
    const s = new SimulatedCompact({ ambientC: 80 });
    s.addContent(800);
    expect(s.command({ kind: 'set', speed: 9, time_s: 30 })).toEqual({ ok: true, clamped: { field: 'speed', to: 6 } });
    s.command({ kind: 'start' });
    expect(s.status().speed).toBe(6);
    expect(s.command({ kind: 'turbo', time_s: 2 })).toEqual({ ok: false, reason: 'turbo_hot' });
  });

  it('startet nicht mit offenem Deckel und stoppt, wenn er aufgeht', () => {
    const s = new SimulatedCompact();
    s.setLid(false);
    expect(s.command({ kind: 'start' })).toEqual({ ok: false, reason: 'lid_open' });
    s.setLid(true);
    s.command({ kind: 'set', speed: 3, time_s: 60 });
    s.command({ kind: 'start' });
    s.setLid(false);
    expect(s.status()).toMatchObject({ running: false, speed: 0, error: 'lid_open' });
  });

  it('läuft die eingestellte Zeit und hält dann an', () => {
    const s = new SimulatedCompact();
    s.command({ kind: 'set', speed: 2, time_s: 90 });
    s.command({ kind: 'start' });
    s.advance(89);
    expect(s.status().running).toBe(true);
    s.advance(2);
    expect(s.status()).toMatchObject({ running: false, remainingS: 0, speed: 0 });
  });

  it('lehnt Werte außerhalb der Gerätegrenzen ab', () => {
    const s = new SimulatedCompact();
    expect(s.command({ kind: 'set', temp_c: 140 })).toEqual({ ok: false, reason: 'out_of_range' });
    expect(s.command({ kind: 'set', time_s: 6000 })).toEqual({ ok: false, reason: 'out_of_range' });
    expect(s.command({ kind: 'turbo', time_s: 20 })).toEqual({ ok: false, reason: 'out_of_range' });
  });

  it('meldet Stammdaten erst nach dem Verbinden', async () => {
    const l = new SimLink({ autoTick: false });
    expect(l.info).toBeNull();
    await l.connect();
    expect(l.info).toMatchObject({ name: expect.stringMatching(/^MCCompact/), model: 'SMCC 1100 A1', transport: 'sim' });
  });
});
