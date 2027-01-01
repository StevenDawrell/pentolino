import { LIMITS, SCHEMA_ID, maxSpeed } from './limits';
import { scaleRecipe } from './scale';
import { MACHINE_TYPES, STEP_TYPES, UNITS, type Recipe, type StepType } from './types';
import { validateRecipe, type Issue } from './validate';

/**
 * Rezept von Hand bearbeiten. Der Entwurf ist das Rezept selbst, nur dürfen Werte noch fehlen oder falsch sein.
 * So geht beim Öffnen und Speichern nichts verloren, und die Pfade der Prüfung passen direkt auf die Felder.
 * Alle Funktionen geben ein neues Rezept zurück.
 */
export type EditIngredient = { id: string; name: string; amount?: unknown; unit: string; base?: boolean; note?: string; [k: string]: unknown };
export type EditStep = { type: string; [k: string]: unknown };
export type EditRecipe = { schema: string; title: string; servings: unknown; notes?: string; ingredients: EditIngredient[]; steps: EditStep[]; [k: string]: unknown };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/** Felder je Schritt-Art, in der Reihenfolge des Formulars. */
export const STEP_FIELDS = {
  weigh: ['ingredient', 'amount', 'where', 'text'],
  season: ['ingredient', 'percent', 'text'],
  manual: ['text', 'empties'],
  chop: ['time_s', 'speed', 'ramp_to', 'cup', 'text'],
  mix: ['time_s', 'temp_c', 'speed', 'reverse', 'cup', 'text'],
  blend: ['time_s', 'speed', 'ramp_to', 'cup', 'text'],
  cook: ['time_s', 'temp_c', 'speed', 'reverse', 'cup', 'text'],
  saute: ['time_s', 'temp_c', 'speed', 'reverse', 'cup', 'text'],
  steam: ['time_s', 'cup', 'text'],
  knead: ['time_s', 'text'],
  turbo: ['time_s', 'text'],
  reduce: ['target_g', 'time_s', 'temp_c', 'speed', 'reverse', 'cup', 'text'],
} as const satisfies Record<StepType, readonly string[]>;
export type StepField = (typeof STEP_FIELDS)[StepType][number];
const ALL_FIELDS: readonly StepField[] = ['ingredient', 'amount', 'where', 'percent', 'target_g', 'time_s', 'temp_c', 'speed', 'ramp_to', 'reverse', 'cup', 'text', 'empties'];

const isType = (t: unknown): t is StepType => (STEP_TYPES as readonly unknown[]).includes(t);
const isMachine = (s: EditStep): boolean => (MACHINE_TYPES as readonly string[]).includes(s.type);

/** Was das Formular zeigt: die Felder der Art und alles, was sonst noch gesetzt ist. Sonst bliebe ein Fehler unsichtbar. */
export function stepFields(s: EditStep): StepField[] {
  const own: readonly StepField[] = isType(s.type) ? STEP_FIELDS[s.type] : ['text'];
  return ALL_FIELDS.filter((f) => own.includes(f) || (s[f] !== undefined && s[f] !== null)).sort((a, b) => place(own, a) - place(own, b));
}
const place = (own: readonly StepField[], f: StepField): number => (own.includes(f) ? own.indexOf(f) : own.length);

/** Bereich, der im Formular neben dem Feld steht. */
export function fieldRange(s: EditStep, f: StepField): { min: number; max: number } | null {
  const L = LIMITS;
  switch (f) {
    case 'temp_c': return { min: s.type === 'reduce' ? L.reduceMinTempC : L.tempMinC, max: L.tempMaxC };
    case 'speed': return { min: L.speedMin, max: maxSpeed(typeof s.temp_c === 'number' ? s.temp_c : null, s.reverse === true) };
    case 'ramp_to': return { min: Math.min(L.speedMax, (typeof s.speed === 'number' ? s.speed : L.speedMin) + 1), max: L.speedMax };
    case 'percent': return { min: L.seasonPercentMin, max: L.seasonPercentMax };
    case 'target_g': return { min: L.reduceTargetMinG, max: L.fillMaxG };
    default: return null;
  }
}

