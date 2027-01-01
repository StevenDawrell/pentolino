import { fold, type ImportLang } from './import-words';
import { isMachineStep, type Recipe, type Step } from './types';

/** Zubehör, das im oder auf dem Topf steckt und dort über mehrere Schritte bleibt. */
export type Gear = 'basket' | 'steamer' | 'whisk';
export const GEAR: readonly Gear[] = ['basket', 'steamer', 'whisk'];
/** Ein Handgriff, den ein Schritttext verlangt: Teil hinein oder drauf (`on`), sonst heraus oder ab. */
export interface Handle { part: Gear | 'lid' | 'cup'; on: boolean }
/** So steht das Gerät vor einem Schritt da. */
export interface Setup { gear: Set<Gear>; /** Der Messbecher steckt im Deckel. */ cup: boolean }

interface Words {
  parts: Record<Handle['part'], string>;
  on: string; off: string;
  /** Verbindet Satzteile. */
  and: string;
  /** Steht das vor dem Teil, geht es um den Ort und nicht um den Handgriff: „in den Kocheinsatz geben“. */
  place: string; article: string;
  /** „den Kocheinsatz mit Reis füllen und diesen einsetzen“ */
  it: string;
  /** Satzteile damit verlangen gerade nichts. */
  not: string;
  /** Das Verb steht am Ende: „Kocheinsatz und Deckel aufsetzen“. */
  late?: true;
}

/** Alle Muster laufen über gefalteten Text: klein, ohne Akzente und Umlautpunkte. */
const WORDS: Record<ImportLang, Words> = {
  de: {
    parts: {
      basket: '(?:koch|gar|dampf)einsatz(?:es)?|garkorb(?:chen)?', steamer: 'dampfgarer|dampfgar-?(?:auf|ein)satz(?:es|e)?|varoma\\w*',
      whisk: 'ruhr(?:auf|ein)satz(?:es)?|schmetterling', lid: '(?:mix)?(?:topf|behalter)?-?deckels?', cup: 'messbechers?',
    },
    on: '(?:hin|her)?(?:ein|auf|an|ab)?(?:setz|steck|hang|stell|leg)(?:e|en|t|ten)|anbringen|bringe|montier\\w*|befestig\\w*|platzier\\w*|(?:ver|ab)?(?:schlie(?:ß|ss)|riegel)\\w*|einrasten|einbauen',
    off: '(?:her|hin)?aus(?:nehm|heb|zieh|bau)\\w*|raus\\w*|heraus|entnehm\\w*|entnimm|entfern\\w*|ab(?:nehm|heb|zieh|setz)\\w*|nehmen?|nimmt?|beiseite|zur seite|losen|offne\\w*',
    and: 'und|dann|danach|anschlie(?:ß|ss)end|sowie', place: 'aus|in|im|ins|auf|an|am|mit|mitsamt|samt|vom|von|unter|uber|fur|bei|neben|durch|des|statt|anstelle|zum|zur', article: 'de[nmrs]|die|das|eine?[nmrs]?',
    it: 'diesen?|ihn|es', not: 'nicht|ohne|falls|wenn|sobald|spritzschutz|anstelle|statt', late: true,
  },
  en: {
    parts: {
      basket: '(?:simmering|cooking|internal|steam(?:er|ing)) (?:basket|insert)|basket', steamer: 'varoma|steam(?:er|ing) (?:attachment|tray|tower|dish)',
      whisk: '(?:stirring|mixing) (?:attachment|insert)|butterfly(?: whisk| attachment)?|(?<=the )(?:balloon )?whisk', lid: 'lid', cup: 'measuring (?:cup|beaker)',
    },
    on: 'insert(?:ing)?|put(?:ting)?|plac(?:e|ing)|attach|fit|mount|install|close|lock|position|hang|replace|slot|set', off: 'remov(?:e|ing)|off|out|lift|detach|open|unlock|aside',
    and: 'and|then', place: 'into|in|inside|from|of|with|without|on|onto|to|under|over|using|through', article: 'the|a|your', it: 'it', not: 'not|without|instead|if|when|once|splash',
  },
  fr: {
    parts: {
      basket: 'panier(?: (?:de cuisson|(?:a )?(?:la )?vapeur))?', steamer: 'varoma|cuit[- ]vapeur|(?:accessoire|plateau|ensemble)(?: de)?(?: cuisson)?(?: a la)? vapeur',
      whisk: 'fouet|papillon', lid: 'couvercle', cup: 'gobelet(?: doseur)?|bouchon doseur|verre doseur',
    },
    on: '(?:re)?(?:mets|mettez|mettre|mettant)|(?:insere|pose|place|installe|fixe|ferme|verrouille|enclenche|accroche|introdui)\\w*|replace\\w*', off: '(?:retir|enlev|sort|ouvr|demont|soulev|otez|oter|ote)\\w*|de cote',
    and: 'et|puis', place: 'dans|du|de|d|des|sur|avec|sans|a|au|par|sous', article: 'les?|la|l|un|une|ton|votre', it: '', not: 'ne|n|pas|sans|si|quand|projections?|place du',
  },
  it: {
    parts: {
      basket: 'cestello(?: (?:di|per la) cottura)?|cestino', steamer: 'varoma|vaporiera|(?:accessorio|vassoio)(?: per)?(?: la)?(?: cottura)?(?: a| il)? vapore',
      whisk: 'farfalla|accessorio (?:per )?(?:mescola\\w*|montare)', lid: 'coperchio', cup: 'misurino|(?:bicchiere|tappo) dosatore',
    },
    on: '(?:inseri|mett|posiziona|colloca|monta|applica|fissa|chiud|blocca|appoggia|sistema)\\w*', off: '(?:rimuov|togli|toglie|estra|leva|smonta|apri|solleva)\\w*|da parte',
    and: 'ed?|poi|quindi', place: 'nel|nello|nella|nell|in|dal|dallo|dalla|dall|del|dello|della|dell|di|sul|sulla|sull|su|con|senza|al|a', article: 'il|lo|la|l|un|uno|una|i|le', it: '', not: 'non|senza|se|quando|schizzi|posto del',
  },
  es: {
    parts: {
      basket: 'cestillo(?: de coccion)?|cestito|cest[oa](?: de coccion)?|accesorio de coccion', steamer: 'varoma|vaporera|(?:accesorio|bandeja|recipiente) (?:de |para (?:el |cocer )?)?(?:al )?vapor',
      whisk: 'mariposa|accesorio (?:de|para) (?:remover|batir|mezclar)|batidor', lid: 'tapa', cup: 'cubilete|vaso medidor|vasito',
    },
    on: '(?:coloc|coloqu|insert|introduc|introduz|mont|encaj|fij|cierr|cerr|acopl)\\w*|pon|pongas?|poner|poniendo|ponlo|vuelve', off: '(?:retir|quit|sac|saqu|extra|abr|desmont|levant|apart)\\w*',
    and: 'y|e|luego|despues', place: 'en|de|del|con|sin|sobre|a|al|por|desde', article: 'el|la|los|las|un|una|tu|su', it: '', not: 'no|sin|si|cuando|salpicaduras|lugar del',
  },
};

