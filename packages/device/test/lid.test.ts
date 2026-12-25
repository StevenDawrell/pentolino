import { describe, expect, it } from 'vitest';
import { LidScale } from '../src/index';

const LID = 380;
const CUP = 55;

/** Waage mit Händen: Gewicht und Schalter ändern, dann `s` Sekunden im Takt der echten Abfrage messen. */
function kitchen(o: { closed?: boolean | undefined; raw?: number; tare?: boolean } = {}) {
  const scale = new LidScale();
  const k = {
    raw: o.raw ?? 0, closed: 'closed' in o ? o.closed : true as boolean | undefined, running: false, now: 0, g: 0, seen: [] as number[],
    wait(s = 1.5) {
      for (const end = k.now + s; k.now < end - 1e-9; k.now += 0.5) { k.g = scale.feed(k.raw, k.closed, k.running, k.now); k.seen.push(k.g); }
      return Math.round(k.g);
    },
    put(g: number, s?: number) { k.raw += g; return k.wait(s); },
    lidOff(g = LID) { k.closed = false; k.wait(1); return k.put(-g); },
    lidOn(g = LID) { k.put(g, 1); k.closed = true; return k.wait(); },
    tare() { scale.tare(); return k.wait(0.5); },
  };
  k.wait();
  if (o.tare !== false) k.tare();
  return k;
}

