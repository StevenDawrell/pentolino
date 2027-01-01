import { LIMITS, maxSpeed } from '@pentolino/recipe';
import type { BlufiChannel } from './blufi';
import { checkCommand } from './command';
import { LidScale } from './lid';
import { encodeManualStart, encodePause, encodeRead, encodeStop, type McManualStart } from './mc-encoder';
import { applyMcStatus, bytesToHex, decodeFrame, hexToBytes, McFrameReader, MC_TAG } from './mc-protocol';
import type { Command, CommandResult, DeviceInfo, DeviceLink, DeviceMode, DeviceStatus } from './types';
import { offlineStatus } from './wire';

/** Bluetooth-Kennungen des Compact. Über `fe00` spricht das Gerät sein 5AA5-Protokoll. */
export const MC_BLE = { namePrefix: 'MCCompact', service: 0xfe00, notify: 0xfe01, write: 0xfe02 } as const;

/** Was der Browser (oder ein Test) an Bluetooth bereitstellen muss. */
export interface BlePort {
  readonly name: string;
  /** Verbindet und abonniert die Meldungen. Darf nach einem Abbruch erneut gerufen werden. */
  open(): Promise<{ firmware: string | null; hardware: string | null }>;
  write(data: Uint8Array): Promise<void>;
  close(): void;
  /** Einrichtungskanal fürs WLAN, auf derselben Verbindung. */
  blufi?(): Promise<BlufiChannel>;
  onData?: (data: Uint8Array) => void;
  onClose?: () => void;
}

export interface BleOptions {
  /** Wartezeit auf die Quittung eines Befehls. Das Gerät antwortet sonst nach rund 40 ms. */
  ackTimeoutMs?: number;
  /** Abstand, in dem die Waage abgefragt wird. Sie meldet sich nicht von selbst. */
  scalePollMs?: number;
  /** Ohne Meldung gilt die Verbindung nach dieser Zeit als tot. Das Gerät sendet alle 3 s. */
  staleMs?: number;
  /** Mitschnitt: „>“ zum Gerät, „<“ vom Gerät (roh, als Hex), „#“ Verbindung. */
  onTraffic?: (dir: '>' | '<' | '#', text: string) => void;
}

const RECONNECT_MAX_MS = 10_000;
const MODES: Record<DeviceMode, McManualStart['mode']> = { normal: 'manual', knead: 'knead', steam: 'steam' };

/**
 * DeviceLink direkt zum Monsieur Cuisine compact, ohne Cloud, Konto und Server.
 *
 * Am Gerät gemessen: Stopp und Pause wirken sofort. Ein Start überträgt nur die Werte,
 * danach blinkt die Start/Stopp-Taste und wartet auf einen Druck. Fernstart gibt es also
 * nicht, `send({kind:'start'})` meldet das mit `confirm: true`.
 */
export class BleLink implements DeviceLink {
  readonly startsByKey = true;
  private readonly port: BlePort;
  private readonly o: Required<Omit<BleOptions, 'onTraffic'>>;
  private readonly trace: NonNullable<BleOptions['onTraffic']>;
  private readonly reader = new McFrameReader();
  private readonly listeners = new Set<(s: DeviceStatus) => void>();
  private readonly acks = new Map<number, (ok: boolean) => void>();

  private _status: DeviceStatus = { ...offlineStatus(), transport: 'ble' };
  private _info: DeviceInfo | null = null;
  private wanted = false;
  private online = false;
  private paused = false;
  private rawScaleG = 0;
  /** Läuft, sobald das erste Gewicht da ist. `null` = die Waage hat sich schon gemeldet. */
  private onFirstWeight: (() => void) | null = () => {};
  private readonly scale = new LidScale();
  /** Den Deckelschalter meldet das Gerät erst kurz nach dem Verbinden. */
  private lidKnown = false;
  private seq = 0;
  private lastHeard = 0;
  private next = { temp_c: null as number | null, speed: 0, reverse: false, time_s: 0, mode: 'normal' as DeviceMode };

  private queue: Promise<unknown> = Promise.resolve();
  private polling = false;
  private polledAt = 0;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryMs = 1000;
  /** Zuletzt übertragenes Programm. */
  private sent = '';
  private sentTimeS = -1;

  constructor(port: BlePort, o: BleOptions = {}) {
    this.port = port;
    this.o = { ackTimeoutMs: o.ackTimeoutMs ?? 2000, scalePollMs: o.scalePollMs ?? 500, staleMs: o.staleMs ?? 12_000 };
    this.trace = o.onTraffic ?? (() => {});
    port.onData = (d) => this.onData(d);
    port.onClose = () => this.lost();
  }

  get info(): DeviceInfo | null { return this.online ? this._info : null; }
  get status(): DeviceStatus { return this._status; }

