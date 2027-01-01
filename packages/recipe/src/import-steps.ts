import { countsAsMass } from './fill';
import { machineStep, parseNumber, type AddNote, type DraftIngredient, type DraftStep, type DraftWeigh, type Settings } from './import-draft';
import { AMOUNT, fold, programOf, STEP, type ImportLang, type StepWords } from './import-words';
import { LIMITS } from './limits';
import type { MachineStep, Unit, Where } from './types';

/**
 * Zutaten und Schritte auf Englisch, Französisch, Italienisch und Spanisch. Anders als im Deutschen steht das
 * Verb vor den Werten („chop 5 sec/speed 5“), Zutaten sind klein geschrieben und bestehen aus mehreren Wörtern.
 * Alle Wörter kommen aus der Tabelle der einen erkannten Sprache (import-words.ts).
 */
export type Foreign = Exclude<ImportLang, 'de'>;

// ---------- Mengen ----------

/** Stellenzahl begrenzt, damit endlose Ziffernfolgen den Leser nicht ausbremsen. */
const NUM = '(?:\\d{1,3}\\s?[½¼¾⅓⅔⅛]|\\d{1,3}\\s(?:(?:and|et|e|y|&)\\s)?\\d{1,2}\\/\\d{1,2}|\\d{1,3}\\/\\d{1,3}|[½¼¾⅓⅔⅛]|\\d{1,6}(?:[.,]\\d{1,3})?)';
const ABOUT = '(?:about |approx\\.? |env\\.? |environ |circa |ca\\.? |aprox\\.? |unos |unas )?';
/** Längere Zeilen sind keine Zutat, sondern Unsinn. */
const LINE_MAX = 200;
/** „400 g“ und „1 kg“, nicht „400 garlic“ */
const END = '(?![a-z])\\.?';

const once = <K extends string, V>(make: (key: K) => V) => {
  const made = new Map<K, V>();
  return (key: K): V => {
    let v = made.get(key);
    if (v === undefined) { v = make(key); made.set(key, v); }
    return v;
  };
};

/** Aus der Tabelle gebaute Muster, einmal je Sprache. */
const amountRules = once((lang: Foreign) => {
  const w = AMOUNT[lang];
  const unit = `(?:${[...w.units.map(([rx]) => rx), w.counts].join('|')})`;
  const heaped = `(?:${w.heaped})`;
  const measured = `\\s?(?:(${heaped})\\s)?(${unit})${END}(?:\\s(${heaped})(?![a-z]))?`;
  const numbers = Object.keys(w.numbers).sort((a, b) => b.length - a.length).join('|');
  return {
    w,
    units: w.units.map(([rx, u, mult]): [RegExp, Unit, number] => [new RegExp(`^(?:${rx})$`), u, mult]),
    count: new RegExp(`^(?:${w.counts})$`),
    only: new RegExp(`^(?:${NUM}\\s?[-–]\\s?)?(${NUM})(?:${measured})?$`),
    first: new RegExp(`^(${NUM})(?:${measured}|(?=[\\s(]))\\s?(.*)$`),
    last: new RegExp(`^(.*?[a-z)](?:\\s\\d{2,4}(?=\\s\\d+\\s?k?g\\b))?)[\\s:–-]{1,3}(${NUM})(?:${measured})?$`), // „farina 00 200 g“
    times: new RegExp(`^(\\d{1,2})\\s?[x×*]\\s?(${NUM})\\s?(${unit})${END}\\s?`),
    poundOunce: /^(\d{1,3})\s?(?:lbs?|pounds?)\.?\s(\d{1,2})\s?(?:oz|ounces?)(?![a-z])\.?/,
    alternative: new RegExp(`^[(/|]\\s?${ABOUT}(${NUM})\\s?(${unit})${END}\\s?\\)?\\s?`),
    pack: new RegExp(`^(${w.counts})${END}\\s?`),
    of: new RegExp(`^(?:(?:${w.of})\\s|d')`),
    number: new RegExp(`^(${numbers})(?:\\s|(?<='))(?=[a-z])`),
    range: new RegExp(`(?<![\\d.,/a-z])(${NUM})(?:\\s?[-–]\\s?|\\s(?:${w.range})\\s)(${NUM})(?=${measured}|[\\s)]|$)`),
    toTaste: new RegExp(`[,(]?\\s?(?<![a-z])(${w.toTaste})(?![a-z])\\)?`),
    some: new RegExp(`^(?:${w.some})(?:\\s|(?<='))`),
    article: new RegExp(`^(?:(?:${w.definite})\\s|l')`),
    inText: new RegExp(`(?<![\\d.,/a-z'])(${NUM}|${numbers})(?:${measured}|(?=\\s))\\s?(?:(${w.of})(?:\\s|(?<=')))?`, 'g'),
    behind: new RegExp(`^\\s?\\(\\s?${ABOUT}(${NUM})\\s?(${unit})${END}\\s?\\)`),
  };
});
type AmountRules = ReturnType<typeof amountRules>;

function unitOf(r: AmountRules, word: string | undefined): { unit: Unit; mult: number; label?: string } {
  const known = word && r.units.find(([rx]) => rx.test(word));
  if (known) return { unit: known[1], mult: known[2] };
  return word && r.count.test(word) ? { unit: 'pc', mult: 1, label: word } : { unit: 'pc', mult: 1 };
}

/** „1,500 g“ sind im Englischen anderthalb Kilo, „1.500 g“ auch im Italienischen und Spanischen. „1,5 kg“ bleibt 1,5. */
function numberIn(lang: Foreign, raw: string, unitWord: string | undefined, r: AmountRules): number {
  const text = raw.replace(/\s(?:and|et|e|y|&)\s/, ' ');
  const u = unitOf(r, unitWord);
  const thousands = /^[1-9]\d{0,2}([.,])\d{3}$/.exec(text)?.[1];
  if (thousands && ((countsAsMass(u.unit) && u.mult === 1) || (lang === 'en' && thousands === ','))) return Number(text.replace(thousands, ''));
  return r.w.numbers[text] ?? parseNumber(text);
}

export interface IngredientSyntax {
  /** Zeile nur aus einer Menge. */
  only: (line: string) => boolean;
  /** Zeile mit Name und Menge. */
  complete: (line: string) => boolean;
  /** Zeile, die eine Gruppe von Zutaten überschreibt. */
  heading: (line: string) => boolean;
  parse: (line: string, group: string) => DraftIngredient;
}

/** Gruppen stehen auf Rezeptseiten in Großbuchstaben. */
export const shouts = (line: string): boolean => {
  const letters = line.replace(/[^A-Za-zÄÖÜäöüß]/g, '');
  return letters.length >= 3 && letters === letters.toUpperCase();
};

export const ingredientSyntax = once((lang: Foreign): IngredientSyntax => {
  const r = amountRules(lang);
  const complete = (line: string) => line.length < LINE_MAX && [r.first, r.last, r.number].some((rx) => rx.test(fold(line)));
  return {
    // „4 cloves“ allein in einer Zeile sind Nelken.
    only: (line) => { const m = line.length < 60 ? r.only.exec(fold(line)) : null; return !!m && !(m[3] && r.count.test(m[3])); },
    complete,
    heading: (line) => !/\d/.test(line) && (shouts(line) || (line.length < 60 && line.endsWith(':'))),
    parse: (line, group) => parseLine(lang, r, line, group),
  };
});