describe('Waage mit Deckel', () => {
  it('Deckel ab, einfüllen, Deckel drauf: es zählt nur der Inhalt', () => {
    const k = kitchen();
    expect(k.lidOff()).toBe(0);
    expect(k.put(500)).toBe(500);
    expect(k.lidOn()).toBe(500);
    expect(k.lidOff()).toBe(500);
    expect(k.put(-120), 'wirklich herausgenommen').toBe(380);
    expect(k.lidOn()).toBe(380);
    expect(Math.min(...k.seen), 'nie ein Ausschlag unter null').toBe(0);
  });

  it('beim zweiten Mal zuckt die Anzeige auch nicht, solange der Deckel nur aufliegt', () => {
    const k = kitchen();
    k.lidOff();
    k.put(500);
    k.lidOn();
    k.lidOff();
    k.seen = [];
    k.lidOn();
    expect(new Set(k.seen)).toEqual(new Set([500]));
  });

  it('eine Zutat, die so viel wiegt wie der Deckel, zählt trotzdem', () => {
    const k = kitchen();
    k.lidOff();
    expect(k.put(LID, 6)).toBe(LID);
    expect(k.lidOn()).toBe(LID);
  });

  it('auch wenn gleich danach der Deckel draufkommt', () => {
    const k = kitchen();
    k.lidOff();
    k.put(100);
    k.put(LID);
    expect(k.lidOn()).toBe(100 + LID);
  });

  it('beim Eingießen bleibt die Anzeige nicht hängen, wenn sie am Gewicht des Deckels vorbeikommt', () => {
    const k = kitchen();
    k.lidOff();
    k.seen = [];
    for (let g = 0; g < 500; g += 20) k.put(20, 0.5);
    expect(k.seen.map(Math.round)).toEqual(Array.from({ length: 25 }, (_, i) => (i + 1) * 20));
  });

  it('gleich nach dem Abnehmen eingefüllt: der gelernte Deckel hilft', () => {
    const k = kitchen();
    k.lidOff();
    k.lidOn();
    k.closed = false;
    k.wait(1);
    k.put(-LID, 0.5);
    k.put(100, 0.5);
    expect(k.put(100)).toBe(200);
  });

  it('meldet das Gerät den Schalter verspätet, stimmt das Gewicht trotzdem', () => {
    const k = kitchen();
    expect(k.put(-LID)).toBe(0);
    expect(k.put(250)).toBe(250);
    k.closed = false;
    expect(k.wait()).toBe(250);
    k.closed = true; // Hier kommt der Schalter vor dem Gewicht.
    k.wait(0.5);
    expect(k.put(LID)).toBe(250);
  });

  it('Messbecher ab, durch die Öffnung einfüllen, Messbecher drauf', () => {
    const k = kitchen();
    expect(k.put(-CUP)).toBe(0);
    expect(k.put(200)).toBe(200);
    expect(k.put(CUP)).toBe(200);
    k.put(-CUP - 2);
    expect(k.put(CUP - 1), 'auch wenn die Waage etwas zittert').toBeLessThan(205);
  });

  it('voller Dampfgaraufsatz: drauf, dämpfen, ab, und der Inhalt stimmt noch', () => {
    const k = kitchen();
    k.lidOff();
    k.put(1000);
    expect(k.lidOn(1600)).toBe(1000);
    k.running = true;
    for (let i = 0; i < 60; i++) k.put(-3, 0.5);
    k.running = false;
    k.wait();
    expect(k.lidOff(1570), 'das Essen verliert etwas Wasser').toBe(820);
    expect(k.lidOn()).toBe(820);
    expect(k.lidOff(), 'der normale Deckel danach').toBe(820);
  });

  it('Deckel mit Messbecher ab, ohne ihn wieder drauf', () => {
    const k = kitchen();
    k.lidOff(LID + CUP);
    k.put(300);
    expect(k.lidOn(LID)).toBe(300);
  });

  it('Tara ohne Deckel, mit Deckel und mit lose aufliegendem Deckel', () => {
    const k = kitchen();
    k.lidOff();
    k.put(300);
    expect(k.tare()).toBe(0);
    expect(k.put(50)).toBe(50);
    expect(k.lidOn()).toBe(50);
    expect(k.tare()).toBe(0);
    expect(k.lidOff()).toBe(0);
    k.put(LID, 6);
    k.tare();
    k.closed = true;
    expect(k.wait()).toBe(0);
  });

  it('verdampftes Wasser ist kein Messbecher, und der Deckel danach kein Essen', () => {
    const k = kitchen();
    k.lidOff();
    k.put(800);
    k.lidOn();
    k.running = true;
    for (let i = 0; i < 150; i++) k.put(-1 + (i % 2 ? 6 : -6), 0.5);
    k.running = false;
    expect(k.wait()).toBe(650);
    expect(k.lidOff()).toBe(650);
  });

  it('Deckel sofort nach dem Rühren ab, noch bevor die Waage ruht', () => {
    const k = kitchen();
    k.lidOff();
    k.put(600);
    k.lidOn();
    k.running = true;
    k.wait(5);
    k.running = false;
    k.closed = false;
    expect(k.put(-LID)).toBe(600);
  });

  it('der Topf ist weg: das bleibt zu sehen', () => {
    const k = kitchen();
    k.lidOff();
    k.put(200);
    expect(k.put(-1500)).toBe(-1300);
    expect(k.put(1500)).toBe(200);
  });

  it('ohne Deckel verbunden: Aufsetzen zählt nicht, Herausnehmen schon', () => {
    const k = kitchen({ closed: false });
    k.put(500);
    expect(k.put(-200)).toBe(300);
    expect(k.lidOn()).toBe(300);
  });

  it('verbunden, während der Deckel lose aufliegt', () => {
    const k = kitchen({ closed: false, raw: LID });
    expect(k.put(-LID)).toBe(0);
    expect(k.put(100)).toBe(100);
  });

  it('vor dem ersten Tara gilt, was das Gerät ohne Deckel anzeigt', () => {
    const k = kitchen({ raw: LID, tare: false });
    expect(k.lidOff()).toBe(0);
    expect(k.put(100)).toBe(100);
    const zeroedWithLid = kitchen({ tare: false });
    expect(zeroedWithLid.lidOff()).toBe(0);
    expect(zeroedWithLid.put(100)).toBe(100);
  });

  it('Deckel liegt schon länger auf und wird erst dann verriegelt', () => {
    const k = kitchen({ closed: false });
    k.put(500);
    k.put(LID, 8);
    k.closed = true;
    expect(k.wait(3)).toBe(500);
  });

  it('Schalter noch unbekannt', () => {
    const k = kitchen({ closed: undefined });
    expect(k.put(100)).toBe(100);
    k.closed = true;
    expect(k.wait()).toBe(100);
    expect(k.lidOff()).toBe(100);
  });
});
