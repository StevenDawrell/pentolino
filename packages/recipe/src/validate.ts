import { LIMITS, SCHEMA_ID, maxSpeed } from './limits';
import { countsAsMass, fillLevels, fillLimit } from './fill';
import { UNITS, STEP_TYPES, WHERE, type Recipe, type Unit } from './types';

export type IssueLevel = 'error' | 'warning';

/**
 * Ein Fund der Prüfung. Bewusst ohne fertigen Text: `code` und `params`
 * werden erst in der App in die Sprache des Nutzers übersetzt (siehe @pentolino/i18n).
 */
export interface Issue {
  level: IssueLevel;
  code: IssueCode;
  /** Wo im JSON, z. B. "steps[3].temp_c". Leer bei Funden, die das ganze Rezept betreffen. */
  path: string;
  params: Record<string, string | number>;
}

export const ISSUE_CODES = [
  'json.syntax', 'root.object', 'text.type', 'schema.version', 'title.missing', 'servings.range', 'lang.invalid',
  'ingredients.empty', 'ingredient.id.missing', 'ingredient.id.duplicate', 'ingredient.name.missing',
  'ingredient.amount.invalid', 'ingredient.unit.unknown', 'ingredient.base.multiple',
  'fill.exceeded', 'fill.high', 'fill.full',
  'values.missing', 'steps.empty', 'step.type.unknown', 'step.ingredient.unknown', 'step.amount.invalid', 'step.where.invalid', 'step.percent.range', 'step.text.missing',
  'step.time.range', 'step.temp.range', 'step.temp.forbidden', 'step.target.range', 'step.reduce.temp',
  'step.turbo.hot', 'step.turbo.time', 'step.speed.range', 'step.ramp.invalid', 'step.reverse.type',
  'step.cup.invalid', 'step.speed.hot', 'step.speed.afterhot', 'step.speed.capped', 'step.time.fast',
  'step.speed.full', 'step.knead.time', 'step.knead.pause', 'step.knead.flour', 'step.saute.limit', 'step.steam.water', 'ingredient.unused', 'ingredient.partial', 'sizes.invalid',
] as const;
export type IssueCode = (typeof ISSUE_CODES)[number];

export interface ValidationResult {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  /** Das Rezept, wenn es fehlerfrei ist. Bei Fehlern `null`. */
  recipe: Recipe | null;
  /** Das geparste JSON, auch bei Fehlern (für die Fehleranzeige). */
  raw: unknown;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = Number.isInteger;
const inRange = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Mehl in den Sprachen der App. „Mehligkochende Kartoffeln“ und Paniermehl zählen nicht. */
const FLOUR = /(?<!panier)mehl(?!ig)|\bflour\b|\bfarine\b|\bfarina\b|\bharina\b/i;

/**
 * Prüft ein Rezept vollständig, bevor irgendetwas ans Gerät geht.
 * Nimmt einen JSON-Text oder ein bereits geparstes Objekt.
 */
export function validateRecipe(input: string | unknown): ValidationResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const err = (code: IssueCode, path = '', params: Issue['params'] = {}) => errors.push({ level: 'error', code, path, params });
  const warn = (code: IssueCode, path = '', params: Issue['params'] = {}) => warnings.push({ level: 'warning', code, path, params });
  const done = (raw: unknown): ValidationResult => ({ ok: errors.length === 0, errors, warnings, recipe: errors.length === 0 ? (raw as Recipe) : null, raw });

  let r: unknown = input;
  if (typeof input === 'string') {
    try {
      r = JSON.parse(input.replace(/^\uFEFF/, ''));
    } catch (e) {
      err('json.syntax', '', { message: e instanceof Error ? e.message : String(e) });
      return done(null);
    }
  }
  if (!isObj(r)) {
    err('root.object');
    return done(r);
  }

  /** Freitexte landen unverändert in der Anzeige und in der Ansage. */
  const text = (o: Record<string, unknown>, path: string, ...keys: string[]) => {
    for (const k of keys) if (o[k] !== undefined && o[k] !== null && typeof o[k] !== 'string') err('text.type', `${path}${k}`);
  };
  text(r, '', 'notes', 'source');

