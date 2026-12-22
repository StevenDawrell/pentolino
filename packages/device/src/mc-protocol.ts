/**
 * Rahmen des Monsieur Cuisine compact lesen, plattformneutral und ohne Node- oder Browser-APIs.
 * Dekodiert, was das Gerät per Bluetooth (`fe00`) meldet, in die App-Typen. Am eigenen Gerät geprüft.
 * Die Gegenrichtung steht in mc-encoder.ts.
 */
import { MACHINE_ERRORS, type DeviceMode, type DeviceStatus } from './types';

/** Kennungen der Felder im Statusrahmen. */
export const MC_TAG = {
  MODE: 0x0200,
  SET_TIME: 0x0201,
  MONITOR: 0x0202,
  TEMPERATURE: 0x0203,
  STATE: 0x0205,
  SCALE_FUNCTION: 0x0206,
  SCALE_WEIGHT: 0x0207,
  NTC_TEMPERATURE: 0x0208,
  LID: 0x0209,
  ERR: 0x020b,
  /** 0xFF = das Gerät wartet nicht mehr auf die Start-Taste und verwirft geänderte Werte. */
  START_EXPIRED: 0x020e,
  TICK_TIME: 0x0211,
} as const;

/** Kürzeste gültige Länge je Tag. */
const MIN_LENGTH: Readonly<Record<number, number>> = {
  [MC_TAG.MODE]: 7, [MC_TAG.SET_TIME]: 2, [MC_TAG.MONITOR]: 2, [MC_TAG.TEMPERATURE]: 2,
  [MC_TAG.SCALE_WEIGHT]: 6, [MC_TAG.NTC_TEMPERATURE]: 2, [MC_TAG.TICK_TIME]: 2,
};

/** Kochmodus-Enum aus der App (Statusrichtung). */
export const MC_COOK_MODE: Readonly<Record<number, string>> = {
  1: 'manuell',
  2: 'kneten',
  3: 'dämpfen',
  4: 'braten',
  5: 'waage',
  6: 'turbo',
};

/** Laufzustand (Tag 0x0205). Start=2, Pause=1, Stopp=5 – an echten Rahmen belegt. */
export const MC_STATE: Readonly<Record<number, string>> = {
  0: 'prepare',
  1: 'pause',
  2: 'running',
  3: '',
  4: 'done',
  5: 'stop',
  6: 'running',
  7: 'turbo',
  8: 'scale',
};

export interface McTlv {
  tag: number;
  value: number[];
}

export interface McFrame {
  magicOk: boolean;
  /** Prüfsumme (Byte 2); beim Empfang nicht geprüft. */
  checksum: number;
  opcode: number;
  seq: number;
  payloadLen: number;
  tags: McTlv[];
}

/** Dekodierter Status; alle Felder optional, da ein Rahmen nur eine Teilmenge trägt. */
export interface McStatus {
  /** Byte 0 von Tag 0x0200: in Befehls-/Echo-Rahmen eher Sub-State (Start=1, sonst 4) als Kochmodus. */
  modeByte: number | undefined;
  recipeId: number | undefined;
  stepIndex: number | undefined;
  totalStepIndex: number | undefined;
  /** Soll-Temperatur in °C. */
  targetTempC: number | undefined;
  /** Ist-Temperatur (NTC) in °C. */
  currentTempC: number | undefined;
  /** Stufe 0–10, am Gerät 1:1 bestätigt. */
  speedRaw: number | undefined;
  reverse: boolean | undefined;
  state: number | undefined;
  running: boolean | undefined;
  paused: boolean | undefined;
  stopped: boolean | undefined;
  done: boolean | undefined;
  preheat: boolean | undefined;
  turbo: boolean | undefined;
  /** Gewicht auf der Waage in g, kann negativ sein. Kommt nur auf Abfrage. */
  weightG: number | undefined;
  lidClosed: boolean | undefined;
  errCode: number | undefined;
  /** Eingestellte Gesamtzeit in s. */
  setTimeS: number | undefined;
  /** Tick-/Restzähler in s. */
  tickS: number | undefined;
  /** true = Countdown (tickS ist Restzeit); false = hochzählend (verstrichen). */
  isCountdown: boolean | undefined;
}

const MAGIC0 = 0x5a;
const MAGIC1 = 0xa5;
/** Längster bekannter Rahmen: 67 Byte. */
const MAX_FRAME = 256;

