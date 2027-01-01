import { LIMITS, SCHEMA_ID } from './limits';
import { isMachineStep, type Ingredient, type MachineStep, type Recipe, type Step, type Unit, type Where } from './types';
import { countsAsMass, inBowl, isWater } from './fill';
import { machineStep, parseNumber, type DraftIngredient, type DraftStep, type DraftWeigh, type ImportNote, type ImportNoteCode, type Settings, type StepHints } from './import-draft';
import { hitsIn, idFrom, ingredientSyntax, namesBowl, readSteps, shouts, splitTips, stepUp, volumeWords, type IngredientSyntax, type StepsRead } from './import-steps';
import { detectLang, fold, PAGE, STEP, type ImportLang, type PageWords } from './import-words';

/**
 * Macht aus kopiertem Rezepttext ein Pentolino-Rezept. Kennt zwei Formen:
 * Fließtext („… 10 Minuten/100 °C/Stufe 1 kochen“) und nummerierte Schritte mit
 * Programm-Zeilen („Manuelles Kochen“, „100℃“, „10Min.“). Siehe docs/REZEPT-IMPORT.md.
 *
 * Hier stehen der Aufbau der Seite für alle Sprachen und die Schritte auf Deutsch.
 * Englisch, Französisch, Italienisch und Spanisch liest import-steps.ts.
 *
 * Nichts ist auf einzelne Rezepte zugeschnitten. Was geraten werden muss, steht in
 * `notes`; das Ergebnis läuft danach durch dieselbe Prüfung wie jedes andere Rezept.
 */

// ---------- Mengen und Einheiten ----------

/** Stellenzahl begrenzt, damit endlose Ziffernfolgen den Leser nicht ausbremsen. */
const NUM = '(?:\\d{1,3}\\/\\d{1,3}|\\d{0,6}\\s?[½¼¾⅓⅔⅛]|\\d{1,6}(?:[.,]\\d{1,3})?(?:\\s+\\d{1,3}\\/\\d{1,3})?)';
const UNIT_WORDS: [RegExp, Unit, number][] = [
  [/^(g|gr\.?|gramm)$/i, 'g', 1], [/^kg$/i, 'g', 1000],
  [/^(ml|milliliter)$/i, 'ml', 1], [/^cl$/i, 'ml', 10], [/^(l|liter)$/i, 'ml', 1000],
  [/^(tl|teelöffel)$/i, 'tsp', 1], [/^(el|esslöffel)$/i, 'tbsp', 1],
  [/^(prisen?|msp\.?|messerspitzen?)$/i, 'pinch', 1], [/^(stück|stk\.?|st\.?)$/i, 'pc', 1],
];
/** Zählbare Packungen und Stücke: werden „Stück“, das Wort bleibt am Namen. */
const COUNT_WORDS = 'bund|zehen?|dosen?|becher|pck\\.?|päckchen|packungen?|scheiben?|blätter|blatt|zweige?|stangen?|tassen?|handvoll|gläser|glas|knollen?|köpfe?|kopf';
const COUNT_WORD = new RegExp(`^(${COUNT_WORDS})$`, 'i');
const UNIT = `(?:kg|gramm|gr\\.?|g|milliliter|ml|cl|liter|l|teelöffel|esslöffel|tl|el|msp\\.?|messerspitzen?|prisen?|stück|stk\\.?|${COUNT_WORDS})`;
const AMOUNT_ONLY = new RegExp(`^(?:${NUM}\\s*[-–]\\s*)?(${NUM})\\s*(${UNIT})?\\.?$`, 'i');
const AMOUNT_FIRST = new RegExp(`^(${NUM})\\s*(${UNIT})?\\.?\\s+(.+)$`, 'i');
const AMOUNT_LAST = new RegExp(`^(.+?)\\s+(${NUM})\\s*(${UNIT})?\\.?$`, 'i');
const TO_TASTE = /\s*,?\s*(?:^|\s)(zum Abschmecken|nach Belieben|nach Geschmack|zum Verarbeiten|zum Bestreuen|zum Anrichten|zum Garnieren|zum Einfetten|optional|etwas)(?=\s|$)\s*/i;

function parseUnit(word: string | undefined): { unit: Unit; mult: number; label?: string } {
  const known = word && UNIT_WORDS.find(([rx]) => rx.test(word));
  if (known) return { unit: known[1], mult: known[2] };
  return word && COUNT_WORD.test(word) ? { unit: 'pc', mult: 1, label: word } : { unit: 'pc', mult: 1 };
}

function makeIngredient(rawName: string, amount: number, unitWord: string | undefined, group: string): DraftIngredient {
  let name = rawName;
  let hint = name.match(TO_TASTE)?.[1] ?? '';
  if (hint) name = name.replace(TO_TASTE, ' ');
  name = name.replace(/\s+/g, ' ').replace(/[,:;]+$/, '').trim();
  const u = parseUnit(unitWord);
  if (u.label) name += ` (${u.label})`;
  if (/^(msp|messer)/i.test(unitWord ?? '')) hint = 'Messerspitze';
  const base = { name, note: [group, hint].filter(Boolean).join(', '), used: 0, usedAmount: 0 };
  if (!(amount > 0)) return { ...base, amount: 1, unit: 'taste' };
  const a = amount * u.mult;
  return { ...base, amount: countsAsMass(u.unit) ? Math.max(1, Math.round(a)) : a, unit: u.unit };
}

/** „5–10 g Butter“: Nachlegen geht, Herausnehmen nicht. Deshalb zählt der kleinere Wert, die Spanne steht im Hinweis. */
const RANGE = new RegExp(`(?<![\\d.,/]|Type ?)(${NUM})\\s*(?:[-–]|bis)\\s*(${NUM})(?=\\s*(?:${UNIT})?(?:\\s|$))`, 'i');

function parseIngredientLine(raw: string, group: string): DraftIngredient {
  const found = RANGE.exec(raw);
  const span = found && parseNumber(found[1]!) < parseNumber(found[2]!) ? found : null;
  const line = span ? raw.replace(span[0], span[1]!) : raw;
  const g = readIngredientLine(line, group);
  return span ? { ...g, note: [g.note, span[0].replace(/\s*(?:-|bis)\s*/, '–')].filter(Boolean).join(', ') } : g;
}
function readIngredientLine(line: string, group: string): DraftIngredient {
  const first = line.match(AMOUNT_FIRST);
  if (first) return makeIngredient(first[3]!, parseNumber(first[1]!), first[2], group);
  const last = line.match(AMOUNT_LAST);
  if (last) return makeIngredient(last[1]!, parseNumber(last[2]!), last[3], group);
  return makeIngredient(line, 0, undefined, group);
}

