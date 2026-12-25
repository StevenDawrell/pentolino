import { ALLERGENS, DIETS, type Allergen, type Diet } from '@pentolino/recipe';
import type { I18n } from '@pentolino/i18n';

/**
 * Allergien und Ernährung sind Angaben zur Gesundheit. Sie liegen deshalb getrennt von den Einstellungen nur auf
 * diesem Gerät, kommen nicht in die Sicherung, und ohne Eintrag gibt es auch keinen Speicherplatz dafür.
 */
export interface DietInfo { allergies: string[]; diets: string[] }

const LS_DIET = 'pentolino.diet';
export const NO_DIET: DietInfo = { allergies: [], diets: [] };

export function readDiet(): DietInfo {
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []);
  try {
    const d = JSON.parse(localStorage.getItem(LS_DIET) ?? 'null') as Partial<DietInfo> | null;
    return { allergies: list(d?.allergies), diets: list(d?.diets) };
  } catch {
    return NO_DIET;
  }
}

/** `false`, wenn der Browser nichts speichern lässt. */
export function writeDiet(d: DietInfo): boolean {
  try {
    if (d.allergies.length || d.diets.length) localStorage.setItem(LS_DIET, JSON.stringify(d));
    else localStorage.removeItem(LS_DIET);
    return true;
  } catch {
    return false;
  }
}

export const allergenName = (x: string, i: I18n): string => (Object.hasOwn(ALLERGENS, x) ? i.t(`diet.a.${x as Allergen}`) : x);
export const dietName = (x: string, i: I18n): string => (Object.hasOwn(DIETS, x) ? i.t(`diet.d.${x as Diet}`) : x);