/** Hex-String (mit/ohne Leerzeichen, Groß-/Kleinschreibung) → Byte-Array. */
export function hexToBytes(hex: string): number[] {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const out: number[] = [];
  for (let i = 0; i + 1 < clean.length; i += 2) {
    out.push(parseInt(clean.slice(i, i + 2), 16));
  }
  return out;
}

export const bytesToHex = (b: ArrayLike<number>): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();

/** Little-Endian-Ganzzahl aus Bytes. */
function le(bytes: number[]): number {
  let v = 0;
  for (let i = 0; i < bytes.length; i++) v += bytes[i]! << (8 * i);
  return v >>> 0;
}

/**
 * Nimmt rohes Hex ODER den JSON-Umschlag `{"main":"5AA5…","footer":"…"}` und
 * gibt das `main`-Hex zurück (das Gerät liefert beides vor).
 */
export function extractMainHex(hex: string): string {
  const s = hex.trim();
  if (s.startsWith('{')) {
    try {
      const obj = JSON.parse(s) as { main?: unknown };
      return typeof obj.main === 'string' ? obj.main : '';
    } catch {
      return '';
    }
  }
  return s;
}

/**
 * Setzt aus einem Datenstrom ganze Rahmen zusammen. Eine Bluetooth-Meldung kann Teile
 * oder mehrere Rahmen enthalten, und das Gerät verschluckt gelegentlich ein Byte.
 * Weitergegeben wird nur, was Länge und Prüfsumme besteht.
 */
export class McFrameReader {
  private buf: number[] = [];

  reset(): void { this.buf = []; }

  push(data: ArrayLike<number>): McFrame[] {
    this.buf.push(...Array.from(data));
    const out: McFrame[] = [];
    for (;;) {
      const at = this.buf.findIndex((b, i) => b === MAGIC0 && (i + 1 === this.buf.length || this.buf[i + 1] === MAGIC1));
      this.buf = at < 0 ? [] : this.buf.slice(at);
      if (this.buf.length < 8) return out;
      const end = 8 + this.buf[5]! + (this.buf[6]! << 8);
      if (end <= MAX_FRAME && this.buf.length < end) {
        // Beginnt dahinter schon ein neuer Rahmen, kommt dieser hier nicht mehr vollständig.
        const next = this.buf.findIndex((b, i) => i > 1 && b === MAGIC0 && this.buf[i + 1] === MAGIC1);
        if (next < 0) return out;
        this.buf = this.buf.slice(next);
        continue;
      }
      const raw = this.buf.slice(0, end);
      if (end > MAX_FRAME || raw.slice(3).reduce((a, b) => a + b, 0) % 256 !== raw[2]) {
        this.buf = this.buf.slice(2);
        continue;
      }
      out.push(parseBytes(raw));
      this.buf = this.buf.slice(end);
    }
  }
}

/** Zerlegt einen 5AA5-Rahmen in Kopf + TLV-Einträge. */
export function parseFrame(hex: string): McFrame {
  return parseBytes(hexToBytes(extractMainHex(hex)));
}

function parseBytes(b: number[]): McFrame {
  const empty: McFrame = { magicOk: false, checksum: 0, opcode: 0, seq: 0, payloadLen: 0, tags: [] };
  if (b.length < 8 || b[0] !== MAGIC0 || b[1] !== MAGIC1) return empty;
  const payloadLen = b[5]! | (b[6]! << 8);
  const end = payloadLen > 0 ? Math.min(8 + payloadLen, b.length) : b.length;
  const tags: McTlv[] = [];
  let i = 8;
  while (i + 3 <= end) {
    const tag = b[i]! | (b[i + 1]! << 8);
    const len = b[i + 2]!;
    const start = i + 3;
    if (start + len > end) break;
    tags.push({ tag, value: b.slice(start, start + len) });
    i = start + len;
  }
  return { magicOk: true, checksum: b[2]!, opcode: b[3]!, seq: b[4]!, payloadLen, tags };
}

/** Dekodiert einen rohen Rahmen (oder JSON-Umschlag) in die Statusfelder. */
export function decodeStatus(hex: string): McStatus {
  return decodeFrame(parseFrame(hex));
}