// ---------- Aufbau der Seite ----------

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const groupName = (l: string, w: PageWords) => l.toLowerCase().replace(/\s?:$/, '').split(' ')
  .map((x, k) => (k && w.small.test(x) ? x : titleCase(x))).join(' ');

/** Alle Muster des Seitenaufbaus gelten für die gefaltete Zeile; auf Deutsch ist das die Zeile selbst. */
interface Page { w: PageWords; lines: string[]; is: (rx: RegExp, line: string) => boolean }

/** „Preparation“ und darunter „15 min“ ist eine Zeitangabe, keine Überschrift. */
const isSteps = ({ w, lines, is }: Page, i: number) => is(w.steps, lines[i]!) && !(w.onlyDuration && is(w.onlyDuration, lines[i + 1] ?? ''));

function sectionEnd(page: Page, start: number): number {
  const { w, lines, is } = page;
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i]!;
    // Direkt unter „Anweisung“ steht der Umschalter „Text / Schritte“.
    if (i <= start + 3 && is(w.viewSwitch, l)) continue;
    if (is(w.ingredients, l) || isSteps(page, i) || is(w.stop, l)) return i;
  }
  return lines.length;
}

function findTitle(page: Page): string {
  const { w, lines, is } = page;
  const labelled = lines.find((l) => is(w.titleLabel, l));
  if (labelled) return labelled.replace(/^[^:]+:\s*/, '');
  const heads = lines.findIndex((l) => is(w.ingredients, l) || is(w.steps, l) || is(w.meta, l) || is(w.belowTitle, l));
  const above = lines.slice(0, heads < 0 ? undefined : heads)
    .filter((l) => !is(w.junk, l) && !is(w.servings, l) && l.length <= 90 && /[a-zäöü]/i.test(l));
  // Zwischen Titel und Zeiten steht oft noch ein beschreibender Satz.
  const names = w.lang === 'de' ? [] : above.filter((l) => !/[.!?…]$/.test(l));
  const intro = names.length ? names : above;
  // Auf Rezeptseiten steht der Titel direkt vor den Zeitangaben, sonst ganz oben.
  return (heads >= 0 && is(w.meta, lines[heads]!) ? intro.at(-1) : intro[0]) ?? '';
}

const GERMAN: IngredientSyntax = {
  only: (l) => AMOUNT_ONLY.test(l),
  complete: (l) => AMOUNT_FIRST.test(l) || AMOUNT_LAST.test(l),
  heading: shouts,
  parse: parseIngredientLine,
};

function readIngredients({ w, is }: Page, lines: string[], syntax: IngredientSyntax, equipment: string[]): DraftIngredient[] {
  const out: DraftIngredient[] = [];
  let group = '';
  let isEquipment = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (is(w.generalGroup, l)) { group = ''; isEquipment = false; continue; }
    if (is(w.servings, l) || is(w.junk, l) || syntax.only(l)) continue;
    if (syntax.heading(l) || is(w.group, l)) {
      group = groupName(l, w);
      isEquipment = is(w.equipment, l);
      continue;
    }
    // „Zwiebeln“ und „60 g“ in zwei Zeilen gehören zusammen.
    const next = lines[i + 1];
    const joined = next && syntax.only(next) && !syntax.complete(l) ? `${l} ${lines[++i]}` : l;
    if (isEquipment) { equipment.push(l.replace(/\s+\d+$/, '')); continue; }
    const g = syntax.parse(joined.replace(/^[-•*·]\s*/, ''), group);
    if (g.name) out.push(g);
  }
  return out;
}

// ---------- Maschinen-Einstellungen ----------

const DURATION = '(\\d{1,5}(?:[.,]\\d{1,3})?)\\s*(Sekunden?|Sek|Minuten?|Min|Stunden?|Std)\\.?';
const LONG = '\\d{1,3}\\s*(?:Stunden?|Std\\.?|Minuten?|Min\\.?)\\s+(?:und\\s+)?\\d{1,2}\\s*(?:Minuten?|Min\\.?|Sekunden?|Sek\\.?)';
/** Halbe Stufen gibt es beim Thermomix, beim Compact nicht. */
const SPEED = '(?:Stufe|St\\.)\\s*(\\d{1,2}(?:[.,]\\d)?)(?:\\s*[-–→]\\s*(\\d{1,2}(?:[.,]\\d)?))?';
/** „15–20 Minuten“ und „90-100 °C“: Es zählt der höhere Wert, die Spanne bleibt im Text stehen. */
const UP_TO = '\\s{0,2}(?:[-–]|bis)\\s{0,2}';
const DEGREES = `(?:\\d{2,3}${UP_TO})?\\d{2,3}\\s*(?:°(?:\\s*C)?|℃|Grad(?:\\s+Celsius)?)(?![a-zäöü])`;
/** Einstellungen ohne Zahl: Dampf, Teig und Sanftrühren beim Thermomix, Turbo ohne „-Taste“. */
const NAMED = '(?:Varoma|Teigmodus|Teigstufe|Knetstufe|Knetmodus|Sanftrührstufe|Rührstufe|Turbo)(?![-a-zäöüß])';
const TOKEN = `(?:${LONG}|Linkslauf|Rechtslauf|[A-ZÄÖÜ][a-zäöü]+-Taste|${NAMED}|${DEGREES}|(?:\\d{1,5}${UP_TO})?\\d{1,5}(?:[.,]\\d{1,3})?\\s*(?:Sekunden?|Sek\\.?|Minuten?|Min\\.?|Stunden?|Std\\.?)|${SPEED.replace(/\((?!\?)/g, '(?:')})`;
/** „5 Sek./Stufe 5“, „10 Minuten, 100 °C, Stufe 1“, „5 Sekunden auf Stufe 5“ oder nur Leerzeichen dazwischen. */
const JOIN = '(?:\\s{0,3}(?:[\\/|]|,(?!\\d))\\s{0,3}|\\s+(?:bei|auf|für|mit|und|im)\\s+|\\s{1,3})';
const SETTINGS = new RegExp(`${TOKEN}(?:${JOIN}${TOKEN})*`, 'g');
/** Daran erkennt man das Gerät. „10 Minuten bei 180 °C“ allein kann auch der Backofen sein. */
const FOR_MACHINE = /-Taste|Stufe|St\. ?\d|stufe|modus|Varoma|Turbo|lauf/;
/** Kochstellen neben dem Gerät. */
const ELSEWHERE = /(?:^|[^a-zäöüß])(?:(?:back|heißluft)?ofen|backrohr|umluft|(?:ober|unter)hitze|grill|[a-zäöüß]{0,20}pfanne|herd|mikrowelle|airfryer|oven|pan|four|poêle|forno|padella|horno|sartén)(?:$|[^a-zäöüß])/i;