/** Längste Laufzeit für diesen Schritt. */
export function maxTime(s: EditStep): number {
  const L = LIMITS;
  if (s.type === 'turbo') return L.turboMaxS;
  if (s.type === 'knead') return L.kneadMaxS;
  if (s.type === 'saute') return L.sauteMaxS;
  const top = Math.max(...[s.speed, s.ramp_to].map((v) => (typeof v === 'number' ? v : 0)));
  return top >= L.fastFromSpeed ? L.fastTimeMaxS : L.timeMaxS;
}

// ---------- Öffnen und Schließen ----------

export const blankRecipe = (lang: string): EditRecipe => ({ schema: SCHEMA_ID, lang, title: '', servings: 4, ingredients: [], steps: [] });

/** Zahl aus einem Eingabefeld. Leer = `undefined`, Unlesbares bleibt Text und fällt so durch die Prüfung. */
export function readNumber(input: string, comma = true): number | string | undefined {
  const s = input.trim().replace(/[\s'’]/g, '');
  if (!s) return undefined;
  const [point, group] = comma ? [',', '.'] : ['.', ','];
  // „1.000 g“ heißt auf Deutsch tausend, „1.5“ meint trotzdem eineinhalb.
  const plain = new RegExp(`^[1-9]\\d{0,2}(?:\\${group}\\d{3})+(?:\\${point}\\d*)?$`).test(s) ? s.replaceAll(group!, '') : s;
  const n = plain.replace(',', '.');
  return /^(?:\d+\.?\d*|\.\d+)$/.test(n) ? Number(n) : input;
}

const asNumber = (v: unknown): unknown => (typeof v === 'string' ? readNumber(v, false) : v);

/**
 * Macht aus beliebigem JSON einen Entwurf. Was die Prüfung besteht, bleibt genau, wie es ist. Repariert wird nur,
 * wofür es im Formular kein Feld gibt: fehlende oder doppelte Kennungen, falsche Datentypen, Schema und Sprache.
 */
export function toEditable(raw: unknown): EditRecipe | null {
  if (!isObj(raw) || !(Array.isArray(raw.ingredients) || Array.isArray(raw.steps) || typeof raw.title === 'string')) return null;
  if (validateRecipe(raw).ok) return raw as EditRecipe;
  // Für weitere Portionsgrößen gibt es kein Feld. Beim Nachbessern bleibt nur die Hauptgröße.
  const { lang, source, notes, sizes: _sizes, ...rest } = raw;
  const taken = new Set<string>();
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined) : []);
  const ingredients = list(raw.ingredients).map((g): EditIngredient => {
    const o = isObj(g) ? g : { name: text(g) };
    let id = text(o.id).trim() ? text(o.id) : freshId(taken);
    if (taken.has(id)) id = freshId(taken);
    taken.add(id);
    const { note, base, ...more } = o;
    return { ...more, id, name: text(o.name), amount: asNumber(o.amount), unit: text(o.unit), ...(base === true && { base }), ...(text(note) && { note: text(note) }) };
  });
  const steps = list(raw.steps).map((s): EditStep => {
    if (!isObj(s)) return { type: 'manual', text: text(s) };
    const o: EditStep = { ...s, type: text(s.type) };
    for (const f of ALL_FIELDS) {
      if (o[f] === undefined) continue;
      const v = f === 'text' || f === 'ingredient' ? text(o[f]) : f === 'where' || f === 'cup' ? o[f] : asNumber(o[f]);
      if (v === null || v === undefined || (f === 'text' && v === '')) delete o[f];
      else o[f] = v;
    }
    return o;
  });
  return {
    ...rest, schema: SCHEMA_ID, title: text(raw.title), servings: asNumber(raw.servings), ingredients, steps,
    ...(typeof lang === 'string' && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang) && { lang }),
    ...(typeof source === 'string' && { source }), ...(text(notes) && { notes: text(notes) }),
  };
}

/** Weitere Portionsgrößen passen nur zum unveränderten Rezept. Wer Zutaten, Schritte oder Portionen ändert, behält diese eine Fassung. */
export function keepSizes(before: EditRecipe, after: EditRecipe): EditRecipe {
  if (!after.sizes || (after.ingredients === before.ingredients && after.steps === before.steps && after.servings === before.servings)) return after;
  const { sizes: _sizes, ...own } = after;
  return own as EditRecipe;
}

