import type { Channel, ChannelFactory } from './wire';
import { offlineStatus, parseServerMessage } from './wire';
import type { Command, CommandResult, DeviceInfo, DeviceLink, DeviceStatus } from './types';

/** Standard-Kanal über ein echtes WebSocket (Browser oder Node ≥ 22). */
const webSocketChannel: ChannelFactory = (url) => {
  const ws = new WebSocket(url);
  const ch: Channel = {
    send: (d) => ws.send(d),
    close: () => ws.close(),
  };
  ws.onopen = () => ch.onopen?.();
  ws.onmessage = (e: MessageEvent) => ch.onmessage?.(String(e.data));
  ws.onclose = () => ch.onclose?.();
  ws.onerror = (e) => ch.onerror?.(e);
  return ch;
};

const BACKOFF_MIN_MS = 500;
const BACKOFF_MAX_MS = 10_000;

export const DEFAULT_SERVER_URL = 'ws://localhost:8787';

/** Macht aus einer Eingabe eine gültige Serveradresse. `null`, wenn das nicht geht. */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `ws://${text}`);
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return null;
    url.hash = ''; // WebSocket-Adressen dürfen keinen #-Teil haben
    return url.href;
  } catch {
    return null;
  }
}

export interface WlanOptions {
  /** Adresse des lokalen Servers im Heimnetz, samt `?key=…`. */
  url?: string;
  /** Kanalquelle; in Tests durch eine Attrappe ersetzbar. */
  channelFactory?: ChannelFactory;
  /** Nach Abbruch neu verbinden (im Betrieb an, in Tests aus). */
  autoReconnect?: boolean;
  /** Wartezeit auf die Antwort eines Befehls in ms. */
  commandTimeoutMs?: number;
  /** Ohne Nachricht vom Server gilt die Leitung nach dieser Zeit als tot. */
  staleMs?: number;
}

/**
 * DeviceLink über WLAN zu einem lokalen Server. Die App spricht nur ihre
 * eigenen `Command`/`DeviceStatus`-Objekte; der Server übersetzt sie aufs Gerät.
 *
 * Es gibt immer höchstens einen Kanal. Was ein abgelöster Kanal noch meldet, wird
 * ignoriert, damit ein verspätetes „geschlossen“ nicht die neue Verbindung abräumt.
 */
export class WlanLink implements DeviceLink {
  readonly startsByKey = false;
  private readonly url: string;
  private readonly factory: ChannelFactory;
  private readonly autoReconnect: boolean;
  private readonly commandTimeoutMs: number;
  private readonly staleMs: number;

  private channel: Channel | null = null;
  private opening: Promise<void> = Promise.resolve();
  private open = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private staleTimer: ReturnType<typeof setTimeout> | undefined;
  private backoffMs = BACKOFF_MIN_MS;
  private seq = 0;
  private readonly pending = new Map<number, (r: CommandResult) => void>();
  private readonly listeners = new Set<(s: DeviceStatus) => void>();

  private _status: DeviceStatus = offlineStatus();
  private _info: DeviceInfo | null = null;

  constructor(opts: WlanOptions = {}) {
    this.url = opts.url ?? DEFAULT_SERVER_URL;
    this.factory = opts.channelFactory ?? webSocketChannel;
    this.autoReconnect = opts.autoReconnect ?? true;
    this.commandTimeoutMs = opts.commandTimeoutMs ?? 5000;
    this.staleMs = opts.staleMs ?? 15_000;
  }

  get info(): DeviceInfo | null {
    return this.open ? this._info : null;
  }

  get status(): DeviceStatus {
    return this._status;
  }

  /** Löst auf, sobald die Leitung steht oder der erste Versuch gescheitert ist. Wirft nie. */
  connect(): Promise<void> {
    clearTimeout(this.reconnectTimer);
    if (this.channel) return this.opening;
    this.opening = new Promise((resolve) => {
      let ch: Channel;
      try {
        ch = this.factory(this.url);
      } catch {
        resolve(); // ungültige Adresse: Wiederholen hilft nicht
        return;
      }
      this.channel = ch;
      const lost = () => {
        if (this.channel !== ch) return;
        this.drop('link_lost');
        this.scheduleReconnect();
        resolve();
      };
      ch.onopen = () => {
        if (this.channel !== ch) return;
        this.open = true;
        this.watch(lost);
        resolve();
      };
      ch.onmessage = (data) => {
        if (this.channel !== ch) return;
        this.watch(lost);
        this.onMessage(data);
      };
      ch.onclose = lost;
      ch.onerror = lost;
    });
    return this.opening;
  }

  async disconnect(): Promise<void> {
    clearTimeout(this.reconnectTimer);
    this.drop(null);
  }

  send(cmd: Command): Promise<CommandResult> {
    const ch = this.channel;
    if (!this.open || !ch) return Promise.resolve({ ok: false, reason: 'not_connected' });
    const id = ++this.seq;
    return new Promise((resolve) => {
      const settle = (r: CommandResult) => {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(r);
      };
      const timer = setTimeout(() => settle({ ok: false, reason: 'timeout' }), this.commandTimeoutMs);
      this.pending.set(id, settle);
      try {
        ch.send(JSON.stringify({ t: 'cmd', id, cmd }));
      } catch {
        settle({ ok: false, reason: 'not_connected' });
      }
    });
  }

  subscribe(fn: (s: DeviceStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this._status);
    return () => this.listeners.delete(fn);
  }

  private onMessage(data: string): void {
    const msg = parseServerMessage(data);
    if (!msg) return;
    if (msg.t === 'status') {
      this.backoffMs = BACKOFF_MIN_MS; // erst jetzt ist klar, dass der Server uns wirklich bedient
      this._status = msg.status;
      this.emit();
    } else if (msg.t === 'info') this._info = msg.info;
    else this.pending.get(msg.id)?.(msg.result);
  }

  /** Meldet halb offene Leitungen (WLAN weg, Rechner schläft), bei denen kein „close“ kommt. */
  private watch(lost: () => void): void {
    clearTimeout(this.staleTimer);
    this.staleTimer = setTimeout(lost, this.staleMs);
  }

  private scheduleReconnect(): void {
    if (!this.autoReconnect) return;
    // Zufallsanteil, damit nach einem Server-Neustart nicht alle Geräte zugleich anklopfen.
    this.reconnectTimer = setTimeout(() => void this.connect(), this.backoffMs * (0.5 + Math.random() / 2));
    this.backoffMs = Math.min(this.backoffMs * 2, BACKOFF_MAX_MS);
  }

  private drop(error: DeviceStatus['error']): void {
    const ch = this.channel;
    this.channel = null;
    this.open = false;
    clearTimeout(this.staleTimer);
    ch?.close();
    for (const settle of [...this.pending.values()]) settle({ ok: false, reason: 'not_connected' });
    if (this._status.connected) {
      this._status = { ...this._status, connected: false, error };
      this.emit();
    }
  }

  private emit(): void {
    for (const l of this.listeners) l(this._status);
  }
}
