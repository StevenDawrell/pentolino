import { SimulatedCompact, type SimOptions } from './sim';
import type { Command, CommandResult, DeviceInfo, DeviceLink, DeviceStatus } from './types';

/**
 * DeviceLink auf den Simulator. `timeScale` lässt die Zeit schneller laufen
 * (Zeitraffer für Demos). In Tests ruft man `tick(dt)` selbst auf.
 */
export class SimLink implements DeviceLink {
  readonly sim: SimulatedCompact;
  private listeners = new Set<(s: DeviceStatus) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private connected = false;
  timeScale: number;

  constructor(o: SimOptions & { timeScale?: number; autoTick?: boolean } = {}) {
    this.sim = new SimulatedCompact(o);
    this.timeScale = o.timeScale ?? 1;
    if (o.autoTick !== false) this.autoTick = true;
  }

  private autoTick = false;

  async connect(): Promise<void> {
    this.connected = true;
    if (this.autoTick && !this.timer) {
      let last = Date.now();
      this.timer = setInterval(() => {
        const now = Date.now();
        this.tick(((now - last) / 1000) * this.timeScale);
        last = now;
      }, 250);
    }
    this.emit();
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.emit();
  }

  async send(cmd: Command): Promise<CommandResult> {
    if (!this.connected) return { ok: false, reason: 'not_connected' };
    const r = this.sim.command(cmd);
    this.emit();
    return r;
  }

  /** Simulierte Zeit vergehen lassen. */
  tick(dt: number): void {
    this.sim.advance(dt);
    this.emit();
  }

  /** Für Simulator-Hände (Zutaten einfüllen, Deckel öffnen): danach Status verteilen. */
  hands(fn: (sim: SimulatedCompact) => void): void {
    fn(this.sim);
    this.emit();
  }

  subscribe(fn: (s: DeviceStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  get startsByKey(): boolean { return this.sim.keys; }

  get info(): DeviceInfo | null {
    return this.connected
      ? { name: 'MCCompact-SIM', model: 'SMCC 1100 A1', firmware: 'sim-0.1', hardware: 'sim', transport: 'sim' }
      : null;
  }

  get status(): DeviceStatus {
    return { ...this.sim.status(), connected: this.connected };
  }

  private emit(): void {
    const s = this.status;
    for (const l of this.listeners) l(s);
  }
}
