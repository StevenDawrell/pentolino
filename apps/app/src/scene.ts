import type { CookView } from '@pentolino/cook';
import { handles, setupBefore, steamedIn, type Gear, type Handle, type MachineStep, type Setup, type Step } from '@pentolino/recipe';

/**
 * Handgriffe am Gerät. `stage-gl.ts` spielt sie in 3D, sonst zeigt die App das Standbild `<name>-still.webp`
 * aus demselben Modell (assets/3d/src/app-bilder.mjs).
 */
export const SCENES = [
  'lid-on', 'lid-off', 'cup-on', 'cup-off', 'basket', 'basket-out', 'steamer', 'steamer-off', 'steamer-fill', 'whisk', 'whisk-off', 'add', 'pour',
  'saute', 'stir', 'blades', 'steam-basket', 'steam-tower', 'start', 'turbo', 'speed',
] as const;
export type Scene = (typeof SCENES)[number];
/** Dazu ein Bild, das nur der Verbindungs-Dialog braucht: die Taste für Bluetooth. */
export type Shot = Scene | 'pair';

const INSIDE: Record<MachineStep['type'], Scene> = {
  chop: 'blades', blend: 'blades', turbo: 'blades', knead: 'blades', mix: 'stir', cook: 'stir', reduce: 'stir', saute: 'saute', steam: 'steam-basket',
};
const MOVE: Record<Handle['part'], [on: Scene, off: Scene]> = {
  basket: ['basket', 'basket-out'], steamer: ['steamer', 'steamer-off'], whisk: ['whisk', 'whisk-off'], lid: ['lid-on', 'lid-off'], cup: ['cup-on', 'cup-off'],
};
const sceneFor = (h: Handle): Scene => MOVE[h.part][h.on ? 0 : 1];
const isGear = (h: Handle): h is Handle & { part: Gear } => h.part !== 'lid' && h.part !== 'cup';

/** Mit diesen Handgriffen ist der Deckel danach ab bzw. drauf. */
const LID_AFTER: Partial<Record<Scene, boolean>> = {
  basket: false, 'basket-out': false, whisk: false, 'whisk-off': false, pour: false, 'steamer-off': false, 'lid-off': false, 'lid-on': true,
};
/** So macht der Simulator im Demo-Modus mit. Beim Dampfgaren verschließt der Aufsatz den Topf, sonst fehlt dort noch der Deckel. */
export function lidAfter(kind: CookView['kind'], hand: Scene | null): boolean | undefined {
  if (!hand) return undefined;
  if (kind === 'manual') return LID_AFTER[hand];
  return kind === 'machine' && (hand === 'steamer' || hand === 'steam-tower') ? true : undefined;
}

/** Ein Schritt von Hand: Zubehör zuerst, denn dafür muss der Deckel ohnehin ab. Was schon stimmt, zeigt niemand mehr. */
function byHand(text: string, empties: boolean, { gear, cup }: Setup, lidClosed: boolean): Scene | null {
  const all = handles(text);
  const part = all.find((h) => isGear(h) && !(h.on && gear.has(h.part)));
  if (part && !(empties && part.on)) return sceneFor(part);
  if (empties) return 'pour';
  const rest = all.find((h) => (h.part === 'lid' ? h.on !== lidClosed : h.part === 'cup' && h.on !== cup));
  return rest ? sceneFor(rest) : null;
}

/** Vor einem Programm: erst was noch fehlt, dann die Taste am Gerät, sonst ein Blick hinein. */
function atMachine(v: CookView, step: MachineStep, steps: readonly Step[], { gear, cup }: Setup): Scene | null {
  const { status } = v;
  // Im Lauf gehört der Platz der Restzeit, außer die Stufe ist am Gerät zu erhöhen.
  if (v.phase === 'running' && v.raiseTo) return 'speed';
  // Nach dem Fortsetzen kann das Gerät noch laufen, dann zählt die Restzeit.
  if ((v.phase !== 'ready' && v.phase !== 'armed' && v.phase !== 'paused') || status.running) return null;
  const inside = step.type === 'steam' ? steamedIn(steps, v.index, gear) : gear.has('basket') ? 'basket' : null;
  // „Kocheinsatz herausnehmen und pürieren“ steht manchmal erst am Programm selbst.
  const own = handles(step.text ?? '').find((h) => isGear(h) && h.on !== gear.has(h.part as Gear));
  const missing: Handle | undefined = step.type === 'steam' && inside && !gear.has(inside) ? { part: inside, on: true } : own;
  // Wartet das Gerät nicht mehr, hilft auch seine Taste nicht.
  const armed = v.phase === 'armed' && (step.type === 'turbo' || status.awaitingStart !== false);
  const towered = inside === 'steamer' || missing?.part === 'steamer' || gear.has('steamer');
  if (!status.lidClosed && !towered) return missing ? sceneFor(missing) : 'lid-on';
  if (armed) return step.type === 'turbo' ? 'turbo' : 'start';
  if (missing) return sceneFor(missing);
  if (towered) return 'steam-tower';
  if (v.cup && (v.cup === 'on') !== cup) return v.cup === 'on' ? 'cup-on' : 'cup-off';
  return inside ? 'steam-basket' : INSIDE[step.type];
}

/** Der nächste Handgriff am Gerät. Beim Wiegen gehört der Platz dem Topf, sobald etwas hineinkann. */
export function sceneOf(v: CookView, steps: readonly Step[], setup: Setup = setupBefore(steps, v.index)): Scene | null {
  const { step, status } = v;
  if (v.kind === 'machine' && step) return atMachine(v, step as MachineStep, steps, setup);
  if (v.kind === 'manual' && step?.type === 'manual') return byHand(step.text, !!step.empties, setup, status.lidClosed);
  const where = step?.type === 'weigh' ? step.where : undefined;
  if (where === 'aside') return null;
  if (where === 'steamer') return 'steamer-fill';
  const nothingYet = v.phase !== 'finished' && !v.potOff && (v.got ?? 0) <= 2;
  if (where === 'basket' && !setup.gear.has('basket') && nothingYet) return 'basket';
  if (!v.measurable) return 'add';
  if (v.phase !== 'filling' || !nothingYet) return null;
  if (setup.gear.has('steamer')) return 'steamer-off';
  return status.lidClosed ? 'lid-off' : null;
}
