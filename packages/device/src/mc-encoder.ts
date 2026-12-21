/**
 * Rahmen für den Monsieur Cuisine compact bauen, plattformneutral.
 *
 * Am echten Gerät bestätigt (Bluetooth `fe02`): Stopp und Pause wirken sofort. Ein Start
 * überträgt nur die Werte; losgehen muss es per Start/Stopp-Taste am Gerät.
 */
import { LIMITS } from '@pentolino/recipe';
import { bytesToHex, MC_TAG, type McTlv } from './mc-protocol';

/** Opcode-Byte = ack << 6 | request << 4 (Bit 7 = Verschlüsselung, immer 0). */
export const MC_OPCODE = {
  /** App → Gerät: Befehl. */
  WRITE: 0x00,
  /** App → Gerät: einen Wert abfragen. */
  READ: 0x20,
  /** Gerät → App: unaufgeforderter Status. */
  NOTIFY: 0x10,
  /** Quittung auf WRITE. */
  WRITE_ACK: 0x40,
  /** Quittung auf NOTIFY. */
  NOTIFY_ACK: 0x50,
  /** Antwort auf Lesen; so kommt der Status auf BLE `fe00`. */
  READ_RESPONSE: 0x60,
} as const;

/** Zustandscodes der BEFEHLS-Richtung. Nicht mit `MC_STATE` (Status) verwechseln! */
export const MC_COMMAND_STATE = { START: 1, PAUSE: 2, STOP: 3 } as const;

/** Kochmodus-Byte der manuellen Programme. */
export const MC_COMMAND_MODE = { manual: 1, knead: 2, steam: 3, roast: 4 } as const;

export interface McFrameInput {
  opcode: number;
  seq: number;
  tags: readonly McTlv[];
}

export interface McManualStart {
  mode: keyof typeof MC_COMMAND_MODE;
  /** Soll-Temperatur in °C; 0 = ohne Heizen. */
  tempC: number;
  /** Stufe, 1:1 wie in der App; 0 = steht. */
  speed: number;
  reverse: boolean;
  /** Laufzeit in s; 0 = ohne Vorgabe, das Gerät zählt hoch. */
  timeS: number;
}

/** Ganzzahl → `size` Bytes little-endian; wirft, statt still abzuschneiden. */
function leBytes(value: number, size: number): number[] {
  if (!Number.isInteger(value) || value < 0 || value >= 2 ** (8 * size)) {
    throw new RangeError(`Wert ${value} passt nicht in ${size} Byte`);
  }
  return Array.from({ length: size }, (_, i) => Math.floor(value / 2 ** (8 * i)) % 256);
}

function checkRange(name: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} ${value} liegt außerhalb ${min}–${max}`);
  }
}

/** Prüfsumme: Summe aller Bytes hinter dem Prüfsummenbyte, mod 256. */
export function mcChecksum(body: readonly number[]): number {
  return body.reduce((sum, b) => sum + b, 0) % 256;
}

function toHex(body: readonly number[]): string {
  return bytesToHex([0x5a, 0xa5, mcChecksum(body), ...body]);
}

/** Baut einen vollständigen Rahmen als Hex-String in Großbuchstaben. */
export function encodeFrame({ opcode, seq, tags }: McFrameInput): string {
  const payload = tags.flatMap(({ tag, value }) => [
    ...leBytes(tag, 2),
    ...leBytes(value.length, 1),
    ...value.flatMap((b) => leBytes(b, 1)),
  ]);
  return toHex([
    ...leBytes(opcode, 1),
    ...leBytes(seq, 1),
    ...leBytes(payload.length, 2),
    ...leBytes(tags.length, 1),
    ...payload,
  ]);
}

/** Befehlsrahmen. Die Quittung trägt dieselbe `seq`. */
function encodeCommand(tags: readonly McTlv[], seq: number): string {
  return encodeFrame({ opcode: MC_OPCODE.WRITE, seq, tags });
}

export function encodePause(seq = 1): string {
  return encodeCommand([{ tag: MC_TAG.STATE, value: [MC_COMMAND_STATE.PAUSE] }], seq);
}

export function encodeStop(seq = 1): string {
  return encodeCommand([{ tag: MC_TAG.STATE, value: [MC_COMMAND_STATE.STOP] }], seq);
}

/** Fragt genau einen Wert ab: nur der Tag, ohne Länge. Sammelabfragen beantwortet das Gerät fehlerhaft. */
export function encodeRead(tag: number, seq = 1): string {
  return toHex([MC_OPCODE.READ, ...leBytes(seq, 1), 2, 0, 1, ...leBytes(tag, 2)]);
}

/** Überträgt ein manuelles Programm. Danach blinkt am Gerät die Start/Stopp-Taste. */
export function encodeManualStart({ mode, tempC, speed, reverse, timeS }: McManualStart, seq = 1): string {
  if (tempC !== 0) checkRange('Temperatur', tempC, LIMITS.tempMinC, LIMITS.tempMaxC);
  checkRange('Stufe', speed, 0, LIMITS.speedMax);
  checkRange('Zeit', timeS, 0, LIMITS.timeMaxS);
  return encodeCommand([
    // Rezept-ID, Schritt und Schrittzahl 0xFF = kein Rezept
    { tag: MC_TAG.MODE, value: [MC_COMMAND_MODE[mode], 0xff, 0xff, 0xff, 0xff, 0xff, 0xff] },
    // Die App sendet fest Einheit 1 und dazu den Celsius-Wert
    { tag: MC_TAG.TEMPERATURE, value: [1, ...leBytes(tempC, 2)] },
    { tag: MC_TAG.MONITOR, value: [reverse ? 1 : 0, speed] },
    // Letztes Byte: 0 = Countdown, 1 = hochzählen
    { tag: MC_TAG.SET_TIME, value: [...leBytes(timeS, 2), timeS === 0 ? 1 : 0] },
    { tag: MC_TAG.STATE, value: [MC_COMMAND_STATE.START] },
  ], seq);
}
