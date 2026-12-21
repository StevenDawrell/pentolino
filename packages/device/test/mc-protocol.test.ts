import { describe, expect, it } from 'vitest';
import {
  applyMcStatus,
  decodeStatus,
  encodeFrame,
  extractMainHex,
  parseFrame,
  MC_TAG,
} from '../src/index';
import { offlineStatus } from '../src/wire';

/** Selbst gebauter Rahmen: 90 °C Soll, 60 °C Ist, Stufe 3 im Linkslauf, 120 s. Nur Zustand und Restzeit wechseln. */
const frame = (state: number, tick: number) => encodeFrame({
  opcode: 0x10, seq: 1, tags: [
    { tag: MC_TAG.MODE, value: [1, 0, 0, 0, 0, 0, 0] },
    { tag: MC_TAG.SET_TIME, value: [120, 0, 0] },
    { tag: MC_TAG.MONITOR, value: [1, 3] },
    { tag: MC_TAG.TEMPERATURE, value: [1, 90, 0] },
    { tag: MC_TAG.STATE, value: [state] },
    { tag: MC_TAG.NTC_TEMPERATURE, value: [1, 60, 0] },
    { tag: MC_TAG.LID, value: [1] },
    { tag: MC_TAG.TICK_TIME, value: [tick, 0] },
    { tag: MC_TAG.ERR, value: [0] },
  ],
});
const START = frame(2, 100);
const PAUSE = frame(1, 70);
const STOP = frame(5, 50);

describe('mc-protocol: Rahmen zerlegen', () => {
  it('erkennt Magic und Kopf des Start-Rahmens', () => {
    const f = parseFrame(START);
    expect(f.magicOk).toBe(true);
    expect(f.payloadLen).toBe(START.length / 2 - 8); // ohne 8 Byte Kopf
    expect(f.opcode).toBe(0x10);
    // Alle erwarteten Tags vorhanden
    const tags = f.tags.map((t) => t.tag);
    expect(tags).toContain(MC_TAG.MODE);
    expect(tags).toContain(MC_TAG.TEMPERATURE);
    expect(tags).toContain(MC_TAG.STATE);
    expect(tags).toContain(MC_TAG.TICK_TIME);
  });

  it('weist fremde/kaputte Rahmen ab', () => {
    expect(parseFrame('deadbeef').magicOk).toBe(false);
    expect(parseFrame('').magicOk).toBe(false);
    expect(decodeStatus('nonsense').state).toBeUndefined();
  });

  it('liest den JSON-Umschlag {"main":…}', () => {
    const wrapped = JSON.stringify({ main: START, footer: '' });
    expect(extractMainHex(wrapped)).toBe(START);
    expect(decodeStatus(wrapped).targetTempC).toBe(90);
  });
});

describe('mc-protocol: Statusfelder dekodieren', () => {
  it('Start: läuft, 90 °C Soll, Zeit 120 s, Deckel zu', () => {
    const s = decodeStatus(START);
    expect(s.state).toBe(0x02);
    expect(s.running).toBe(true);
    expect(s.paused).toBe(false);
    expect(s.stopped).toBe(false);
    expect(s.targetTempC).toBe(90);
    expect(s.currentTempC).toBe(60);
    expect(s.setTimeS).toBe(120);
    expect(s.tickS).toBe(100);
    expect(s.speedRaw).toBe(3);
    expect(s.reverse).toBe(true);
    expect(s.lidClosed).toBe(true);
    expect(s.errCode).toBe(0);
  });

  it('Pause: State 0x01, Tick 70', () => {
    const s = decodeStatus(PAUSE);
    expect(s.state).toBe(0x01);
    expect(s.paused).toBe(true);
    expect(s.running).toBe(false);
    expect(s.tickS).toBe(70);
  });

  it('Stopp: State 0x05, Tick 50', () => {
    const s = decodeStatus(STOP);
    expect(s.state).toBe(0x05);
    expect(s.stopped).toBe(true);
    expect(s.running).toBe(false);
    expect(s.tickS).toBe(50);
  });
});

describe('mc-protocol: Überlagerung auf DeviceStatus', () => {
  it('speist die App-Anzeige aus dem Start-Rahmen', () => {
    const s = applyMcStatus(offlineStatus(), decodeStatus(START));
    expect(s.connected).toBe(true);
    expect(s.running).toBe(true);
    expect(s.tempC).toBe(60);
    expect(s.targetTempC).toBe(90);
    expect(s.lidClosed).toBe(true);
    expect(s.timerS).toBe(120);
  });

  it('Stopp-Rahmen zeigt „läuft nicht"', () => {
    const s = applyMcStatus(offlineStatus(), decodeStatus(STOP));
    expect(s.running).toBe(false);
    expect(s.connected).toBe(true);
  });
});
