import { extractRecipeJson } from './ai';
import type { ImportNote } from './import-draft';
import { readPageData, type PageText } from './import-page';
import { textToRecipe, type TextImport } from './import-text';
import { detectLang, PAGE } from './import-words';
import { LIMITS, SCHEMA_ID } from './limits';
import { fillLimit } from './fill';
import { shrink } from './scale';
import { WHERE, type Unit } from './types';
import { validateRecipe, type ValidationResult } from './validate';

export { IMPORT_NOTE_CODES, type ImportNote, type ImportNoteCode } from './import-draft';
export { PAGE_DATA, PAGE_FIELDS } from './import-page';

export interface ImportItem {
  /** Ergebnis der normalen Prüfung. Ohne `ok` geht nichts ans Gerät. */
  result: ValidationResult;
  /** Das Rezept als JSON, zum Nachbessern oder für den Korrektur-Auftrag. */
  json: string;
  /** Kopierfehler im JSON wurden repariert. */
  repaired: boolean;
  /** Was bei der Umwandlung angenommen werden musste. */
  notes: ImportNote[];
  /** Gewicht, Zeit, Temperatur und Stufe stammen aus den Daten der Rezeptseite, nicht aus ihrem Text. */
  fromPage?: true;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/**
 * Ein Eingang für alles: KI-Antwort oder Rezept-JSON, schema.org-Daten, gespeicherte
 * Webseite, kopierter Rezepttext. Mehrere Rezepte als JSON-Liste oder durch eine Zeile
 * `---` getrennt. Leere Liste = kein Rezept gefunden.
 */
export function importRecipes(input: string): ImportItem[] {
  const m = SOURCE_LINE.exec(input);
  const items = read(m ? input.replace(m[0], '') : input);
  // Nur bei genau einem Rezept ist klar, wozu die Adresse gehört.
  if (!m || items.length !== 1) return items;
  const { result, json, notes, repaired, fromPage } = items[0]!;
  const as = { ...item({ ...JSON.parse(json) as Obj, source: m[1] }, notes, repaired), ...(fromPage && { fromPage }) };
  return [result.errors[0]?.code === 'values.missing' ? { ...as, result } : as];
}

/** Lesezeichen und Android-App hängen die Adresse der Seite an, damit sich das Rezept später aktualisieren lässt. */
const SOURCE_LINE = /^Quelle: (https:\/\/\S{1,500})[ \t]*$/m;
export const withSource = (text: string, url: string): string => `${text}\nQuelle: ${url}`;
/** Adresse, von der das Rezept stammt, falls bekannt. */
export const sourceUrl = (r: { source?: string }): string | null => (r.source && /^https:\/\/\S+$/.test(r.source) ? r.source : null);

function read(input: string): ImportItem[] {
  const page = readPageData(input);
  const text = page.text.replace(/^\uFEFF/, '').trim();
  if (page.sizes.length) {
    const found = readSizes(page.sizes, textToRecipe(text)?.recipe.servings);
    if (found) return [{ ...found, fromPage: true }];
  }
  if (!text) return [];
  if (/^<|<(html|body|script)[\s>]/i.test(text)) return fromHtml(text);
  const json = readJson(text);
  if (json) return fromJson(json.data, json.repaired);
  return fromText(text);
}

function readJson(text: string): { data: unknown; repaired: boolean } | null {
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data === 'object' && data !== null) return { data, repaired: false };
  } catch { /* vielleicht steckt es in einer KI-Antwort */ }
  const ex = extractRecipeJson(text);
  return ex.ok ? { data: JSON.parse(ex.json), repaired: ex.repaired.length > 0 } : null;
}

function item(recipe: unknown, notes: ImportNote[] = [], repaired = false): ImportItem {
  return { result: validateRecipe(recipe), json: JSON.stringify(recipe, null, 2), repaired, notes };
}

function fromJson(data: unknown, repaired: boolean): ImportItem[] {
  const recipes = isObj(data) && Array.isArray(data.recipes) ? data.recipes : Array.isArray(data) ? data : [data];
  return recipes.flatMap((r) => {
    const linked = findSchemaOrg(r);
    return linked.length ? linked.flatMap(fromSchemaOrg) : [item(isMockup(r) ? fromMockup(r) : r, [], repaired)];
  });
}

/**
 * Rezepte für den Compact gelten, wie sie sind, auch wenn der Hersteller den Topf etwas voller macht als in seiner Anleitung.
 * Andere passt der Import an: Was nicht hineingeht, rechnet er auf so viele Portionen herunter, wie gehen.
 */
function fit({ recipe, notes, noValues, peakG }: TextImport): ImportItem {
  const as = item(recipe, notes);
  // Angenommene Werte wären geraten. Lieber sperren und sagen, wie es klappt.
  if (noValues) return { ...as, notes: [], result: { ...as.result, ok: false, recipe: null, warnings: [], errors: [{ level: 'error', code: 'values.missing', path: '', params: { n: noValues } }] } };
  if (as.result.errors.some((e) => e.code !== 'fill.exceeded')) return as;
  if (as.result.ok && peakG <= fillLimit(recipe)) return as;
  const less = shrink(recipe, peakG);
  return less ? item(less, [...notes, { code: 'fill_reduced', params: { from: recipe.servings, to: less.servings, max: LIMITS.fillMaxG } }]) : as;
}

