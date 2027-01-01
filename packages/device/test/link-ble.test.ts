import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BleLink, MC_TAG, McFrameReader, bytesToHex, encodeFrame, encodeRead, hexToBytes, parseFrame, type BlePort } from '../src/index';

/** Mitschnitte vom eigenen Gerät, 2026-12-21 (BLE fe01). */
const IDLE = '5AA50660002D000800020700FFFFFFFF00000202020000030203010000050201000802020115090201010C02020000110203000000';
const RUNNING = '5AA52C60002D000800020701FFFFFFFF00000202020001030203010000050201020802020114090201010C02020000110203230000';
const WEIGHT = '5AA56C600F0900010702060000E7FFFFFF';
const PAUSED = '5AA5A61A7E04000105020101';
const STOPPED = '5AA5DC1A7F150004110203000000020202000005020100010203000000';
/** Dem Gerät fehlte hier ein Byte (A5). */
const BROKEN = '5ACE1A72060001110203250000';

const bytes = (hex: string) => Uint8Array.from(hexToBytes(hex));

/** Verhält sich wie das gemessene Gerät: quittiert, startet aber erst per Taste. */
class FakeCompact implements BlePort {
  readonly name = 'MCCompact-TEST';
  readonly sent: string[] = [];
  opens = 0;
  mute = false;
  failOpen = false;
  /** Antwort auf eine neue Stufe im Lauf. */
  speed: 'ok' | 'rejected' | 'ignored' = 'ignored';
  onData?: (d: Uint8Array) => void;
  onClose?: () => void;
  async open() {
    this.opens++;
    if (this.failOpen) throw new Error('außer Reichweite');
    return { firmware: 'v2.1.07', hardware: 'v2158' };
  }
  close() {}
  /** Gewicht auf der Waage, wie in WEIGHT als Gramm mit Vorzeichen. */
  grams = -25;
  async write(d: Uint8Array) {
    const hex = bytesToHex(d);
    const f = parseFrame(hex);
    if (f.opcode === 0x20) return this.say(this.grams === -25 ? WEIGHT : encodeFrame({ opcode: 0x0f, seq: 9, tags: [{ tag: MC_TAG.SCALE_WEIGHT, value: [0, 0, ...[0, 8, 16, 24].map((n) => (this.grams >> n) & 255)] }] }));
    this.sent.push(hex);
    if (this.mute) return;
    this.say(encodeFrame({ opcode: 0x40, seq: f.seq, tags: f.tags.map(({ tag }) => ({ tag, value: [this.running && this.speed === 'rejected' ? 1 : 0] })) }));
    if (this.speed === 'ok' && this.running && f.tags.length > 1) this.say(encodeFrame({ opcode: 0x1a, seq: 3, tags: f.tags.filter((t) => t.tag === 0x0202) }));
    const state = f.tags.find((t) => t.tag === 0x0205)?.value[0];
    if (state === 2) this.say(PAUSED);
    if (state === 3) this.say(STOPPED);
  }
  running = false;
  say(hex: string) {
    if (hex === RUNNING) this.running = true;
    if (hex === PAUSED || hex === STOPPED) this.running = false;
    this.onData?.(bytes(hex));
  }
}

let dev: FakeCompact;
let link: BleLink;
beforeEach(async () => {
  vi.useFakeTimers();
  dev = new FakeCompact();
  link = new BleLink(dev);
  await link.connect();
  dev.say(IDLE);
});
afterEach(async () => {
  await link.disconnect();
  vi.useRealTimers();
});