  if (r.schema !== SCHEMA_ID) err('schema.version', 'schema', { expected: SCHEMA_ID });
  if (typeof r.title !== 'string' || !r.title.trim()) err('title.missing', 'title');
  if (!isInt(r.servings) || !inRange(r.servings, LIMITS.servingsMin, LIMITS.servingsMax)) {
    err('servings.range', 'servings', { min: LIMITS.servingsMin, max: LIMITS.servingsMax });
  }
  if (r.lang !== undefined && (typeof r.lang !== 'string' || !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(r.lang))) err('lang.invalid', 'lang');

  // Zutaten
  const uses = new Map<string, number>();
  const masses = new Map<string, number>();
  const flour = new Map<string, number>();
  const optional = new Set<string>();
  let bases = 0;
  if (!Array.isArray(r.ingredients) || r.ingredients.length === 0) {
    err('ingredients.empty', 'ingredients');
  } else {
    r.ingredients.forEach((g: unknown, i: number) => {
      const p = `ingredients[${i}]`;
      if (!isObj(g)) {
        err('ingredient.id.missing', p, { i });
        return;
      }
      if (typeof g.id !== 'string' || !g.id.trim()) err('ingredient.id.missing', `${p}.id`, { i });
      else if (uses.has(g.id)) err('ingredient.id.duplicate', `${p}.id`, { id: g.id });
      else uses.set(g.id, 0);
      if (typeof g.name !== 'string' || !g.name.trim()) err('ingredient.name.missing', `${p}.name`);
      text(g, `${p}.`, 'note');
      const amountOk = typeof g.amount === 'number' && Number.isFinite(g.amount) && g.amount > 0;
      if (!amountOk) err('ingredient.amount.invalid', `${p}.amount`);
      if (!(UNITS as readonly unknown[]).includes(g.unit)) {
        err('ingredient.unit.unknown', `${p}.unit`, { unit: String(g.unit), allowed: UNITS.join(', ') });
      } else if (amountOk && countsAsMass(g.unit as Unit)) {
        masses.set(String(g.id), (masses.get(String(g.id)) ?? 0) + (g.amount as number));
        if (FLOUR.test(String(g.name))) flour.set(String(g.id), g.amount as number);
      }
      if (g.unit === 'taste') optional.add(String(g.id));
      if (g.base === true) bases++;
    });
  }
  if (bases > 1) err('ingredient.base.multiple', 'ingredients');
  const allSteps = Array.isArray(r.steps) ? r.steps : [];
  const fill = fillLevels(masses, allSteps);
  const mass = Math.max(...fill);
  if (mass > fillLimit(r)) err('fill.exceeded', 'ingredients', { mass: Math.round(mass), max: fillLimit(r) });
  else if (mass > LIMITS.fillMaxG) warn('fill.full', 'ingredients', { mass: Math.round(mass), max: LIMITS.fillMaxG });
  else if (mass > LIMITS.fillWarnG) warn('fill.high', 'ingredients', { mass: Math.round(mass), max: LIMITS.fillMaxG });

