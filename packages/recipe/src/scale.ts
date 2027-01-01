import { LIMITS } from './limits';
import { countsAsMass, peakMass, steamWater, waterFor } from './fill';
import { scaleSteps, type ScaledStep } from './scale-text';
import type { Ingredient, Recipe, WeighStep } from './types';

/** Abweichung der Hauptzutat, ab der die übrigen Zutaten mitwandern. */
export const ADAPT_TOLERANCE = 0.05;

export interface ScaledIngredient extends Ingredient {
  /** Menge für diesen Kochvorgang, gerundet für die Anzeige und die Waage. */
  scaled: number;
  /** Faktor für alles außer Dampfwasser. Damit rechnen Teilmengen. */
  by: number;
}

/** Rundet so, wie man in der Küche abmisst. */
export function roundAmount(value: number, unit: Ingredient['unit']): number {
  if (unit === 'g' || unit === 'ml') return Math.max(1, Math.round(value));
  if (unit === 'pinch' || unit === 'taste') return Math.max(1, Math.round(value));
  return Math.max(0.25, Math.round(value * 4) / 4);
}

/** Portionsgrößen, die das Rezept selbst nennt, von klein nach groß. */
export const sizesOf = (r: Recipe): number[] => [...new Set([r.servings, ...(r.sizes ?? []).map((s) => s.servings)])].sort((a, b) => a - b);

/** Das Rezept in der Portionsgröße der Quelle, die `servings` am nächsten kommt. Bei Gleichstand die größere, damit es sicher gar wird. */
export function sizeFor(recipe: Recipe, servings: number): Recipe {
  if (!recipe.sizes) return recipe;
  const { sizes, ...own } = recipe;
  const far = (n: number) => Math.abs(n - servings) - (n > servings ? 0.1 : 0);
  return sizes.reduce<Recipe>((best, s) => (far(s.servings) < far(best.servings) ? { ...own, servings: s.servings, ingredients: s.ingredients, steps: s.steps } : best), own);
}

/**
 * Mengen für die gewünschte Portionenzahl.
 * `factor` kommt aus `adaptFactor` und gilt für alle Zutaten außer der Hauptzutat,
 * die ja schon in der tatsächlichen Menge im Topf liegt. Dampfwasser bleibt, wie es ist.
 */
export function scaleIngredients(recipe: Recipe, servings = recipe.servings, factor = 1): Map<string, ScaledIngredient> {
  const r = sizeFor(recipe, servings);
  const k = servings / r.servings;
  const steam = [...steamWater(r)].map(([i, how]) => ({ step: r.steps[i] as WeighStep, how }));
  const out = new Map<string, ScaledIngredient>();
  for (const g of r.ingredients) {
    const by = g.base ? k : k * factor;
    let [rest, held] = [g.amount, 0];
    for (const { step, how } of steam) {
      if (step.ingredient !== g.id) continue;
      const amount = step.amount ?? g.amount;
      rest -= amount;
      held += waterFor(amount, by, how);
    }
    out.set(g.id, { ...g, scaled: roundAmount(Math.max(0, rest) * by + held, g.unit), by });
  }
  return out;
}

/** Zutat mit der Menge, die in genau diesem Schritt gebraucht wird (Teilmenge oder alles). */
export function stepIngredient(step: WeighStep & { held?: number }, g: ScaledIngredient): ScaledIngredient {
  return step.amount === undefined ? g : { ...g, scaled: roundAmount(step.held ?? step.amount * g.by, g.unit) };
}

/** Das ganze Rezept auf `servings` Portionen umgerechnet, Mengen gerundet. */
export function scaleRecipe(recipe: Recipe, servings: number): Recipe {
  const r = sizeFor(recipe, servings);
  if (servings === r.servings) return r;
  const scaled = scaleIngredients(r, servings);
  const steps = scaleSteps(r, servings / r.servings).map(({ ...s }: ScaledStep) => {
    if (s.type !== 'weigh') return s;
    const { held, ...own } = s;
    return own.amount === undefined ? own : { ...own, amount: Math.max(0.01, Math.round((held ?? own.amount * scaled.get(own.ingredient)!.by) * 100) / 100) };
  });
  return { ...r, servings, ingredients: r.ingredients.map((g) => ({ ...g, amount: scaled.get(g.id)!.scaled })), steps };
}

/** Höchste Füllmenge in g bzw. ml für die gewünschte Portionenzahl. */
export function fillMass(recipe: Recipe, servings = recipe.servings): number {
  const r = scaleRecipe(recipe, servings);
  return peakMass(new Map(r.ingredients.filter((g) => countsAsMass(g.unit)).map((g) => [g.id, g.amount])), r.steps);
}

/**
 * Beim Dampfgaren ist die größte Portionsgröße des Rezepts die Grenze: Wasser und Garzeit wachsen nicht mit,
 * und mehr als dort vorgesehen würde nicht sicher gar.
 */
export const steamLimit = (r: Recipe): number =>
  ([r, ...(r.sizes ?? [])].some((x) => x.steps.some((s) => s.type === 'steam')) ? sizesOf(r).at(-1)! : LIMITS.servingsMax);

/** Meiste Portionen, die noch in den Topf passen und gar werden. */
export function maxServings(recipe: Recipe): number {
  for (let n = Math.min(LIMITS.servingsMax, steamLimit(recipe)); n >= LIMITS.servingsMin; n--) {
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
