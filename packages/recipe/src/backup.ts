import type { Recipe } from './types';
import { sourceUrl } from './import';
import { validateRecipe } from './validate';

/**
 * Sicherung als eine Datei. Android-App und HTML-Fassung lesen und schreiben dasselbe Format,
 * darum ist sie zugleich der Weg, Rezepte zwischen Handy und PC zu übertragen.
 */
export const BACKUP_ID = 'pentolino-backup/1' as const;

export interface BackupEntry {
  id: string;
  recipe: Recipe;
  addedAt: number;
  rating?: unknown;
  /** Hat einen Stern. */
  favorite?: boolean;
  /** Zuletzt bis zum Ende gekocht (ms). */
  cookedAt?: number;
  /** Von Hand geändert. Eine neue Fassung von der Originalseite darf es nicht überschreiben. */
  edited?: boolean;
}
export interface Basket { recipes: { id: string; servings: number }[]; done: string[] }
export interface Backup {
  schema: typeof BACKUP_ID;
  createdAt: string;
  recipes: BackupEntry[];
  basket?: Basket;
  settings?: Record<string, unknown>;
}

export const writeBackup = (b: Omit<Backup, 'schema'>): string => JSON.stringify({ schema: BACKUP_ID, ...b }, null, 1);

export const isBackup = (text: string): boolean => /"schema"\s*:\s*"pentolino-backup\//.test(text.slice(0, 200));

/** Liest eine Sicherung. Jedes Rezept läuft durch die normale Prüfung, kaputte werden gezählt und ausgelassen. */
export function readBackup(text: string): { backup: Backup; skipped: number } | null {
  let raw: Partial<Backup> | null;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, '')) as Partial<Backup> | null;
  } catch {
    return null;
  }
  if (!raw || raw.schema !== BACKUP_ID || !Array.isArray(raw.recipes)) return null;
  const recipes: BackupEntry[] = [];
  for (const e of raw.recipes as (Partial<BackupEntry> | null)[]) {
    const recipe = e && validateRecipe(e.recipe).recipe;
    if (!e || !recipe || typeof e.id !== 'string') continue;
    recipes.push({
      id: e.id, recipe, addedAt: Number(e.addedAt) || 0, ...(e.rating ? { rating: e.rating } : {}),
      ...(e.edited === true && { edited: true }), ...marks(e, {}),
    });
  }
  const b = raw.basket;
  const basket = b && Array.isArray(b.recipes) && Array.isArray(b.done)
    ? { recipes: b.recipes.filter((x) => typeof x?.id === 'string' && x.servings >= 1 && x.servings <= 99), done: b.done.filter((x) => typeof x === 'string') }
    : undefined;
  const settings = raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings) ? raw.settings : undefined;
  return {
    backup: { schema: BACKUP_ID, createdAt: String(raw.createdAt ?? ''), recipes, ...(basket && { basket }), ...(settings && { settings }) },
    skipped: raw.recipes.length - recipes.length,
  };
}

/** Stern und „zuletzt gekocht“ bleiben, egal welche Fassung des Rezepts gewinnt. Ältere Sicherungen haben beides nicht. */
function marks(a: Partial<BackupEntry>, b: Partial<BackupEntry>): Pick<BackupEntry, 'favorite' | 'cookedAt'> {
  const cookedAt = Math.max(...[a.cookedAt, b.cookedAt].map((x) => (typeof x === 'number' && x > 0 ? x : 0)));
  return { ...((a.favorite === true || b.favorite === true) && { favorite: true }), ...(cookedAt && { cookedAt }) };
}

const same = (a: Recipe, b: Recipe) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Führt eine Sicherung mit der Bibliothek zusammen. Es wird nie etwas gelöscht: Neues kommt dazu,
 * bei demselben Rezept gewinnt die neuere Fassung. `ids` sagt, wie die Rezepte hier heißen.
 */
export function mergeLibrary<T extends BackupEntry>(own: readonly T[], incoming: readonly BackupEntry[]): { library: T[]; added: number; updated: number; ids: Map<string, string> } {
  const library = [...own];
  const fresh: T[] = [];
  const ids = new Map<string, string>();
  let updated = 0;
  for (const e of incoming) {
    const url = sourceUrl(e.recipe);
    /** Von Hand Geändertes darf auch anders heißen, dieselbe Kennung reicht dann. */
    const twin = (x: T) => x.id === e.id && (x.recipe.title === e.recipe.title || !!x.edited || !!e.edited);
    const at = library.findIndex((x) => (url ? sourceUrl(x.recipe) === url : twin(x)) || same(x.recipe, e.recipe));
    if (at >= 0) {
      const mine = library[at]!;
      ids.set(e.id, mine.id);
      if (e.addedAt > mine.addedAt && !(same(mine.recipe, e.recipe) && JSON.stringify(mine.rating) === JSON.stringify(e.rating))) {
        library[at] = { ...mine, recipe: e.recipe, addedAt: e.addedAt, edited: e.edited, ...(e.rating ? { rating: e.rating } : {}) };
        updated++;
      } else if (e.rating && !mine.rating) library[at] = { ...mine, rating: e.rating };
      library[at] = { ...library[at]!, ...marks(mine, e) };
      continue;
    }
    let id = e.id;
    for (let n = 2; library.some((x) => x.id === id) || fresh.some((x) => x.id === id); n++) id = `${e.id}-${n}`;
    ids.set(e.id, id);
    fresh.push({ ...e, id } as T);
  }
  return { library: [...fresh, ...library], added: fresh.length, updated, ids };
}