export function decodeFrame(frame: McFrame): McStatus {
  const st: McStatus = {
    modeByte: undefined,
    recipeId: undefined,
    stepIndex: undefined,
    totalStepIndex: undefined,
    targetTempC: undefined,
    currentTempC: undefined,
    speedRaw: undefined,
    reverse: undefined,
    state: undefined,
    running: undefined,
    paused: undefined,
    stopped: undefined,
    done: undefined,
    preheat: undefined,
    turbo: undefined,
    weightG: undefined,
    lidClosed: undefined,
    errCode: undefined,
    setTimeS: undefined,
    tickS: undefined,
    isCountdown: undefined,
  };
  if (!frame.magicOk) return st;
  // Quittungen (0x40 auf Befehl, 0x50 auf Notify) tragen je Tag nur ein
  // Ergebnisbyte, keinen Status. 0x60 (Leseantwort) ist dagegen echter Status.
  if (frame.opcode === 0x40 || frame.opcode === 0x50) return st;

  for (const { tag, value: v } of frame.tags) {
    // Kann das Gerät einen Wert nicht liefern, antwortet es mit einem einzelnen Fehlerbyte.
    if (v.length < (MIN_LENGTH[tag] ?? 1)) continue;
    switch (tag) {
      case MC_TAG.MODE: {
        st.modeByte = v[0];
        const rid = le(v.slice(1, 5));
        st.recipeId = rid === 0xffffffff ? 0 : rid;
        st.stepIndex = v[5] === 0xff ? undefined : v[5];
        st.totalStepIndex = v[6] === 0xff ? undefined : v[6];
        break;
      }
      case MC_TAG.SET_TIME:
        st.setTimeS = le(v.slice(0, 2));
        break;
      case MC_TAG.MONITOR:
        st.reverse = v[0] === 1;
        st.speedRaw = v[1];
        break;
      case MC_TAG.TEMPERATURE:
        st.targetTempC = le(v.slice(1, 3));
        break;
      case MC_TAG.STATE: {
        const s = v[0];
        st.state = s;
        st.running = s === 2 || s === 6 || s === 7;
        st.paused = s === 1;
        st.stopped = s === 5;
        st.done = s === 4;
        st.preheat = s === 6;
        st.turbo = s === 7;
        break;
      }
      case MC_TAG.SCALE_WEIGHT: // Zustand, Einheit, dann Gramm mit Vorzeichen
        st.weightG = le(v.slice(2, 6)) | 0;
        break;
      case MC_TAG.NTC_TEMPERATURE:
        st.currentTempC = le(v.slice(1, 3));
        break;
      case MC_TAG.LID:
        st.lidClosed = v[0] === 1;
        break;
      case MC_TAG.ERR:
        st.errCode = v[0];
        break;
      case MC_TAG.TICK_TIME:
        st.tickS = le(v.slice(0, 2));
        st.isCountdown = v.length > 2 ? v[2] === 0 : undefined;
        break;
      default:
        break;
    }
  }
  return st;
}

/**
 * Legt die bestätigten Statusfelder über einen vorhandenen `DeviceStatus`.
 * Das ist die Brücke, die ein echter Geräte-Adapter (BLE/WLAN) nutzt, um aus
 * einem rohen Rahmen die App-Anzeige zu speisen. Nur sicher dekodierbare Felder
 * werden gesetzt; der Kochmodus bleibt unangetastet (Byte ist mehrdeutig).
 */
export function applyMcStatus(base: DeviceStatus, mc: McStatus): DeviceStatus {
  const next: DeviceStatus = { ...base, connected: true };
  if (mc.lidClosed !== undefined) next.lidClosed = mc.lidClosed;
  if (mc.currentTempC !== undefined) next.tempC = mc.currentTempC;
  if (mc.targetTempC !== undefined) next.targetTempC = mc.targetTempC > 0 ? mc.targetTempC : null;
  if (mc.speedRaw !== undefined) next.speed = mc.speedRaw;
  if (mc.reverse !== undefined) next.reverse = mc.reverse;
  if (mc.turbo !== undefined) next.turbo = mc.turbo;
  if (mc.running !== undefined) next.running = mc.running;
  if (mc.setTimeS !== undefined) next.timerS = mc.setTimeS;
  if (mc.errCode !== undefined) next.error = mc.errCode === 0 ? null : MACHINE_ERRORS[mc.errCode - 1] ?? 'fault';
  if (mc.tickS !== undefined) {
    next.remainingS = mc.isCountdown === false ? Math.max(0, (mc.setTimeS ?? 0) - mc.tickS) : mc.tickS;
  }
  return next;
}

/** Komfort: `DeviceMode`-Abbildung, falls der Kochmodus aus einer sicheren Quelle kommt. */
export function cookModeToDeviceMode(cookMode: number | undefined): DeviceMode {
  if (cookMode === 2) return 'knead';
  if (cookMode === 3) return 'steam';
  return 'normal';
}
