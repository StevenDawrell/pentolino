import type { Unit } from './types';

/** Zutaten, deren Menge in die Füllmenge zählt (1 ml ≈ 1 g). */
export const countsAsMass = (u: Unit): boolean => u === 'g' || u === 'ml';

/** Steht die Zutat im Topf und damit auf der Waage? Aufsatz und Schüssel daneben zählen nicht. */
export const inBowl = (where: unknown): boolean => where !== 'steamer' && where !== 'aside';

/**
 * Füllmenge vor jedem Schritt, am Ende steht die Menge nach dem letzten. `masses` enthält nur Zutaten in g/ml.
 * Zutaten ohne Wiegeschritt (Würzen, vergessene) zählen vorsichtshalber von Anfang an.
 * `steps` darf ungeprüft sein, denn auch die Prüfung selbst rechnet hiermit.
 */
export function fillLevels(masses: ReadonlyMap<string, number>, steps: readonly unknown[], k = 1, counts: (where: unknown) => boolean = inBowl): number[] {
  const list = steps.map((s) => (typeof s === 'object' && s !== null ? s as Record<string, unknown> : {}));
  const weighed = new Set(list.filter((s) => s.type === 'weigh').map((s) => s.ingredient));
  let fill = 0;
  for (const [id, m] of masses) if (!weighed.has(id)) fill += m * k;
  const out = [fill];
  for (const s of list) {
    if (s.type === 'weigh' && counts(s.where)) {
      const all = masses.get(String(s.ingredient));
      if (all !== undefined) fill += (typeof s.amount === 'number' ? s.amount : all) * k;
    } else if (s.type === 'reduce' && typeof s.target_g === 'number') fill = Math.min(fill, s.target_g);
    else if (s.type === 'manual' && s.empties === true) fill = 0;
    out.push(fill);
  }
  return out;
}

/** Höchste Füllmenge im Verlauf des Rezepts. */
export const peakMass = (masses: ReadonlyMap<string, number>, steps: readonly unknown[], k = 1): number => Math.max(...fillLevels(masses, steps, k));
