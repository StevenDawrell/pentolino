import { store } from './store';

/**
 * Vibrationsmuster (an, aus, an … in ms). Jede Bedeutung fühlt sich anders an, damit man
 * sie auch erkennt, wenn das Handy in der Tasche steckt oder die Hände voll sind:
 * kurz und leicht = läuft wie geplant, lang und wiederholt = bitte handeln.
 */
const PATTERNS = {
  /** Gleich ist genug drin: langsamer einfüllen. */
  near: [15],
  /** Menge erreicht. */
  hit: [25, 45, 25],
  /** Nächster Schritt. */
  next: [40],
  /** Maschinenschritt fertig. */
  done: [40, 60, 90],
  /** Zu viel auf der Waage. */
  tooMuch: [120, 70, 120, 70, 120],
  /** Herzschlag: Das Gerät wartet auf die Start-Taste. */
  pressStart: [45, 90, 45, 420, 45, 90, 45],
  lidOpen: [220, 110, 220],
  /** Befehl abgelehnt oder nicht angekommen. */
  failed: [90, 50, 90, 50, 260],
  stop: [350],
  /** Küchentimer. */
  timer: [400, 150, 400, 150, 400],
  /** Kleine Fanfare am Ende. */
  finished: [50, 50, 50, 50, 50, 110, 280],
  /** Blubbernder Brei. */
  bubble: [10, 70, 18],
} as const;
export type Haptic = keyof typeof PATTERNS;

/** Spürbar nur, wo der Browser es kann (Android). iPhones erlauben Webseiten keine Vibration. */
export function buzz(name: Haptic): void {
  if (store.state.settings.vibrate) navigator.vibrate?.([...PATTERNS[name]]);
}