function fromText(text: string): ImportItem[] {
  const chunks = text.split(/\n\s*(?:-{3,}|={3,}|#{3,})\s*(?:\n|$)/).filter((c) => c.trim());
  const found = chunks.map((c) => textToRecipe(c));
  if (!found.some(Boolean)) return [];
  // Unlesbare Teile zwischen echten Rezepten nicht verschweigen: Sie fallen durch die Prüfung.
  return found.map((f, i) => (f ? fit(f) : item({ schema: SCHEMA_ID, title: chunks[i]!.trim().split('\n')[0]!.slice(0, 120), servings: 1, ingredients: [], steps: [] })));
}

/**
 * Alle Portionsgrößen einer Seite als ein Rezept. Es gilt die auf der Seite gewählte. Passt sie nicht in den Topf,
 * nimmt der Import die nächstkleinere des Originals. Erst wenn auch das nicht geht, rechnet er selbst herunter.
 */
function readSizes(pages: PageText[], shown: number | undefined): ImportItem | null {
  const sizes = pages.flatMap(({ servings, text, lang }) => {
    const t = textToRecipe(text, lang);
    return t && servings <= LIMITS.servingsMax ? [{ servings, item: fit(t) }] : [];
  }).sort((a, b) => a.servings - b.servings);
  const chosen = sizes.find((s) => s.servings === shown) ?? sizes[0];
  if (!chosen) return null;
  const good = sizes.filter((s) => s.item.result.recipe?.servings === s.servings);
  const main = good.includes(chosen) ? chosen : good.filter((s) => s.servings < chosen.servings).at(-1) ?? chosen;
  const more = good.filter((s) => s !== main).map(({ item: { result } }) => {
    const { servings, ingredients, steps } = result.recipe!;
    return { servings, ingredients, steps };
  });
  const own = JSON.parse(main.item.json) as Obj;
  const full = sizes.filter((s) => s !== main && !good.includes(s) && [...s.item.notes, ...s.item.result.errors].some((x) => x.code === 'fill_reduced' || x.code === 'fill.exceeded'));
  const notes: ImportNote[] = [...main.item.notes, ...(full.length ? [{ code: 'sizes_left' as const, params: { list: full.map((s) => s.servings).join(', '), max: fillLimit(own) } }] : [])];
  if (!more.length) return { ...main.item, notes };
  const list = [main, ...more].map((s) => s.servings).sort((a, b) => a - b).join(', ');
  return item({ ...own, sizes: more }, [...notes, { code: 'sizes', params: { list } }]);
}

// ---------- schema.org und Webseiten ----------

function findSchemaOrg(v: unknown): Obj[] {
  if (Array.isArray(v)) return v.flatMap(findSchemaOrg);
  if (!isObj(v)) return [];
  return [...(list(v['@type']).includes('Recipe') ? [v] : []), ...findSchemaOrg(v['@graph'])];
}

/** Schreibt die Daten als Rezepttext, damit derselbe Leser Einstellungen und Zutaten erkennt. */
function fromSchemaOrg(r: Obj): ImportItem[] {
  const plain = (v: unknown) => decodeEntities(String(v).replace(/<[^<>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const instructions = (v: unknown): string[] => list(v).flatMap((x) => {
    if (typeof x === 'string') return [plain(x)];
    if (!isObj(x)) return [];
    return x.itemListElement ? instructions(x.itemListElement) : x.text ? [plain(x.text)] : [];
  });
  const servings = list(r.recipeYield).join(' ').match(/\d+/)?.[0];
  const title = plain(r.name ?? '');
  const ingredients = list(r.recipeIngredient ?? r.ingredients).map(plain);
  const steps = instructions(r.recipeInstructions);
  const lang = detectLang([title, ...ingredients, ...steps].join('\n'));
  const { labels } = PAGE[lang];
  const t = textToRecipe([
    `${labels.title}: ${title}`,
    ...(servings ? [`${servings} ${labels.servings}`] : []),
    labels.ingredients, ...ingredients,
    labels.steps, ...steps,
  ].join('\n'), lang);
  if (!t) return [];
  const source = typeof r.url === 'string' && /^https?:/.test(r.url) ? { source: r.url } : {};
  return [fit({ ...t, recipe: { ...t.recipe, ...source } })];
}

function fromHtml(html: string): ImportItem[] {
  const { rest, scripts } = cutElements(html);
  const linked = scripts.flatMap((json) => {
    try {
      return findSchemaOrg(JSON.parse(json));
    } catch {
      return [];
    }
  });
  if (linked.length) return linked.flatMap(fromSchemaOrg);
  return fromText(decodeEntities(rest
    .replace(/<\/?(br|p|div|li|h\d|tr)(\s[^<>]*)?\/?>/gi, '\n')
    .replace(/<[^<>]+>/g, ' ')));
}

/**
 * Schneidet Elemente ohne lesbaren Text heraus und sammelt dabei die JSON-LD-Blöcke.
 * Ein einziger Durchlauf: Auch kaputte oder riesige Seiten bleiben schnell.
 */
function cutElements(html: string): { rest: string; scripts: string[] } {
  const low = html.toLowerCase();
  const scripts: string[] = [];
  let rest = '';
  let at = 0;
  for (const m of html.matchAll(/<(script|style|noscript|svg)(?=[\s>])/gi)) {
    if (m.index < at) continue;
    const tag = m[1]!.toLowerCase();
    const body = html.indexOf('>', m.index) + 1;
    const end = body ? low.indexOf(`</${tag}`, body) : -1;
    rest += `${html.slice(at, m.index)} `;
    if (end < 0) return { rest, scripts }; // nie geschlossen: Der Rest ist kein lesbarer Text
    if (tag === 'script' && low.slice(m.index, body).includes('application/ld+json')) scripts.push(html.slice(body, end));
    at = end + tag.length + 2;
  }
  return { rest: rest + html.slice(at), scripts };
}

const ENTITIES: Record<string, string> = {
  nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', deg: '°', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  frac12: '½', frac14: '¼', frac34: '¾', ndash: '–', amp: '&',
  // Akzente und Satzzeichen auf französischen, italienischen und spanischen Seiten
  agrave: 'à', acirc: 'â', aacute: 'á', ccedil: 'ç', egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë', igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï',
  ntilde: 'ñ', ograve: 'ò', oacute: 'ó', ocirc: 'ô', oelig: 'œ', ugrave: 'ù', uacute: 'ú', ucirc: 'û', Agrave: 'À', Acirc: 'Â', Aacute: 'Á', Ccedil: 'Ç',
  Egrave: 'È', Eacute: 'É', Ecirc: 'Ê', Iacute: 'Í', Ntilde: 'Ñ', Oacute: 'Ó', Ocirc: 'Ô', OElig: 'Œ', Uacute: 'Ú', iquest: '¿', iexcl: '¡', ordm: 'º',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', mdash: '—', hellip: '…', times: '×', frasl: '⁄',
};
function decodeEntities(s: string): string {
  return s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|\w+);/gi, (all, e: string) => {
    if (!e.startsWith('#')) return ENTITIES[e] ?? all;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

// ---------- JSON aus dem Handy-Mockup ----------

const MOCKUP_UNITS: Record<string, Unit> = { Stk: 'pc', EL: 'tbsp', TL: 'tsp', Prise: 'pinch', Msp: 'pinch', 'n.B.': 'taste' };

/** Das Mockup nutzt dieselbe Schema-Kennung mit deutschen Einheiten, `add`-Schritten und `meta`. */
function isMockup(r: unknown): r is Obj {
  return isObj(r) && r.schema === SCHEMA_ID && ('meta' in r
    || list(r.ingredients).some((g) => isObj(g) && String(g.unit) in MOCKUP_UNITS)
    || list(r.steps).some((s) => isObj(s) && (s.type === 'add' || 'label' in s || s.where === 'bowl')));
}

function fromMockup({ meta, ...r }: Obj): Obj {
  const m = isObj(meta) ? meta : {};
  const equipment = list(m.equipment).join(', ');
  const notes = [...(equipment ? [`Zubehör: ${equipment}`] : []), ...list(m.tips)].join('\n');
  const place = (s: Obj) => ((WHERE as readonly unknown[]).includes(s.where) ? { where: s.where } : {});
  return {
    ...r,
    ...(notes && { notes }),
    ingredients: list(r.ingredients).map((g) => {
      if (!isObj(g)) return g;
      const { group, note, unit, ...rest } = g;
      const hint = [group, note].filter(Boolean).join(', ');
      return { ...rest, unit: MOCKUP_UNITS[String(unit)] ?? unit, ...(unit === 'n.B.' && { amount: 1 }), ...(hint && { note: hint }) };
    }),
    steps: list(r.steps).flatMap((s): unknown[] => {
      if (!isObj(s)) return [s];
      const { label: _label, where: _where, ...rest } = s;
      if (s.type === 'add') {
        const amounts = isObj(s.amounts) ? s.amounts : {};
        return list(s.ingredients ?? s.ingredient).map((id, i) => ({
          type: 'weigh', ingredient: id, ...place(s),
          ...(amounts[String(id)] !== undefined && { amount: amounts[String(id)] }),
          ...(i === 0 && s.text ? { text: s.text } : {}),
        }));
      }
      if (s.type === 'saute' && s.speed === undefined) return [{ ...rest, speed: 1, reverse: true }];
      return [{ ...rest, ...place(s) }];
    }),
  };
}
