import { LIMITS, maxSpeed } from '@pentolino/recipe';
import { checkCommand } from './command';
import { LidScale } from './lid';
import type { Command, CommandResult, DeviceMode, DeviceStatus } from './types';

export interface SimOptions {
  ambientC?: number;
  /** Rauschen der Waage in g, solange das Messer dreht (echte Waagen zappeln dann). */
  scaleNoiseG?: number;
  /** Zufallsquelle, für reproduzierbare Tests austauschbar. */
  random?: () => number;
  /**
   * Wie der echte Compact: „Start“ und „Turbo“ übertragen nur, los geht es erst mit der Taste am Gerät, und im Lauf
   * nimmt er keine neuen Werte an. Ohne diese Angabe startet er sofort, das macht Tests und den eigenen Server einfacher.
   */
  keys?: boolean;
}

const WATER_C = 3.9; // J/(g·K), Mischwert für wasserreiche Speisen
const BOWL_HEAT_CAPACITY = 320; // J/K, Edelstahltopf mit Messer
const LOSS_W_PER_K = 2.4;
const HEATER_W = LIMITS.powerW * 0.85;
const LATENT_J_PER_G = 2260;
const BOIL_C = 99.5;
/** Ab dieser Füllmenge verhält sich der Inhalt wie Wasser und kocht bei ~100 °C. */
const WATERY_G = 400;
/** Deckel mit Messbecher, geschätzt. Der echte ist noch nicht gewogen. */
const LID_G = 400;
/** So lange dauert es, ihn zu drehen, und noch einmal so lange, ihn zu heben oder aufzulegen. */
const LID_HAND_S = 1;
/** Anteil des Dampfs, der bei aufgesetztem Messbecher wirklich entweicht. */
const CUP_ON_ESCAPE = 0.25;

/**
 * Physikalisch grob plausibler Monsieur Cuisine compact.
 * Heizt mit 1100 W, verliert Wärme an die Küche, verdampft Wasser beim Kochen,
 * wiegt bis 3 kg und hält sich an dieselben Sicherheitsregeln wie das Gerät.
 * Deterministisch: Zeit vergeht nur über advance(dt).
 */
export class SimulatedCompact {
  private contentG = 0;
  private readonly scale = new LidScale();
  private scaleG = 0;
  private tempC: number;
  private targetTempC: number | null = null;
  private speed = 0;
  private setSpeed = 0;
  private turboLeftS = 0;
  private reverse = false;
  private mode: DeviceMode = 'normal';
  private running = false;
  private timerS = 0;
  private remainingS = 0;
  private lidClosed = true;
  private lidOn = true;
  private cupOn = true;
  private clockS = 0;
  private error: DeviceStatus['error'] = null;
  private readonly ambientC: number;
  private readonly noise: number;
  private readonly random: () => number;
  private readonly keys: boolean;
  /** Werte sind da, die Start-Taste blinkt. */
  private waiting = false;

  constructor(o: SimOptions = {}) {
    this.ambientC = o.ambientC ?? 22;
    this.tempC = this.ambientC;
    this.noise = o.scaleNoiseG ?? 0;
    this.random = o.random ?? Math.random;
    this.keys = o.keys ?? false;
    this.weigh();
    this.command({ kind: 'tare' });
  }

  // ——— Hände in der Küche (nur Simulator) ———
  addContent(g: number): void {
    // Heraus kommt etwas nur ohne Deckel.
    if (g < 0 && this.lidClosed) this.setLid(false);
    this.contentG = Math.max(0, this.contentG + g);
    this.weigh();
  }
  removeContent(g: number): void { this.addContent(-g); }
  setLid(closed: boolean): void {
    if (closed === this.lidClosed) return;
    // Abnehmen: erst entriegeln, dann heben. Aufsetzen: erst auflegen, dann verriegeln. Beides braucht einen Moment.
    if (closed) this.lidOn = true;
    else {
      this.lidClosed = false;
      if (this.running || this.turboLeftS > 0) {
        this.halt();
        this.error = 'lid_open';
      }
    }
    this.weigh();
    this.advance(LID_HAND_S);
    this.lidClosed = this.lidOn = closed;
    this.weigh();
    this.advance(LID_HAND_S);
  }
  setCup(on: boolean): void { this.cupOn = on; }
  /** Start/Stopp-Taste, kurz: Start, Pause oder Fortsetzen. */
  pressStart(): void {
    if (this.running) this.command({ kind: 'pause' });
    else if (this.lidClosed && (this.waiting || this.remainingS > 0)) this.go();
  }
  /** Turbo-Taste so viele Sekunden halten. Dreht das Messer schon oder ist es heiß, passiert nichts. */
  holdTurbo(s: number): void {
    if (this.lidClosed && !this.running && !this.isHot()) this.turboLeftS = Math.min(LIMITS.turboMaxS, s);
  }
  /** Stufen-Taste und Pfeil: eine Stufe höher oder niedriger, auch im Lauf. */
  turnSpeed(by: number): void {
    this.setSpeed = Math.max(1, Math.min(maxSpeed(this.targetTempC, this.reverse), this.setSpeed + by));
    if (this.running) this.speed = this.allowedSpeed();
  }
  get trueContentG(): number { return this.contentG; }

