/**
 * Grenzen des Monsieur Cuisine compact (SMCC 1100 A1), aus Datenblatt und Anleitung.
 * Alle Prüfungen, der Simulator und der KI-Auftrag lesen ausschließlich diese Werte.
 */
export const LIMITS = {
  tempMinC: 37,
  tempMaxC: 130,
  speedMin: 1,
  speedMax: 10,
  /** Ab dieser Temperatur gilt der Spritzschutz. */
  hotThresholdC: 60,
  /** Höchste Stufe, solange der Inhalt heißer als hotThresholdC ist. */
  hotSpeedMax: 6,
  /** Mit eingestellter Temperatur oder im Linkslauf lässt das Gerät nur Stufe 1–3 zu. */
  gentleSpeedMax: 3,
  /** Ab dieser Stufe läuft das Gerät höchstens fastTimeMaxS am Stück. */
  fastFromSpeed: 7,
  fastTimeMaxS: 600,
  turboMaxS: 10,
  timeMinS: 1,
  /** Längster Lauf am Stück: 90 Minuten. Längeres verkettet die App. */
  timeMaxS: 5400,
  /** Nutzbares Volumen des 2-l-Topfs. */
  fillMaxG: 1500,
  /** Ab hier warnt die Prüfung, dass es eng wird. */
  fillWarnG: 1400,
  scaleMaxG: 3000,
  reduceTargetMinG: 100,
  reduceMinTempC: 90,
  seasonPercentMin: 0.1,
  seasonPercentMax: 3,
  servingsMin: 1,
  servingsMax: 12,
  powerW: 1100,
} as const;

/** Höchste Stufe, die das Gerät bei diesen Einstellungen annimmt. */
export const maxSpeed = (tempC: number | null | undefined, reverse = false): number =>
  tempC || reverse ? LIMITS.gentleSpeedMax : LIMITS.speedMax;

export const SCHEMA_ID = 'mc-compact-recipe/1' as const;
