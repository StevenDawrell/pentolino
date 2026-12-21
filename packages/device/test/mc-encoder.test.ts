import { describe, expect, it } from 'vitest';
import {
  decodeStatus,
  encodeFrame,
  encodeManualStart,
  encodePause,
  encodeStop,
  hexToBytes,
  mcChecksum,
  parseFrame,
} from '../src/index';

/** Am eigenen Gerät auf BLE fe01 mitgeschnitten. */
const LIVE_STATUS = '5AA5F060002D000800020700FFFFFFFF00000202020000030203010000050201000802020100090201000C02020000110203000000';
const LIVE_STATE = '5AA571600404000105020100';
const LIVE_ACK = '5AA5EA500128000A0002010101020101020201010302010105020101070201010802010109020101110201010B020101';

describe('mc-encoder: Prüfsumme', () => {
  it.each([LIVE_STATUS, LIVE_STATE, LIVE_ACK])('stimmt für %s', (hex) => {
    const bytes = hexToBytes(hex);
    expect(mcChecksum(bytes.slice(3))).toBe(bytes[2]);
    const { opcode, seq, tags } = parseFrame(hex);
    expect(encodeFrame({ opcode, seq, tags })).toBe(hex);
  });
});

describe('mc-encoder: Befehle', () => {
  it('Pause und Stopp', () => {
    expect(encodePause()).toBe('5AA510000104000105020102');
    expect(encodeStop()).toBe('5AA511000104000105020103');
  });

  it.each([
    [{ mode: 'manual', tempC: 80, speed: 2, reverse: false, timeS: 60 }, '5AA5D500011F000500020701FFFFFFFFFFFF03020301500002020200020102033C000005020101'],
    [{ mode: 'manual', tempC: 130, speed: 10, reverse: true, timeS: 5400 }, '5AA50100011F000500020701FFFFFFFFFFFF030203018200020202010A01020318150005020101'],
    [{ mode: 'manual', tempC: 0, speed: 3, reverse: false, timeS: 0 }, '5AA54B00011F000500020701FFFFFFFFFFFF030203010000020202000301020300000105020101'],
    [{ mode: 'knead', tempC: 0, speed: 0, reverse: false, timeS: 90 }, '5AA5A200011F000500020702FFFFFFFFFFFF03020301000002020200000102035A000005020101'],
    [{ mode: 'steam', tempC: 120, speed: 1, reverse: false, timeS: 1200 }, '5AA57600011F000500020703FFFFFFFFFFFF0302030178000202020001010203B0040005020101'],
  ] as const)('manueller Start %o', (input, expected) => {
    expect(encodeManualStart(input)).toBe(expected);
  });

  it('weist unzulässige Werte ab', () => {
    const ok = { mode: 'manual', tempC: 80, speed: 2, reverse: false, timeS: 60 } as const;
    expect(() => encodeManualStart({ ...ok, tempC: 131 })).toThrow(RangeError);
    expect(() => encodeManualStart({ ...ok, tempC: 20 })).toThrow(RangeError);
    expect(() => encodeManualStart({ ...ok, speed: 11 })).toThrow(RangeError);
    expect(() => encodeManualStart({ ...ok, speed: 1.5 })).toThrow(RangeError);
    expect(() => encodeManualStart({ ...ok, timeS: 5401 })).toThrow(RangeError);
    expect(() => encodeManualStart({ ...ok, timeS: NaN })).toThrow(RangeError);
  });
});

describe('mc-protocol: Quittungen', () => {
  it('deutet eine Quittung nicht als Status', () => {
    // Sonst würde das Quittungsbyte 01 als „Pause, Deckel zu, Fehler 1" gelesen.
    const s = decodeStatus(LIVE_ACK);
    expect(s.state).toBeUndefined();
    expect(s.lidClosed).toBeUndefined();
    expect(s.errCode).toBeUndefined();
  });

  it('liest den Live-Status (Opcode 0x60) weiterhin', () => {
    expect(decodeStatus(LIVE_STATUS).state).toBe(0);
    expect(decodeStatus(LIVE_STATE).state).toBe(0);
  });
});
