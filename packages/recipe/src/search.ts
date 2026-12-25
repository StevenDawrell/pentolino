import type { Recipe } from './types';

/** Was die Suche von einem Eintrag der Bibliothek wissen muss. */
export interface Findable { recipe: Recipe; favorite?: boolean; cookedAt?: number }

export interface RecipeFilter {
  query?: string;
  /** Höchstens so viele Minuten. */
  maxMinutes?: number | null;
  favorites?: boolean;
  /** Nur schon Gekochtes, das letzte zuerst. */
  cooked?: boolean;
}

export interface Found<T> {
  list: T[];
  /** Nichts passt genau. Die Treffer sind nur ähnlich geschrieben. */
  similar: boolean;
}

/** „Kürbis“, „Kuerbis“ und „Kurbis“ werden gleich, ebenso „Soße“ und „Sosse“, „crème“ und „Creme“. */
export const fold = (s: string): string =>
  s.toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/ł/g, 'l')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/([aou])e/g, '$1');

const wordsOf = (s: string): string[] => fold(s).match(/[\p{L}\d]+/gu) ?? [];

/** Ohne Endung findet „Zwiebeln“ auch „Zwiebel“ und „Eier“ auch „Ei“. */
const stem = (w: string): string => (w.length > 3 ? w.replace(/(?:nen|en|n|er|e|s)$/, '') : w);

/** 0 = am Wortanfang, 1 = mitten im Wort („suppe“ in „Kürbissuppe“), -1 = gar nicht. */
function exact(token: string, words: readonly string[]): number {
  const short = stem(token);
  // Kurze Stämme wie „ei“ stecken in „Eis“ und „Fleisch“. Sie zählen nur als ganzes Wort.
  if (words.some((w) => w.startsWith(token) || (short.length > 3 ? w.startsWith(short) : w === short))) return 0;
  return token.length > 2 && words.some((w) => w.includes(short.length > 3 ? short : token)) ? 1 : -1;
}

/** Kleinste Zahl an Tippfehlern (falsch, zu viel, zu wenig, vertauscht), mit der `token` in `word` steckt. */
function typos(token: string, word: string, fromStart: boolean): number {
  let above: number[] = [];
  let prev = Array.from({ length: word.length + 1 }, (_, j) => (fromStart ? j : 0));
  for (let i = 1; i <= token.length; i++) {
    const row = [i];
    for (let j = 1; j <= word.length; j++) {
      let d = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (token[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && token[i - 1] === word[j - 2] && token[i - 2] === word[j - 1]) d = Math.min(d, above[j - 2]! + 1);
      row.push(d);
    }
    above = prev;
    prev = row;
  }
  return Math.min(...prev);
}

/** Zahl der Tippfehler oder -1. Je kürzer das Wort, desto weniger Fehler sind erlaubt, sonst passt alles. */
function fuzzy(token: string, words: readonly string[]): number {
  const allowed = token.length < 4 ? 0 : token.length < 8 ? 1 : 2;
  if (!allowed || !words.length) return -1;
  const best = Math.min(...words.map((w) => typos(token, w, token.length < 5)));
  return best <= allowed ? best : -1;
}

/** Je kleiner, desto besser: Titel vor Zutaten, Wortanfang vor Wortmitte, genau vor ähnlich. `null` = ein Suchwort fehlt. */
function rank(tokens: readonly string[], title: readonly string[], ingredients: readonly string[], loose: boolean): number | null {
  let sum = 0;
  for (const token of tokens) {
    const scores = [exact(token, title), exact(token, ingredients)].flatMap((s, i) => (s < 0 ? [] : [s + i * 2]));
    if (!scores.length && loose) scores.push(...[fuzzy(token, title), fuzzy(token, ingredients)].flatMap((s, i) => (s < 0 ? [] : [s * 4 + i])));
    if (!scores.length) return null;
    sum += Math.min(...scores);
  }
  return sum;
}

/**
 * Sucht in Titel und Zutaten, alle Suchwörter müssen vorkommen. Ähnlich Geschriebenes zählt erst,
 * wenn nichts genau passt. Sonst stünde bei „Butter“ auch Bitterschokolade in der Liste.
 */
export function findRecipes<T extends Findable>(all: readonly T[], f: RecipeFilter, minutes: (r: Recipe) => number): Found<T> {
  const list = all.filter((e) => (!f.favorites || e.favorite) && (!f.cooked || e.cookedAt) && (!f.maxMinutes || minutes(e.recipe) <= f.maxMinutes));
  if (f.cooked) list.sort((a, b) => b.cookedAt! - a.cookedAt!);
  const tokens = wordsOf(f.query ?? '');
  if (!tokens.length) return { list, similar: false };
  const words = list.map((e) => ({ e, title: wordsOf(e.recipe.title), ingredients: e.recipe.ingredients.flatMap((g) => wordsOf(g.name)) }));
  const search = (loose: boolean) => words
    .flatMap(({ e, title, ingredients }) => { const r = rank(tokens, title, ingredients, loose); return r === null ? [] : [{ e, r }]; })
    .sort((a, b) => a.r - b.r).map(({ e }) => e);
  const hits = search(false);
  return hits.length ? { list: hits, similar: false } : { list: search(true), similar: true };
}