const whole = (words: string) => `(?<![a-zß])(?:${words})(?![a-zß])`;
const READERS = Object.values(WORDS).map((w) => ({
  parts: (Object.keys(w.parts) as Handle['part'][]).map((part) => ({ part, at: new RegExp(whole(w.parts[part]), 'g') })),
  on: new RegExp(whole(w.on)), off: new RegExp(whole(w.off)), not: new RegExp(whole(w.not)),
  and: new RegExp(`,|${whole(w.and)}`), it: w.it ? new RegExp(whole(w.it)) : null, late: !!w.late,
  place: new RegExp(`(?<![a-zß])(?:${w.place})(?:['\\s]+(?:${w.article}))?(?:['\\s]+[a-zß]+(?:e[nmrs]?|o|a))?['\\s]+$`),
}));
type Reader = (typeof READERS)[number];

function read(text: string, r: Reader): Handle[] {
  const out: Handle[] = [];
  for (const sentence of text.split(/[.;:!?\n()]+/)) {
    /** Zuletzt genanntes Zubehör, darauf bezieht sich „diesen“. */
    let last: Handle['part'] | null = null;
    const bits = sentence.split(r.and).map((bit) => {
      const named = r.parts.flatMap(({ part, at }) => [...bit.matchAll(at)].map((m) => ({ part, at: m.index, moved: !r.place.test(bit.slice(0, m.index)) }))).sort((a, b) => a.at - b.at);
      const parts = named.filter((n) => n.moved).map((n) => n.part);
      if (!named.length && last && r.it?.test(bit)) parts.push(last);
      last = named.at(-1)?.part ?? last;
      // „beiseite stellen“, „Take the lid off“: Das Herausnehmen ist das deutlichere Wort.
      const on = r.not.test(bit) ? undefined : r.off.test(bit) ? false : r.on.test(bit) ? true : null;
      // „Topf mit dem Deckel verschließen“
      if (on && !parts.length && named.some((n) => n.part === 'lid') && /schlie|verriegel|close|lock|ferm|verrouill|chiud|cierr|cerr/.test(bit)) parts.push('lid');
      return { parts, on };
    });
    const found = bits.flatMap(({ parts, on }, i): Handle[] => {
      if (on === undefined) return [];
      const verb = on ?? (r.late ? bits.slice(i + 1).find((b) => b.on !== null)?.on : undefined) ?? bits.slice(0, i).reverse().find((b) => b.on !== null)?.on;
      return typeof verb === 'boolean' ? parts.map((part) => ({ part, on: verb })) : [];
    });
    // Der Dampfgaraufsatz hat einen eigenen Deckel, der gehört nicht auf den Topf.
    const own = r.parts.find((p) => p.part === 'steamer')!.at;
    out.push(...(sentence.search(own) >= 0 ? found.filter((h) => h.part !== 'lid') : found));
  }
  return out;
}

