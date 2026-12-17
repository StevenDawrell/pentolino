import { LIMITS } from './limits';
import { countsAsMass } from './validate';
import type { Ingredient, Recipe } from './types';

/** Abweichung der Hauptzutat, ab der die übrigen Zutaten mitwandern. */
export const ADAPT_TOLERANCE = 0.05;

export interface ScaledIngredient extends Ingredient {
  /** Menge für diesen Kochvorgang, gerundet für die Anzeige und die Waage. */
  scaled: number;
}

/** Rundet so, wie man in der Küche abmisst. */
export function roundAmount(value: number, unit: Ingredient['unit']): number {
  if (unit === 'g' || unit === 'ml') return Math.max(1, Math.round(value));
  if (unit === 'pinch') return Math.max(1, Math.round(value));
  return Math.max(0.5, Math.round(value * 2) / 2);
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

/** Füllmenge in g bzw. ml für die gewünschte Portionenzahl. */
export function fillMass(recipe: Recipe, servings = recipe.servings): number {
  const k = servings / recipe.servings;
  return recipe.ingredients.reduce((sum, g) => sum + (countsAsMass(g.unit) ? g.amount * k : 0), 0);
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

/**
 * Würzen nach Gewicht. `contentG` ist der gewogene Inhalt im Topf,
 * `profileAdj` die persönliche Anpassung (−0,1 = 10 % weniger Salz).
 */
export function seasonGrams(contentG: number, percent: number, profileAdj = 0): number {
  return Math.max(1, Math.round((contentG * percent) / 100 * (1 + profileAdj)));
}
