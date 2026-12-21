import { LIMITS } from './limits';
import { countsAsMass, peakMass } from './fill';
import type { Ingredient, Recipe, WeighStep } from './types';

/** Abweichung der Hauptzutat, ab der die übrigen Zutaten mitwandern. */
export const ADAPT_TOLERANCE = 0.05;

export interface ScaledIngredient extends Ingredient {
  /** Menge für diesen Kochvorgang, gerundet für die Anzeige und die Waage. */
  scaled: number;
}

/** Rundet so, wie man in der Küche abmisst. */
export function roundAmount(value: number, unit: Ingredient['unit']): number {
  if (unit === 'g' || unit === 'ml') return Math.max(1, Math.round(value));
  if (unit === 'pinch' || unit === 'taste') return Math.max(1, Math.round(value));
  return Math.max(0.25, Math.round(value * 4) / 4);
}

/**
 * Mengen für die gewünschte Portionenzahl.
 * `factor` kommt aus `adaptFactor` und gilt für alle Zutaten außer der Hauptzutat,
 * die ja schon in der tatsächlichen Menge im Topf liegt.
 */
export function scaleIngredients(recipe: Recipe, servings = recipe.servings, factor = 1): Map<string, ScaledIngredient> {
  const k = servings / recipe.servings;
  const out = new Map<string, ScaledIngredient>();
  for (const g of recipe.ingredients) {
    const f = g.base ? k : k * factor;
    out.set(g.id, { ...g, scaled: roundAmount(g.amount * f, g.unit) });
  }
  return out;
}

/** Zutat mit der Menge, die in genau diesem Schritt gebraucht wird (Teilmenge oder alles). */
export function stepIngredient(step: WeighStep, g: ScaledIngredient): ScaledIngredient {
  return step.amount === undefined ? g : { ...g, scaled: roundAmount((step.amount * g.scaled) / g.amount, g.unit) };
}

/** Höchste Füllmenge in g bzw. ml für die gewünschte Portionenzahl. */
export function fillMass(recipe: Recipe, servings = recipe.servings): number {
  const k = servings / recipe.servings;
  const masses = new Map(recipe.ingredients.filter((g) => countsAsMass(g.unit)).map((g) => [g.id, g.amount]));
  return peakMass(masses, recipe.steps, k);
}

/** Meiste Portionen, die noch in den Topf passen. */
export function maxServings(recipe: Recipe): number {
  for (let n = LIMITS.servingsMax; n >= LIMITS.servingsMin; n--) {
    if (fillMass(recipe, n) <= LIMITS.fillMaxG) return n;
  }
  return LIMITS.servingsMin;
}

/**
 * Hauptzutat gewogen: Weicht `got` mehr als 5 % vom Plan ab, liefert die Funktion
 * den Faktor, mit dem die übrigen Zutaten umgerechnet werden. Sonst 1.
 */
export function adaptFactor(planned: number, got: number, tolerance = ADAPT_TOLERANCE): number {
  if (!(planned > 0) || !(got > 0)) return 1;
  const f = got / planned;
  return Math.abs(f - 1) > tolerance ? f : 1;
}

/** Erlaubte Übermenge beim Wiegen, wenn nichts eingestellt ist: 5 g bei 50 g. */
export const WEIGH_TOLERANCE_PCT = 10;
/** Feiner misst die Waage nicht zuverlässig. */
const SCALE_STEP_G = 2;

/**
 * Bereich, in dem eine Menge als getroffen gilt. Nach oben zählt die eingestellte Toleranz
 * in Prozent, nach unten fest 2 %. Bei winzigen Mengen muss trotzdem etwas in den Topf.
 */
export function weighWindow(targetG: number, tolerancePct = WEIGH_TOLERANCE_PCT): { min: number; max: number } {
  return {
    min: targetG - Math.max(Math.min(SCALE_STEP_G, targetG / 4), targetG * 0.02),
    max: targetG + Math.max(SCALE_STEP_G, (targetG * tolerancePct) / 100),
  };
}

/**
 * Würzen nach Gewicht. `contentG` ist der gewogene Inhalt im Topf,
 * `profileAdj` die persönliche Anpassung (−0,1 = 10 % weniger Salz).
 */
export function seasonGrams(contentG: number, percent: number, profileAdj = 0): number {
  return Math.max(1, Math.round((contentG * percent) / 100 * (1 + profileAdj)));
}