/** Das Wort mit seinen Akzenten: „boite“ → „boîte“. */
const original = (line: string, word: string): string => {
  const at = fold(line).indexOf(word);
  return at < 0 ? word : line.slice(at, at + word.length);
};

function parseLine(lang: Foreign, r: AmountRules, raw: string, group: string): DraftIngredient {
  let s = raw.replace(/^[-•*·▢☐□–]\s*/, '').slice(0, LINE_MAX);
  // Im Französischen trennt ein Leerzeichen die Tausender: „1 500 g“.
  if (lang === 'fr') s = s.replace(/^(\d{1,2}) (\d{3})(?=\s?(?:g|ml)\b)/, '$1$2');
  const hints: string[] = [];
  const cut = (rx: RegExp): RegExpExecArray | null => {
    const m = rx.exec(fold(s));
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.trim();
    return m;
  };

  // „nach Geschmack“, „zum Servieren“
  const taste = r.toTaste.exec(fold(s));
  if (taste) {
    const at = taste.index + taste[0].indexOf(taste[1]!);
    hints.push(s.slice(at, at + taste[1]!.length).replace(/\s(?:de|di|d['’])$/, ''));
    s = `${s.slice(0, taste.index)} ${s.slice(taste.index + taste[0].length)}`.replace(/\s+/g, ' ').trim();
  }
  if (!/^\d/.test(s)) cut(r.some);
  const word = r.number.exec(fold(s));
  if (word) s = `${String(r.w.numbers[word[1]!])} ${s.slice(word[0].length)}`;
  // „5–10 g Butter“: Nachlegen geht, Herausnehmen nicht. Deshalb zählt der kleinere Wert, die Spanne steht im Hinweis.
  const span = r.range.exec(fold(s));
  if (span && parseNumber(span[1]!) < parseNumber(span[2]!)) {
    hints.push(`${span[1]}–${span[2]}`);
    s = s.slice(0, span.index) + span[1]! + s.slice(span.index + span[0].length);
  }

  let amount = 0;
  let unitWord: string | undefined;
  let mult = 1;
  let name = s;
  let label: string | undefined;
  const times = r.times.exec(fold(s));
  const both = lang === 'en' ? r.poundOunce.exec(fold(s)) : null;
  const first = times || both ? null : r.first.exec(fold(s));
  const last = times || both || first ? null : r.last.exec(fold(s));
  if (times) { // „2 x 400 g tins tomatoes“
    unitWord = times[3];
    amount = Number(times[1]) * numberIn(lang, times[2]!, unitWord, r);
    name = s.slice(times[0].length);
  } else if (both) {
    unitWord = 'oz';
    amount = Number(both[1]) * 16 + Number(both[2]);
    hints.push(s.slice(0, both[0].length));
    name = s.slice(both[0].length);
  } else if (first) {
    unitWord = first[3];
    amount = numberIn(lang, first[1]!, unitWord, r);
    if (first[2] ?? first[4]) hints.push(first[2] ?? first[4]!);
    name = s.slice(s.length - first[5]!.length);
    if (first[5] === '') { name = unitWord ?? s; unitWord = undefined; } // „4 cloves“ sind Nelken
  } else if (last) {
    unitWord = last[4];
    amount = numberIn(lang, last[2]!, unitWord, r);
    name = s.slice(0, last[1]!.length);
    if (/\b(?:type|tipo|no|n°)$/.test(fold(name))) { amount = 0; unitWord = undefined; name = s; } // „farine type 55“
  }
  const found = unitOf(r, unitWord);
  let unit = found.unit;
  mult = found.mult;
  label = found.label && original(s, found.label);
  const shown = first && amount ? s.slice(0, s.length - first[5]!.length).trim() : last ? s.slice(last[1]!.length).replace(/^[\s:–-]+/, '') : '';

  // „1 cup (250 ml)“, „8 oz/225 g“: Steht das Gewicht dabei, muss niemand umrechnen.
  const other = first && amount ? r.alternative.exec(fold(name)) : null;
  if (other) {
    const alt = unitOf(r, other[2]);
    // „2 (400 g) cans“ sind zwei zu je 400 g. Bei „2 cans (400 g)“ bleibt offen, ob je Dose oder zusammen.
    const each = !label && !countsAsMass(unit) && r.pack.test(fold(name.slice(other[0].length)));
    const clear = each || amount === 1 || countsAsMass(unit) || (label !== undefined && r.w.volumes.test(fold(label)));
    if (clear && countsAsMass(alt.unit) && (!countsAsMass(unit) || (!Number.isInteger(mult) && Number.isInteger(alt.mult)))) {
      hints.push(each ? name.slice(0, other[0].length).replace(/[()]/g, '').trim() : shown);
      amount = numberIn(lang, other[1]!, other[2], r) * (each ? amount : 1);
      ({ unit, mult, label } = { ...alt, label: undefined });
      name = name.slice(other[0].length);
    } else if (countsAsMass(unit) && countsAsMass(alt.unit)) {
      hints.push(name.slice(0, other[0].length).replace(/[()/|]/g, '').trim());
      name = name.slice(other[0].length);
    }
  }
  if (!Number.isInteger(mult) && !both && !hints.some((h) => h.includes(shown) || shown.includes(h))) hints.push(shown);
  // „400 g tin tomatoes“, „1 (400 g) can tomatoes“, „quelques brins de persil“
  if (!label) {
    const pack = r.pack.exec(fold(name));
    if (pack && name.length > pack[0].length && (lang === 'en' ? !!amount && countsAsMass(unit) : !amount)) {
      label = original(name, pack[1]!);
      name = name.slice(pack[0].length);
    }
  }
  const of = r.of.exec(fold(name));
  if (of && name.length > of[0].length) name = name.slice(of[0].length);
  name = name.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,:;.–)-]+|[\s,:;–(-]+$/g, '').trim();
  if (unit === 'pc' && !label && !name) name = s;
  if (label) name += ` (${label})`;
  if (unitWord && r.w.knifeTip[0].test(unitWord)) hints.push(r.w.knifeTip[1]);
  const base = { name, group, note: [group, ...hints].filter(Boolean).join(', '), used: 0, usedAmount: 0 };
  if (!(amount > 0)) return { ...base, amount: 1, unit: 'taste' };
  const a = amount * mult;
  return { ...base, amount: countsAsMass(unit) ? Math.max(1, Math.round(a)) : Math.round(a * 1000) / 1000, unit };
}

/** Hohlmaße ohne eindeutiges Gewicht („2 cups flour“) bleiben stehen, wie sie sind. */
export function volumeWords(lang: Foreign, ings: DraftIngredient[]): string[] {
  const { volumes } = AMOUNT[lang];
  return ings.flatMap((g) => {
    const label = g.unit === 'pc' ? /\(([^()]+)\)$/.exec(g.name)?.[1] : undefined;
    return label && volumes.test(fold(label)) ? [label] : [];
  });
}

// ---------- Einstellungen ----------

type Field = 'time' | 'temp' | 'speed' | 'turn' | 'program';
interface Token { field: Field; from: number; to: number; apply: (set: Settings) => void; fahrenheit?: [number, number] }
interface Cluster { tokens: Token[]; from: number; to: number; slash: boolean }
/** Eine gelesene Einstellung mit ihrer Stelle im Satz. */
interface Run { set: Settings; from: number; to: number }

const settingRules = once((lang: Foreign) => {
  const w = STEP[lang];
  const time = `(?:${w.hour}|${w.min}|${w.sec})(?![a-z])`;
  const num = `(?:(?:${NUM}\\s?(?:-|–|${w.to})\\s?)?${NUM}|(?:${w.one})(?=\\s|(?<=')))`;
  const small = `(?:${w.min}|${w.sec})(?![a-z])`;
  const single = `${num}\\s?${time}\\.?`;
  const minutes = `(?:\\d{1,2}\\s?h\\s?[0-5]\\d(?!\\d|\\s?(?:°|[a-z]))|${single}(?:\\s?(?:and\\s|et\\s|e\\s|y\\s)?${NUM}\\s?${small}\\.?)?|\\d{1,2}:[0-5]\\d\\s?(?:${w.min})(?![a-z])\\.?|${w.halfHour}${w.primes ? `|\\d{1,3}\\s?(?:''|")|\\d{1,3}\\s?'(?![a-z'])` : ''})`;
  const bare = lang === 'en';
  const celsius = `\\d{2,3}\\s?(?:°\\s?c(?![a-z])|℃|°(?!\\s?f(?![a-z]))|(?:${w.degrees})(?![a-z])(?!\\s?f))${bare ? '|\\d{2,3}c(?![a-z])' : ''}`;
  const fahrenheit = `\\d{2,3}\\s?(?:°\\s?f|℉|(?:degrees?|degres|gradi|grados)\\sf(?:ahrenheit)?)(?![a-z])${bare ? '|\\d{3}f(?![a-z])' : ''}`;
  const degree = `(?:${fahrenheit}|${celsius})`;
  const level = '\\d{1,2}(?:[.,]\\d)?';
  // „mixer à grande vitesse 1 minute“ meint eine Minute, nicht Stufe 1.
  const speed = `(?:${w.speed})\\s?:?\\s?(?:(?:${w.from})\\s)?(?<level>${level})(?!\\d|\\s?${time})(?:\\s?(?:-|–|→|${w.to})\\s?(?:(?:${w.speed})\\s?)?(?<ramp>${level})(?!\\d|[.,]\\d|\\s?(?:°|℃|℉|${w.degrees}|${time}))){0,3}`;
  const named: [string, string][] = [
    ['time', minutes], ['temp', `(?:\\d{2,3}\\s?[-–]\\s?)?${degree}(?:\\s?[(/]\\s?${degree}\\s?\\)?)?`], ['button', w.button], ['dough', w.dough], ['gentle', `(?:${w.gentle})|(?<=[/|]\\s?)(?:${w.gentleShort})`],
    ['speed', speed], ['reverse', w.reverse], ['forward', w.forward], ['varoma', '(?:temp[a-z]*\\.?\\s)?varoma(?:\\stemperature)?'], ['turbo', 'turbo'],
  ];
  return {
    w,
    tokens: new RegExp(`(?<![a-z\\d]|\\d[.,])(?:${named.map(([n, rx]) => `(?<${n}>${rx})`).join('|')})(?![a-z])`, 'g'),
    strong: new RegExp(`^\\s{0,3}[/|]\\s{0,3}(?:(?:${w.join})\\s{1,2}){0,2}$`),
    weak: new RegExp(`^(?:\\s{0,3}[,;·•+:–-]\\s{0,3}|\\s{1,3})(?:(?:${w.join})\\s{1,2}){0,3}$`),
    part: new RegExp(`(${NUM}|(?:${w.one})(?=\\s|(?<=')))\\s?(?:(?<h>${w.hour})|(?<m>${w.min})|(?<s>${w.sec}))(?![a-z])`, 'g'),
    halfHour: new RegExp(`^(?:${w.halfHour})$`),
    fahrenheit: new RegExp(`^${fahrenheit}`),
    anyTime: new RegExp(`(?<![a-z\\d])(?:${minutes})(?![a-z])`),
    anyTemp: new RegExp(`${degree}`, 'g'),
  };
});
type SettingRules = ReturnType<typeof settingRules>;

function secondsIn(token: string, r: SettingRules): number {
  const text = token.trim();
  if (r.halfHour.test(text)) return 1800;
  const clock = /^(\d{1,2}):([0-5]\d)/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const compact = /^(\d{1,2})\s?h\s?([0-5]\d)$/.exec(text);
  if (compact) return Number(compact[1]) * 3600 + Number(compact[2]) * 60;
  const prime = /^(\d{1,3})\s?(''|"|')$/.exec(text);
  if (prime) return Number(prime[1]) * (prime[2] === "'" ? 60 : 1);
  let total = 0;
  for (const m of text.matchAll(r.part)) {
    const n = /\d|[½¼¾⅓⅔⅛]/.test(m[1]!) ? parseNumber(m[1]!.replace(/\s(?:and|et|e|y|&)\s/, ' ')) : 1;
    total += n * (m.groups!.h ? 3600 : m.groups!.m ? 60 : 1);
  }
  return Math.round(total);
}

/** Temperatur in °C. Steht auch °F da, gilt der Wert in °C. */
function degreesIn(token: string, r: SettingRules): { c: number; f?: number } {
  const values = [...token.matchAll(r.anyTemp)].map((m) => ({ value: Number(/\d+/.exec(m[0])![0]), isF: r.fahrenheit.test(m[0]) }));
  const c = values.find((v) => !v.isF);
  if (c) return { c: c.value };
  const f = values.at(-1)!.value;
  return { c: Math.round(((f - 32) * 5) / 9), f };
}

function tokensIn(text: string, r: SettingRules): Token[] {
  return [...text.matchAll(r.tokens)].map((m): Token => {
    const g = m.groups!;
    const at = { from: m.index, to: m.index + m[0].length };
    if (g.time) { const s = secondsIn(g.time, r); return { ...at, field: 'time', apply: (x) => { x.time = s; } }; }
    if (g.temp) {
      const { c, f } = degreesIn(g.temp, r);
      return { ...at, field: 'temp', apply: (x) => { x.temp = c; }, ...(f !== undefined && { fahrenheit: [f, c] as [number, number] }) };
    }
    if (g.speed) return { ...at, field: 'speed', apply: (x) => { x.speed = parseNumber(g.level!); if (g.ramp) x.ramp = parseNumber(g.ramp); } };
    if (g.gentle) return { ...at, field: 'speed', apply: (x) => { x.speed = 1; } };
    if (g.reverse) return { ...at, field: 'turn', apply: (x) => { x.reverse = true; } };
    if (g.forward) return { ...at, field: 'turn', apply: () => undefined };
    if (g.varoma) return { ...at, field: 'program', apply: (x) => { x.varoma = true; } };
    const program = g.button ? programOf(g.button) : g.dough ? 'knet' : 'turbo';
    return { ...at, field: 'program', apply: (x) => { x.program = program; if (g.button) x.button = true; } };
  });
}

const overlap = (a: Cluster, b: Cluster) => a.tokens.some((t) => b.tokens.some((u) => u.field === t.field));
const join = (a: Cluster, b: Cluster): Cluster => ({ tokens: [...a.tokens, ...b.tokens], from: Math.min(a.from, b.from), to: Math.max(a.to, b.to), slash: a.slash || b.slash });

/** Werte mit „/“ dazwischen gehören fest zusammen, mit Komma oder Bindewort nur, wenn sich nichts doppelt. */
function clustersIn(text: string, r: SettingRules): Cluster[] {
  const group = (list: Cluster[], rx: RegExp, slash: boolean) => list.reduce<Cluster[]>((out, c) => {
    const prev = out.at(-1);
    const gap = prev && c.from - prev.to < 30 ? text.slice(prev.to, c.from) : undefined;
    if (prev && gap !== undefined && rx.test(gap) && !overlap(prev, c)) out[out.length - 1] = { ...join(prev, c), slash: prev.slash || c.slash || slash };
    else out.push(c);
    return out;
  }, []);
  const single = tokensIn(text, r).map((t): Cluster => ({ tokens: [t], from: t.from, to: t.to, slash: false }));
  return group(group(single, r.strong, true), r.weak, false);
}

const CLAUSE = /[,;:().]/;
/** Der Satzteil um eine Stelle herum. */
function clauseAt(text: string, from: number, to: number): string {
  let a = from;
  while (a > 0 && !CLAUSE.test(text[a - 1]!)) a--;
  let b = to;
  while (b < text.length && !CLAUSE.test(text[b]!)) b++;
  return text.slice(a, b);
}

interface Reading { runs: Run[]; /** Der Satz ohne die gelesenen Werte. */ rest: string }

function readSettings(text: string, r: SettingRules, note: AddNote): Reading {
  const { w } = r;
  const elsewhere = w.elsewhere.test(text);
  const all = clustersIn(text, r);
  const ok = all.filter((c) => {
    const has = (f: Field) => c.tokens.some((t) => t.field === f);
    const set: Settings = { reverse: false };
    c.tokens.forEach((t) => t.apply(set));
    const machine = has('speed') || has('program') || has('turn');
    // Ein einzelnes Wort wie „Varoma“ oder „Turbo“ im Satz ist noch keine Einstellung.
    const enough = has('speed') || set.button || (machine && (has('time') || has('temp')));
    if (machine) return !!enough && !(elsewhere && (set.temp ?? 0) > LIMITS.tempMaxC);
    // „10 min/100 °C“ ohne Stufe: nur mit „/“, sonst kann es auch der Herd sein.
    return c.slash && has('time') && has('temp') && set.temp! <= LIMITS.tempMaxC && !elsewhere && !w.rest.test(text);
  });
  let used = ok;
  const only = ok.length === 1 ? ok[0]! : null;
  if (only && !elsewhere) {
    // „Blend on speed 8 for about 1 minute“: Was fehlt, steht oft lose im selben Satz.
    let merged = only;
    const loose = all.filter((c) => c !== only && c.tokens.every((t) => t.field !== 'program' && t.field !== 'speed'));
    for (const c of loose) {
      const between = c.from < only.from ? text.slice(c.to, only.from) : text.slice(only.to, c.from);
      const twice = loose.some((o) => o !== c && overlap(o, c));
      if (twice || overlap(merged, c) || w.then.test(between) || w.add.test(between) || w.rest.test(clauseAt(text, c.from, c.to)) || w.notDuration.test(text.slice(Math.max(0, c.from - 20), c.from))) continue;
      merged = join(merged, c);
      used = [merged];
    }
  }
  let rest = text;
  const blank = (from: number, to: number) => { rest = rest.slice(0, from) + ' '.repeat(to - from) + rest.slice(to); };
  const runs = used.map((c): Run => {
    const set: Settings = { reverse: false };
    for (const t of c.tokens) {
      t.apply(set);
      if (t.fahrenheit) note('fahrenheit', { from: t.fahrenheit[0], to: t.fahrenheit[1] });
      blank(t.from, t.to);
    }
    // Für den Rest des Satzes zählt die Stelle, an der das Programm steht, nicht die der losen Werte.
    const at = ok.length === 1 && only ? only : c;
    return { set, from: at.from, to: at.to };
  });
  return { runs, rest };
}

/** Stufen in allen Sprachen, auch in solchen, die der Leser nicht kann. */
const ANY_SPEED = /\b(?:stufe|speed|vitesse|velocita|velocidade?|snelheid|vit\.|vel\.?)\s?\d/;

/** Stehen noch Werte da, die nach dem Gerät klingen? Backofen, Pfanne, Kühlschrank und Ruhezeiten zählen nicht. */
function looksUnread(rest: string, r: SettingRules): boolean {
  const { w } = r;
  if (ANY_SPEED.test(rest) || /\bturbo\b/.test(rest)) return true;
  if (w.elsewhere.test(rest)) return false;
  const temps = [...rest.matchAll(r.anyTemp)].map((m) => degreesIn(m[0], r).c);
  if (temps.some((t) => t > LIMITS.tempMaxC)) return false;
  const cooking = w.cooking.test(rest);
  if (temps.length && cooking && !w.rest.test(rest)) return true;
  return rest.split(CLAUSE).some((part) => r.anyTime.test(part) && !w.rest.test(part) && (temps.length > 0 || cooking));
}

// ---------- Zutaten im Text ----------

interface Word { text: string; stem: string; from: number; to: number; /** Nummer des Satzteils */ part: number }
interface Key { g: DraftIngredient; stems: string[]; head: string; alone: Set<string> }
interface Mention { from: number; to: number; hits: DraftIngredient[] }

/** Grundformen der Wörter; „œuf“ und „oeuf“ sind dasselbe. */
function wordsIn(text: string, w: StepWords): Word[] {
  const out: Word[] = [];
  let part = 0;
  let end = 0;
  for (const m of text.matchAll(/[a-zœ]+/g)) {
    if (/[^\s'’-]/.test(text.slice(end, m.index))) part++;
    end = m.index + m[0].length;
    if (w.breaks.has(m[0])) { part++; continue; }
    if (w.fillers.has(m[0])) continue;
    const plain = m[0].replace(/œ/g, 'oe');
    if (plain.length > 1) out.push({ text: plain, stem: w.stem(plain), from: m.index, to: end, part });
  }
  return out;
}

const stepRules = once((lang: Foreign) => {
  const w = STEP[lang];
  const g = (rx: RegExp) => new RegExp(rx.source, 'g');
  const anyBowl = lang === 'en' ? `${w.bowl}|(?:mixing )?bowl|jug` : w.bowl;
  return {
    w,
    amounts: amountRules(lang),
    settings: settingRules(lang),
    counts: new RegExp(`^(?:${AMOUNT[lang].counts})$`),
    adds: g(w.add),
    places: new RegExp(`\\b(?:${w.prep})\\s?(?:(?:(${w.article})|(${w.indefinite}))\\s?)?((?:(?!(?:${w.prep}|${[...w.breaks].join('|')})\\b)[a-z]{1,15}\\s){0,2}?)(?:(${w.steamer})|(${w.basket})|(${w.bowl})|(${w.aside}))\\b`, 'g'),
    kit: new RegExp(`\\b(?:${w.steamer}|${w.basket}|lid|couvercle|coperchio|tapa|whisk|fouet|farfalla|mariposa|measuring|gobelet|misurino|cubilete)\\b`),
    cleaned: new RegExp(`${w.clean.source}[^.]{0,40}?\\b(?:${anyBowl})\\b`),
    /** „il cestello con il riso“ */
    filled: new RegExp(`\\b(?:(${w.steamer})|(${w.basket}))\\s(?:with|avec|con)\\s`, 'g'),
    takenOut: new RegExp(`${w.outOf.source}(?:${anyBowl})\\b`),
  };
});
type StepRules = ReturnType<typeof stepRules>;

/** „Onion, finely chopped“ → onion; „huile d'olive“ → huile + olive mit Kopf „huile“; „salt and pepper“ sind zwei. */
function keysOf(g: DraftIngredient, { w, counts }: StepRules): Key[] {
  const name = fold(g.name).split(/[,(:;]/)[0]!.replace(w.nameEnd, '');
  return name.split(/\s(?:and|et|e|y|&)\s/).flatMap((part): Key[] => {
    const all = wordsIn(part, { ...w, breaks: new Set() });
    const real = all.filter((x) => !counts.test(x.text));
    const words = real.length ? real : all;
    if (!words.length) return [];
    const nouns = words.filter((x) => !w.adjectives.has(x.text));
    const list = nouns.length ? nouns : words;
    const head = w.headFirst ? list[0]! : list.at(-1)!;
    const alone = list.filter((x) => x !== head && x.text.length >= 4 && !w.vague.has(x.text) && !w.parts.has(x.text));
    return [{ g, stems: [...new Set(words.map((x) => x.stem))], head: head.stem, alone: new Set(alone.map((x) => x.stem)) }];
  });
}

/** So weit auseinander dürfen die Wörter eines Namens stehen. */
const REACH = 3;

/** Findet Zutaten. Am meisten zählt das Kopfwort, danach, wie viel vom Namen im Text steht. */
class Finder {
  private readonly byStem = new Map<string, Key[]>();
  constructor(private readonly r: StepRules, ings: readonly DraftIngredient[]) { ings.forEach((g) => { this.add(g); }); }

  add(g: DraftIngredient): void {
    for (const key of keysOf(g, this.r)) for (const s of new Set([key.head, ...key.alone])) {
      const list = this.byStem.get(s);
      if (list) list.push(key); else this.byStem.set(s, [key]);
    }
  }

  mentions(text: string): Mention[] {
    const { w } = this.r;
    const words = wordsIn(text, w);
    const out: Mention[] = [];
    let skip = -1;
    words.forEach((word, i) => {
      for (const noun of w.verbNouns[word.text] ?? []) {
        const hits = [...new Set((this.byStem.get(w.stem(noun)) ?? []).filter((k) => k.head === w.stem(noun) && k.stems.length === 1).map((k) => k.g))];
        if (hits.length) out.push({ from: word.from, to: word.to, hits });
      }
      if (i <= skip) return;
      const near: number[] = [];
      for (let j = Math.max(0, i - REACH); j <= i + REACH && j < words.length; j++) if (words[j]!.part === word.part) near.push(j);
      let best = 0;
      let hits: DraftIngredient[] = [];
      let last = i;
      for (const key of this.byStem.get(word.stem) ?? []) {
        const matched = near.filter((j) => key.stems.includes(words[j]!.stem));
        const n = new Set(matched.map((j) => words[j]!.stem)).size;
        // „chicken breast“ heißt im Text auch nur „chicken“.
        const head = matched.some((j) => words[j]!.stem === key.head) || (w.parts.has(key.head) && key.alone.has(word.stem));
        const score = (head ? 100 : 0) + n * 10 - (key.stems.length - n);
        if (score > best) { best = score; hits = [key.g]; last = Math.max(...matched); } else if (score === best && !hits.includes(key.g)) hits.push(key.g);
      }
      if (!best) return;
      skip = last;
      out.push({ from: word.from, to: words[last]!.to, hits });
    });
    return out;
  }
}

interface TextAmount { amount: number; unit: Unit; measured: boolean; from: number; to: number; /** „of the“: gemeint ist etwas, das schon da ist */ definite: boolean }

/** „200 ml of the stock“, „2 tbsp olive oil“: Menge und wo der Name dazu steht. */
function amountsIn(text: string, lang: Foreign, { w, amounts: r, settings }: StepRules): TextAmount[] {
  return [...text.matchAll(r.inText)].flatMap((m): TextAmount[] => {
    const unitWord = m[3];
    if (settings.anyTime.exec(text.slice(m.index, m.index + 20))?.index === 0) return []; // „10 min“
    let from = m.index + m[0].length;
    const article = r.article.exec(text.slice(from, from + 12));
    if (article) from += article[0].length;
    let to = from;
    let n = 0;
    for (const x of text.slice(from, from + 80).matchAll(/[a-zœ]+|[^\s'’-]/g)) {
      if (!/^[a-zœ]/.test(x[0]) || w.breaks.has(x[0]) || n === 4) break;
      if (!w.fillers.has(x[0])) n++;
      to = from + x.index + x[0].length;
    }
    const u = unitOf(r, unitWord);
    return n ? [{ amount: numberIn(lang, m[1]!, unitWord, r) * u.mult, unit: u.unit, measured: !!unitWord && !u.label, from, to, definite: !!article }] : [];
  });
}

// ---------- Schritte ----------

type Place = Where | 'bowl';
interface Spot { at: number; end: number; where: Place }

/** „in the mixing bowl“ ist der Topf, „in a bowl“ eine Schüssel daneben, „in the bowl“ die, von der gerade die Rede war. */
function placesIn(text: string, lang: Foreign, { places, filled }: StepRules): Spot[] {
  const spots = [...text.matchAll(places)].flatMap((m): Spot[] => {
    const spot = { at: m.index, end: m.index + m[0].length };
    if (m[4]) return [{ ...spot, where: 'steamer' }];
    if (m[5]) return [{ ...spot, where: 'basket' }];
    if (m[6]) return [{ ...spot, where: m[2] ? 'aside' : 'bowl' }];
    if (lang === 'en' && /^(?:bowl|jug|jar)$/.test(m[7]!) && !m[2] && !m[3]) return [];
    return [{ ...spot, where: 'aside' }];
  });
  const more = [...text.matchAll(filled)].map((m): Spot => ({ at: m.index, end: m.index + m[0].length, where: m[1] ? 'steamer' : 'basket' })).filter((x) => !spots.some((s) => s.at <= x.at && s.end > x.at));
  return more.length ? [...spots, ...more].sort((a, b) => a.at - b.at) : spots;
}

export const namesBowl = (text: string, lang: Foreign): boolean => placesIn(fold(text), lang, stepRules(lang)).some((s) => s.where === 'bowl');

export interface StepsRead { steps: DraftStep[]; unread: string[]; noValues: number }
export interface StepTools {
  lang: Foreign;
  ings: DraftIngredient[];
  note: AddNote;
  weigh: (g: DraftIngredient, where: Place, part?: number) => DraftWeigh;
}

/** Wiegeschritte: erst was auf die Waage kommt, dann Löffel und Stück. */
const byWeight = (a: DraftWeigh, b: DraftWeigh) => Number(countsAsMass(b.g.unit)) - Number(countsAsMass(a.g.unit));
const sameUnit = (a: Unit, b: Unit) => a === b || (countsAsMass(a) && countsAsMass(b));

export function readSteps(body: string[], tools: StepTools): StepsRead {
  const { lang, ings, note, weigh } = tools;
  const r = stepRules(lang);
  const { w } = r;
  const finder = new Finder(r, ings);
  const steps: DraftStep[] = [];
  const unread: string[] = [];
  /** Was erst beim Anrichten vorkommt, steht dort bereit. */
  const served: { after: DraftStep; found: DraftIngredient[] }[] = [];
  let place: Place = 'bowl';
  /** Zutaten, die seit dem letzten Leeren in den Topf kamen. */
  let inside: DraftIngredient[] = [];
  let pending: DraftIngredient[] = [];

  /** Mengen, die nur in den Schritten stehen („500 ml water“), werden eigene Zutaten. */
  const addExtras = (text: string, original: string) => {
    if (w.elsewhere.test(text)) return;
    const found = amountsIn(text, lang, r);
    if (!found.length) return;
    const mentioned = finder.mentions(text);
    for (const x of found) {
      if (!x.measured || x.definite || w.notFood.test(text.slice(x.from, x.to)) || mentioned.some((m) => m.from >= x.from && m.from < x.to)) continue;
      const g: DraftIngredient = { name: original.slice(x.from, x.to), amount: countsAsMass(x.unit) ? Math.max(1, Math.round(x.amount)) : x.amount, unit: x.unit, note: '', used: 0, usedAmount: 0 };
      ings.push(g);
      finder.add(g);
      note('extra', { name: g.name });
    }
  };

  /** Ort einer Zutat: die Ortsangabe ihres Satzteils. Steht sie davor („nel boccale la cipolla“), gilt sie bis zur nächsten. */
  const placeFor = (at: number, first: number, spots: Spot[], adds: number[]): Place | undefined => {
    const start = adds.filter((x) => x <= at).at(-1) ?? 0;
    const end = adds.find((x) => x > at) ?? Infinity;
    const here = spots.filter((s) => s.at >= start && s.at < end);
    if (here.length < 2) return here[0]?.where;
    const leading = here[0]!.at < Math.max(first, start) || here[0]!.at < at && !here.some((s) => s.at > at);
    return leading ? (here.filter((s) => s.at < at).at(-1) ?? here[0])!.where : (here.find((s) => s.at > at) ?? here.at(-1))!.where;
  };

  /** Zutaten aus einem Satzteil. `steam` = danach läuft Dampfgaren, `run` = danach läuft ein Programm. */
  const take = (text: string, run?: 'run' | 'steam', only?: number): DraftWeigh[] => {
    const spots = placesIn(text, lang, r);
    const adds = [...text.matchAll(r.adds)].map((m) => m.index);
    const off = !run && w.elsewhere.test(text);
    if (off && spots.some((s) => s.where === 'aside')) place = 'aside';
    const seasons = !adds.length && w.season.test(text);
    if (!adds.length && !run && !seasons) return [];
    const base: Place = run && place === 'aside' ? 'bowl' : off ? 'aside' : place;
    const serve = w.serve.exec(text)?.index ?? Infinity;
    const except = w.except.exec(text)?.index ?? Infinity;
    const mentions = finder.mentions(text);
    const amounts = amountsIn(text, lang, r);
    const picked = new Map<DraftIngredient, { part?: number; where: Place }>();
    const left = new Set<DraftIngredient>();
    for (const m of mentions) {
      if (m.from > except) { m.hits.forEach((g) => left.add(g)); continue; }
      if (m.from > serve && !adds.some((a) => a > serve && a < m.from)) continue;
      const before = text.slice(Math.max(0, m.from - 45), m.from);
      const after = text.slice(m.to, m.to + 40);
      const behind = r.amounts.behind.exec(after);
      const told = behind ? { amount: numberIn(lang, behind[1]!, behind[2], r.amounts) * unitOf(r.amounts, behind[2]).mult, unit: unitOf(r.amounts, behind[2]).unit }
        : amounts.find((x) => m.from >= x.from && m.from < x.to);
      if (w.greased.test(before)) continue;
      const free = m.hits.filter((x) => !x.used && !picked.has(x));
      if (w.someOf.test(before) && !told) continue; // „some of the cheese“: Wie viel, sagt niemand.
      let g = (told && free.find((x) => sameUnit(x.unit, told.unit) && Math.abs(x.amount - told.amount) < 0.001)) ?? free[0]
        ?? (told && m.hits.find((x) => sameUnit(x.unit, told.unit) && x.usedAmount + told.amount <= x.amount + 0.001));
      if (g && picked.has(g)) continue;
      let part = g && told && sameUnit(told.unit, g.unit) && told.amount < g.amount ? told.amount : undefined;
      const share = w.fractions.find(([rx]) => rx.test(before))?.[1];
      if (share && !(g && told && sameUnit(told.unit, g.unit))) {
        g ??= m.hits.find((x) => x.unit !== 'taste' && x.usedAmount + x.amount * share <= x.amount * 1.01 && !picked.has(x));
        if (g && g.unit !== 'taste') part = Math.round(g.amount * share * 1000) / 1000;
      }
      if (!g && !told && !share && (w.remainingBefore.test(before) || w.remainingAfter.test(after) || (adds.length && !w.destination.test(before)))) {
        g = m.hits.find((x) => x.used && !picked.has(x) && x.unit !== 'taste' && x.amount - x.usedAmount > x.amount * 0.05);
        if (g) part = Math.round((g.amount - g.usedAmount) * 1000) / 1000;
      }
      if (!g || (seasons && g.unit === 'taste')) continue;
      const named = placeFor(m.from, mentions[0]!.from, spots, adds);
      const wet = g.unit === 'ml' || w.liquid.test(fold(g.name));
      const usual: Place = run === 'steam' && !adds.length ? 'steamer' : base;
      picked.set(g, { part, where: named ?? (wet && usual === 'steamer' ? 'bowl' : usual) });
    }
    const unused = ings.filter((g) => !g.used && g.unit !== 'taste' && !left.has(g) && !picked.has(g));
    const where = spots.length ? spots.at(-1)!.where : base;
    if (w.allIngredients.test(text) ? adds.length || run : adds.length && w.everything.test(text)) {
      const groups = [...new Set(ings.map((g) => g.group ?? ''))].filter((x) => x && wordsIn(fold(x), w).some((k) => wordsIn(text, w).some((t) => t.stem === k.stem)));
      unused.filter((g) => !groups.length || groups.includes(g.group ?? '')).forEach((g) => picked.set(g, { where }));
    }
    if (adds.length && w.spices.test(text) && !mentions.some((m) => /^(?:spice|epice|spezie|especia)/.test(text.slice(m.from)))) {
      unused.filter((g) => g.unit === 'tsp' || g.unit === 'pinch').forEach((g) => picked.set(g, { where }));
    }
    if (only !== undefined) {
      const [one] = picked.keys();
      if (!one) {
        const g = ings.find((x) => !x.used && countsAsMass(x.unit) && x.amount === only);
        if (g && !mentions.length) picked.set(g, { where });
      } else if (picked.size === 1 && countsAsMass(one.unit) && only !== one.amount) picked.get(one)!.part = only;
    }
    const made = [...picked].map(([g, x]) => weigh(g, x.where, x.part));
    if (made.length) place = made.at(-1)!.where ?? 'bowl';
    else if (adds.length) {
      // „Peel the onion. Place in the mixing bowl.“ – der zweite Satz meint die Zwiebel.
      place = where;
      if (!mentions.length) made.push(...pending.filter((g) => !g.used).map((g) => weigh(g, where)));
    }
    inside.push(...made.filter((x) => !x.where || x.where === 'basket').map((x) => x.g));
    return made.sort(byWeight);
  };

  /** Ist der Topf danach leer? Im Zweifel nicht: Dann zählt die Füllmenge zu hoch statt zu niedrig. */
  const empties = (text: string): boolean => {
    const done = r.cleaned.exec(text);
    if (done && !w.notClean.test(text.slice(Math.max(0, done.index - 20), done.index + done[0].length))) return true;
    if (w.partial.test(text)) return false;
    if (r.takenOut.test(text)) return !r.kit.test(r.takenOut.exec(text)![0]);
    const goal = placesIn(text, lang, r).find((s) => s.where === 'aside');
    if (!goal) return false;
    const mine = (rx: RegExp) => { const m = rx.exec(text); return m && m.index < goal.at ? text.slice(m.index + m[0].length, goal.at) : null; };
    const moved = mine(w.move);
    const put = mine(w.put);
    const what = moved ?? put;
    if (what === null || r.kit.test(what)) return false;
    const named = finder.mentions(what).flatMap((m) => m.hits);
    if (named.length) return inside.length > 0 && inside.every((g) => named.includes(g));
    return moved !== null || w.notFood.test(what.replace(r.amounts.article, '').trim().replace(r.amounts.article, ''));
  };
  const pushManual = (text: string, empty: boolean) => {
    steps.push({ type: 'manual', text, ...(empty && { empties: true }) });
    if (empty) inside = [];
  };
  const verbIn = (text: string, last: boolean): MachineStep['type'] | undefined => {
    const words = text.match(/[a-z]+/g) ?? [];
    for (const x of last ? words.reverse() : words) {
      const kind = w.verbs.find(([rx]) => rx.test(x))?.[1];
      if (kind) return kind;
    }
    return undefined;
  };
  const cupIn = (text: string) => (w.cupOff.test(text) ? 'off' as const : w.cupOn.test(text) ? 'on' as const : undefined);
  const pushMachine = (set: Settings, text: string, before: string, after: string, sentence: string) => {
    const around = `${before.slice(-60)} ${after.slice(0, 40)}`;
    steps.push(machineStep(set, text, { verb: verbIn(before, true) ?? verbIn(after, false), heat: w.heat.test(around), cup: cupIn(sentence) }, note));
    place = 'bowl';
  };
  /** Erst nach dem Kochen auf dem Teller („serve with the parsley“) oder nur zum Einfetten. */
  const rememberServed = (text: string, step: DraftStep) => {
    const at = w.serve.exec(text)?.index ?? Infinity;
    const found = finder.mentions(text).filter((m) => m.from > at || w.greased.test(text.slice(Math.max(0, m.from - 45), m.from))).map((m) => m.hits[0]!);
    if (found.length) served.push({ after: step, found });
  };

  const readSentence = (sentence: string, block?: { set?: Settings; weight?: number }) => {
    const text = fold(sentence);
    let { runs, rest } = readSettings(text, r.settings, note);
    // „… speed 4, gradually increasing to speed 7“ ist ein Programm, nicht zwei.
    const up = stepUp(w, text);
    if (up) {
      runs = runs.filter((x) => x.set.time || x.set.temp || x.set.program || x.set.speed !== up);
      const set = runs.at(-1)?.set;
      if (set?.speed && !set.temp && !set.reverse && up > set.speed) set.ramp ??= up;
      rest = rest.replace(ANY_SPEED, ' ');
    }
    if (block?.set) runs = [];
    // „cook 10 min/speed 1“ ohne Temperatur bliebe kalt. Dann lieber von Hand und mit Hinweis.
    const cold = runs.some((x, k) => {
      const before = text.slice(runs[k - 1]?.to ?? 0, x.from);
      const adds = [...before.matchAll(r.adds)];
      return !x.set.temp && !x.set.varoma && !x.set.program && (x.set.speed ?? 1) <= LIMITS.gentleSpeedMax && w.heating.test(before.slice(adds.at(-1)?.index ?? 0));
    });
    if (cold) { runs = []; rest = text; }
    addExtras(text, sentence);
    const start = steps.length;
    if (!runs.length) {
      const made = take(text, block?.set ? 'run' : undefined, block?.weight);
      const empty = !made.length && empties(text) || !!r.cleaned.exec(text) && empties(text);
      if (made.length && empty) { pushManual(sentence, true); steps.push(...made); inside = made.filter((x) => !x.where).map((x) => x.g); } else if (made[0]) {
        if (!block?.set) made[0].text = sentence;
        steps.push(...made);
      } else if (!block?.set) pushManual(sentence, empty);
      if (made.length || block?.set) pending = [];
      else if (!w.add.test(text)) pending = [...new Set(finder.mentions(text).flatMap((m) => m.hits.find((g) => !g.used) ?? []))];
    } else {
      let from = 0;
      runs.forEach((x, k) => {
        const before = text.slice(from, x.from);
        const steam = x.set.program === 'dampfgar' || (x.set.varoma && !w.heat.test(before));
        steps.push(...take(before, steam ? 'steam' : 'run'));
        pushMachine(x.set, k === 0 ? sentence : '', before, text.slice(x.to, runs[k + 1]?.from), text);
        from = x.to;
      });
      // „…, then add the cream“ und „…, transfer to a bowl“ hinter dem letzten Programm
      const tail = text.slice(from);
      const more = w.add.test(tail) ? take(tail) : [];
      if (!more.length && empties(tail)) pushManual(tidy(sentence.slice(from), w), true);
      steps.push(...more);
      pending = [];
    }
    if (steps.length > start) rememberServed(text, steps.at(-1)!);
    if (!block?.set && looksUnread(rest, r.settings)) unread.push(sentence);
  };

  const blocks = blocksIn(body, r);
  let noValues = 0;
  if (blocks) {
    const programs = blocks.filter((b) => b.program ?? b.manual);
    if (programs.length && programs.every(({ set }) => set.time === undefined && set.temp === undefined && set.speed === undefined)) noValues = programs.length;
    for (const b of blocks) {
      const sentences = sentencesOf(b.text ? [b.text] : [], w);
      const { set } = b;
      set.program = b.program;
      // Ohne bekannten Programmnamen zählen nur Werte, die für sich sprechen.
      const machine = !!b.program || !!b.manual || (set.speed !== undefined && set.time !== undefined) || (set.temp !== undefined && set.time !== undefined);
      const lost = !machine && (set.speed !== undefined || set.time !== undefined || set.temp !== undefined);
      if (machine) {
        if (b.program === 'turbo') set.time ??= secondsIn(fold(b.text), r.settings) || 1;
        for (const s of sentences) readSentence(s, { set });
        pushMachine(set, b.text || b.title, fold(b.title), fold(b.text), fold(b.text));
        const done = steps.at(-1)!;
        if (b.unknown) note('program', { name: b.unknown, type: done.type });
      } else if (lost) {
        const text = [b.text, b.values.join(' · ')].filter(Boolean).join(' – ');
        pushManual(text, false);
        unread.push(text);
      } else sentences.forEach((s, k) => { readSentence(s, k === 0 && b.weight !== undefined ? { weight: b.weight } : undefined); });
    }
  } else for (const s of sentencesOf(body, w)) readSentence(s);

  for (const { after, found } of served) {
    const late = [...new Set(found)].filter((g) => !g.used && g.unit !== 'taste').map((g) => weigh(g, 'aside'));
    if (!late.length) continue;
    const at = steps.indexOf(after);
    if (after.type === 'manual' && !after.empties) steps.splice(at, 1, { ...late[0]!, text: after.text }, ...late.slice(1));
    else steps.splice(at + 1, 0, ...late);
  }
  return { steps, unread, noValues };
}

/** Endstufe aus „gradually increasing to speed 7“, sonst 0. */
export function stepUp(w: StepWords, text: string): number {
  const m = w.stepUp.exec(text);
  return Number(m?.[1] ?? m?.[2] ?? 0);
}

/** „, then transfer to a bowl.“ → „Transfer to a bowl.“ */
function tidy(text: string, w: StepWords): string {
  const m = /^[\s,;.:)–-]*(?:([\p{L}]+)\s)?/u.exec(text)!;
  const lead = m[1] ? fold(m[1]) : '';
  const s = (w.breaks.has(lead) || w.then.test(lead) ? text.slice(m[0].length) : text.replace(/^[\s,;.:)–-]+/, '')).trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Zutaten in einem Schritttext, für die Handgriffe am Ende. */
export function hitsIn(lang: Foreign, ings: DraftIngredient[]): (text: string) => DraftIngredient[][] {
  const finder = new Finder(stepRules(lang), ings);
  return (text) => finder.mentions(fold(text)).map((m) => m.hits);
}

/** Kennung aus dem Namen: „huile d'olive“ → `huile-olive`. */
export function idFrom(lang: Foreign, name: string): string {
  const words = wordsIn(fold(name).split(/[,(]/)[0]!.replace(STEP[lang].nameEnd, ''), { ...STEP[lang], breaks: new Set() });
  return words.slice(0, 3).map((x) => x.text).join('-');
}

// ---------- Satzbau ----------

/** Nach „min.“ und „vel.“ geht der Satz weiter, wenn eine Zahl oder ein Wert folgt. Sonst beginnt ein neuer. */
const GOES_ON = /^(?:[\d(½¼¾]|varoma|soft|spiga|turbo|espiga|cuchara)/i;

function sentencesOf(lines: string[], w: StepWords): string[] {
  const text = lines
    .map((l) => l.replace(w.listPrefix, '').trim())
    .filter(Boolean)
    .map((l) => (/[.!?:]$/.test(l) ? l : `${l}.`))
    .join(' ');
  const out: string[] = [];
  for (const part of text.replace(/([.!?])\s+(?=[\p{Lu}\d«"“¡¿(½¼¾])/gu, '$1\n').split('\n')) {
    const prev = out.at(-1);
    if (prev !== undefined && w.abbreviation.test(prev) && GOES_ON.test(part)) out[out.length - 1] = `${prev} ${part}`;
    else if (part.trim()) out.push(part.trim());
  }
  return out;
}

/** Trennt Tipps ab. Steht der Tipp in einer Zeile mit „Tip:“, geht die Zubereitung danach weiter. */
export function splitTips(lang: Foreign, lines: string[]): { body: string[]; tips: string[] } {
  const w = STEP[lang];
  const body: string[] = [];
  const tips: string[] = [];
  let all = false;
  for (const l of lines) {
    if (all) { tips.push(l); continue; }
    const head = w.tip.exec(fold(l));
    if (head) {
      const rest = l.slice(head[0].length).trim();
      if (rest) tips.push(rest); else all = true;
      continue;
    }
    const inline = w.tipInline.exec(l);
    if (inline) {
      body.push(l.slice(0, inline.index));
      tips.push(l.slice(inline.index + inline[0].length));
    } else body.push(l);
  }
  return { body, tips };
}

// ---------- Ansicht „Schritte“ ----------

interface Block { title: string; text: string; values: string[]; set: Settings; weight?: number; program?: string; manual?: boolean; /** Zeile vor den Werten, die ein unbekanntes Programm nennt. */ unknown?: string }

/** Werte in eigenen Zeilen: `100℃`, `10Min.`, `4`, `250g`. Zahlen und Zeichen brauchen keine Übersetzung. */
const valueRules = once((lang: Foreign) => {
  const w = STEP[lang];
  return {
    temp: /^(\d{1,3})\s?(?:℃|°\s?c?)$/,
    time: new RegExp(`^(?:${NUM}\\s?(?:${w.hour}|${w.min}|${w.sec})\\.?\\s?){1,2}$`),
    weight: /^(\d{1,5}(?:[.,]\d)?)\s?(?:g|ml)$/,
  };
});

/** Nummerierte Schritte mit Werten in eigenen Zeilen. `null`, wenn die Seite anders aufgebaut ist; nackte Schrittnummern fallen dann weg. */
function blocksIn(body: string[], r: StepRules): Block[] | null {
  const { w, settings } = r;
  const v = valueRules(langOf(w));
  const lines = body.map((l) => fold(l).replace(/^[«"]\s?|\s?[»"]$/g, ''));
  const isValue = (l: string) => l.length < 40 && (v.temp.test(l) || v.time.test(l));
  const isProgram = (l: string) => l.length < 40 && (w.scale.test(l) || w.manual.test(l) || w.programs.some(([rx]) => rx.test(l)));
  const numbered = lines.filter((l) => /^\d{1,2}$/.test(l)).length >= 2;
  if (!numbered || !lines.some((l) => isValue(l) || isProgram(l))) {
    if (numbered) for (let i = body.length - 1; i >= 0; i--) if (/^\d{1,2}$/.test(lines[i]!)) body.splice(i, 1);
    return null;
  }
  const out: Block[] = [];
  let expected = 1;
  lines.forEach((l, i) => {
    let b = out.at(-1);
    const number = /^\d{1,2}$/.test(l) ? Number(l) : 0;
    // Nach der Zeit folgt die Stufe. Gleicht sie der nächsten Schrittnummer, entscheidet die Zeile danach.
    const next = lines[i + 1] ?? '';
    const speedNext = !!b && b.set.speed === undefined && !b.program && b.set.time !== undefined && v.time.test(lines[i - 1] ?? '');
    const isSpeed = speedNext && (number !== expected || !!b?.manual || w.left.test(next) || w.right.test(next) || Number(next) === expected);
    if (number === expected && !isSpeed) { out.push({ title: '', text: '', values: [], set: { reverse: false } }); expected++; return; }
    if (!b) { b = { title: '', text: '', values: [], set: { reverse: false } }; out.push(b); }
    const temp = v.temp.exec(l);
    const weight = v.weight.exec(l);
    const program = l.length < 40 ? w.programs.find(([rx]) => rx.test(l))?.[1] : undefined;
    const above = body[i - 1];
    if ((temp ?? (l.length < 40 && v.time.test(l))) && !b.values.length && !b.program && !b.manual && b.text && above !== b.text && body.lastIndexOf(b.text, i) < i - 1) b.unknown = above;
    if (temp) b.set.temp = Number(temp[1]) || undefined; // 0 ℃ = ohne Heizen
    else if (l.length < 40 && v.time.test(l)) b.set.time = (b.set.time ?? 0) + secondsIn(l, settings);
    else if (weight) b.weight = parseNumber(weight[1]!);
    else if (number && b.set.time !== undefined) b.set.speed = number;
    else if (b.set.time !== undefined && w.left.test(l)) b.set.reverse = true;
    else if (b.set.time !== undefined && w.right.test(l)) b.set.reverse = false;
    else if (w.scale.test(l)) return;
    else if (w.manual.test(l)) b.manual = true;
    else if (program && (b.text || isValue(next))) b.program ??= program;
    else {
      const line = body[i]!;
      if (line.length > b.text.length) { b.title ||= b.text; b.text = line; } else b.title ||= line; // der ausführliche Text, nicht der Kurztitel
      return;
    }
    b.values.push(body[i]!);
  });
  return out;
}
const langOf = (w: StepWords): Foreign => (Object.keys(STEP) as Foreign[]).find((l) => STEP[l] === w)!;
