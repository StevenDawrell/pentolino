import model from '../../../assets/3d/models/compact-lite.glb?url';
import type { Gear } from '@pentolino/recipe';
import type { Scene } from './scene';

/** Steht auf der Anzeige des Geräts im Bild. */
export interface Display { temperatur?: number; zeit: string; tempo?: number }

/** Zeit wie auf der Anzeige des Geräts: immer zwei Stellen. */
export const clock = (s: number) => [Math.floor(s / 60), Math.round(s % 60)].map((n) => String(n).padStart(2, '0')).join(':');

/** Was aus früheren Schritten im oder auf dem Topf steckt, bleibt in jedem Bild zu sehen. */
export interface Fitted { gear?: Gear[]; /** Der Messbecher steckt im Deckel. */ cup?: boolean }

/** Was die 3D-Bühne zeigt: einen Handgriff oder ein Gefäß beim Wiegen. */
export type View =
  | Fitted & { kind: 'scene'; scene: Scene; program?: Display }
  | Fitted & {
    kind: 'fill'; grams: number; state: 'low' | 'ok' | 'over' | 'off'; where?: 'basket';
    /** Füllhöhe 0–1. */
    level: number;
    /** Höhe der Ziellinie. */
    line?: number;
    /** Es ist Wasser, also blau. */
    water?: boolean;
    /** Der Deckel ist drauf. Er ist durchscheinend, damit der Inhalt zu sehen bleibt. */
    lid?: boolean;
    /** Das Messer dreht mit dieser Stufe, negativ = Linkslauf. */
    speed?: number;
    /** Sonst zeigt das Gerät das Gewicht. */
    display?: Display;
  };

export interface StageGl {
  el: HTMLElement;
  /** `still` = Standbild statt Bewegung. */
  show(view: View, still: boolean): void;
  turn(rad: number): void;
  /** Hält an oder spielt weiter. Gibt zurück, ob es jetzt steht. */
  toggle(): boolean;
  resize(): void;
  leave(): void;
  dispose(): void;
}

/** Verliert das Handy die Grafik öfter, bleibt es bei Standbildern. */
const MAX_TRIES = 3;

/** `undefined` = lädt noch, `null` = hier geht kein 3D. */
let stage: StageGl | null | undefined;
let loading: Promise<void> | null = null;
let tries = 0;
const listeners = new Set<() => void>();

export const stageNow = () => stage;
export function onStage(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function set(next: StageGl | null | undefined): void {
  stage = next;
  for (const fn of listeners) fn();
}

async function bytes(): Promise<ArrayBuffer> {
  // In der Einzeldatei steckt das Modell mit im Programm, dort gibt es nichts zu laden.
  if (model.startsWith('data:')) return Uint8Array.from(atob(model.slice(model.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
  const res = await fetch(model);
  if (!res.ok) throw new Error(`3D-Modell: ${res.status}`);
  return res.arrayBuffer();
}

/** Lädt das 3D-Modell einmal für alle Bilder. Es gibt nur eine Bühne, sie wandert dorthin, wo sie gebraucht wird. */
export function loadStage(): void {
  if (stage !== undefined || loading) return;
  if (tries++ >= MAX_TRIES) return set(null);
  loading = Promise.all([import('./stage-gl'), bytes()])
    .then(([gl, data]) => gl.createStage(data, () => { stage?.dispose(); set(undefined); loadStage(); }))
    .then(set, (e: unknown) => { console.warn('Kein 3D, es bleibt bei Standbildern:', e); set(null); })
    .finally(() => { loading = null; });
}