  /** Öffnet den WLAN-Einrichtungskanal. Er teilt sich die Warteschlange, damit sich nie zwei Schreibvorgänge treffen. */
  async blufi(): Promise<BlufiChannel> {
    if (!this.online || !this.port.blufi) throw new Error('not connected');
    const raw = await this.port.blufi();
    const ch: BlufiChannel = {
      write: (d) => {
        const job = this.queue.then(() => raw.write(d));
        this.queue = job.catch(() => {});
        return job;
      },
    };
    raw.onData = (d) => ch.onData?.(d);
    return ch;
  }

  /** Der erste Versuch wirft bei einem Fehler, damit die App ihn erklären kann. Danach verbindet sich der Link selbst neu. */
  async connect(): Promise<void> {
    if (this.online) return;
    await this.open();
    this.wanted = true;
  }

  async disconnect(): Promise<void> {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    this.offline(null);
    this.port.close();
  }

  subscribe(fn: (s: DeviceStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this._status);
    return () => this.listeners.delete(fn);
  }

  async send(cmd: Command): Promise<CommandResult> {
    const refused = checkCommand(cmd);
    if (refused) return { ok: false, reason: refused };
    if (!this.online) return { ok: false, reason: 'not_connected' };
    switch (cmd.kind) {
      case 'tare': // Tara rechnet die App, so bleibt die Anzeige am Gerät unberührt.
        await this.firstWeight();
        this.scale.tare();
        this.update({ scaleG: 0 });
        return { ok: true };
      case 'set': {
        // Neue Werte quittiert das laufende Gerät, übernimmt sie aber nicht (gemessen). Das ehrlich sagen.
        if (this._status.running) return { ok: false, reason: 'unsupported' };
        const { kind: _, ...values } = cmd;
        for (const [k, v] of Object.entries(values)) if (v !== undefined) Object.assign(this.next, { [k]: v });
        return { ok: true };
      }
      case 'turbo': // Läuft nur, solange jemand die Turbo-Taste hält, und nur bis 60 °C.
        if (!this._status.lidClosed) return { ok: false, reason: 'lid_open' };
        if (this._status.tempC > LIMITS.hotThresholdC) return { ok: false, reason: 'turbo_hot' };
        return { ok: true, confirm: true };
      case 'pause':
        return this.command(encodePause);
      case 'stop': {
        this.update({ awaitingStart: false });
        let r = await this.command(encodeStop);
        // Stopp ist zu wichtig für einen einzigen Versuch.
        if (!r.ok) r = await this.command(encodeStop);
        // War ein Start noch unterwegs, hat dessen Quittung das eben wieder gesetzt.
        if (r.ok) this.update({ awaitingStart: false });
        return r;
      }
      case 'start': {
        if (!this._status.lidClosed) return { ok: false, reason: 'lid_open' };
        if (this._status.running) return { ok: true };
        const program = this.program();
        const key = JSON.stringify(program);
        // Nach einer Pause sind unveränderte Werte noch im Gerät, es fehlt nur der Tastendruck.
        if (!this.paused || key !== this.sent) {
          // Geänderte Werte laufen mit der Restzeit weiter, außer es wurde eine neue Zeit gewählt.
          const left = this._status.remainingS;
          const rest = this.paused && left > 0 && this.sentTimeS === program.timeS;
          const r = await this.command((seq) => encodeManualStart(rest ? { ...program, timeS: Math.min(left, program.timeS) } : program, seq));
          if (!r.ok) return r;
          this.sent = key;
          this.sentTimeS = program.timeS;
        }
        // Welches Programm läuft, meldet das Gerät nicht eindeutig. Was gerade übertragen wurde, weiß die App sicher.
        this.update({ awaitingStart: !this._status.running, mode: this.next.mode });
        const wanted = this.next.speed;
        return { ok: true, confirm: true, ...(program.mode === 'manual' && program.speed < wanted ? { clamped: { field: 'speed', to: program.speed } } : {}) };
      }
    }
  }

  /** Feste Werte der Programme am Gerät: Dampf 120 °C/Stufe 1, Kneten Stufe 4 ohne Hitze und höchstens 1:30 min. */
  private program(): McManualStart {
    const { mode, temp_c, speed, reverse, time_s } = this.next;
    const base = { mode: MODES[mode], timeS: Math.round(time_s) };
    if (mode === 'steam') return { ...base, tempC: 120, speed: 1, reverse: false };
    if (mode === 'knead') return { ...base, timeS: Math.min(base.timeS, LIMITS.kneadMaxS), tempC: 0, speed: 4, reverse: false };
    // Das Gerät würde unpassende Werte still selbst ändern. Lieber gleich senden, was wirklich läuft.
    const v = Math.min(speed, maxSpeed(temp_c, reverse));
    const timeS = v >= LIMITS.fastFromSpeed ? Math.min(base.timeS, LIMITS.fastTimeMaxS) : base.timeS;
    return { ...base, timeS, tempC: Math.round(temp_c ?? 0), speed: v, reverse };
  }

