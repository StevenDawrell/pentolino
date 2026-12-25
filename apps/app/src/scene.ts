import type { CookView } from '@pentolino/cook';
import type { MachineStep, Step } from '@pentolino/recipe';

/**
 * Handgriffe am Gerät. `stage-gl.ts` spielt sie in 3D, sonst zeigt die App das Standbild `<name>-still.webp`
 * aus demselben Modell (assets/3d/src/app-bilder.mjs).
 */
export const SCENES = ['lid-on', 'lid-off', 'cup-off', 'basket', 'steamer', 'add', 'whisk', 'saute', 'stir', 'blades', 'pour', 'start', 'turbo'] as const;
export type Scene = (typeof SCENES)[number];

const INSIDE: Record<MachineStep['type'], Scene> = {
  chop: 'blades', blend: 'blades', turbo: 'blades', knead: 'blades', mix: 'stir', cook: 'stir', reduce: 'stir', saute: 'saute', steam: 'basket',
};
const WHISK = /rühraufsatz|schmetterling|whisk|butterfly|stirring attachment|fouet|papillon|farfalla|mariposa|batidor/i;

/** Worin gart es? Entscheidend ist, wohin zuletzt etwas zum Dämpfen kam. */
function steamedIn(steps: readonly Step[], index: number): Scene {
  for (let i = index - 1; i >= 0; i--) {
    const s = steps[i]!;
    if (s.type === 'weigh' && (s.where === 'basket' || s.where === 'steamer')) return s.where;
  }
  return 'basket';
}

/** Der nächste Handgriff am Gerät. Während es läuft, gehört der Platz der Restzeit, beim Wiegen dem Topf, sobald etwas darin liegt. */
export function sceneOf(v: CookView, steps: readonly Step[]): Scene | null {
  const { step, status } = v;
  if (v.kind === 'machine' && step) {
    if (v.phase !== 'ready' && v.phase !== 'armed' && v.phase !== 'paused') return null;
    // Nach dem Fortsetzen kann das Gerät noch laufen, dann zählt die Restzeit.
    if (status.running) return null;
    const steaming = step.type === 'steam' ? steamedIn(steps, v.index) : null;
    if (!status.lidClosed && steaming !== 'steamer') return steaming ?? 'lid-on';
    if (v.phase === 'armed') return step.type === 'turbo' ? 'turbo' : 'start';
    return steaming ?? (v.cup === 'off' ? 'cup-off' : INSIDE[step.type as MachineStep['type']]);
  }
  if (v.kind === 'manual' && step?.type === 'manual') {
    if (step.empties) return 'pour';
    return WHISK.test(step.text) ? 'whisk' : null;
  }
  const where = step?.type === 'weigh' ? step.where : undefined;
  if (where === 'aside') return null;
  if (!v.measurable) return where ?? 'add';
  if (v.potOff || v.phase !== 'filling' || (v.got ?? 0) > 2) return null;
  return where ?? (status.lidClosed ? 'lid-off' : null);
}
