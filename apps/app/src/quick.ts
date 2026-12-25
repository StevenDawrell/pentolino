import type { DeviceMode, DeviceStatus } from '@pentolino/device';
import { LIMITS, weighWindow } from '@pentolino/recipe';
import type { Scene } from './scene';

/**
 * Schnellprogramme für „Manuell“. Sie stellen nur Werte ein, gestartet wird wie immer.
 * Werte aus der Bedienungsanleitung des SMCC 1100 A1, jeweils für die Menge, die dort steht.
 */
export interface Quick {
  id: 'onion' | 'soup' | 'knead' | 'steam' | 'rinse';
  mode: DeviceMode;
  temp_c: number | null;
  speed: number;
  time_s: number;
  /** So viel soll in den Topf, bis dahin zeigt ihn das 3D-Bild als nicht voll. Beim Kneten gibt es nur Höchstmengen. */
  goal?: number;
  /** Weniger darf es zum Starten nicht sein. Beim Wasser ist es die ganze Menge, sonst nur ein Schutz vor dem leeren Topf (S. 11). */
  min: number;
  /** Fehlt Wasser, sagt das der Knopf. */
  water?: true;
  /** Zahlen für den Hinweis unter den Knöpfen. */
  info: Record<string, number>;
}

/** Kneten und Dampfgaren regelt das Gerät selbst. So zeigt es die Anzeige, gesendet wird nur die Art. */
export const FIXED = { knead: { temp_c: null, speed: 4 }, steam: { temp_c: 120, speed: 1 } } as const;

export const QUICK: readonly Quick[] = [
  // S. 34: 1 Zwiebel, geviertelt
  { id: 'onion', mode: 'normal', temp_c: null, speed: 6, time_s: 7, goal: 70, min: 20, info: { g: 70 } },
  // S. 35: gegartes Gemüse. Ist es heiß, begrenzt „Manuell“ die Stufe. S. 23: danach 10 s warten.
  { id: 'soup', mode: 'normal', temp_c: null, speed: 9, time_s: 45, goal: 400, min: 100, info: { g: 400, hot: LIMITS.hotThresholdC, max: LIMITS.hotSpeedMax, wait: 10 } },
  // S. 35 und 39
  { id: 'knead', mode: 'knead', ...FIXED.knead, time_s: LIMITS.kneadMaxS, min: 50, info: { firm: LIMITS.flourFirmMaxG, max: LIMITS.flourMaxG, pause: LIMITS.kneadPauseS / 60 } },
  // S. 36: Kartoffeln, geviertelt. S. 21: Wasser
  { id: 'steam', mode: 'steam', ...FIXED.steam, time_s: 900, goal: LIMITS.steamWaterMinG, min: LIMITS.steamWaterMinG, water: true, info: { g: 400, water: LIMITS.steamWaterMinG } },
  // Steht nicht in der Anleitung, die nur Ausspülen empfiehlt (S. 42). Darum vorsichtig: ohne Hitze und mit der höchsten
  // Stufe, bei der auch der Rühraufsatz stecken bleiben darf (S. 29).
  { id: 'rinse', mode: 'normal', temp_c: null, speed: 4, time_s: 30, goal: 500, min: 500, water: true, info: { water: 500 } },
];

/** Wie viel Gramm fehlen noch, bevor das Programm starten sollte? 0 = genug. Die Waage darf etwas danebenliegen. */
export const lacking = (q: Quick, scaleG: number): number =>
  (scaleG >= (q.water ? weighWindow(q.min).min : q.min) ? 0 : Math.max(1, Math.round(q.min - Math.max(0, scaleG))));

/** Läuft, wartet auf die Taste oder ist angehalten. Schon das Einstellen setzt die Restzeit, die allein heißt also nichts. */
export const underway = (st: Pick<DeviceStatus, 'running' | 'awaitingStart' | 'remainingS' | 'timerS'>): boolean =>
  !!(st.running || st.awaitingStart) || (st.remainingS > 0 && st.remainingS < st.timerS);

/** Mit so viel über dem Wasser steckt der Kocheinsatz schon im Topf. */
const BASKET_G = 50;
/** Der nächste Handgriff vor dem Start. */
export function quickHand(q: Quick, scaleG: number, lidClosed: boolean): Scene | null {
  if (lacking(q, scaleG)) return lidClosed && scaleG <= 2 ? 'lid-off' : null;
  if (lidClosed) return null;
  return q.id === 'steam' && scaleG < q.min + BASKET_G ? 'basket' : 'lid-on';
}
