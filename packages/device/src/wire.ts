/**
 * Draht-Vertrag zwischen Pentolino-App und dem lokalen Server.
 *
 * Bewusst protokollneutral und schlank: Es werden genau die App-eigenen
 * `Command`/`DeviceStatus`/`DeviceInfo`-Objekte als JSON über einen Kanal
 * (z. B. WebSocket) ausgetauscht. Der lokale Server übersetzt das später auf
 * das echte Gerät; die App muss davon nichts wissen.
 *
 * Richtung Server → App: `info`, `status`, `result`.
 * Richtung App → Server: `cmd`.
 */
import type { Command, CommandResult, DeviceInfo, DeviceStatus } from './types';

export type ServerMessage =
  | { t: 'info'; info: DeviceInfo | null }
  | { t: 'status'; status: DeviceStatus }
  | { t: 'result'; id: number; result: CommandResult };

export type ClientMessage = { t: 'cmd'; id: number; cmd: Command };

/**
 * Minimaler, WebSocket-ähnlicher Kanal. So bleibt `WlanLink` von der konkreten
 * Transportart (echtes WebSocket, Test-Attrappe, SSE-Brücke) unabhängig und
 * voll testbar.
 */
export interface Channel {
  send(data: string): void;
  close(): void;
  onopen?: () => void;
  onmessage?: (data: string) => void;
  onclose?: () => void;
  onerror?: (err: unknown) => void;
}

export type ChannelFactory = (url: string) => Channel;

/** Status eines noch nicht verbundenen WLAN-Geräts (für die erste Anzeige). */
export function offlineStatus(): DeviceStatus {
  return {
    connected: false,
    transport: 'wlan',
    lidClosed: true,
    cupOn: null,
    scaleG: 0,
    tempC: 20,
    targetTempC: null,
    speed: 0,
    turbo: false,
    reverse: false,
    mode: 'normal',
    running: false,
    timerS: 0,
    remainingS: 0,
    error: null,
    clockS: 0,
  };
}

/**
 * Serverseitige Brücke: hängt einen beliebigen `DeviceLink` (z. B. den
 * Simulator, später den echten Geräte-Adapter) an einen Kanal und spricht den
 * Draht-Vertrag. Damit ist der lokale Server nur noch wenige Zeilen.
 */
export function serveLink(
  link: {
    readonly info: DeviceInfo | null;
    readonly status: DeviceStatus;
    send(cmd: Command): Promise<CommandResult>;
    subscribe(fn: (s: DeviceStatus) => void): () => void;
  },
  channel: Channel,
): () => void {
  const push = (m: ServerMessage) => channel.send(JSON.stringify(m));
  push({ t: 'info', info: link.info });
  const unsub = link.subscribe((status) => push({ t: 'status', status }));
  const prev = channel.onmessage;
  channel.onmessage = (data) => {
    prev?.(data);
    let msg: ClientMessage;
    try {
      msg = JSON.parse(data) as ClientMessage;
    } catch {
      return;
    }
    if (msg.t === 'cmd') {
      void link.send(msg.cmd).then((result) => push({ t: 'result', id: msg.id, result }));
    }
  };
  return unsub;
}