/** Was verlangt dieser Text am Gerät? In der Reihenfolge, in der es dort steht, in jeder Sprache der App. */
export function handles(text: string): Handle[] {
  const folded = fold(text);
  for (const r of READERS) {
    const out = read(folded, r);
    // „Put the lid on and lock it“ ist ein Handgriff, nicht zwei.
    if (out.length) return out.filter((h, i) => h.part !== out[i - 1]?.part || h.on !== out[i - 1]!.on);
  }
  return [];
}

/** Nennt der Text dieses Zubehör überhaupt, etwa „in den Dampfgaraufsatz geben“? */
const names = (text: string, part: Gear): boolean => READERS.some((r) => fold(text).search(r.parts.find((p) => p.part === part)!.at) >= 0);

/** Damit arbeitet das Messer im Essen. Was im Topf steckte, muss vorher heraus sein. */
const CUTTING = new Set<Step['type']>(['chop', 'blend', 'turbo', 'knead', 'saute']);
/** Schneller darf der Rühraufsatz nicht drehen (Anleitung S. 29). */
const WHISK_MAX = 4;

/** Worin gart dieser Dampfschritt? Entscheidend ist, was im Topf steckt, sonst wohin zuletzt etwas kam. */
export function steamedIn(steps: readonly Step[], index: number, gear: ReadonlySet<Gear>): 'basket' | 'steamer' {
  for (const g of ['steamer', 'basket'] as const) if (gear.has(g)) return g;
  for (let i = index; i >= 0; i--) {
    const s = steps[i]!;
    if (s.type === 'weigh' && (s.where === 'basket' || s.where === 'steamer')) return s.where;
    const text = s.type !== 'season' && s.text;
    if (text) for (const g of ['steamer', 'basket'] as const) if (names(text, g)) return g;
  }
  return 'basket';
}

/** Was steckt vor diesem Schritt im oder auf dem Topf? Gerechnet aus allem, was davor geschah. */
export function setupBefore(steps: readonly Step[], index: number): Setup {
  const gear = new Set<Gear>();
  let cup = true;
  steps.slice(0, index).forEach((s, i) => {
    if (s.type === 'manual' && s.empties) gear.clear();
    for (const h of 'text' in s && s.text ? handles(s.text) : []) {
      if (h.part === 'cup') cup = h.on;
      else if (h.part !== 'lid') gear[h.on ? 'add' : 'delete'](h.part);
    }
    if (s.type === 'weigh') {
      if (s.where === 'basket') gear.add('basket');
      // In den Topf kommt etwas nur ohne den Aufsatz darüber.
      else if (!s.where) gear.delete('steamer');
    } else if (isMachineStep(s)) {
      if (s.cup) cup = s.cup === 'on';
      if (s.type === 'steam') gear.add(steamedIn(steps, i, gear));
      else gear.delete('steamer');
      if (CUTTING.has(s.type)) gear.delete('basket');
      if (CUTTING.has(s.type) || Math.max(s.speed ?? 0, s.ramp_to ?? 0) > WHISK_MAX) gear.delete('whisk');
    }
  });
  return { gear, cup };
}

/** Was vor einem Programm am Gerät noch zu tun ist, vom Deckel abgesehen. */
export interface Before {
  /** Worin gegart wird oder was im Topf steckt. */
  inside: 'basket' | 'steamer' | null;
  /** Fehlendes oder überzähliges Zubehör, sonst der Messbecher. */
  todo: Handle | null;
  /** Der Dampfgaraufsatz sitzt statt des Deckels auf dem Topf. */
  towered: boolean;
}
export function beforeMachine(steps: readonly Step[], index: number, { gear, cup }: Setup = setupBefore(steps, index)): Before {
  const step = steps[index];
  if (!step || !isMachineStep(step)) return { inside: null, todo: null, towered: false };
  const inside = step.type === 'steam' ? steamedIn(steps, index, gear) : gear.has('basket') ? 'basket' : null;
  const missing: Handle | undefined = step.type === 'steam' && inside && !gear.has(inside) ? { part: inside, on: true }
    // „Kocheinsatz herausnehmen und pürieren“ steht manchmal erst am Programm selbst.
    : handles(step.text ?? '').find((h) => h.part !== 'lid' && h.part !== 'cup' && h.on !== gear.has(h.part));
  const towered = inside === 'steamer' || missing?.part === 'steamer' || gear.has('steamer');
  const turn = !towered && step.cup && (step.cup === 'on') !== cup;
  return { inside, towered, todo: missing ?? (turn ? { part: 'cup', on: step.cup === 'on' } : null) };
}

