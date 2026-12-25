import type { CookView } from '@pentolino/cook';
import { isMachineStep, type Recipe, type Step } from '@pentolino/recipe';

/** Beim Dampfgaren heizt der Compact erst auf und zählt dann. Rund 10 min, wie in den Anleitungen der Schwestermodelle. */
const STEAM_HEAT_S = 600;
const STEAM_C = 120;
/** Ein Handgriff, auch das Abwiegen. */
const HAND_S = 30;

const machineS = (st: Step): number => (isMachineStep(st) ? st.time_s + (st.type === 'steam' ? STEAM_HEAT_S : 0) : 0);

/** Grobe Gesamtdauer: Maschinenzeit samt Aufheizen beim Dampfgaren, plus etwa 30 s pro Handgriff. */
export function estimateMinutes(r: Recipe): number {
  const s = r.steps.reduce((sum, st) => sum + (isMachineStep(st) ? machineS(st) : HAND_S), 0);
  return Math.max(1, Math.round(s / 60 / 5) * 5);
}

/** Maschinenzeit, die im jetzigen Schritt noch fehlt. */
function currentS(st: Step, v: Pick<CookView, 'phase' | 'remainingS' | 'status'>): number {
  if (v.phase === 'done' || v.phase === 'finished') return 0;
  if (!isMachineStep(st) || v.remainingS === undefined) return machineS(st);
  if (st.type !== 'steam' || v.remainingS < v.status.timerS) return v.remainingS;
  // Es heizt noch auf, die Zeit steht. Je heißer, desto weniger fehlt.
  return v.remainingS + STEAM_HEAT_S * Math.min(1, Math.max(0.1, (STEAM_C - v.status.tempC) / 100));
}

/** Geschätzte Sekunden bis zum Ende des Rezepts. Im Zeitraffer der Demo läuft nur die Maschine schneller, nicht die Hände. */
export function secondsLeft(steps: readonly Step[], v: Pick<CookView, 'index' | 'phase' | 'remainingS' | 'status'>, scale = 1): number {
  const now = steps[v.index];
  let s = now ? (isMachineStep(now) ? currentS(now, v) / scale : HAND_S) : 0;
  for (const st of steps.slice(v.index + 1)) s += isMachineStep(st) ? machineS(st) / scale : HAND_S;
  return s;
}

/** Die Schätzung schwankt um ein paar Sekunden. Die Uhrzeit soll deshalb nicht hin und her springen. */
export const steadyEnd = (shown: number, next: number): number => (Math.abs(next - shown) < 45_000 ? shown : next);
