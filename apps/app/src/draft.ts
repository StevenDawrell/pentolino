import { toEditable, type EditRecipe, type ImportNote } from '@pentolino/recipe';

/** Rezept im Editor. Es liegt neben der Bibliothek, denn dort stehen nur Rezepte ohne Fehler. */
export interface Draft {
  /** Eintrag in der Bibliothek, `null` = kommt neu dazu. */
  id: string | null;
  recipe: EditRecipe;
  /** Stand beim Öffnen als JSON. Leer = noch nirgends gespeichert. */
  from: string;
  /** Portionen, für die die Mengen gerade gelten. */
  servings: number;
  /** Was der Import annehmen musste und man prüfen soll. */
  notes?: ImportNote[];
  /** Woran gearbeitet wird, wenn es nicht einfach das Rezept selbst ist. */
  kind?: 'copy' | 'noValues';
}

const LS_DRAFT = 'pentolino.draft';

export const isDirty = (d: Draft): boolean => JSON.stringify(d.recipe) !== d.from;

/** `saved` = liegt genau so schon in der Bibliothek. */
export function newDraft(id: string | null, recipe: EditRecipe, saved: boolean, more: Pick<Draft, 'notes' | 'kind'> = {}): Draft {
  return { id, recipe, from: saved ? JSON.stringify(recipe) : '', servings: typeof recipe.servings === 'number' ? recipe.servings : 4, ...more };
}

export function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(LS_DRAFT) ?? 'null') as Draft | null;
    const { recipe } = d ?? {};
    // Ein halb geschriebener Stand soll die App nicht beim Start abstürzen lassen.
    return d && toEditable(recipe) && Array.isArray(recipe?.ingredients) && Array.isArray(recipe.steps) ? d : null;
  } catch {
    return null;
  }
}

/** `false`, wenn der Browser nichts speichern lässt. */
export function writeDraft(d: Draft | null): boolean {
  try {
    if (d && isDirty(d)) localStorage.setItem(LS_DRAFT, JSON.stringify(d));
    else localStorage.removeItem(LS_DRAFT);
    return true;
  } catch {
    return false;
  }
}
