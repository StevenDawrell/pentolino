/** Küchentimer für Nudeln oder Ofen, unabhängig vom Compact. Gespeichert wird der Zeitpunkt, nicht die Restzeit. */
export interface Timer {
  id: string;
  name: string;
  /** ms */
  endsAt: number;
  /** Eingestellte Dauer in s. */
  lengthS: number;
  /** So oft hat er sich schon gemeldet. */
  rung: number;
}

export const MAX_TIMERS = 6;
export const TIMER_MAX_MIN = 600;
export const NAME_MAX = 20;
/** Reagiert niemand, meldet er sich noch zweimal. */
const RINGS = 3;
const AGAIN_MS = 30_000;
/** Beim Öffnen der App: So lange nach dem Ende lohnt das Klingeln noch. */
const LATE_MS = 60_000;
/** Danach interessiert der abgelaufene Timer niemanden mehr. */
const FORGET_MS = 6 * 3_600_000;

export const leftS = (t: Timer, now = Date.now()): number => Math.max(0, Math.ceil((t.endsAt - now) / 1000));

const isTimer = (t: Timer | null | undefined): t is Timer => typeof t?.id === 'string' && typeof t.name === 'string'
  && Number.isFinite(t.endsAt) && Number.isFinite(t.lengthS) && t.lengthS > 0;

/** Liest gespeicherte Timer. Was abgelaufen ist, während die App zu war, bleibt sichtbar, klingelt aber nicht nachträglich. */
export function readTimers(raw: unknown, now = Date.now()): Timer[] {
  if (!Array.isArray(raw)) return [];
  return (raw as (Timer | null)[])
    .filter(isTimer)
    .filter((t) => t.endsAt > now - FORGET_MS && t.endsAt <= now + TIMER_MAX_MIN * 60_000)
    .slice(0, MAX_TIMERS)
    .map((t) => ({ id: t.id, name: t.name.slice(0, NAME_MAX), endsAt: t.endsAt, lengthS: t.lengthS, rung: now - t.endsAt > LATE_MS ? RINGS : Number(t.rung) || 0 }))
    .sort((a, b) => a.endsAt - b.endsAt);
}

export interface TimerOptions {
  /** Liste hat sich geändert: speichern und zeigen. */
  changed: (list: Timer[]) => void;
  /** Zeit ist um. `again` = niemand hat reagiert. */
  ring: (t: Timer, again: boolean) => void;
}

/**
 * Weckt genau zum nächsten Ende. Ein einzelner Zeitgeber ist auch in verdeckten Tabs pünktlicher als ein Sekundentakt,
 * und verschläft ihn der Rechner, holt `check()` das beim Aufwachen nach.
 */
export class TimerClock {
  private wake: ReturnType<typeof setTimeout> | undefined;

  constructor(public list: Timer[], private readonly o: TimerOptions) {
    this.arm();
  }

  add(name: string, minutes: number, now = Date.now()): void {
    if (this.list.length >= MAX_TIMERS) return;
    const lengthS = Math.round(Math.max(1, Math.min(TIMER_MAX_MIN, minutes)) * 60);
    const taken = new Set(this.list.map((t) => t.id));
    let id = now.toString(36);
    while (taken.has(id)) id += '-';
    this.put([...this.list, { id, name: name.trim().slice(0, NAME_MAX), endsAt: now + lengthS * 1000, lengthS, rung: 0 }].sort((a, b) => a.endsAt - b.endsAt));
  }

  remove(id: string): void {
    this.put(this.list.filter((t) => t.id !== id));
  }

  check(now = Date.now()): void {
    const due = this.list.filter((t) => t.rung < RINGS && t.endsAt + t.rung * AGAIN_MS <= now);
    // Nach einem langen Schlaf nur einmal melden, nicht jede verpasste Wiederholung nachholen.
    const counted = (t: Timer) => Math.min(RINGS, Math.floor((now - t.endsAt) / AGAIN_MS) + 1);
    if (due.length) this.put(this.list.map((t) => (due.includes(t) ? { ...t, rung: counted(t) } : t)));
    else this.arm();
    for (const t of due) this.o.ring(t, t.rung > 0);
  }

  /** Nächster laufender Timer oder einer, der gerade läutet. So lange muss die App wach bleiben. */
  next(now = Date.now()): Timer | undefined {
    return this.list.find((t) => t.endsAt + RINGS * AGAIN_MS > now);
  }

  private put(list: Timer[]): void {
    this.list = list;
    this.o.changed(list);
    this.arm();
  }

  private arm(): void {
    clearTimeout(this.wake);
    const at = Math.min(...this.list.filter((t) => t.rung < RINGS).map((t) => t.endsAt + t.rung * AGAIN_MS));
    if (Number.isFinite(at)) this.wake = setTimeout(() => this.check(), Math.max(0, at - Date.now()));
  }
}
