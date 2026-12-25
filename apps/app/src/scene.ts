import type { CookView } from '@pentolino/cook';
import type { MachineStep, Step } from '@pentolino/recipe';

/**
 * Bilder zu den Kochschritten, gerendert aus dem 3D-Modell (assets/3d/src/app-bilder.mjs).
 * Jedes gibt es bewegt (`stir.webp`) und als Standbild (`stir-still.webp`).
 */
export const SCENES = ['lid-on', 'lid-off', 'cup-off', 'basket', 'steamer', 'add', 'whisk', 'saute', 'stir', 'blades', 'pour', 'start', 'turbo'] as const;
export type Scene = (typeof SCENES)[number];

/** `small` = neben dem Topf, der beim Wiegen das Hauptbild bleibt. */
export interface Picture { scene: Scene; small: boolean }

const INSIDE: Record<MachineStep['type'], Scene> = {
  chop: 'blades', blend: 'blades', turbo: 'blades', knead: 'blades', mix: 'stir', cook: 'stir', reduce: 'stir', saute: 'saute', steam: 'basket',
};
const WHISK = /rühraufsatz|schmetterling|whisk|butterfly|fouet|papillon|farfalla|mariposa|batidor/i;

/** Worin gart es? Entscheidend ist, wohin zuletzt etwas zum Dämpfen kam. */
function steamedIn(steps: readonly Step[], index: number): Scene {
  for (let i = index - 1; i >= 0; i--) {
    const s = steps[i]!;
    if (s.type === 'weigh' && (s.where === 'basket' || s.where === 'steamer')) return s.where;
  }
  return 'basket';
}

/** Zeigt den nächsten Handgriff am Gerät. Während es läuft, gehört der Platz der Restzeit. */
export function pictureOf(v: CookView, steps: readonly Step[]): Picture | null {
  const { step, status } = v;
  if (v.kind === 'machine' && step) {
    if (v.phase !== 'ready' && v.phase !== 'armed' && v.phase !== 'paused') return null;
    // Nach dem Fortsetzen kann das Gerät noch laufen, dann zählt die Restzeit.
    if (status.running) return null;
    const big = (scene: Scene): Picture => ({ scene, small: false });
    const steaming = step.type === 'steam' ? steamedIn(steps, v.index) : null;
    if (!status.lidClosed && steaming !== 'steamer') return big(steaming ?? 'lid-on');
    if (v.phase === 'armed') return big(step.type === 'turbo' ? 'turbo' : 'start');
    if (steaming) return big(steaming);
    return big(v.cup === 'off' ? 'cup-off' : INSIDE[step.type as MachineStep['type']]);
  }
  if (v.kind === 'manual' && step?.type === 'manual') {
    if (step.empties) return { scene: 'pour', small: false };
    return WHISK.test(step.text) ? { scene: 'whisk', small: false } : null;
  }
  const where = step?.type === 'weigh' ? step.where : undefined;
  if (where === 'aside') return null;
  if (!v.measurable) return { scene: where ?? 'add', small: false };
  // Beim Wiegen hilft das Bild nur, bis etwas im Topf liegt.
  if (v.phase !== 'filling' || (v.got ?? 0) > 2) return null;
  if (where) return { scene: where, small: true };
  return status.lidClosed ? { scene: 'lid-off', small: true } : null;
}
