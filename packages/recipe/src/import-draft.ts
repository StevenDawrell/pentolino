import { LIMITS } from './limits';
import type { MachineStep, Step, Unit, Where } from './types';

/** Gemeinsame Bausteine der Textleser (import-text.ts für Deutsch, import-steps.ts für die anderen Sprachen). */

export const IMPORT_NOTE_CODES = [
  'steam_time', 'time', 'split', 'extra', 'no_servings', 'servings_capped', 'no_title', 'fill_reduced', 'varoma', 'knead_time', 'speed_rounded', 'unread', 'other_device',
  'fahrenheit', 'volume', 'program', 'sizes', 'sizes_left',
] as const;
export type ImportNoteCode = (typeof IMPORT_NOTE_CODES)[number];
/** Hinweis zur Umwandlung, ohne fertigen Text (wie `Issue`). */
export interface ImportNote { code: ImportNoteCode; params: Record<string, string | number> }
export type AddNote = (code: ImportNoteCode, params?: ImportNote['params']) => void;

export interface DraftIngredient { name: string; amount: number; unit: Unit; note: string; used: number; usedAmount: number; group?: string }
export interface DraftWeigh { type: 'weigh'; g: DraftIngredient; amount?: number; where?: Where; text?: string }
export type DraftStep = DraftWeigh | Exclude<Step, { type: 'weigh' }>;

export const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

export function parseNumber(text: string): number {
  let total = 0;
  for (const part of text.trim().split(/\s+/)) {
    const frac = part.match(/^(\d*)([½¼¾⅓⅔⅛])$/);
    if (frac) total += Number(frac[1] || 0) + FRACTIONS[frac[2]!]!;
    else if (part.includes('/')) {
      const [a, b] = part.split('/');
      total += Number(b) ? Number(a) / Number(b) : 0;
    } else total += parseFloat(part.replace(',', '.')) || 0;
  }
  return Math.round(total * 1000) / 1000;
}

export interface Settings {
  program?: string; temp?: number; time?: number; speed?: number; ramp?: number; reverse: boolean;
  /** „Varoma“ steht für Dampf oder für kräftige Hitze. Was gemeint ist, sagt erst der Satz. */
  varoma?: boolean;
  /** Ausdrücklich eine Taste oder ein Programm genannt. */
  button?: boolean;
}

/** Was der Satz über das Programm sagt, in der Sprache des Rezepts gelesen. */
export interface StepHints {
  verb?: MachineStep['type'];
  /** Varoma ohne Dampfgaren: Beim Einkochen und Anbraten ist nur die Hitze gemeint, rund 120 °C. */
  heat: boolean;
  cup?: 'on' | 'off';
}
const VAROMA_TEMP = 120;

/** Halbe Stufen: ohne Hitze zur nächsten vollen auf, mit Hitze lieber sanfter ab. */
function wholeSpeed(v: number, gentle: boolean, note: AddNote): number {
  if (Number.isInteger(v)) return v;
  const to = Math.max(LIMITS.speedMin, gentle ? Math.floor(v) : Math.round(v));
  note('speed_rounded', { from: v, to });
  return to;
}

export function machineStep(given: Settings, text: string, { verb, heat, cup }: StepHints, note: AddNote): MachineStep {
  const set = { ...given };
  if (set.varoma) {
    if (heat) set.temp ??= VAROMA_TEMP;
    else set.program = 'dampfgar';
  }
  if (set.program !== 'dampfgar' && set.program !== 'knet') {
    if (set.speed !== undefined) set.speed = wholeSpeed(set.speed, !!set.temp || set.reverse, note);
    if (set.ramp !== undefined) set.ramp = wholeSpeed(set.ramp, !!set.temp || set.reverse, note);
  }
  const s: MachineStep = { type: 'cook', time_s: set.time ?? 0 };
  if (set.program === 'turbo') {
    s.type = 'turbo';
    s.time_s = Math.min(LIMITS.turboMaxS, set.time || 1);
  } else if (set.program === 'dampfgar') s.type = 'steam';
  else if (set.program === 'knet' || set.program === 'teig') s.type = 'knead';
  else if (set.program === 'anbrat' || set.program === 'brat') {
    // Die Anbrat-Taste nennt keine Stufe; sanft im Linkslauf entspricht ihr am ehesten.
    s.type = 'saute';
    s.speed = set.speed ?? 1;
    if (set.speed === undefined) s.reverse = true;
  } else {
    if (set.program === 'rampe') { s.type = 'blend'; s.cup = 'on'; }
    else if (set.temp) s.type = verb === 'saute' ? 'saute' : 'cook';
    else s.type = verb && verb !== 'saute' ? verb : (set.speed ?? 0) >= 5 ? 'chop' : 'mix';
    if (s.type !== 'knead') {
      s.speed = set.speed ?? 1;
      if (set.ramp && set.ramp > s.speed) s.ramp_to = set.ramp;
    }
  }
  if (set.temp && s.type !== 'steam' && s.type !== 'knead' && s.type !== 'turbo') s.temp_c = set.temp;
  if (set.reverse) s.reverse = true;
  if (cup) s.cup = cup;
  if (!s.time_s) {
    s.time_s = s.type === 'steam' ? 1200 : 60;
    if (s.type === 'steam') note('steam_time', { minutes: 20 });
    else note('time', { type: s.type, minutes: 1 });
  }
  if (set.varoma) note('varoma', { type: s.type });
  if (s.type === 'knead' && s.time_s > LIMITS.kneadMaxS) {
    note('knead_time', { from: s.time_s, to: LIMITS.kneadMaxS });
    s.time_s = LIMITS.kneadMaxS;
  }
  if (s.time_s > LIMITS.timeMaxS) note('split', { type: s.type, minutes: LIMITS.timeMaxS / 60 });
  if (text) s.text = text;
  return s;
}
