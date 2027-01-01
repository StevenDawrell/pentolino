import type { CookProgress } from '@pentolino/cook';
import { LIMITS, validateRecipe, type Recipe } from '@pentolino/recipe';

/**
 * Stand des laufenden Rezepts, falls das Handy die App mitten im Kochen schließt.
 * Bleibt auf diesem Gerät und gehört bewusst nicht in die Sicherung.
 */
export interface SavedCook {
  v: 1;
  /** Letztes Lebenszeichen, ms. */
  at: number;
  /** Eintrag in der Bibliothek. */
  id: string;
  /** Das Rezept selbst, damit die Schritte auch dann stimmen, wenn es inzwischen geändert wurde. */
  recipe: Recipe;
  /** Im Demo-Modus gekocht. Damit geht es nie am echten Gerät weiter: Im Topf ist ja nichts. */
  demo: boolean;
  progress: CookProgress;
}

/** Danach steht das Essen zu lange herum, um einfach weiterzukochen. Eine Teigruhe passt noch hinein. */
export const KEEP_MS = 4 * 3_600_000;
/** Beim Einfüllen ändert sich das Gewicht ständig. So oft reicht. */
const EVERY_MS = 1000;
/** Lebenszeichen, wenn sich nichts ändert. */
const BEAT_MS = 60_000;

const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

function readProgress(v: unknown, steps: number): CookProgress | null {
  const p = v as Partial<CookProgress> | null;
  if (!p || typeof p !== 'object' || !Number.isInteger(p.index) || !num(p.index, 0, steps - 1)) return null;
  if (!num(p.servings, LIMITS.servingsMin, 99) || !num(p.factor, 0.05, 20) || !num(p.contentG, -500, LIMITS.scaleMaxG * 2)) return null;
  if (!Array.isArray(p.filled) || typeof p.ran !== 'boolean') return null;
  const filled = p.filled.map((f) => (f && Number.isInteger(f.step) && num(f.step, 0, steps - 1) && num(f.got, 0, LIMITS.scaleMaxG * 2) && num(f.factor, 0.05, 20)
    ? { step: f.step, got: f.got, factor: f.factor } : null));
  if (filled.includes(null)) return null;
  return { index: p.index, servings: p.servings, factor: p.factor, contentG: p.contentG, filled: filled as CookProgress['filled'], ran: p.ran };
}

/** Liest den gespeicherten Stand. Kaputtes, Fremdes und Altes ergibt still `null`. */
export function readSaved(raw: string | null, now = Date.now()): SavedCook | null {
  try {
    const s = JSON.parse(raw ?? 'null') as Partial<SavedCook> | null;
    if (s?.v !== 1 || typeof s.id !== 'string' || typeof s.demo !== 'boolean') return null;
    // Eine Uhr, die zurückgestellt wurde, soll nichts ewig haltbar machen.
    if (!num(s.at, now - KEEP_MS, now + BEAT_MS)) return null;
    const { recipe } = validateRecipe(s.recipe);
    const progress = recipe ? readProgress(s.progress, recipe.steps.length) : null;
    return recipe && progress ? { v: 1, at: s.at, id: s.id, recipe, demo: s.demo, progress } : null;
  } catch {
    return null;
  }
}

/**
 * Ein Stand aus dem Demo-Modus endet, sobald ein echtes Gerät da ist. Sonst schaltete „Weiter“ zurück
 * auf den Simulator und trennte das Gerät. Weiterkochen ginge dort auch nicht: Im echten Topf ist nichts.
 */
export const outdated = (s: Pick<SavedCook, 'demo'> | null, realDevice: boolean): boolean => !!s?.demo && realDevice;

/** Entscheidet, wann der Stand geschrieben wird: bei jedem neuen Schritt sofort, sonst gebremst. */
export class CookKeeper {
  private shown = '';
  private step = '';
  private at = 0;

  constructor(private readonly write: (text: string | null) => void) {}

  update(s: Omit<SavedCook, 'v' | 'at' | 'progress'> & { progress: CookProgress | null }, now = Date.now()): void {
    if (!s.progress) return this.drop();
    const text = JSON.stringify(s.progress);
    const step = `${s.progress.index} ${s.progress.ran}`;
    const wait = text === this.shown ? BEAT_MS : step === this.step ? EVERY_MS : 0;
    if (now - this.at < wait) return;
    this.shown = text;
    this.step = step;
    this.at = now;
    const saved: SavedCook = { v: 1, at: now, id: s.id, recipe: s.recipe, demo: s.demo, progress: s.progress };
    this.write(JSON.stringify(saved));
  }

  /** Fertig oder abgebrochen. */
  drop(): void {
    this.shown = '';
    this.step = '';
    this.at = 0;
    this.write(null);
  }
}