function seconds(n: string, unit: string): number {
  const factor = /^sek/i.test(unit) ? 1 : /^st/i.test(unit) ? 3600 : 60;
  return Math.round(parseNumber(n) * factor);
}

/** Findet „Linkslauf/90 °C/10 Minuten/Stufe 1“. Einzelne Zeiten („3 Stunden marinieren“) zählen nicht. */
function readSettings(sentence: string): { set: Settings; from: number; to: number }[] {
  const out: { set: Settings; from: number; to: number }[] = [];
  const elsewhere = ELSEWHERE.test(sentence);
  for (const m of sentence.matchAll(SETTINGS)) {
    const run = m[0];
    // Ein einzelnes Wort wie „Varoma“ oder „Turbo“ im Satz ist noch keine Einstellung.
    if (!/[/|]/.test(run) && !(/-Taste|Stufe/.test(run) || (FOR_MACHINE.test(run) && /\d/.test(run)))) continue;
    if (elsewhere && (!FOR_MACHINE.test(run) || Number(/(\d{2,3})\s*(?:°|℃|Grad)/.exec(run)?.[1] ?? 0) > LIMITS.tempMaxC)) continue;
    const set: Settings = { reverse: false };
    for (const [tok] of run.matchAll(new RegExp(TOKEN, 'g'))) {
      let x: RegExpMatchArray | null;
      if (tok === 'Linkslauf') set.reverse = true;
      else if ((x = tok.match(/^(.+)-Taste$/))) set.program = programKey(x[1]!) ?? x[1]!.toLowerCase();
      else if (tok === 'Varoma') set.varoma = true;
      else if (tok === 'Turbo') set.program = 'turbo';
      else if (/^(Teig|Knet)/.test(tok)) set.program = 'knet';
      else if (/^(Sanft)?r(ü)hrstufe$/i.test(tok)) set.speed = 1;
      else if ((x = tok.match(/(\d{2,3})\s*(?:°|℃|Grad)/))) set.temp = Number(x[1]);
      else if (/^\d/.test(tok)) for (const d of tok.matchAll(new RegExp(DURATION, 'g'))) set.time = (set.time ?? 0) + seconds(d[1]!, d[2]!);
      else if ((x = tok.match(new RegExp(`^${SPEED}$`)))) {
        set.speed = parseNumber(x[1]!);
        if (x[2]) set.ramp = parseNumber(x[2]);
      }
    }
    out.push({ set, from: m.index, to: m.index + run.length });
  }
  return out;
}

const VERB_TYPES: Record<string, MachineStep['type']> = {
  zerkleinern: 'chop', hacken: 'chop', raspeln: 'chop', mahlen: 'chop', pürieren: 'blend', mixen: 'blend',
  aufschlagen: 'mix', verrühren: 'mix', unterrühren: 'mix', untermischen: 'mix', vermischen: 'mix', vermengen: 'mix', rühren: 'mix',
  anbraten: 'saute', braten: 'saute', rösten: 'saute', kneten: 'knead',
};
/** Das erste passende Verb entscheidet. */
function typeFromVerb(text: string): MachineStep['type'] | undefined {
  const verb = text.toLowerCase().match(/[a-zäöüß]+/g)?.find((w) => Object.hasOwn(VERB_TYPES, w));
  return verb ? VERB_TYPES[verb] : undefined;
}

const VAROMA_HEAT = /einkoch|eindick|einreduzier|reduzier|dünst|anbrat|röst|schwitz|karamellisier/i;
const hintsFrom = (text: string, after: string): StepHints => ({
  verb: typeFromVerb(after) ?? typeFromVerb(text),
  heat: VAROMA_HEAT.test(after || text),
  cup: /ohne (eingesetzte[nm] )?Messbecher/i.test(text) ? 'off' : /mit (eingesetzte[nm] )?Messbecher/i.test(text) ? 'on' : undefined,
});

// ---------- Zutaten im Text wiederfinden ----------

/** „Crème“ → „Creme“. Umlaute bleiben. */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u0302\u0327]/g, '').normalize('NFC');

const stem = (word: string): string => {
  const w = plain(word).toLowerCase().replace(/[^a-zäöüß-]/g, '').replace(/-+$/, '').replace(/blätt(?:er|ern|chen)$/, 'blatt');
  const s = w.replace(/(en|n|e)$/, '');
  return s.length >= 3 ? s : w;
};
const FORM_SUFFIX = /(streifen|stückchen|stücken|stücke|würfeln|würfel|scheiben|scheibe|ringen|ringe|hälften|viertel|blättchen|blätter|-)$/;