/** Der Import hat Zeit, Temperatur und Stufe nur angenommen. Leere Felder sind ehrlicher als geratene. */
export function withoutGuesses(r: EditRecipe): EditRecipe {
  return { ...r, steps: r.steps.map((s) => {
    if (!isMachine(s) || s.type === 'turbo') return s;
    const { time_s: _time, temp_c: _temp, speed: _speed, ramp_to: _ramp, ...rest } = s;
    return rest as EditStep;
  }) };
}

/** Leerzeichen am Rand fallen erst beim Speichern weg, beim Tippen wären sie weg, bevor das nächste Wort kommt. */
export function finishRecipe(r: EditRecipe): EditRecipe {
  const trim = <T extends Obj>(o: T, ...keys: string[]): T => {
    const out: Obj = { ...o };
    for (const k of keys) {
      if (typeof out[k] !== 'string') continue;
      out[k] = out[k].trim();
      if (!out[k] && k !== 'title' && k !== 'name') delete out[k];
    }
    return out as T;
  };
  return { ...trim(r, 'title', 'notes'), ingredients: r.ingredients.map((g) => trim(g, 'name', 'note')), steps: r.steps.map((s) => trim(s, 'text')) } as EditRecipe;
}

// ---------- Ändern ----------

/** Setzt Felder. `undefined` nimmt ein Feld heraus, statt es leer stehen zu lassen. */
export function put<T extends Obj>(o: T, patch: Obj): T {
  const out: Obj = { ...o, ...patch };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete out[k];
  return out as T;
}
const at = <T>(list: readonly T[], i: number, f: (x: T) => T): T[] => list.map((x, n) => (n === i ? f(x) : x));

function freshId(taken: ReadonlySet<string>): string {
  let n = taken.size + 1;
  while (taken.has(`zutat-${n}`)) n++;
  return `zutat-${n}`;
}

export const addIngredient = (r: EditRecipe): EditRecipe =>
  ({ ...r, ingredients: [...r.ingredients, { id: freshId(new Set(r.ingredients.map((g) => g.id))), name: '', unit: 'g' }] });

/** Die Kennung bleibt immer gleich, auch beim Umbenennen. Darum verlieren Schritte ihre Zutat nicht. */
export function changeIngredient(r: EditRecipe, i: number, patch: Obj): EditRecipe {
  const g = r.ingredients[i];
  if (!g) return r;
  const { id: _id, ...rest } = patch;
  // „nach Geschmack“ hat keine Menge. Danach muss wieder eine eingetragen werden, sonst stünde dort still 1 g.
  const amount = rest.unit === undefined || rest.unit === g.unit ? {} : rest.unit === 'taste' ? { amount: 1 } : g.unit === 'taste' ? { amount: undefined } : {};
  const ingredients = r.ingredients.map((x, n) => (n === i ? put(x, { ...amount, ...rest }) : rest.base === true && x.base ? put(x, { base: undefined }) : x));
  return { ...r, ingredients };
}

/** Schritte, die eine Zutat brauchen. */
export const stepsWith = (r: EditRecipe, id: string): number[] => r.steps.flatMap((s, i) => ((s.type === 'weigh' || s.type === 'season') && s.ingredient === id ? [i] : []));

/** Nimmt die Zutat heraus und mit ihr die Schritte, die ohne sie ins Leere zeigen würden. */
export function removeIngredient(r: EditRecipe, i: number): { recipe: EditRecipe; steps: number } {
  const gone = r.ingredients[i];
  if (!gone) return { recipe: r, steps: 0 };
  const orphans = stepsWith(r, gone.id);
  return { recipe: { ...r, ingredients: r.ingredients.filter((_, n) => n !== i), steps: r.steps.filter((_, n) => !orphans.includes(n)) }, steps: orphans.length };
}

/** Sinnvolle Anfangswerte, alle innerhalb der Gerätegrenzen. Das Zielgewicht beim Einkochen kennt nur der Nutzer. */
export function newStep(type: StepType, r: EditRecipe): EditStep {
  const unused = r.ingredients.find((g) => !stepsWith(r, g.id).length)?.id ?? '';
  switch (type) {
    case 'weigh': return { type, ingredient: unused };
    case 'season': return { type, ingredient: unused, percent: 0.8 };
    case 'manual': return { type, text: '' };
    case 'chop': return { type, time_s: 5, speed: 5 };
    case 'mix': return { type, time_s: 30, speed: 3 };
    case 'blend': return { type, time_s: 60, speed: 6, cup: 'on' };
    case 'cook': return { type, time_s: 600, temp_c: 100, speed: 1, reverse: true };
    case 'saute': return { type, time_s: 180, temp_c: 120, speed: 1, reverse: true, cup: 'off' };
    case 'steam': return { type, time_s: 1200 };
    case 'knead': return { type, time_s: LIMITS.kneadMaxS };
    case 'turbo': return { type, time_s: 3 };
    case 'reduce': return { type, time_s: 900, temp_c: 100, speed: 1, cup: 'off' };
  }
}

