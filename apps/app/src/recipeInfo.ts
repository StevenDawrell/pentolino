import { isMachineStep, type Recipe } from '@pentolino/recipe';

/** Beim Dampfgaren heizt der Compact erst auf und zählt dann. Rund 10 min, wie in den Anleitungen der Schwestermodelle. */
const STEAM_HEAT_S = 600;

/** Grobe Gesamtdauer: Maschinenzeit samt Aufheizen beim Dampfgaren, plus etwa 30 s pro Handgriff. */
export function estimateMinutes(r: Recipe): number {
  const s = r.steps.reduce((sum, st) => sum + (isMachineStep(st) ? st.time_s + (st.type === 'steam' ? STEAM_HEAT_S : 0) : 30), 0);
  return Math.max(1, Math.round(s / 60 / 5) * 5);
}
