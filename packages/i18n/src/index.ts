import { fraction, type ImportNote, type Issue, type Unit } from '@pentolino/recipe';
import { de, type MessageKey, type Messages } from './messages/de';
import { en } from './messages/en';
import { es } from './messages/es';
import { fr } from './messages/fr';
import { it } from './messages/it';

export type { MessageKey, Messages };

/** Sprachen mit eigenem Text. Regionen (de-CH, fr-BE …) teilen sich den Text und ändern Zahlenformat und Schreibweise. */
export const CATALOGS = { de, en, fr, it, es } as const;
export type Lang = keyof typeof CATALOGS;

export interface LocaleInfo {
  /** BCP 47, z. B. "de-CH". */
  code: string;
  lang: Lang;
  /** Eigenname der Sprache für die Auswahl. */
  label: string;
  /** Sprachname, wie ihn eine KI eindeutig versteht. */
  aiName: string;
  aiRules?: string[];
  /** Sprachwechsel für Ansagen (speechSynthesis). */
  voice: string;
}

/** Welle 1. Welle 2 (PL, CS, SK, HU, RO, HR, SL, BG) folgt, siehe docs/SPRACHEN.md. */
export const LOCALES: LocaleInfo[] = [
  { code: 'de-DE', lang: 'de', label: 'Deutsch (Deutschland)', aiName: 'German', voice: 'de-DE' },
  { code: 'de-AT', lang: 'de', label: 'Deutsch (Österreich)', aiName: 'Austrian German', aiRules: ['Prefer Austrian food words where common (e.g. Paradeiser, Erdäpfel, Schlagobers).'], voice: 'de-AT' },
  { code: 'de-CH', lang: 'de', label: 'Deutsch (Schweiz)', aiName: 'Swiss Standard German', aiRules: ['Never use "ß", always write "ss".', 'Prefer Swiss food words where common (e.g. Rahm instead of Sahne).'], voice: 'de-CH' },
  { code: 'fr-FR', lang: 'fr', label: 'Français (France)', aiName: 'French', voice: 'fr-FR' },
  { code: 'fr-CH', lang: 'fr', label: 'Français (Suisse)', aiName: 'Swiss French', voice: 'fr-CH' },
  { code: 'fr-BE', lang: 'fr', label: 'Français (Belgique)', aiName: 'Belgian French', voice: 'fr-BE' },
  { code: 'it-IT', lang: 'it', label: 'Italiano (Italia)', aiName: 'Italian', voice: 'it-IT' },
  { code: 'it-CH', lang: 'it', label: 'Italiano (Svizzera)', aiName: 'Swiss Italian', voice: 'it-CH' },
  { code: 'es-ES', lang: 'es', label: 'Español (España)', aiName: 'Spanish (Spain)', voice: 'es-ES' },
  { code: 'en-GB', lang: 'en', label: 'English', aiName: 'British English', voice: 'en-GB' },
];

/** Passt die Gerätesprache am besten? Fällt auf Deutsch zurück. */
export function resolveLocale(preferred: readonly string[]): LocaleInfo {
  for (const p of preferred) {
    const exact = LOCALES.find((l) => l.code.toLowerCase() === p.toLowerCase());
    if (exact) return exact;
    const lang = p.slice(0, 2).toLowerCase();
    const same = LOCALES.find((l) => l.lang === lang);
    if (same) return same;
  }
  return LOCALES[0]!;
}

/** Schweizer Schreibweise: kein ß. */
const swiss = (s: string) => s.replace(/ß/g, 'ss');

export interface I18n {
  locale: LocaleInfo;
  t(key: MessageKey, params?: Record<string, string | number>): string;
  num(n: number, digits?: number): string;
  /** Sekunden als m:ss bzw. h:mm:ss. */
  time(s: number): string;
  /** Uhrzeit (ms) in Ortszeit, wie man sie in der Sprache schreibt. */
  clock(at: number): string;
  unit(u: Unit): string;
  /** Menge mit Einheit, z. B. „½ TL“ oder „nach Geschmack“. */
  amount(n: number, u: Unit): string;
  /** Hinweis aus dem Rezept-Import. */
  importNote(n: ImportNote): string;
  issue(i: Issue): string;
  stepName(type: string): string;
}

export function createI18n(code: string): I18n {
  const locale = LOCALES.find((l) => l.code === code) ?? resolveLocale([code]);
  const msgs: Messages = CATALOGS[locale.lang];
  const post = locale.code === 'de-CH' ? swiss : (s: string) => s;
  const nf = new Map<number, Intl.NumberFormat>();
  const num = (n: number, digits = 0) => {
    if (!nf.has(digits)) nf.set(digits, new Intl.NumberFormat(locale.code, { maximumFractionDigits: digits }));
    // Eine leere Waage schwankt um null, das soll nicht als „-0“ dastehen.
    return nf.get(digits)!.format(Math.abs(n) < 0.5 / 10 ** digits ? 0 : n);
  };
  const t = (key: MessageKey, params: Record<string, string | number> = {}) =>
    post(
      (msgs[key] ?? de[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => {
        const v = params[k];
        if (v === undefined) return `{${k}}`;
        return typeof v === 'number' ? num(v, 1) : v;
      }),
    );
  const stepName = (type: string) => {
    const k = `step.${type}` as MessageKey;
    return k in msgs ? t(k) : type;
  };
  return {
    locale,
    t,
    num,
    time(s) {
      const v = Math.max(0, Math.round(s));
      const h = Math.floor(v / 3600);
      const m = Math.floor((v % 3600) / 60);
      const sec = String(v % 60).padStart(2, '0');
      return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
    },
    clock: (at) => new Date(at).toLocaleTimeString(locale.code, { timeStyle: 'short' }),
    unit: (u) => t(`unit.${u}` as MessageKey),
    amount: (n, u) => (u === 'taste' ? t('unit.taste') : `${fraction(n) ?? num(n, 2)} ${t(`unit.${u}` as MessageKey)}`),
    importNote: (n) => t(`import.${n.code}`, typeof n.params.type === 'string' ? { ...n.params, type: stepName(n.params.type) } : n.params),
    issue(i) {
      const params = { ...i.params };
      if (typeof params.type === 'string') params.type = stepName(params.type);
      return t(`issue.${i.code}` as MessageKey, params);
    },
    stepName,
  };
}