export const insertStep = (r: EditRecipe, i: number, s: EditStep): EditRecipe => ({ ...r, steps: [...r.steps.slice(0, i), s, ...r.steps.slice(i)] });
export const removeStep = (r: EditRecipe, i: number): EditRecipe => ({ ...r, steps: r.steps.filter((_, n) => n !== i) });
export const changeStep = (r: EditRecipe, i: number, patch: Obj): EditRecipe => ({ ...r, steps: at(r.steps, i, (s) => put(s, patch)) });

export function moveStep(r: EditRecipe, from: number, to: number): EditRecipe {
  const s = r.steps[from];
  return !s || to < 0 || to >= r.steps.length ? r : insertStep(removeStep(r, from), to, s);
}

/** Andere Art: Was auch dort passt, bleibt stehen, der Rest fällt weg. Fehlendes kommt aus den Anfangswerten. */
export function changeStepType(r: EditRecipe, i: number, type: StepType): EditRecipe {
  const old = r.steps[i];
  if (!old || old.type === type) return r;
  const keep = Object.fromEntries(STEP_FIELDS[type].flatMap((f) => (old[f] === undefined ? [] : [[f, old[f]]])));
  return { ...r, steps: at(r.steps, i, () => ({ ...newStep(type, r), ...keep })) };
}

/** Rechnet Mengen, Teilmengen und Texte auf die eingestellten Portionen um. `from` = Portionen, für die sie jetzt gelten. */
export function rescale(r: EditRecipe, from: number): EditRecipe {
  const to = r.servings;
  const { recipe } = validateRecipe({ ...r, servings: from });
  if (!recipe || typeof to !== 'number' || to === from) return r;
  return scaleRecipe(recipe, to) as unknown as EditRecipe;
}

// ---------- Funde der Prüfung den Feldern zuordnen ----------

export interface EditCheck {
  recipe: Recipe | null;
  errors: number;
  warnings: number;
  /** Funde je Pfad, z. B. „steps[3].speed“. */
  at: Map<string, Issue[]>;
}

/** Die Prüfung nennt bei manchen Funden nur die ganze Zutatenliste. Im Formular stehen sie bei der Zutat. */
function target(r: EditRecipe, i: Issue): string {
  if (i.code !== 'ingredient.unused' && i.code !== 'ingredient.partial') return i.path;
  const n = r.ingredients.findIndex((g) => (i.params.id !== undefined ? g.id === i.params.id : g.name === i.params.name && stepsWith(r, g.id).length > 0));
  return n < 0 ? i.path : `ingredients[${n}]`;
}

export function checkEdit(r: EditRecipe): EditCheck {
  const v = validateRecipe(finishRecipe(r));
  const map = new Map<string, Issue[]>();
  for (const i of [...v.errors, ...v.warnings]) {
    const p = target(r, i);
    map.set(p, [...(map.get(p) ?? []), i]);
  }
  return { recipe: v.recipe, errors: v.errors.length, warnings: v.warnings.length, at: map };
}

/** Wert unter einem Pfad der Prüfung. */
function valueAt(r: EditRecipe, path: string): unknown {
  return (path.match(/[^.[\]]+/g) ?? []).reduce<unknown>((v, k) => (typeof v === 'object' && v !== null ? (v as Obj)[k] : undefined), r);
}

/** Fehlt nur etwas, ist noch nichts falsch gemacht. Das unterscheidet ein neues Rezept von einem kaputten. */
export function isMissing(r: EditRecipe, i: Issue): boolean {
  const v = valueAt(r, i.path);
  return i.level === 'error' && i.path !== '' && (v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length));
}

export const isUnit = (u: string): boolean => (UNITS as readonly string[]).includes(u);
