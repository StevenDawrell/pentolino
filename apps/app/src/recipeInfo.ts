import { isMachineStep, type Recipe } from '@pentolino/recipe';

/** Grobe Gesamtdauer: Maschinenzeit plus etwa 30 s pro Handgriff. */
export function estimateMinutes(r: Recipe): number {
  const s = r.steps.reduce((sum, st) => sum + (isMachineStep(st) ? st.time_s : 30), 0);
  return Math.max(1, Math.round(s / 60 / 5) * 5);
}
