import { PROGRAM } from './import-text';
import { detectLang, fold, PAGE, STEP, type ImportLang } from './import-words';

/**
 * Manche Rezeptseiten halten ihre Schritte als Daten bereit: mit Gewicht, Zeit, Temperatur und Stufe, und für jede
 * Portionsgröße eigene. Auf der Seite selbst ist immer nur eine zu sehen. Lesezeichen und Android-App hängen diese Daten als
 * eine Zeile an den kopierten Text an. Hier wird daraus wieder Rezepttext, je Portionsgröße einer, damit
 * derselbe Leser Zutaten und Einstellungen erkennt wie sonst auch.
 */
export const PAGE_DATA = 'Pentolino-Daten: ';
const LINE = new RegExp(`^${PAGE_DATA}([^\\r\\n]*)`, 'm');

/** Diese Felder nimmt das Lesezeichen mit, alles andere bleibt auf der Seite. */
export const PAGE_FIELDS = [
  'title', 'sizes', 'amount', 'unit', 'ingredientGroups', 'ingredients', 'steps', 'name', 'description',
  'deviceSetting', 'mode', 'settings', 'weight', 'time', 'temperature', 'speed', 'clockwise',
] as const;

export interface PageText { servings: number; text: string; lang: ImportLang }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const objects = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
/** Immer eine Zeile, sonst hielte der Leser den Rest für eigene Angaben. */
const line = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/<[^<>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '');
const positive = (v: unknown): number => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

/** Programm und Richtung so, wie sie in der jeweiligen Sprache in der Ansicht „Schritte“ stehen. */
const WORDS: Record<ImportLang, { scale: string; manual: string; knead: string; steam: string; saute: string; left: string; right: string }> = {
  de: { scale: 'Waage', manual: 'Manuelles Kochen', knead: 'Kneten', steam: 'Dampfgaren', saute: 'Anbraten', left: 'Links', right: 'Rechts' },
  en: { scale: 'Scale', manual: 'Manual cooking', knead: 'Kneading', steam: 'Steaming', saute: 'Browning', left: 'Left', right: 'Right' },
  fr: { scale: 'Balance', manual: 'Cuisson manuelle', knead: 'Pétrir', steam: 'Cuisson vapeur', saute: 'Rissoler', left: 'Gauche', right: 'Droite' },
  it: { scale: 'Bilancia', manual: 'Cottura manuale', knead: 'Impastare', steam: 'Cottura a vapore', saute: 'Rosolare', left: 'Sinistra', right: 'Destra' },
  es: { scale: 'Balanza', manual: 'Cocción manual', knead: 'Amasar', steam: 'Cocción al vapor', saute: 'Rehogar', left: 'Izquierda', right: 'Derecha' },
};

/** Heißt der Schritt nur wie sein Programm, sagt der Name nichts Neues. */
function onlyProgram(name: string, lang: ImportLang): boolean {
  if (lang === 'de') return PROGRAM.test(name);
  const [w, l] = [STEP[lang], fold(name)];
  return w.scale.test(l) || w.manual.test(l) || w.programs.some(([rx]) => rx.test(l));
}

function program(setting: unknown, lang: ImportLang): string[] {
  if (!isObj(setting) || typeof setting.mode !== 'string' || !setting.mode) return [];
  const { mode } = setting;
  const all = objects(setting.settings);
  const first = all[0];
  if (!first) return [];
  const w = WORDS[lang];
  const grams = positive(first.weight);
  const s = positive(first.time);
  if (mode === 'scale') return grams ? [w.scale, `${grams} g`] : [];
  const dur = s ? [`${Math.round(s)} ${lang === 'de' ? 'Sek.' : 's'}`] : [];
  const temp = positive(first.temperature);
  if (mode === 'customized') {
    const speed = Math.round(positive(first.speed));
    return s && speed ? [w.manual, `${temp}℃`, ...dur, String(speed), first.clockwise === false ? w.left : w.right] : [];
  }
  if (/^knead/.test(mode)) return [w.knead, ...dur];
  if (mode === 'steaming') return [w.steam, ...dur];
  if (mode === 'roasting') return [w.saute, ...(temp ? [`${temp}℃`] : []), ...dur];
  if (mode === 'turbo') return ['Turbo', ...dur];
  // Programme, die der Compact nicht hat. Mit Namen, damit der Leser sagen kann, was fehlt.
  if (mode === 'ramp') return lang === 'de' ? ['Rampe', `${all.length} Intervalle`] : [];
  return [];
}

/** Trennt die angehängten Daten vom Text. `sizes` ist leer, wenn es keine gibt oder sie unlesbar sind. */
export function readPageData(input: string): { text: string; sizes: PageText[] } {
  const m = LINE.exec(input);
  if (!m) return { text: input, sizes: [] };
  const text = input.replace(m[0], '');
  let data: unknown;
  try { data = JSON.parse(m[1]!); } catch { return { text, sizes: [] }; }
  if (!isObj(data) || !line(data.title)) return { text, sizes: [] };
  const title = line(data.title);
  // Gehören die Daten noch zu einer vorher geöffneten Seite, zählt nur der Text.
  const flat = (s: string) => s.replace(/\s+/g, ' ').toLowerCase();
  if (!flat(text).includes(flat(title))) return { text, sizes: [] };
  // „MC smart“: Für welches Gerät das Rezept ist, steht nur auf der Seite.
  const device = /^(?:MC|Monsieur Cuisine) (?:smart|connect|trend|plus|compact)$/im.exec(text)?.[0];
  const sizes = objects(data.sizes).flatMap((size): PageText[] => {
    const servings = positive(size.amount);
    const groups = objects(size.ingredientGroups).filter((g) => objects(g.ingredients).length);
    const steps = objects(size.steps);
    // Ohne ein einziges Programm steht in den Daten nicht mehr als im Text.
    if (!Number.isInteger(servings) || !groups.length || !steps.some((s) => isObj(s.deviceSetting) && s.deviceSetting.mode)) return [];
    const lang = detectLang([title, ...groups.flatMap((g) => objects(g.ingredients).map((x) => line(x.title))), ...steps.map((s) => line(s.description) || line(s.name))].join('\n'));
    const { labels } = PAGE[lang];
    return [{
      servings,
      lang,
      text: [
        ...(device ? [device] : []),
        `${labels.title}: ${title}`,
        `${servings} ${labels.servings}`,
        labels.ingredients,
        ...groups.flatMap((g, i) => [
          ...(i && line(g.title) ? [line(g.title).toUpperCase()] : []),
          ...objects(g.ingredients).filter((x) => line(x.title)).flatMap((x) => [line(x.title), ...(line(x.amount) ? [`${line(x.amount)} ${line(x.unit)}`.trim()] : [])]),
        ]),
        labels.steps,
        ...steps.flatMap((s, i) => {
          const [name, more] = [line(s.name), line(s.description)];
          // Mit Punkt am Ende hält der Leser den Namen nicht für ein Programm oder einen Wert.
          const head = more.startsWith(name) || onlyProgram(name, lang) ? [] : [/[.:!?]$/.test(name) ? name : `${name}.`];
          return [String(i + 1), ...head, ...(more ? [more] : []), ...program(s.deviceSetting, lang)];
        }),
      ].join('\n'),
    }];
  });
  return { text, sizes: sizes.filter((s, i) => sizes.findIndex((x) => x.servings === s.servings) === i) };
}
