import type { Channel, ChannelFactory, ServerMessage } from './wire';
import { offlineStatus } from './wire';
import type { Command, CommandResult, DeviceInfo, DeviceLink, DeviceStatus } from './types';

/** Standard-Kanal über ein echtes WebSocket (Browser oder Node ≥ 22). */
const webSocketChannel: ChannelFactory = (url) => {
  const ws = new WebSocket(url);
  const ch: Channel = {
    send: (d) => ws.send(d),
    close: () => ws.close(),
  };
  ws.onopen = () => ch.onopen?.();
  ws.onmessage = (e: MessageEvent) => ch.onmessage?.(typeof e.data === 'string' ? e.data : String(e.data));
  ws.onclose = () => ch.onclose?.();
  ws.onerror = (e) => ch.onerror?.(e);
  return ch;
};

export interface WlanOptions {
  /** Adresse des lokalen Servers im Heimnetz. */
  url?: string;
  /** Kanalquelle; in Tests durch eine Attrappe ersetzbar. */
  channelFactory?: ChannelFactory;
  /** Nach Abbruch neu verbinden (im Betrieb an, in Tests aus). */
  autoReconnect?: boolean;
  /** Wartezeit auf die Antwort eines Befehls in ms. */
  commandTimeoutMs?: number;
}

/**
 * DeviceLink über WLAN zu einem lokalen Server. Die App spricht nur ihre
 * eigenen `Command`/`DeviceStatus`-Objekte; der Server übersetzt sie aufs Gerät.
 * Das ist die App-Seite der cloudfreien Steuerung – der Server rastet hier ein.
 */
export class WlanLink implements DeviceLink {
  private readonly url: string;
  private readonly factory: ChannelFactory;
  private readonly autoReconnect: boolean;
  private readonly commandTimeoutMs: number;

  private channel: Channel | null = null;
  private open = false;
  private closedByUser = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffMs = 500;
  private seq = 0;
  private readonly pending = new Map<number, (r: CommandResult) => void>();
  private readonly listeners = new Set<(s: DeviceStatus) => void>();

  private _status: DeviceStatus = offlineStatus();
  private _info: DeviceInfo | null = null;

  constructor(opts: WlanOptions = {}) {
    this.url = opts.url ?? 'ws://localhost:8787';
    this.factory = opts.channelFactory ?? webSocketChannel;
    this.autoReconnect = opts.autoReconnect ?? true;
    this.commandTimeoutMs = opts.commandTimeoutMs ?? 5000;
  }

  get info(): DeviceInfo | null {
    return this.open ? this._info : null;
  }

  get status(): DeviceStatus {
    return this._status;
  }

  connect(): Promise<void> {
    this.closedByUser = false;
    return new Promise((resolve) => {
      const ch = this.factory(this.url);
      this.channel = ch;
      ch.onopen = () => {
        this.open = true;
        this.backoffMs = 500;
        resolve();
      };
      ch.onmessage = (data) => this.onMessage(data);
      ch.onclose = () => this.onClose();
      ch.onerror = () => {
        // Fehler führt zu onclose; dort wird neu verbunden.
        resolve();
      };
    });
  }

  async disconnect(): Promise<void> {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.channel?.close();
    this.teardown();
  }

  send(cmd: Command): Promise<CommandResult> {
    if (!this.open || !this.channel) return Promise.resolve({ ok: false, reason: 'not_connected' });
    const id = ++this.seq;
    const ch = this.channel;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) resolve({ ok: false, reason: 'not_connected' });
      }, this.commandTimeoutMs);
      this.pending.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      ch.send(JSON.stringify({ t: 'cmd', id, cmd }));
    });
  }

  subscribe(fn: (s: DeviceStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this._status);
    return () => this.listeners.delete(fn);
  }

  private onMessage(data: string): void {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(data) as ServerMessage;
    } catch {
      return;
    }
    if (msg.t === 'status') {
      this._status = msg.status;
      this.emit();
    } else if (msg.t === 'info') {
      this._info = msg.info;
    } else if (msg.t === 'result') {
      this.pending.get(msg.id)?.(msg.result);
      this.pending.delete(msg.id);
    }
  }

  private onClose(): void {
    const wasOpen = this.open;
    this.teardown();
    if (wasOpen && this._status.connected) {
      this._status = { ...this._status, connected: false, error: 'link_lost' };
      this.emit();
    }
    if (!this.closedByUser && this.autoReconnect) {
      this.reconnectTimer = setTimeout(() => void this.connect(), this.backoffMs);
      this.backoffMs = Math.min(this.backoffMs * 2, 10000);
    }
  }

  private teardown(): void {
    this.open = false;
    this.channel = null;
    for (const resolve of this.pending.values()) resolve({ ok: false, reason: 'not_connected' });
    this.pending.clear();
  }

  private emit(): void {
    for (const l of this.listeners) l(this._status);
  }
}