const stemCache = new WeakMap<DraftIngredient, string[]>();
function stemsOf(g: DraftIngredient): string[] {
  const cached = stemCache.get(g);
  if (cached) return cached;
  const words = g.name.split(/[,(]/)[0]!.trim().split(/\s+/);
  const first = words[0]!;
  const last = words.at(-1)!;
  const out = [stem(first), ...first.split('-').filter((h) => h.length >= 4).map(stem)];
  if (words.length > 1 && last.length >= 4 && /^[A-ZÄÖÜ]/.test(last)) out.push(stem(last));
  stemCache.set(g, out);
  return out;
}

/** Teile und Formen: „Die Blätter in Streifen schneiden“ meint weder Lorbeerblätter noch Toastscheiben. */
const SHAPE = /^(Blatt|Blättern?|Blättchen|Scheiben?|Stücken?|Stückchen|Streifen|Stielen?|Würfeln?|Stangen?|Zweigen?)$/;

/** Wörter im Text → passende Zutaten. „Brühe“ trifft „Gemüsebrühe“, „Hähnchen“ trifft „Hähnchenbrust“. */
function mentions(text: string, ings: DraftIngredient[]): { word: string; hits: DraftIngredient[] }[] {
  const keys = ings.map(stemsOf);
  const out: { word: string; hits: DraftIngredient[] }[] = [];
  for (const word of plain(text).match(/[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß-]*/g) ?? []) {
    if ((word.length < 3 && !/^(Öl|Ei)$/.test(word)) || SHAPE.test(word)) continue;
    const low = word.toLowerCase();
    const w = low.length > 9 && FORM_SUFFIX.test(low) ? stem(low.replace(FORM_SUFFIX, '')) : stem(word);
    const whole = stem(word);
    let best = 0;
    let hits: DraftIngredient[] = [];
    ings.forEach((g, i) => {
      const score = Math.max(...keys[i]!.map((k) =>
        w === k || whole === k ? 3 : (w.length >= 4 || w === 'öl' || w === 'ei') && k.endsWith(w) ? 2 : w.length >= 5 && k.startsWith(w) ? 1 : 0));
      if (score > best) { best = score; hits = [g]; } else if (score && score === best) hits.push(g);
    });
    if (best) out.push({ word, hits });
  }
  return out;
}

const NOT_FOOD = /^(Mixbehälter|Mixtopf|Kocheinsatz|Gareinsatz|Garkörbchen|Varoma.*|Rühraufsatz|Schmetterling|Dampfgar.*|Schüssel|Messbecher|Deckel|Spatel|Minuten?|Sekunden?|Stunden?|Stufe|Stücken?|Portionen?|Grad|Backofen.*|Backblech|Teller|Würfel|Streifen|Scheiben|Knödel|Kantenlänge|Hälften?|Drittel|Rührzeit|Garzeit|Personen|Zentimeter|Liter)$/i;
const AMOUNT_IN_TEXT = new RegExp(`(${NUM})\\s*(g|ml|Stück|Stk\\.?|Tl|TL|El|EL|Teelöffel|Esslöffel|Prisen?|Msp\\.?|Messerspitzen?)?\\s+(?:[a-zäöüß]+(?:e|en|er|es|em)\\s+){0,3}([A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]+)`, 'g');
/** Menge in Klammern hinter der Zutat. */
const AMOUNT_BEHIND = new RegExp(`([A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]+)\\s*\\(\\s*(${NUM})\\s*(g|ml)\\s*\\)`, 'g');
const amountsIn = (text: string) => [...plain(text).matchAll(AMOUNT_IN_TEXT)].map((m) => ({
  amount: parseNumber(m[1]!), unit: m[2], noun: m[3]!, each: /(?:^|\s)(?:je|jeweils)\s+$/i.test(m.input.slice(Math.max(0, m.index - 9), m.index)),
}));

// ---------- Orte und Tätigkeiten ----------

/** Ganze Wörter; `\b` kennt keine Umlaute. */
const words = (list: string) => new RegExp(`(?:^|[^a-zäöüß])(?:${list})(?:$|[^a-zäöüß])`, 'i');
const ADD_VERB = words('dazugeben|dazu geben|zugeben|hinzugeben|hinzufügen|zufügen|hinzu|einfüllen|einwiegen|abwiegen|darüberstreuen|darüber streuen|befüllen|geben|gießen|dazugießen|streuen|einlegen');
const PLACE_VERB = words('verteilen|legen|setzen');
const EMPTY_VERB = words('umfüllen|entleeren|leeren|ausspülen|spülen|reinigen|entnehmen|herausnehmen');
/** Nur ein Teil kommt heraus: Der Topf gilt dann vorsichtshalber weiter als voll. */
const PARTIAL = /hälfte|drittel|viertel|\d+\s*(g|ml)(\s|$)|etwas|einen teil/i;
/** Vorbereitet wird neben dem Topf. */
const PREPARE = /waschen|putzen|schälen|schneiden|hacken|würfeln|halbieren|vierteln|achteln|zupfen|entkernen|abtropfen|reiben|bereitstellen|bereitlegen/i;
const PART_OF_KIT = /\s*benötigt\.?$/i;

function placeOf(text: string): Where | 'bowl' | null {
  if (/in den (Kocheinsatz|Gareinsatz)|Kocheinsatz[^.]*\smit [A-ZÄÖÜ][a-zäöüß]+ befüllen|in (den Garkorb|das Garkörbchen)/i.test(text)) return 'basket';
  if (/(in den|im|in die|auf den) (tiefen |flachen )?(Dampfgar(aufsatz|einsatz)|Varoma)|SteamTop/i.test(text)) return 'steamer';
  if (/(in den|im|zum|zur|in die) (Inhalt (des|im) )?Mix(behälter|topf)|Mix(behälter|topf)[^.]*\smit [^.]*füllen|in den Topf|zur Sauce|zu der (Sauce|Brühe|Gemüsebrühe)/i.test(text)) return 'bowl';
  if (/Kocheinsatz|Garkorb/i.test(text) && !/Kocheinsatz (in den Mixbehälter )?(einhängen|einsetzen|entnehmen|herausnehmen)/i.test(text)) return 'basket';
  if (/Schüssel|Backblech|Teller|Auflaufform|beiseite/i.test(text)) return 'aside';
  return null;
}
/** „Die Soße in die Auflaufform gießen“ leert den Topf ebenfalls. */
const POUR_OUT = /^(?:Die|Den|Das) (?:\S+ )?(?:Soße|Sauce|Suppe|Masse|Mischung|Teig|Inhalt)\s[^.]*(?:Auflaufform|Backform|Schüssel|Topf|Kanne)[^.]*(?:gießen|geben|füllen)/i;
const empties = (text: string) => (POUR_OUT.test(text) && !PARTIAL.test(text)) || EMPTY_VERB.test(text) && /Mixbehälter|Mixtopf|umfüllen|leeren/i.test(text) && !PARTIAL.test(text);
const placesOutside = (text: string) => PLACE_VERB.test(text) && (placeOf(text) ?? 'bowl') !== 'bowl';

const ABBREVIATION = /(?:^|\s)(ca|Msp|evtl|ggf|bzw|z\. ?B|u\. ?a|Std|Min|Sek|Nr|Pck|Stk|TL|EL|gem|ger|inkl|vgl|max|min)\.$/i;
function sentencesOf(lines: string[]): string[] {
  const text = lines
    .map((l) => l.replace(/^(\d{1,2}[.)]|[-•*·]|Schritt \d+:?)\s+/i, '').trim())
    .filter(Boolean)
    .map((l) => (/[.!?]$/.test(l) ? l : `${l}.`))
    .join(' ');
  const out: string[] = [];
  for (const part of text.replace(/([.!?])\s+(?=[A-ZÄÖÜ0-9„"])/g, '$1\n').split('\n')) {
    const prev = out.at(-1);
    if (prev !== undefined && ABBREVIATION.test(prev)) out[out.length - 1] = `${prev} ${part}`;
    else if (part.trim()) out.push(part.trim());
  }
  return out;
}

// ---------- Ansicht „Schritte“ ----------

export const PROGRAM = /^(Waage|Manuelles Kochen|Anbraten|Dampfgaren|Turbo|(?:[a-zäöüß]{3,20}es |Teig ?)?kneten|Sous[- ]?vide|Slow Cook(?:ing)?|Fermentieren|Eier kochen|Reis kochen|Sanft(?:es)? Rühren|Andicken|Erwärmen|Vorspülen|Pürieren|Zerkleinern|Rampe)$/i;
/** Programm „Rampe“: je Intervall 10 s und eine Stufe höher. 4 Intervalle = Stufe 4–7, 6 = Stufe 3–8. */
const INTERVALS = /^(\d{1,2})\s*Intervalle?$/i;
const BADGE = /^(?:(\d{1,3})\s*(?:℃|°\s*C)|(\d+(?:[.,]\d+)?)\s*(Sek|Sekunden?|Min|Minuten?|Std|Stunden?)\.?|(\d+(?:[.,]\d+)?)\s*(?:g|ml)|(Links|Rechts)(?:lauf)?|(\d{1,2}))$/i;

interface Block { program?: string; text: string; set: Settings; weight?: number }

function readBlocks(lines: string[]): Block[] {
  const raw: string[][] = [];
  let expected = 1;
  for (const l of lines) {
    const block = raw.at(-1);
    // Bei „Manuelles Kochen“ folgt auf die Zeit die Stufe. Sie kann zufällig der nächsten Schrittnummer gleichen.
    const isSpeed = block?.some((x) => /^manuelles kochen$/i.test(x)) && BADGE.exec(block.at(-1)!)?.[2] !== undefined;
    if (/^\d{1,2}$/.test(l) && Number(l) === expected && !isSpeed) { raw.push([]); expected++; } else if (block) block.push(l);
    else raw.push([l]);
  }
  return raw.map((block) => {
    const b: Block = { text: '', set: { reverse: false } };
    for (const l of block) {
      const intervals = /^rampe$/i.test(b.program ?? '') && Number(INTERVALS.exec(l)?.[1]);
      if (intervals) {
        const from = Math.max(LIMITS.speedMin, 6 - Math.floor(intervals / 2));
        b.set = { ...b.set, time: intervals * 10, speed: from, ramp: Math.min(LIMITS.speedMax, from + intervals - 1) };
        continue;
      }
      if (PROGRAM.test(l)) { if (!b.program || /^waage$/i.test(b.program)) b.program = l; continue; }
      const badges = l.replace(/(\d)\s+(Sek|Min|Std|g|ml|℃|°)/gi, '$1$2').split(/\s+/).map((p) => p.match(BADGE));
      // Eine nackte Zahl ist nur hinter einem Programm eine Stufe.
      if (badges.every((x) => x !== null) && (b.program || !badges[0]![6])) {
        for (const x of badges) {
          if (x[1]) b.set.temp = Number(x[1]) || undefined; // 0 ℃ = ohne Heizen
          else if (x[2]) b.set.time = (b.set.time ?? 0) + seconds(x[2], x[3]!);
          else if (x[4]) b.weight = parseNumber(x[4]);
          else if (x[5]) b.set.reverse = /^links/i.test(x[5]);
          else if (x[6]) b.set.speed = Number(x[6]);
        }
      } else if (l.length > b.text.length) b.text = l; // der ausführliche Text, nicht der Kurztitel
    }
    return b;
  });
}

const programKey = (p: string): string | undefined =>
  /turbo/i.test(p) ? 'turbo' : /anbrat/i.test(p) ? 'anbrat' : /dampf/i.test(p) ? 'dampfgar' : /knet/i.test(p) ? 'knet' : /^rampe$/i.test(p) ? 'rampe' : undefined;

/** „… die Stufe schrittweise auf Stufe 7 erhöhen.“ */
const STEP_UP = /(?:schrittweise|nach und nach|allmählich|langsam|stufenweise)[^.]*?(?:Stufe\s*)?(\d{1,2})[^.]*(?:erhöh|steiger|hochdreh|hochschalt)/i;

/** Hinweise auf Hefte und Seiten sind kein Kochschritt. */
const ADVERT = /findest du (?:im|in der|auf|unter)|(?:magazin|kochbuch|newsletter).*(?:monsieur|bestell|erhältlich)/i;

/** Zutaten, die nur ein Handgriff braucht („Baconscheiben um die Filets wickeln“), stehen dort bereit. So fehlt keine. */
function placeLeftovers(steps: DraftStep[], hits: (text: string) => DraftIngredient[][], use: (g: DraftIngredient) => DraftWeigh): DraftStep[] {
  return steps.flatMap((s): DraftStep[] => {
    if (s.type !== 'manual' || s.empties) return [s];
    const left = [...new Set(hits(s.text).flatMap((m) => (m.some((g) => g.used || g.unit === 'taste') ? [] : m.slice(0, 1))))];
    const [first, ...more] = left.map(use);
    return first ? [{ ...first, text: s.text }, ...more] : [s];
  });
}

/** Solche Sätze beschreiben das Programm davor oder danach. Sie werden dessen Endstufe statt ein eigener Schritt. */
function mergeStepUps(steps: DraftStep[], target: (text: string) => number, upcoming: RegExp): { steps: DraftStep[]; merged: string[] } {
  const out: DraftStep[] = [];
  const merged: string[] = [];
  steps.forEach((s, i) => {
    const to = s.type === 'manual' ? target(s.text) : 0;
    const fits = (m: DraftStep | undefined): m is MachineStep => !!m && m.type !== 'weigh' && isMachineStep(m)
      && !m.temp_c && !m.reverse && !!m.speed && m.speed < to && to <= LIMITS.speedMax;
    const next = steps[i + 1];
    const prev = out.at(-1);
    const run = !to ? undefined : fits(next) ? next : fits(prev) && s.type === 'manual' && !upcoming.test(s.text) ? prev : undefined;
    if (run && s.type === 'manual') {
      run.ramp_to = to;
      merged.push(s.text);
      if (run.type === 'mix' && to >= 6) run.type = 'blend';
    }
    else out.push(s);
  });
  return { steps: out, merged };
}

// ---------- Nicht gelesene Einstellungen ----------

const ANY_TIME = /\d\s*(?:sek|sec|min|std|stunde|hour|heure|hrs?(?![a-z])|or[ae](?![a-z])|hora|h(?![a-zäöü]))/i;
const ANY_TEMP = /\d{2,3}\s*(?:°|℃|grad(?![a-z])|degrees)/i;
const ANY_SPEED = /(?:stufe|speed|vitesse|velocit[àa]|velocidad|vel\.)\s*\d/i;
/** Tätigkeiten, die das Gerät übernehmen könnte, in den Sprachen der App. */
const ANY_COOKING = /köchel|koch(?:en|t)(?![a-z])|garen|dünsten|braten|pürier|mixen|zerkleiner|rühren|kneten|schmoren|dämpfen|simmer|(?:^|\s)(?:cook|boil|fry|saut[eé]|blend|steam|knead|stir)|cuire|mijoter|mixer|pétrir|revenir|cuocere|bollire|frullare|impastare|soffriggere|cocer|cocinar|hervir|sofreír|triturar|amasar/i;

/** Stehen in einem Schritt ohne Gerät Werte, die nach dem Gerät klingen? Backofen, Pfanne und Ruhezeiten zählen nicht. */
const looksUnread = (text: string): boolean => ANY_SPEED.test(text)
  || (!ELSEWHERE.test(text) && ANY_TIME.test(text) && (ANY_TEMP.test(text) || ANY_COOKING.test(text)));

// ---------- Zusammenbau ----------

export interface TextImport {
  recipe: Recipe;
  notes: ImportNote[];
  /** So viele Programme stehen ganz ohne Werte da. Dann ist das Rezept nicht kochbar. */
  noValues: number;
  /** Höchste Füllmenge, wenn Gegartes zurück in den Topf kommt. Im Rezept steht das nur als Text. */
  peakG: number;
}

/** „Die Kartoffeln in den Mixbehälter geben“: Was im Aufsatz oder Kocheinsatz gegart hat, zählt danach wieder mit. */
function peakWithReturns(steps: readonly DraftStep[], hits: (text: string) => DraftIngredient[][], intoBowl: (text: string) => boolean): number {
  const outside = new Map<DraftIngredient, number>();
  const basket = new Map<DraftIngredient, number>();
  let [fill, peak] = [0, 0];
  for (const s of steps) {
    if (s.type === 'weigh' && countsAsMass(s.g.unit)) {
      const m = s.amount ?? s.g.amount;
      if (inBowl(s.where)) fill += m;
      if (s.where) (s.where === 'basket' ? basket : outside).set(s.g, m);
    } else if (s.type === 'manual' && s.empties) {
      fill = 0;
      basket.forEach((m, g) => outside.set(g, m));
      basket.clear();
    } else if (s.type === 'manual' && intoBowl(s.text)) {
      for (const g of hits(s.text).flat()) {
        fill += outside.get(g) ?? 0;
        outside.delete(g);
      }
    }
    peak = Math.max(peak, fill);
  }
  return peak;
}

interface StepTools {
  equipment: string[];
  note: (code: ImportNoteCode, params?: ImportNote['params']) => void;
  weigh: (g: DraftIngredient, where: Where | 'bowl', part?: number) => DraftWeigh;
}

/** Zubereitung auf Deutsch. */
function readGermanSteps(body: string[], ings: DraftIngredient[], { equipment, note, weigh }: StepTools): StepsRead {
  const steps: DraftStep[] = [];
  let place: Where | 'bowl' = 'bowl';

  /** Mengen, die nur in den Schritten stehen („1000 g Wasser“), werden eigene Zutaten. */
  const addExtras = (text: string) => {
    for (const x of amountsIn(text)) {
      // „jeweils 1 Stück Tofu auf den Teller geben“ teilt nur aus.
      if (!x.unit || (x.each && /^st/i.test(x.unit)) || NOT_FOOD.test(x.noun) || mentions(x.noun, ings).length) continue;
      const g = makeIngredient(x.noun, x.amount, x.unit, '');
      ings.push(g);
      note('extra', { name: g.name });
    }
  };

  /** Was ein Schritt mit Waage sicher nennt, darf ein ungefähr passendes Wort davor („das Gemüse“ → Gemüsebrühe) nicht wegnehmen. */
  const reserved = new Map<DraftIngredient, Block>();
  /** Zutaten aus einem Satz als Wiegeschritte; erst was auf die Waage kommt, dann Löffel und Stück. */
  const ingredientsFrom = (text: string, weight?: number, block?: Block): DraftWeigh[] => {
    const open = ings.filter((g) => !reserved.has(g) || reserved.get(g) === block);
    const where = placeOf(text) ?? place;
    // „1/2 Tl edelsüßes Paprikapulver, 1/4 Tl geräuchertes Paprikapulver“: Jede Nennung hat ihre eigene Menge.
    const parts = new Map<string, { amount: number; unit: Unit }[]>();
    for (const x of amountsIn(text)) {
      const u = parseUnit(x.unit);
      const key = stem(x.noun);
      parts.set(key, [...(parts.get(key) ?? []), { amount: x.amount * u.mult, unit: u.unit }]);
    }
    // „Das restliche Hackfleisch (300 g)“
    for (const m of plain(text).matchAll(AMOUNT_BEHIND)) {
      const u = parseUnit(m[3]);
      const key = stem(m[1]!);
      if (!parts.has(key)) parts.set(key, [{ amount: parseNumber(m[2]!) * u.mult, unit: u.unit }]);
    }
    const picked = new Map<DraftIngredient, number | undefined>();
    const seen = new Set<string>();
    for (const { word, hits } of mentions(text, open)) {
      const key = hits.map((g) => open.indexOf(g)).join();
      const part = parts.get(stem(word))?.shift();
      if (seen.has(key) && !part) continue;
      seen.add(key);
      const free = hits.filter((x) => !x.used && !picked.has(x));
      const g = (part && free.find((x) => x.unit === part.unit && Math.abs(x.amount - part.amount) < 0.001)) ?? free[0]
        ?? (part && hits.find((x) => x.unit === part.unit && x.usedAmount + part.amount <= x.amount + 0.001));
      const rest = !g && !part && new RegExp(`restlichen?s?\\s+(?:\\S+\\s+)?${word}`, 'i').test(plain(text)) ? hits.find((x) => x.used && x.amount - x.usedAmount > x.amount * 0.05) : undefined;
      if (rest && !picked.has(rest)) picked.set(rest, Math.round((rest.amount - rest.usedAmount) * 1000) / 1000);
      if (g && !picked.has(g)) picked.set(g, part && part.unit === g.unit && part.amount < g.amount ? part.amount : undefined);
    }
    const unused = open.filter((g) => !g.used && g.unit !== 'taste');
    if (weight !== undefined && !picked.size && !mentions(text, open).length) {
      const g = unused.find((x) => countsAsMass(x.unit) && x.amount === weight);
      if (g) picked.set(g, undefined);
    }
    if (/^Alles\s|alle Zutaten/i.test(text) && ADD_VERB.test(text)) unused.forEach((g) => picked.has(g) || picked.set(g, undefined));
    if (/gewürze/i.test(text) && !mentions('Gewürze', open).length) {
      unused.filter((g) => g.unit === 'tsp' || g.unit === 'pinch').forEach((g) => picked.has(g) || picked.set(g, undefined));
    }
    const [only] = picked.keys();
    if (weight !== undefined && picked.size === 1 && only && countsAsMass(only.unit) && weight !== only.amount) picked.set(only, weight);
    if (picked.size) place = where;
    return [...picked].sort(([a], [b]) => Number(countsAsMass(b.unit)) - Number(countsAsMass(a.unit))).map(([g, part]) => weigh(g, where, part));
  };
  const pushMachine = (set: Settings, text: string, after = '') => {
    steps.push(machineStep(set, text, hintsFrom(text, after), note));
    place = 'bowl';
  };
  const pushManual = (text: string) => { steps.push({ type: 'manual', text, ...(empties(text) && { empties: true }) }); };
  const isKitNote = (text: string) => {
    if (ADVERT.test(text)) return true;
    if (!/\swird\s.*benötigt/i.test(text)) return false;
    equipment.push(text.replace(/^Für dieses Rezept wird (der|die|das)\s*(Monsieur Cuisine\s*)?/i, '').replace(PART_OF_KIT, '').replace(/[„“"]/g, ''));
    return true;
  };

  let noValues = 0;
  if (body.filter((l) => /^\d{1,2}$/.test(l)).length >= 2) {
    const blocks = readBlocks(body);
    // Manche Seiten geben Zeit, Temperatur und Stufe beim Kopieren nicht mit. Dann fehlen sie bei allen Programmen.
    const programs = blocks.filter((b) => b.program && !/^(?:waage|turbo)$/i.test(b.program));
    if (programs.some((b) => /^manuelles kochen$/i.test(b.program!)) && programs.every(({ set }) => set.time === undefined && set.temp === undefined && set.speed === undefined)) noValues = programs.length;
    for (const b of blocks) {
      if (b.weight === undefined) continue;
      const g = mentions(b.text, ings).flatMap((m) => m.hits).find((x) => countsAsMass(x.unit) && x.amount === b.weight && !reserved.has(x));
      if (g) reserved.set(g, b);
    }
    for (const [n, b] of blocks.entries()) {
      const { text, set } = b;
      const onlyWeigh = !b.program || /^waage$/i.test(b.program);
      if (onlyWeigh && isKitNote(text)) continue;
      addExtras(text);
      if (!onlyWeigh) {
        set.program = programKey(b.program!);
        if (set.program === 'turbo' && !set.time) set.time = Number(text.match(/(\d+)\s*Sekunden?/i)?.[1] ?? 1);
        if (ADD_VERB.test(text)) steps.push(...ingredientsFrom(text, undefined, b));
        pushMachine(set, text, b.program);
        continue;
      }
      if (!text) continue;
      if (placeOf(text) === 'bowl') place = 'bowl';
      const adds = b.weight !== undefined || ADD_VERB.test(text) || placesOutside(text) || AMOUNT_FIRST.test(text);
      const before: Where | 'bowl' = place;
      const made = adds ? ingredientsFrom(text, b.weight, b) : [];
      // „8 Speckscheiben halbieren und umwickeln“: vorbereiten, aber nicht in den Topf.
      // Mit Gewicht nur, wenn die Zutat danach nicht doch noch hineinkommt. Sonst zählt die Füllmenge zu niedrig.
      const added = () => blocks.slice(n + 1).some((x) => (ADD_VERB.test(x.text) || placeOf(x.text) === 'bowl')
        && (/^Alles\s|alle Zutaten/i.test(x.text) || mentions(x.text, made.map((m) => m.g)).length > 0));
      if (made.length && !placeOf(text) && !ADD_VERB.test(text) && (b.weight === undefined || (PREPARE.test(text) && !added()))) {
        made.forEach((m) => { m.where = 'aside'; });
        place = before;
      } else if (made.length && !placeOf(text) && PREPARE.test(text)) {
        // „Kartoffeln abwiegen, schälen und halbieren.“ Wohin sie kommen, sagt erst ein späterer Schritt.
        const then = blocks.slice(n + 1).find((x) => placeOf(x.text) && mentions(x.text, made.map((m) => m.g)).length);
        const to = then && placeOf(then.text);
        if (to && to !== 'bowl' && place === 'bowl') {
          made.forEach((m) => { m.where = to; });
          place = before;
        }
      }
      if (adds && !made.length) place = placeOf(text) ?? place;
      if (made[0] && empties(text)) pushManual(text);
      else if (made[0]) made[0].text = text;
      steps.push(...made);
      if (!made.length) pushManual(text);
    }
  } else {
    // „Die Zwiebel schälen. In den Mixbehälter geben.“ – der zweite Satz meint die Zwiebel.
    let pending: DraftIngredient[] = [];
    for (const sentence of sentencesOf(body)) {
      let sets = readSettings(sentence);
      // „… 40 Sekunden/Stufe 4 pürieren und dabei schrittweise auf Stufe 7 erhöhen“ ist ein Programm, nicht zwei.
      const up = Number(STEP_UP.exec(sentence)?.[1] ?? 0);
      if (up) {
        sets = sets.filter((x) => x.set.time || x.set.temp || x.set.program || x.set.speed !== up);
        const last = sets.at(-1)?.set;
        if (last?.speed && !last.temp && !last.reverse && up > last.speed) last.ramp ??= up;
      }
      if (!sets.length && isKitNote(sentence)) continue;
      addExtras(sentence);
      const head = sets[0] ? sentence.slice(0, sets[0].from) : sentence;
      const adds = ADD_VERB.test(head) || placesOutside(head) || (sets.length > 0 && /(im|in den) Mix(behälter|topf)/.test(head));
      const made = adds ? ingredientsFrom(head) : [];
      if (adds && !made.length) {
        const where: Where | 'bowl' = placeOf(head) ?? place;
        made.push(...pending.filter((g) => !g.used).map((g) => weigh(g, where)));
        place = where; // auch ohne neue Zutat: „Die restliche Petersilie in die Schüssel geben.“
      }
      pending = adds || sets.length ? [] : [...new Set(mentions(sentence, ings).flatMap((m) => m.hits.find((g) => !g.used) ?? []))];
      if (made[0] && empties(head)) pushManual(sentence);
      else if (!sets.length && made[0]) made[0].text = sentence;
      steps.push(...made);
      sets.forEach((x, k) => pushMachine(x.set, k === 0 ? sentence : '', sentence.slice(x.to, sets[k + 1]?.from)));
      if (!sets.length && !made.length) pushManual(sentence);
    }
  }

  const unread = steps.flatMap((s) => ((s.type === 'manual' || s.type === 'weigh') && s.text && looksUnread(s.text) ? [s.text] : []));
  return { steps, unread, noValues };
}

const GERMAN_TIPS = /(?:^|\s)TIPPS?(?=[\s:])\s*:?|\n(?:Tipp|Hinweis)(?=[\s:])\s*:?/;

/** `null`, wenn der Text weder Zutaten- noch Zubereitungsteil hat, also kein Rezept ist. */
export function textToRecipe(raw: string, lang: ImportLang = detectLang(raw)): TextImport | null {
  const w = PAGE[lang];
  // Kopierte KI-Antworten bringen Markdown mit, macOS zerlegte Akzente.
  const clean = lang === 'de' ? raw : raw.normalize('NFC').replace(/\*\*|__/g, '').replace(/^#{1,4}\s+/gm, '');
  const lines = clean.replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const page: Page = { w, lines, is: (rx, l) => rx.test(w.fold(l)) };
  const { is } = page;
  const iIng = lines.findIndex((l) => is(w.ingredients, l));
  const iSteps = lines.findIndex((_, i) => isSteps(page, i));
  if (iIng < 0 && iSteps < 0) return null;

  const notes: ImportNote[] = [];
  const note = (code: ImportNoteCode, params: ImportNote['params'] = {}) => { notes.push({ code, params }); };
  const equipment: string[] = [];
  const syntax = lang === 'de' ? GERMAN : ingredientSyntax(lang);
  const ings = iIng >= 0 ? readIngredients(page, lines.slice(iIng + 1, sectionEnd(page, iIng)), syntax, equipment) : [];

  // Zubereitung, Tipps abgetrennt
  let body = (iSteps >= 0 ? lines.slice(iSteps + 1, sectionEnd(page, iSteps)) : lines.slice(sectionEnd(page, iIng))).filter((l) => !is(w.viewSwitch, l) && !is(w.stop, l));
  let tips: string[];
  if (lang === 'de') {
    const [main = '', ...tipParts] = body.join('\n').split(GERMAN_TIPS);
    body = main.split('\n').map((l) => l.trim()).filter(Boolean);
    tips = tipParts.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  } else ({ body, tips } = splitTips(lang, body));

  const weigh = (g: DraftIngredient, where: Where | 'bowl', part?: number): DraftWeigh => {
    g.used++;
    g.usedAmount += part ?? g.amount;
    // Kocheinsatz und Aufsatz haben Löcher: Wasser ist immer für den Topf gedacht.
    const inPot = where === 'bowl' || (where !== 'aside' && isWater(g.name));
    return { type: 'weigh', g, ...(part !== undefined && { amount: part }), ...(!inPot && { where }) };
  };
  const { steps, unread, noValues } = lang === 'de' ? readGermanSteps(body, ings, { equipment, note, weigh }) : readSteps(body, { lang, ings, note, weigh });
  const unreadAt = notes.length;
  // Tassen und Gläser haben kein eindeutiges Gewicht. Sie bleiben stehen, zählen aber nicht zur Füllmenge.
  const cups = lang === 'de' ? [] : volumeWords(lang, ings);
  if (cups[0]) note('volume', { n: cups.length, unit: cups[0] });

  // Kopfdaten
  const sm = lines.map(w.fold).join('\n').match(w.servings) ?? w.fold(lines[iIng + 1] ?? '').match(w.pieces); // ein Brot, zwölf Muffins
  const device = lines.map((l) => /^(?:MC|Monsieur Cuisine) (smart|connect|trend|plus)$/i.exec(l)?.[1]).find(Boolean);
  const own = lines.some((l) => /^(?:MC|Monsieur Cuisine) compact$/i.test(l));
  if (device && !own) note('other_device', { device: device.toLowerCase() });
  const wanted = Number(sm?.[1] ?? sm?.[2] ?? 0);
  if (!wanted) note('no_servings', { n: 4 });
  if (wanted > LIMITS.servingsMax) note('servings_capped', { n: wanted, max: LIMITS.servingsMax });
  const title = findTitle(page).slice(0, 120);
  if (!title) note('no_title');

  const hits = lang === 'de' ? (text: string) => mentions(text, ings).map((m) => m.hits) : hitsIn(lang, ings);
  const upTo = lang === 'de' ? (text: string) => Number(STEP_UP.exec(text)?.[1] ?? 0) : (text: string) => stepUp(STEP[lang], fold(text));
  /** Vergebene Kennungen und die nächste freie Nummer dahinter. */
  const taken = new Map<string, number>();
  const ids = new Map(ings.map((g) => [g, uniqueId(g.name, taken, lang)]));
  const ingredients = ings.map((g): Ingredient => ({ id: ids.get(g)!, name: g.name, amount: g.amount, unit: g.unit, ...(g.note && { note: g.note }) }));
  const info = [...new Set(equipment.map((e) => e.trim()).filter(Boolean))].filter((e, _, all) => !all.some((o) => o !== e && o.toLowerCase().includes(e.toLowerCase())));
  const recipeNotes = [...(info.length ? [`${w.labels.equipment}${info.join(', ')}`] : []), ...tips].join('\n');

  const all = placeLeftovers(steps, hits, (g) => weigh(g, 'aside'));
  const { steps: final, merged } = mergeStepUps(all, upTo, lang === 'de' ? /nächste/i : STEP[lang].next);
  // Was zur Endstufe eines Programms wurde, ist gelesen.
  const missed = unread.filter((x) => !merged.includes(x));
  const first = missed[0]?.replace(/[.\s]+$/, '');
  if (first) notes.splice(unreadAt, 0, { code: 'unread', params: { n: missed.length, text: first.length > 90 ? `${first.slice(0, 88).trimEnd()} …` : first } });
  return {
    recipe: {
      schema: SCHEMA_ID,
      // Ohne Angabe gilt Deutsch, wie bisher.
      ...(lang !== 'de' && { lang }),
      title: title || w.labels.untitled,
      servings: Math.min(LIMITS.servingsMax, wanted || 4),
      ...(own && { device: 'compact' as const }),
      ...(recipeNotes && { notes: recipeNotes }),
      ingredients,
      steps: final.flatMap((s): Step[] => {
        if (s.type === 'weigh') {
          const { g, ...rest } = s;
          return [{ ...rest, ingredient: ids.get(g)! }];
        }
        return isMachineStep(s) ? splitLongRun(s) : [s];
      }),
    },
    notes,
    noValues,
    peakG: peakWithReturns(all, hits, lang === 'de' ? (text) => placeOf(text) === 'bowl' : (text) => namesBowl(text, lang)),
  };
}

function uniqueId(name: string, taken: Map<string, number>, lang: ImportLang): string {
  const all = plain(name).split(/[,(]/)[0]!.trim().split(/\s+/);
  const german = (all.find((x) => /^[A-ZÄÖÜ]/.test(x)) ?? all[0] ?? '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'zutat';
  const base = (lang !== 'de' && idFrom(lang, name)) || german;
  let id = base;
  let n = taken.get(base) ?? 2;
  while (taken.has(id)) id = `${base}-${n++}`;
  taken.set(base, n);
  if (id !== base) taken.set(id, 2);
  return id;
}

/** Das Gerät läuft höchstens 90 min am Stück. */
function splitLongRun(s: MachineStep): MachineStep[] {
  const out: MachineStep[] = [];
  for (let rest = s.time_s; rest > 0; rest -= LIMITS.timeMaxS) out.push({ ...s, time_s: Math.min(LIMITS.timeMaxS, rest) });
  return out;
}