const PLACE_BASKET: Record<ImportLang, string> = {
  de: 'Den Kocheinsatz in den Topf einsetzen.', en: 'Insert the cooking basket into the bowl.', fr: 'Insère le panier de cuisson dans le bol.',
  it: 'Inserisci il cestello di cottura nella ciotola.', es: 'Coloca el cestillo en la jarra.',
};
/** Hier kommt etwas hinein oder heraus: „Kartoffeln in den Kocheinsatz geben und diesen einsetzen“. In allen Sprachen der App, gefaltet. */
const FILLS = /\d|(?<![a-z])(?:(?:hinein|hinzu|dazu|ein|zu)?(?:geb(?:en|t)?|gib(?:t|st)?|full(?:e|en|t)?|gieß\w*|giess\w*|wieg\w*)|add(?:ing)?|pour(?:ing)?|fill(?:ing)?|weigh\w*|ajout\w*|vers(?:e|ez|er|a|are|ate)|rempli\w*|aggiung\w*|riempi\w*|anad\w*|viert\w*|llen\w*|ech[aeo]\w*)(?![a-z])/;
/** Ein Schritt, der nur den Kocheinsatz einsetzt und sonst nichts. */
const placesBasket = (s: Step): boolean => {
  if (s.type !== 'manual' || s.empties || s.text.length > 80 || FILLS.test(fold(s.text))) return false;
  const all = handles(s.text);
  return all.length === 1 && all[0]!.part === 'basket' && all[0]!.on;
};

/** Ein Satz, der nur Zubehör einsetzt oder herausnimmt. */
const onlyGear = (text: string): boolean => {
  const all = text.length > 120 || FILLS.test(fold(text)) ? [] : handles(text);
  return all.some((h) => h.part !== 'lid' && h.part !== 'cup');
};

/** „Rühraufsatz einsetzen. Die Kartoffeln hineingeben.“ sind zwei Handgriffe. Beim Wiegen ginge der erste unter, deshalb bekommt er einen eigenen Schritt. */
function splitGear(steps: readonly Step[]): Step[] {
  const out: Step[] = [];
  let after: Step[] = [];
  for (const s of steps) {
    // Zutaten ohne eigenen Text gehören noch zum Schritt davor.
    if (after.length && (s.type !== 'weigh' || s.text)) { out.push(...after); after = []; }
    if (s.type !== 'weigh' || !s.text) { out.push(s); continue; }
    const text = s.text.trim().split(/(?<=[.!?])\s+(?=[\p{Lu}¡¿])/u);
    const hand = (t: string): Step => ({ type: 'manual', text: t });
    while (text.length > 1 && onlyGear(text[0]!)) out.push(hand(text.shift()!));
    while (text.length > 1 && onlyGear(text.at(-1)!)) after.unshift(hand(text.pop()!));
    const rest = text.join(' ');
    out.push(s.text.length - rest.length > 2 ? { ...s, text: rest } : s);
  }
  return [...out, ...after];
}

/**
 * Macht aus Handgriffen mit Zubehör eigene Schritte, an der Stelle, an der sie dran sind. Der Kocheinsatz muss im Topf
 * stecken, bevor etwas hineingewogen wird. Sonst zählt die Waage ihn als Zutat mit, und beim Einfüllen ist nicht klar,
 * wohin. Steht das Einsetzen im Rezept erst danach, rückt es nach vorn, fehlt es, kommt es dazu.
 */
export function withGear(r: Recipe): Recipe {
  const steps = splitGear(r.steps);
  let changed = steps.length !== r.steps.length;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    if (s.type !== 'weigh' || s.where !== 'basket' || setupBefore(steps, i).gear.has('basket')) continue;
    const end = steps.findIndex((x, n) => n > i && (isMachineStep(x) || (x.type === 'manual' && !!x.empties)));
    const later = steps.findIndex((x, n) => n > i && (end < 0 || n < end) && placesBasket(x));
    const lang = (r.lang ?? 'de').slice(0, 2).toLowerCase();
    const place: Step = later > 0 ? steps.splice(later, 1)[0]! : { type: 'manual', text: PLACE_BASKET[lang as ImportLang] ?? PLACE_BASKET.en };
    steps.splice(i, 0, place);
    changed = true;
  }
  return changed ? { ...r, steps } : r;
}
