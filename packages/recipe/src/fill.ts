import { LIMITS } from './limits';
import type { Recipe, Unit } from './types';

/** Zutaten, deren Menge in die Füllmenge zählt (1 ml ≈ 1 g). */
export const countsAsMass = (u: Unit): boolean => u === 'g' || u === 'ml';

/** Wasser in den Sprachen der App. „Kokoswasser“ und „Rosenwasser“ zählen nicht. */
const WATER_WORD = '(?:wasser|water|eau|acqua|agua)(?!\\p{L})';
const WATER = new RegExp(`(?<!\\p{L})${WATER_WORD}`, 'iu');
export const isWater = (name: string): boolean => WATER.test(name);
/** „ml kaltes Wasser“, „ml d'eau“: die Einheit und höchstens drei Wörter, dann Wasser. */
export const WATER_AMOUNT = new RegExp(`^\\p{L}+\\.?\\s+(?:\\p{L}+\\s+){0,3}?(?:d['’])?${WATER_WORD}`, 'iu');

/** Salz im Wasser macht daraus noch keine Suppe. */
const SALT = /(?<!\p{L})(?:\p{L}*salz|salt|sel|sale|sal)(?!\p{L})/iu;

/** So voll darf der Topf mit den Mengen der Quelle höchstens werden. Umgerechnete Mengen bleiben immer unter `LIMITS.fillMaxG`. */
export const fillLimit = (r: { device?: unknown }): number => (r.device === 'compact' ? LIMITS.fillOwnMaxG : LIMITS.fillMaxG);

/**
 * Wiegeschritte, deren Wasser den Dampf liefert oder in dem der gefüllte Kocheinsatz steht. Wie viel es braucht, hängt an
 * der Garzeit und nicht an den Portionen: In Herstellerrezepten sind es für 2 und für 4 Portionen dieselben 500 ml,
 * beim Reis für 1 und für 2 Portionen dieselben 1500 g.
 * `all` = nur für den Dampf, die Menge bleibt immer gleich. `least` = es kocht danach im Essen mit und wächst mit,
 * weniger als die Mindestmenge wird es aber nie.
 */
export function steamWater(r: Pick<Recipe, 'ingredients' | 'steps'>): Map<number, 'all' | 'least'> {
  const water = new Set(r.ingredients.filter((g) => countsAsMass(g.unit) && isWater(g.name)).map((g) => g.id));
  const salt = new Set(r.ingredients.filter((g) => !countsAsMass(g.unit) && SALT.test(g.name)).map((g) => g.id));
  const out = new Map<number, 'all' | 'least'>();
  let inside: number[] = [];
  let basket = false;
  let pure = true;
  let steamed = false;
  const close = () => {
    if (steamed) for (const i of inside) out.set(i, pure ? 'all' : 'least');
    inside = [];
    pure = true;
    steamed = basket = false;
  };
  r.steps.forEach((s, i) => {
    if (s.type === 'steam' || (s.type === 'cook' && basket)) steamed ||= inside.length > 0;
    else if (s.type === 'manual' && s.empties) close();
    else if (s.type === 'season') pure = false;
    else if (s.type === 'weigh' && s.where === 'basket') basket = true;
    else if (s.type === 'weigh' && s.where === undefined && !salt.has(s.ingredient)) {
      if (!water.has(s.ingredient)) pure = false;
      else if (!steamed) inside.push(i);
    }
  });
  close();
  return out;
}

/** Dampfwasser für `k`-fache Portionen. */
export const waterFor = (amount: number, k: number, how: 'all' | 'least'): number =>
  (how === 'all' ? amount : Math.max(amount * k, Math.min(amount, LIMITS.steamWaterMinG)));

/** Steht die Zutat im Topf und damit auf der Waage? Aufsatz und Schüssel daneben zählen nicht. */
export const inBowl = (where: unknown): boolean => where !== 'steamer' && where !== 'aside';

/**
 * Füllmenge vor jedem Schritt, am Ende steht die Menge nach dem letzten. `masses` enthält nur Zutaten in g/ml.
 * Zutaten ohne Wiegeschritt (Würzen, vergessene) zählen vorsichtshalber von Anfang an.
 * `steps` darf ungeprüft sein, denn auch die Prüfung selbst rechnet hiermit.
 */
export function fillLevels(masses: ReadonlyMap<string, number>, steps: readonly unknown[], counts: (where: unknown) => boolean = inBowl): number[] {
  const list = steps.map((s) => (typeof s === 'object' && s !== null ? s as Record<string, unknown> : {}));
  const weighed = new Set(list.filter((s) => s.type === 'weigh').map((s) => s.ingredient));
  let fill = 0;
  for (const [id, m] of masses) if (!weighed.has(id)) fill += m;
  const out = [fill];
  for (const s of list) {
    if (s.type === 'weigh' && counts(s.where)) {
      const all = masses.get(String(s.ingredient));
      if (all !== undefined) fill += typeof s.amount === 'number' ? s.amount : all;
    } else if (s.type === 'reduce' && typeof s.target_g === 'number') fill = Math.min(fill, s.target_g);
    else if (s.type === 'manual' && s.empties === true) fill = 0;
    out.push(fill);
  }
  return out;
}

/** Höchste Füllmenge im Verlauf des Rezepts. */
export const peakMass = (masses: ReadonlyMap<string, number>, steps: readonly unknown[]): number => Math.max(...fillLevels(masses, steps));
