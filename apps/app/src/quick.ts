import type { DeviceMode } from '@pentolino/device';
import { LIMITS } from '@pentolino/recipe';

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
  /** Zahlen für den Hinweis unter den Knöpfen. */
  info: Record<string, number>;
}

/** Kneten und Dampfgaren regelt das Gerät selbst. So zeigt es die Anzeige, gesendet wird nur die Art. */
export const FIXED = { knead: { temp_c: null, speed: 4 }, steam: { temp_c: 120, speed: 1 } } as const;

export const QUICK: readonly Quick[] = [
  // S. 34: 1 Zwiebel, geviertelt
  { id: 'onion', mode: 'normal', temp_c: null, speed: 6, time_s: 7, info: { g: 70 } },
  // S. 35: gegartes Gemüse. Ist es heiß, begrenzt „Manuell“ die Stufe. S. 23: danach 10 s warten.
  { id: 'soup', mode: 'normal', temp_c: null, speed: 9, time_s: 45, info: { g: 400, hot: LIMITS.hotThresholdC, max: LIMITS.hotSpeedMax, wait: 10 } },
  // S. 35 und 39
  { id: 'knead', mode: 'knead', ...FIXED.knead, time_s: LIMITS.kneadMaxS, info: { firm: LIMITS.flourFirmMaxG, max: LIMITS.flourMaxG, pause: LIMITS.kneadPauseS / 60 } },
  // S. 36: Kartoffeln, geviertelt. S. 21: Wasser
  { id: 'steam', mode: 'steam', ...FIXED.steam, time_s: 900, info: { g: 400, water: LIMITS.steamWaterMinG } },
  // Steht nicht in der Anleitung, die nur Ausspülen empfiehlt (S. 42). Darum vorsichtig: ohne Hitze und mit der höchsten
  // Stufe, bei der auch der Rühraufsatz stecken bleiben darf (S. 29).
  { id: 'rinse', mode: 'normal', temp_c: null, speed: 4, time_s: 30, info: { water: 500 } },
];