  /** Sendet einen Befehl und wartet auf die Quittung mit derselben laufenden Nummer. */
  private async command(build: (seq: number) => string): Promise<CommandResult> {
    const seq = this.nextSeq();
    const ack = new Promise<CommandResult>((resolve) => {
      const timer = setTimeout(() => { this.acks.delete(seq); resolve({ ok: false, reason: 'timeout' }); }, this.o.ackTimeoutMs);
      this.acks.set(seq, (ok) => {
        clearTimeout(timer);
        this.acks.delete(seq);
        resolve(ok ? { ok: true } : { ok: false, reason: this.online ? 'invalid' : 'not_connected' });
      });
    });
    try {
      await this.write(build(seq));
    } catch {
      this.acks.get(seq)?.(false);
    }
    return ack;
  }

  /** Bluetooth verträgt nur einen Schreibvorgang zur Zeit, sonst wirft der Browser. */
  private write(hex: string): Promise<void> {
    const job = this.queue.then(() => {
      this.trace('>', hex);
      return this.port.write(Uint8Array.from(hexToBytes(hex)));
    });
    this.queue = job.catch(() => {});
    return job;
  }

  private nextSeq(): number {
    this.seq = (this.seq % 255) + 1;
    return this.seq;
  }

  /** Gleich nach dem Verbinden kennt die App das Gewicht noch nicht. Tara ginge sonst vom falschen Wert aus. */
  private async firstWeight(): Promise<void> {
    if (!this.onFirstWeight) return;
    const heard = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, this.o.ackTimeoutMs);
      this.onFirstWeight = () => { clearTimeout(timer); resolve(); };
    });
    void this.poll();
    await heard;
  }

  private async open(): Promise<void> {
    this.reader.reset();
    const v = await this.port.open();
    this._info = { name: this.port.name, model: 'SMCC 1100 A1', ...v, transport: 'ble' };
    this.online = true;
    this.trace('#', `verbunden, Firmware ${v.firmware ?? '?'}`);
    this.retryMs = 1000;
    this.lastHeard = Date.now();
    this.update({ connected: true, error: null });
    this.polledAt = Date.now();
    this.pollTimer = setInterval(() => void this.poll(), this.o.scalePollMs);
  }

  private async poll(): Promise<void> {
    if (Date.now() - this.lastHeard > this.o.staleMs) {
      this.port.close();
      this.lost();
      return;
    }
    // Eine Abfrage zur Zeit, damit sich vor einem Stopp nie eine Schlange bildet.
    if (this.polling) return;
    this.polling = true;
    this.polledAt = Date.now();
    try {
      // Immer nur ein Wert: Sammelabfragen beantwortet das Gerät fehlerhaft.
      await this.write(encodeRead(MC_TAG.SCALE_WEIGHT, this.nextSeq()));
    } catch { /* meldet sich über onClose oder staleMs */ } finally {
      this.polling = false;
    }
  }

  private onData(data: Uint8Array): void {
    if (!this.online) return;
    this.lastHeard = Date.now();
    this.trace('<', bytesToHex(data));
    for (const frame of this.reader.push(data)) {
      const ack = frame.opcode === 0x40 ? this.acks.get(frame.seq) : undefined;
      if (ack) ack(frame.tags.every((t) => t.value[0] === 0));
      const mc = decodeFrame(frame);
      const first = mc.weightG !== undefined ? this.onFirstWeight : null;
      if (mc.weightG !== undefined) {
        this.rawScaleG = mc.weightG;
        this.onFirstWeight = null;
      }
      if (mc.paused !== undefined) this.paused = mc.paused;
      const next = applyMcStatus(this._status, mc);
      if (mc.lidClosed !== undefined) this.lidKnown = true;
      if (!this.onFirstWeight) next.scaleG = this.scale.feed(this.rawScaleG, this.lidKnown ? next.lidClosed : undefined, next.running || next.turbo, Date.now() / 1000);
      if (next.running) next.awaitingStart = false;
      if (next.awaitingStart && frame.tags.some((t) => t.tag === MC_TAG.START_EXPIRED && t.value[0] === 0xff)) {
        next.awaitingStart = false;
        this.sent = ''; // beim nächsten Start neu übertragen
      }
      this.update(next);
      first?.();
    }
    // Im Hintergrund bremst der Browser Zeitgeber auf bis zu einen Takt pro Minute, Meldungen vom Gerät nicht.
    // Dann fragt die App die Waage in deren Takt ab, sonst liefe das Einkochen über das Ziel hinaus.
    if (this.online && Date.now() - this.polledAt >= this.o.scalePollMs * 2) void this.poll();
  }

  private lost(): void {
    if (!this.online) return;
    this.offline('link_lost');
    if (this.wanted) this.retry();
  }

  private retry(): void {
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.open().catch(() => { if (this.wanted) this.retry(); });
    }, this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, RECONNECT_MAX_MS);
  }

  private offline(error: DeviceStatus['error']): void {
    this.trace('#', error ?? 'getrennt');
    this.online = false;
    clearInterval(this.pollTimer);
    for (const ack of [...this.acks.values()]) ack(false);
    this.update({ connected: false, awaitingStart: false, error });
  }

  private update(p: Partial<DeviceStatus>): void {
    this._status = { ...this._status, ...p, clockS: Date.now() / 1000 };
    for (const l of this.listeners) l(this._status);
  }
}
