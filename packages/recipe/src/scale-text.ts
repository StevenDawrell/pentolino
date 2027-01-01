import { steamWater, waterFor, WATER_AMOUNT } from './fill';
import type { Recipe, Step, WeighStep } from './types';

const GLYPH: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const NUM = String.raw`(?:\d+\s+\d\/\d|\d\/\d|\d+\s?[¼½¾⅓⅔]|[¼½¾⅓⅔]|\d+(?:[.,]\d+)?)`;
/** Menge, auch als Spanne „2–3“, dahinter ein Wort oder zwei („große Zwiebel“). Nicht nach „Stufe“ (in keiner Sprache) oder in „1/2/3“. */
const AMOUNT = new RegExp(String.raw`(?<![\p{L}\d.,/–-]|Stufe |stufe |[Ss]peed |[Vv]itesse |[Vv]elocità |[Vv]elocidad |[Vv]el\.? )(${NUM})(?:(\s*[–-]\s*)(${NUM}))?(\s*)(\p{L}+)(?:(\s+)(\p{L}+))?`, 'gu');
const UNITS = /^(?:g|gramm|kg|ml|l|liter|el|tl|esslöffel|teelöffel|prisen?|tbsp|tsp|stk|stück|pcs?)$/iu;
/** Löffel und Zehen auf Englisch, Französisch, Italienisch und Spanisch. */
const FOREIGN_UNITS = /^(?:tablespoons?|teaspoons?|cups?|ounces?|oz|pounds?|lbs?|cloves?|pinch(?:es)?|cuill[èe]r(?:e|ée)s?|c|cs|cc|c[àa]s|c[àa]c|pinc[ée]es?|gousses?|cucchia(?:i|io|ini|ino)|pizzic(?:o|hi)|spicchi?o?|cucharad(?:a|as|ita|itas)|cdas?|cdtas?|pizcas?|dientes?)$/iu;
/** „20 minutes de cuisson“ ist keine Menge, auch wenn „de“ in „huile de colza“ steckt. */
const TIME_UNITS = /^(?:h|hours?|hrs?|heures?|or[ae]|horas?|min\p{L}*|mn|s|se[cg]\p{L}*)$/iu;
/** „Reis (Kochzeit 20 Minuten)“ macht aus „Minuten“ keine Zutat. */
const GERMAN_TIME = /^(?:min(?:uten?)?|sek(?:unden?)?|std|stunden?|tage?n?|h|s)$/iu;
const PARTICLES = /^(?:\p{L}{1,2}|the|and|for|with|les|des|une|aux|pour|avec|del|dei|gli|con|per|una|los|las|para)$/iu;
const FINE = /^(?:kg|l|liter)$/iu;
const WHOLE = /^(?:g|gramm|ml)$/iu;

function parse(s: string): number {
  let sum = 0;
  for (const part of s.replace(/([¼½¾⅓⅔])/g, ' $1').trim().split(/\s+/)) {
    const [a, b] = part.split('/');
    sum += GLYPH[part] ?? (b ? Number(a) / Number(b) : Number(part.replace(',', '.')));
  }
  return sum;
}

/** Bruchteile so, wie sie in Rezepten stehen: „½“, „1½“. Sonst `null`. */
export function fraction(n: number): string | null {
  const whole = Math.floor(n + 1e-9);
  const glyph = ({ 0.25: '¼', 0.5: '½', 0.75: '¾' } as Record<number, string>)[Math.round((n - whole) * 100) / 100];
  return glyph ? `${whole || ''}${glyph}` : null;
}

function format(n: number, unit: string, comma: boolean): string {
  if (WHOLE.test(unit)) return String(Math.max(1, Math.round(n)));
  const v = FINE.test(unit) ? Math.max(0.01, Math.round(n * 100) / 100) : Math.max(0.25, Math.round(n * 4) / 4);
  return (FINE.test(unit) ? null : fraction(v)) ?? (comma ? String(v).replace('.', ',') : String(v));
}

/** „Knoblauchzehe“ passt zur Zutat „Knoblauchzehen“, „Eier“ zu „Ei“. */
const sameThing = (word: string, names: readonly string[]): boolean => {
  const w = word.toLowerCase();
  return names.some((n) => n.length > 1 && w.length > 1 && (w.startsWith(n) || n.startsWith(w)) && Math.abs(w.length - n.length) <= 2);
};

/**
 * Rechnet Mengen in einem Schritttext um. Geändert wird nur, was sicher eine Menge ist: eine Zahl vor
 * einer Mengeneinheit oder vor einer Zutat. Zeiten, Temperaturen, Stufen und „in 2 cm“ bleiben stehen.
 * `water` = Wassermengen auch, denn Dampfwasser wächst nicht mit.
 */
export function scaleText(text: string, k: number, names: readonly string[], comma = true, foreign = false, water = false): string {
  if (k === 1) return text;
  return text.replace(AMOUNT, (all, a: string, dash: string | undefined, b: string | undefined, gap: string, w1: string, gap2: string | undefined, w2: string | undefined, at: number, whole: string) => {
    if (GERMAN_TIME.test(w1) || (foreign && TIME_UNITS.test(w1))) return all;
    if (water && WATER_AMOUNT.test(whole.slice(at + all.length - `${w1}${gap2 ?? ''}${w2 ?? ''}`.length))) return all;
    if (!UNITS.test(w1) && !(foreign && FOREIGN_UNITS.test(w1)) && !sameThing(w1, names) && !(w2 && /^\p{Ll}/u.test(w1) && sameThing(w2, names))) return all;
    const f = (s: string) => format(parse(s) * k, w1, comma);
    return `${f(a)}${b ? `${dash}${f(b)}` : ''}${gap}${w1}${gap2 ?? ''}${w2 ?? ''}`;
  });
}

/** Wiegeschritt beim Kochen. `held` = Dampfwasser: So viel kommt hinein, egal wie viele Portionen es werden. */
export type ScaledStep = Exclude<Step, WeighStep> | (WeighStep & { held?: number });

/** Schritte für die gewünschte Menge: Texte und das Zielgewicht beim Einkochen wandern mit, Dampfwasser nicht. */
export function scaleSteps(recipe: Recipe, k: number): ScaledStep[] {
  if (k === 1) return recipe.steps;
  const foreign = !!recipe.lang && !/^de/.test(recipe.lang);
  const names = recipe.ingredients.flatMap((g) => g.name.toLowerCase().match(/\p{L}+/gu) ?? []).filter((x) => !foreign || !PARTICLES.test(x));
  const comma = recipe.lang !== 'en';
  const steam = steamWater(recipe);
  const fixed = [...steam.values()].includes('all');
  const amounts = new Map(recipe.ingredients.map((g) => [g.id, g.amount]));
  return recipe.steps.map((s, i) => {
    const out: ScaledStep = { ...s };
    const how = steam.get(i);
    let by = k;
    if (out.type === 'weigh' && how) {
      const amount = out.amount ?? amounts.get(out.ingredient)!;
      out.held = waterFor(amount, k, how);
      by = out.held / amount;
    }
    if (typeof out.text === 'string') out.text = scaleText(out.text, by, names, comma, foreign, fixed);
    if (out.type === 'reduce' && out.target_g !== undefined) out.target_g = Math.max(1, Math.round(out.target_g * k));
    return out;
  });
}