  /** Verwogene Teilmengen je Zutat. NaN = einmal ganz. */
  const portions = new Map<string, number>();
  // Schritte
  if (!Array.isArray(r.steps) || r.steps.length === 0) {
    err('steps.empty', 'steps');
  } else {
    let hot = false;
    /** Füllstände nur für Mehl und nur für das, was unten im Topf ist (ohne Kocheinsatz). */
    const flourAt = fillLevels(flour, allSteps);
    const waterAt = fillLevels(masses, allSteps, (where) => where === undefined);
    /** Laufzeit anderer Schritte seit dem letzten Kneten. */
    let sinceKnead = Infinity;
    r.steps.forEach((s: unknown, i: number) => {
      const p = `steps[${i}]`;
      if (!isObj(s) || !(STEP_TYPES as readonly unknown[]).includes(s.type)) {
        err('step.type.unknown', `${p}.type`, { type: String(isObj(s) ? s.type : s), allowed: STEP_TYPES.join(', ') });
        return;
      }
      const type = s.type as string;
      if (type !== 'manual') text(s, `${p}.`, 'text');

      if (type === 'weigh' || type === 'season') {
        const ref = s.ingredient;
        if (typeof ref !== 'string' || !uses.has(ref)) err('step.ingredient.unknown', `${p}.ingredient`, { ref: String(ref) });
        else uses.set(ref, (uses.get(ref) ?? 0) + 1);
        if (type === 'weigh' && typeof ref === 'string') portions.set(ref, (portions.get(ref) ?? 0) + (typeof s.amount === 'number' ? s.amount : NaN));
        if (type === 'weigh') {
          if (s.amount !== undefined && !(typeof s.amount === 'number' && Number.isFinite(s.amount) && s.amount > 0)) err('step.amount.invalid', `${p}.amount`);
          if (s.where !== undefined && !(WHERE as readonly unknown[]).includes(s.where)) err('step.where.invalid', `${p}.where`, { allowed: WHERE.join(', ') });
        }
        if (type === 'season' && !inRange(s.percent, LIMITS.seasonPercentMin, LIMITS.seasonPercentMax)) {
          err('step.percent.range', `${p}.percent`, { min: LIMITS.seasonPercentMin, max: LIMITS.seasonPercentMax });
        }
        return;
      }
      if (type === 'manual') {
        if (typeof s.text !== 'string' || !s.text.trim()) err('step.text.missing', `${p}.text`);
        if (s.empties === true) hot = false;
        return;
      }

      // Maschinenschritt
      if (!isInt(s.time_s) || !inRange(s.time_s, LIMITS.timeMinS, LIMITS.timeMaxS)) {
        err('step.time.range', `${p}.time_s`, { min: LIMITS.timeMinS, max: LIMITS.timeMaxS });
      }
      const t = s.temp_c;
      const hasTemp = t !== undefined && t !== null;
      if (hasTemp && !inRange(t, LIMITS.tempMinC, LIMITS.tempMaxC)) {
        err('step.temp.range', `${p}.temp_c`, { value: String(t), min: LIMITS.tempMinC, max: LIMITS.tempMaxC });
      }
      if ((type === 'steam' || type === 'knead') && hasTemp) err('step.temp.forbidden', `${p}.temp_c`, { type });
      if (type === 'reduce') {
        if (!isInt(s.target_g) || !inRange(s.target_g, LIMITS.reduceTargetMinG, LIMITS.fillMaxG)) {
          err('step.target.range', `${p}.target_g`, { min: LIMITS.reduceTargetMinG, max: LIMITS.fillMaxG });
        }
        if (!(typeof t === 'number' && t >= LIMITS.reduceMinTempC)) err('step.reduce.temp', `${p}.temp_c`, { min: LIMITS.reduceMinTempC });
      }
      const usesSpeed = type !== 'knead' && type !== 'steam' && type !== 'turbo';
      if (type === 'turbo') {
        if (typeof t === 'number' && t > LIMITS.hotThresholdC) err('step.turbo.hot', `${p}.temp_c`, { limit: LIMITS.hotThresholdC });
        else if (hot) err('step.turbo.hot', p, { limit: LIMITS.hotThresholdC });
        if (typeof s.time_s === 'number' && s.time_s > LIMITS.turboMaxS) err('step.turbo.time', `${p}.time_s`, { max: LIMITS.turboMaxS });
      } else if (usesSpeed && (!isInt(s.speed) || !inRange(s.speed, LIMITS.speedMin, LIMITS.speedMax))) {
        err('step.speed.range', `${p}.speed`, { value: String(s.speed), min: LIMITS.speedMin, max: LIMITS.speedMax });
      }
      if (s.ramp_to !== undefined) {
        const ok = isInt(s.ramp_to) && inRange(s.ramp_to, LIMITS.speedMin, LIMITS.speedMax) && typeof s.speed === 'number' && s.ramp_to > s.speed;
        if (!ok) err('step.ramp.invalid', `${p}.ramp_to`, { min: LIMITS.speedMin, max: LIMITS.speedMax });
      }
      if (s.reverse !== undefined && typeof s.reverse !== 'boolean') err('step.reverse.type', `${p}.reverse`);
      if (s.cup !== undefined && s.cup !== 'on' && s.cup !== 'off') err('step.cup.invalid', `${p}.cup`);

      const top = Math.max(typeof s.speed === 'number' ? s.speed : 0, typeof s.ramp_to === 'number' ? s.ramp_to : 0);
      if (typeof t === 'number' && t > LIMITS.hotThresholdC && top > LIMITS.hotSpeedMax) {
        err('step.speed.hot', `${p}.speed`, { speed: top, temp: t, max: maxSpeed(t) });
      } else if (hot && top > LIMITS.hotSpeedMax) {
        warn('step.speed.afterhot', `${p}.speed`, { speed: top });
      }
      const cap = maxSpeed(typeof t === 'number' ? t : null, s.reverse === true);
      if (top > cap && top <= LIMITS.hotSpeedMax) warn('step.speed.capped', `${p}.speed`, { speed: top, max: cap });
      if (top >= LIMITS.fastFromSpeed && typeof s.time_s === 'number' && s.time_s > LIMITS.fastTimeMaxS) {
        warn('step.time.fast', `${p}.time_s`, { from: LIMITS.fastFromSpeed, minutes: LIMITS.fastTimeMaxS / 60 });
      }
      const inside = Math.round(fill[i]!);
      if ((type === 'turbo' || top >= LIMITS.speedMax) && inside > LIMITS.fullSpeedMaxG) {
        warn('step.speed.full', `${p}.speed`, { speed: LIMITS.speedMax, mass: inside, max: LIMITS.fullSpeedMaxG });
      }
      const time = typeof s.time_s === 'number' ? s.time_s : 0;
      if (type === 'knead') {
        const g = Math.round(flourAt[i]!);
        if (time > LIMITS.kneadMaxS) warn('step.knead.time', `${p}.time_s`, { max: LIMITS.kneadMaxS });
        if (sinceKnead < LIMITS.kneadPauseS) warn('step.knead.pause', p, { minutes: LIMITS.kneadPauseS / 60 });
        if (g > LIMITS.flourFirmMaxG) warn('step.knead.flour', p, { mass: g, firm: LIMITS.flourFirmMaxG, max: LIMITS.flourMaxG });
      }
      sinceKnead = type === 'knead' ? 0 : sinceKnead + time;
      // Das Öl kommt zu den 500 g dazu, deshalb erst ab 10 % darüber.
      if (type === 'saute' && (inside > LIMITS.sauteMaxG * 1.1 || time > LIMITS.sauteMaxS)) {
        warn('step.saute.limit', p, { max: LIMITS.sauteMaxG, minutes: LIMITS.sauteMaxS / 60 });
      }
      if (type === 'steam' && waterAt[i]! < LIMITS.steamWaterMinG) {
        warn('step.steam.water', p, { mass: Math.round(waterAt[i]!), min: LIMITS.steamWaterMinG });
      }
      if (typeof t === 'number' && t >= LIMITS.hotThresholdC) hot = true;
    });
    // Nur ein Teil kommt in den Topf oder mehr, als auf der Zutatenliste steht: beim Import oft ein Lesefehler.
    for (const g of (Array.isArray(r.ingredients) ? r.ingredients : []) as { id?: string; name?: string; amount?: number; unit?: string }[]) {
      const used = portions.get(g?.id ?? '');
      if (!used || !g.amount || (g.unit !== 'g' && g.unit !== 'ml')) continue;
      if (used < g.amount * 0.9 || used > g.amount * 1.1) warn('ingredient.partial', 'ingredients', { name: String(g.name), used: Math.round(used), total: Math.round(g.amount), unit: g.unit });
    }
    uses.forEach((n, id) => {
      if (n === 0 && !optional.has(id)) {
        const g = (r.ingredients as { id?: unknown; name?: unknown }[]).find((x) => x.id === id);
        warn('ingredient.unused', 'ingredients', { id, name: typeof g?.name === 'string' ? g.name : id });
      }
    });
  }

  // Weitere Portionsgrößen müssen für sich genommen genauso stimmen. Dort reicht der erste Fehler.
  if (r.sizes !== undefined) {
    const sizes: unknown[] = Array.isArray(r.sizes) ? r.sizes : [null];
    sizes.forEach((s, i) => {
      const own = isObj(s) ? { schema: SCHEMA_ID, title: 'x', device: r.device, servings: s.servings, ingredients: s.ingredients, steps: s.steps } : null;
      if (!validateRecipe(own).ok) err('sizes.invalid', `sizes[${i}]`, { n: isObj(s) ? String(s.servings) : '?' });
    });
  }
  return done(r);
}
