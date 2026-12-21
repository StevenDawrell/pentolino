import { LIMITS } from '@pentolino/recipe';
import type { Command, DeviceMode, Rejection } from './types';

const MODES: readonly DeviceMode[] = ['normal', 'knead', 'steam'];
const within = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/**
 * Einzige Stelle, die entscheidet, ob ein Befehl überhaupt ans Gerät darf.
 * Nimmt bewusst `unknown`: Auch was über das Netz kommt, läuft hier durch.
 * `null` = in Ordnung. Ob der Deckel zu oder der Inhalt zu heiß ist, weiß nur das Gerät.
 */
export function checkCommand(v: unknown): Rejection | null {
  if (typeof v !== 'object' || v === null) return 'invalid';
  const c = v as Partial<Record<string, unknown>> & { kind?: Command['kind'] };
  switch (c.kind) {
    case 'tare':
    case 'start':
    case 'pause':
    case 'stop':
      return null;
    case 'turbo':
      return within(c.time_s, 1, LIMITS.turboMaxS) ? null : 'out_of_range';
    case 'set':
      if (c.mode !== undefined && !MODES.includes(c.mode as DeviceMode)) return 'invalid';
      if (c.reverse !== undefined && typeof c.reverse !== 'boolean') return 'invalid';
      if (c.temp_c !== undefined && c.temp_c !== null && !within(c.temp_c, LIMITS.tempMinC, LIMITS.tempMaxC)) return 'out_of_range';
      if (c.time_s !== undefined && !within(c.time_s, 0, LIMITS.timeMaxS)) return 'out_of_range';
      if (c.speed !== undefined && !(Number.isInteger(c.speed) && within(c.speed, 0, LIMITS.speedMax))) return 'out_of_range';
      return null;
    default:
      return 'invalid';
  }
}