describe('BleLink', () => {
  it('zeigt Gerätedaten und den mitgeschnittenen Ruhezustand', () => {
    expect(link.info).toMatchObject({ name: 'MCCompact-TEST', firmware: 'v2.1.07', transport: 'ble' });
    expect(link.status).toMatchObject({ connected: true, running: false, tempC: 21, lidClosed: true });
  });

  it('rechnet den Deckel aus der Waage heraus', async () => {
    const lid = (on: number) => dev.say(encodeFrame({ opcode: 0x1a, seq: 4, tags: [{ tag: MC_TAG.LID, value: [on] }] }));
    await vi.advanceTimersByTimeAsync(1500);
    await link.send({ kind: 'tare' });
    lid(0);
    dev.grams -= 410;
    await vi.advanceTimersByTimeAsync(2000);
    expect(link.status).toMatchObject({ lidClosed: false, scaleG: 0 });
    dev.grams += 300;
    await vi.advanceTimersByTimeAsync(2000);
    expect(link.status.scaleG).toBe(300);
    dev.grams += 410;
    await vi.advanceTimersByTimeAsync(1000);
    lid(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(link.status).toMatchObject({ lidClosed: true, scaleG: 300 });
  });

  it('fragt die Waage ab und rechnet Tara selbst', async () => {
    await vi.advanceTimersByTimeAsync(500);
    expect(link.status.scaleG).toBe(-25);
    await link.send({ kind: 'tare' });
    expect(link.status.scaleG).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(link.status.scaleG).toBe(0);
    expect(dev.sent).toEqual([]);
  });

  it('Tara gleich nach dem Verbinden wartet auf das erste Gewicht, statt von 0 auszugehen', async () => {
    await link.send({ kind: 'tare' });
    expect(link.status.scaleG).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(link.status.scaleG).toBe(0); // vorher: −25
  });

  it('Tara hängt nicht, wenn sich die Waage nie meldet', async () => {
    vi.spyOn(dev, 'write').mockResolvedValue();
    const r = link.send({ kind: 'tare' });
    await vi.advanceTimersByTimeAsync(2000);
    expect(await r).toEqual({ ok: true });
  });

  it('Start überträgt die Werte und wartet auf die Taste am Gerät', async () => {
    await link.send({ kind: 'set', temp_c: null, speed: 1, reverse: false, time_s: 10 });
    expect(await link.send({ kind: 'start' })).toEqual({ ok: true, confirm: true });
    // Genau dieser Inhalt ließ am echten Gerät „10 s, Stufe 1“ erscheinen und die Taste blinken.
    expect(dev.sent[0]!.slice(10)).toBe('1F000500020701FFFFFFFFFFFF03020301000002020200010102030A000005020101');
    expect(link.status).toMatchObject({ awaitingStart: true, running: false });
    dev.say(RUNNING);
    expect(link.status).toMatchObject({ awaitingStart: false, running: true, speed: 1, remainingS: 35 });
  });

  it('Pause und Stopp kommen an; Fortsetzen geht am Gerät', async () => {
    dev.say(RUNNING);
    expect(await link.send({ kind: 'pause' })).toEqual({ ok: true });
    expect(link.status.running).toBe(false);
    dev.say(RUNNING);
    expect(await link.send({ kind: 'stop' })).toEqual({ ok: true });
    expect(link.status).toMatchObject({ running: false, remainingS: 0, speed: 0 });
  });

  it('Stopp gilt auch, wenn der Start davor noch nicht quittiert ist', async () => {
    await link.send({ kind: 'set', temp_c: 90, speed: 1, time_s: 60 });
    const start = link.send({ kind: 'start' });
    const stop = link.send({ kind: 'stop' });
    expect([(await start).ok, (await stop).ok]).toEqual([true, true]);
    expect(link.status.awaitingStart).toBe(false);
  });

  it('nimmt für Dampfgaren und Kneten die festen Werte der Programme', async () => {
    await link.send({ kind: 'set', mode: 'steam', temp_c: null, speed: 0, time_s: 1200 });
    await link.send({ kind: 'start' });
    expect(dev.sent.at(-1)!.slice(10)).toBe('1F000500020703FFFFFFFFFFFF0302030178000202020001010203B0040005020101');
    await link.send({ kind: 'set', mode: 'knead', time_s: 90 });
    await link.send({ kind: 'start' });
    expect(parseFrame(dev.sent.at(-1)!).tags[2]!.value).toEqual([0, 4]);
    expect(link.status.mode).toBe('knead'); // für „Manuell“, wenn man die Seite dazwischen verlässt
  });

  it('lässt Kneten nie länger laufen, als das Programm am Gerät darf', async () => {
    const timeOf = async (time_s: number) => {
      await link.send({ kind: 'set', mode: 'knead', time_s });
      await link.send({ kind: 'start' });
      const [lo, hi] = parseFrame(dev.sent.at(-1)!).tags.find((t) => t.tag === MC_TAG.SET_TIME)!.value;
      return lo! + 256 * hi!;
    };
    expect(await timeOf(60)).toBe(60);
    expect(await timeOf(1200)).toBe(90);
  });

  it('sendet Stopp ein zweites Mal, wenn keine Quittung kommt, und sagt dann die Wahrheit', async () => {
    dev.mute = true;
    const r = link.send({ kind: 'stop' });
    await vi.advanceTimersByTimeAsync(4100);
    expect(await r).toEqual({ ok: false, reason: 'timeout' });
    expect(dev.sent).toHaveLength(2);
  });

  it('liest die Waage im Takt der Meldungen, wenn der Browser im Hintergrund die Zeitgeber bremst', async () => {
    const write = vi.spyOn(dev, 'write');
    dev.say(RUNNING);
    expect(write).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 1000); // die Zeit vergeht, aber kein Zeitgeber läuft
    dev.say(RUNNING);
    dev.say(RUNNING);
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('verspricht nichts, was das Gerät nicht kann', async () => {
    dev.say(RUNNING);
    expect(await link.send({ kind: 'set', temp_c: 50 })).toEqual({ ok: false, reason: 'unsupported' });
    expect(await link.send({ kind: 'set', speed: 2, time_s: 90 })).toEqual({ ok: false, reason: 'unsupported' });
    expect(dev.sent).toEqual([]);
  });

  it('merkt, wenn das Gerät nicht mehr auf die Start-Taste wartet, und überträgt dann neu', async () => {
    await link.send({ kind: 'set', temp_c: null, speed: 1, reverse: false, time_s: 60 });
    await link.send({ kind: 'start' });
    dev.say(RUNNING);
    await link.send({ kind: 'pause' });
    await link.send({ kind: 'set', speed: 2 });
    await link.send({ kind: 'start' });
    expect(link.status.awaitingStart).toBe(true);
    dev.say('5AA58D11670400010E0201FF'); // Mitschnitt, 10 s nach der Übertragung
    expect(link.status.awaitingStart).toBe(false);
    const n = dev.sent.length;
    await link.send({ kind: 'start' });
    expect(dev.sent).toHaveLength(n + 1);
    expect(link.status.awaitingStart).toBe(true);
  });

  it('läuft nach einer Pause mit geänderter Stufe nur die Restzeit weiter', async () => {
    await link.send({ kind: 'set', temp_c: null, speed: 1, reverse: false, time_s: 60 });
    await link.send({ kind: 'start' });
    dev.say(RUNNING);
    await link.send({ kind: 'pause' });
    await link.send({ kind: 'set', speed: 2 });
    await link.send({ kind: 'start' });
    expect(parseFrame(dev.sent.at(-1)!).tags[3]!.value).toEqual([35, 0, 0]);
    await link.send({ kind: 'set', time_s: 90 });
    await link.send({ kind: 'start' });
    expect(parseFrame(dev.sent.at(-1)!).tags[3]!.value).toEqual([90, 0, 0]);
  });

  it('sendet nur, was das Gerät laut Anleitung wirklich ausführt', async () => {
    const start = async (v: object) => {
      await link.send({ kind: 'set', temp_c: null, reverse: false, ...v });
      const r = await link.send({ kind: 'start' });
      return { r, tags: parseFrame(dev.sent.at(-1)!).tags };
    };
    const hot = await start({ temp_c: 100, speed: 5, time_s: 60 });
    expect(hot.tags[2]!.value).toEqual([0, 3]);
    expect(hot.r).toMatchObject({ ok: true, clamped: { field: 'speed', to: 3 } });
    expect((await start({ reverse: true, speed: 4, time_s: 60 })).tags[2]!.value).toEqual([1, 3]);
    expect((await start({ speed: 8, time_s: 1200 })).tags[3]!.value).toEqual([0x58, 0x02, 0]);
    const cold = await start({ speed: 6, time_s: 1200 });
    expect(cold.tags[2]!.value).toEqual([0, 6]);
    expect(cold.r).toEqual({ ok: true, confirm: true });
  });

  it('erkennt Drücken und Loslassen der Turbo-Taste (Mitschnitt vom Gerät)', () => {
    dev.say('5AA5DC1A980E000200020706FFFFFFFF000005020107');
    expect(link.status).toMatchObject({ turbo: true, running: true });
    dev.say('5AA5F41E9B14000300020701FFFFFFFF000011020300000005020100');
    expect(link.status).toMatchObject({ turbo: false, running: false });
  });

  it('schneidet auf Wunsch mit', async () => {
    const seen: string[] = [];
    const d = new FakeCompact();
    const l = new BleLink(d, { onTraffic: (dir, text) => seen.push(dir + text) });
    await l.connect();
    await l.send({ kind: 'stop' });
    await l.disconnect();
    expect(seen[0]).toBe('#verbunden, Firmware v2.1.07');
    expect(seen.slice(1).map((x) => x[0])).toEqual(['>', '<', '<', '#']);
    expect(seen[1]).toBe('>' + d.sent[0]);
  });

  it('überlässt Turbo der Taste am Gerät', async () => {
    expect(await link.send({ kind: 'turbo', time_s: 2 })).toEqual({ ok: true, confirm: true });
    expect(dev.sent).toHaveLength(0);
  });

  it('meldet Störungen des Geräts und nimmt sie wieder zurück', () => {
    const err = (code: number) => dev.say(encodeFrame({ opcode: 0x10, seq: 1, tags: [{ tag: 0x020b, value: [code] }] }));
    for (const [code, name] of [[1, 'sensor'], [2, 'bowl'], [3, 'motor_hot'], [4, 'bowl_hot'], [5, 'power'], [6, 'dry'], [9, 'fault'], [0, null]] as const) {
      err(code);
      expect(link.status.error).toBe(name);
    }
  });

  it('verbindet nach einem Abbruch selbst neu', async () => {
    dev.failOpen = true;
    dev.onClose?.();
    expect(link.status).toMatchObject({ connected: false, error: 'link_lost' });
    await vi.advanceTimersByTimeAsync(1000);
    dev.failOpen = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(dev.opens).toBe(3);
    expect(link.status.connected).toBe(true);
  });
});

describe('McFrameReader', () => {
  it('setzt Stücke zusammen und trennt mehrere Rahmen', () => {
    const r = new McFrameReader();
    const all = hexToBytes(IDLE + WEIGHT);
    expect(r.push(all.slice(0, 20))).toEqual([]);
    expect(r.push(all.slice(20)).map((f) => f.tags.length)).toEqual([8, 1]);
  });
  it('übergeht beschädigte Rahmen und findet den nächsten', () => {
    const r = new McFrameReader();
    expect(r.push(hexToBytes(BROKEN + PAUSED))).toHaveLength(1);
    expect(r.push(hexToBytes(IDLE.slice(0, 30) + PAUSED))).toHaveLength(1);
    expect(r.push(hexToBytes(PAUSED.replace('A6', 'A7') + PAUSED))).toHaveLength(1);
  });
  it('Leseanfrage wie am Gerät erprobt', () => expect(encodeRead(0x0207, 15)).toBe('5AA53B200F0200010702'));
});