  // ——— Befehle wie vom echten Gerät ———
  command(c: Command): CommandResult {
    // Erst ganz prüfen, dann ändern: Ein abgelehnter Befehl darf nichts halb umstellen.
    const refused = checkCommand(c);
    if (refused) return { ok: false, reason: refused };
    switch (c.kind) {
      case 'tare':
        this.scale.tare();
        this.scaleG = 0;
        return { ok: true };
      case 'set': {
        if (this.keys && this.running) return { ok: false, reason: 'unsupported' };
        let clamped: { field: string; to: number } | undefined;
        if (c.temp_c !== undefined) this.targetTempC = c.temp_c;
        if (c.time_s !== undefined) {
          this.timerS = c.time_s;
          this.remainingS = c.time_s;
        }
        if (c.speed !== undefined) {
          this.setSpeed = c.speed;
          if (this.isHot() && c.speed > LIMITS.hotSpeedMax) clamped = { field: 'speed', to: LIMITS.hotSpeedMax };
          if (this.running) this.speed = this.allowedSpeed();
        }
        if (c.reverse !== undefined) this.reverse = c.reverse;
        if (c.mode !== undefined) this.mode = c.mode;
        return clamped ? { ok: true, clamped } : { ok: true };
      }
      case 'start':
        if (!this.lidClosed) return { ok: false, reason: 'lid_open' };
        if (this.keys && !this.running) {
          this.waiting = true;
          return { ok: true, confirm: true };
        }
        this.go();
        return { ok: true };
      case 'pause':
        this.running = this.waiting = false;
        this.speed = 0;
        return { ok: true };
      case 'stop':
        this.halt();
        this.remainingS = 0;
        this.targetTempC = null;
        return { ok: true };
      case 'turbo':
        if (!this.lidClosed) return { ok: false, reason: 'lid_open' };
        if (this.isHot()) return { ok: false, reason: 'turbo_hot' };
        if (this.keys) return { ok: true, confirm: true };
        this.turboLeftS = c.time_s;
        return { ok: true };
    }
  }

  /** Lässt `dt` Sekunden vergehen, in kleinen Schritten für eine stabile Rechnung. */
  advance(dt: number): void {
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(1, left);
      this.stepPhysics(h);
      this.weigh();
      left -= h;
    }
  }

  status(): DeviceStatus {
    const spinning = this.running && this.speed > 0 || this.turboLeftS > 0;
    const jitter = spinning && this.noise ? (this.random() * 2 - 1) * this.noise : 0;
    return {
      connected: true,
      transport: 'sim',
      lidClosed: this.lidClosed,
      cupOn: this.cupOn,
      scaleG: Math.round(this.scaleG + jitter),
      tempC: Math.round(this.tempC * 10) / 10,
      targetTempC: this.targetTempC,
      speed: this.turboLeftS > 0 ? LIMITS.speedMax : this.speed,
      turbo: this.turboLeftS > 0,
      reverse: this.reverse,
      mode: this.mode,
      // Der echte Compact meldet auch im Turbo „läuft“.
      running: this.running || (this.keys && this.turboLeftS > 0),
      timerS: this.timerS,
      remainingS: Math.max(0, Math.ceil(this.remainingS)),
      ...(this.keys && { awaitingStart: this.waiting }),
      error: this.error,
      clockS: this.clockS,
    };
  }

  /** Wie am Gerät: Der Deckel liegt mit auf der Waage. */
  private weigh(): void {
    const raw = Math.min(LIMITS.scaleMaxG, this.contentG) + (this.lidOn ? LID_G : 0);
    this.scaleG = this.scale.feed(raw, this.lidClosed, this.running || this.turboLeftS > 0, this.clockS);
  }

  private isHot(): boolean { return this.tempC > LIMITS.hotThresholdC; }
  private allowedSpeed(): number {
    if (this.mode === 'knead') return 0;
    return this.isHot() ? Math.min(this.setSpeed, LIMITS.hotSpeedMax) : this.setSpeed;
  }
  private go(): void {
    this.error = null;
    this.waiting = false;
    this.running = true;
    if (this.remainingS <= 0) this.remainingS = this.timerS;
    this.speed = this.allowedSpeed();
  }
  private halt(): void {
    this.running = this.waiting = false;
    this.speed = 0;
    this.turboLeftS = 0;
  }

  private stepPhysics(h: number): void {
    this.clockS += h;
    if (this.turboLeftS > 0) this.turboLeftS = Math.max(0, this.turboLeftS - h);

    const heating = this.running && (this.targetTempC !== null || this.mode === 'steam');
    const target = this.mode === 'steam' ? 105 : this.targetTempC ?? this.ambientC;
    const watery = this.contentG >= WATERY_G;
    const cap = watery ? BOIL_C : LIMITS.tempMaxC;
    const heatCap = this.contentG * WATER_C + BOWL_HEAT_CAPACITY;
    const loss = LOSS_W_PER_K * (this.tempC - this.ambientC);
    let power = 0;
    if (heating && this.tempC < target) power = HEATER_W;
    else if (heating) power = Math.max(0, loss); // Thermostat hält die Temperatur
    const net = power - loss;

    if (heating && watery && this.tempC >= cap - 0.05 && target > cap && net > 0) {
      // Es kocht: Überschuss geht in Dampf.
      const evaporated = (net * h) / LATENT_J_PER_G;
      this.contentG = Math.max(0, this.contentG - evaporated * (this.cupOn ? CUP_ON_ESCAPE : 1));
      this.tempC = cap;
    } else {
      this.tempC = Math.min(cap, this.tempC + (net * h) / heatCap);
      if (!watery && heating && this.tempC > 100 && this.contentG > 0) {
        this.contentG = Math.max(0, this.contentG - 0.05 * h); // Anbraten: etwas Wasser geht raus
      }
    }

    if (this.running) {
      this.speed = this.allowedSpeed();
      // Wie am Gerät: Beim Dampfgaren zählt die Zeit erst, wenn es kocht.
      if (this.timerS > 0 && (this.mode !== 'steam' || this.tempC >= BOIL_C - 0.5)) {
        this.remainingS -= h;
        if (this.remainingS <= 0) {
          this.remainingS = 0;
          this.halt();
        }
      }
    }
  }
}
