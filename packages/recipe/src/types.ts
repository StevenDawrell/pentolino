import type { SCHEMA_ID } from './limits';

/** Sprachneutrale Einheiten. Die App zeigt sie übersetzt an (g, ml, Stk., EL, TL, Prise …). `taste` = nach Geschmack, Menge dann immer 1. */
export const UNITS = ['g', 'ml', 'pc', 'tbsp', 'tsp', 'pinch', 'taste'] as const;
export type Unit = (typeof UNITS)[number];

export interface Ingredient {
  /** Kurze, eindeutige Kennung, z. B. "zwiebel". */
  id: string;
  /** Anzeigename in der Sprache des Rezepts. */
  name: string;
  amount: number;
  unit: Unit;
  /**
   * Hauptzutat. Wiegt man davon mehr oder weniger ab als geplant (über 5 %),
   * rechnet die App alle übrigen Zutaten passend um.
   */
  base?: boolean;
  note?: string;
}

export const MACHINE_TYPES = ['chop', 'mix', 'blend', 'cook', 'saute', 'steam', 'knead', 'turbo', 'reduce'] as const;
export type MachineType = (typeof MACHINE_TYPES)[number];
export const STEP_TYPES = ['weigh', 'season', 'manual', ...MACHINE_TYPES] as const;
export type StepType = (typeof STEP_TYPES)[number];

/** Kocheinsatz (steht im Topf), Dampfgaraufsatz oder Schüssel daneben. */
export const WHERE = ['basket', 'steamer', 'aside'] as const;
export type Where = (typeof WHERE)[number];

/** Zutat auf die Waage geben. Die App schaltet weiter, sobald das Gewicht stimmt. */
export interface WeighStep {
  type: 'weigh';
  ingredient: string;
  /** Teilmenge, wenn nicht alles auf einmal hineinkommt (in der Einheit der Zutat). */
  amount?: number;
  /** Wohin damit, wenn nicht direkt in den Topf. */
  where?: Where;
  text?: string;
}
/** Würzen nach Gewicht: Prozent vom aktuell gewogenen Inhalt. */
export interface SeasonStep { type: 'season'; ingredient: string; percent: number; text?: string }
/** Handgriff ohne Maschine, z. B. Anrichten. */
export interface ManualStep {
  type: 'manual';
  text: string;
  /** Danach ist der Topf leer, die Füllmenge beginnt wieder bei null. */
  empties?: boolean;
}
/** Alles, was das Gerät selbst tut. */
export interface MachineStep {
  type: MachineType;
  time_s: number;
  temp_c?: number;
  speed?: number;
  /** Langsam bis zu dieser Stufe hochfahren (Pürieren). */
  ramp_to?: number;
  /** Linkslauf: rührt, ohne zu schneiden. */
  reverse?: boolean;
  /** Messbecher drauf ("on") oder weg ("off"), damit Dampf entweichen kann. */
  cup?: 'on' | 'off';
  /** Nur bei "reduce": Stopp, sobald die Waage dieses Gewicht erreicht. */
  target_g?: number;
  text?: string;
}
export type Step = WeighStep | SeasonStep | ManualStep | MachineStep;

/** Dasselbe Rezept für eine andere Portionszahl, so wie es in der Quelle steht: mit eigenen Mengen, Zeiten und Gefäßen. */
export interface RecipeSize { servings: number; ingredients: Ingredient[]; steps: Step[] }

export interface Recipe {
  schema: typeof SCHEMA_ID;
  /** Sprache des Rezepts als BCP-47-Kürzel, z. B. "de", "fr-CH". */
  lang?: string;
  title: string;
  servings: number;
  /** Das Original ist für genau dieses Gerät. Dann gelten seine Mengen, auch wenn sie etwas über der Füllgrenze der Anleitung liegen. */
  device?: 'compact';
  source?: string;
  notes?: string;
  ingredients: Ingredient[];
  steps: Step[];
  /** Weitere Portionsgrößen der Quelle. Für alles dazwischen rechnet die App die nächste um (`sizeFor`). */
  sizes?: RecipeSize[];
}

export const isMachineStep = (s: Step): s is MachineStep => (MACHINE_TYPES as readonly string[]).includes(s.type);
