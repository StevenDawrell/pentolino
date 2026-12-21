import type { Unit } from './types';

/** Zutaten, deren Menge in die Füllmenge zählt (1 ml ≈ 1 g). */
export const countsAsMass = (u: Unit): boolean => u === 'g' || u === 'ml';

/** Steht die Zutat im Topf und damit auf der Waage? Aufsatz und Schüssel daneben zählen nicht. */
export const inBowl = (where: unknown): boolean => where !== 'steamer' && where !== 'aside';

/**
 * Höchste Füllmenge im Verlauf des Rezepts. `masses` enthält nur Zutaten in g/ml.
 * Zutaten ohne Wiegeschritt (Würzen, vergessene) zählen vorsichtshalber von Anfang an.
 * `steps` darf ungeprüft sein, denn auch die Prüfung selbst rechnet hiermit.
 */
export function peakMass(masses: ReadonlyMap<string, number>, steps: readonly unknown[], k = 1): number {
  const list = steps.filter((s): s is Record<string, unknown> => typeof s === 'object' && s !== null);
  const weighed = new Set(list.filter((s) => s.type === 'weigh').map((s) => s.ingredient));
  let fill = 0;
  for (const [id, m] of masses) if (!weighed.has(id)) fill += m * k;
  let peak = fill;
  for (const s of list) {
    if (s.type === 'weigh' && inBowl(s.where)) {
      const all = masses.get(String(s.ingredient));
      if (all !== undefined) fill += (typeof s.amount === 'number' ? s.amount : all) * k;
    } else if (s.type === 'reduce' && typeof s.target_g === 'number') fill = Math.min(fill, s.target_g);
    else if (s.type === 'manual' && s.empties === true) fill = 0;
    peak = Math.max(peak, fill);
  }
  return peak;
}
