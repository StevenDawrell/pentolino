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
import { checkCommand } from './command';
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

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(data: string): Obj | null {
  try {
    const v: unknown = JSON.parse(data);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
}

const NUMBERS = ['scaleG', 'tempC', 'speed', 'timerS', 'remainingS', 'clockS'] as const satisfies readonly (keyof DeviceStatus)[];
const FLAGS = ['connected', 'lidClosed', 'turbo', 'reverse', 'running'] as const satisfies readonly (keyof DeviceStatus)[];
const isStatus = (v: unknown): boolean => isObj(v)
  && NUMBERS.every((k) => Number.isFinite(v[k]))
  && FLAGS.every((k) => typeof v[k] === 'boolean')
  && (v.targetTempC === null || Number.isFinite(v.targetTempC));

/** Prüft eine Nachricht vom Server. `null` = unbrauchbar, wird übergangen. */
export function parseServerMessage(data: string): ServerMessage | null {
  const m = parse(data);
  if (!m) return null;
  const ok = m.t === 'status' ? isStatus(m.status)
    : m.t === 'info' ? m.info === null || isObj(m.info)
    : m.t === 'result' && Number.isInteger(m.id) && isObj(m.result) && typeof m.result.ok === 'boolean';
  return ok ? (m as unknown as ServerMessage) : null;
}

/** Das Minimum, das ein Gerät zum Bedienen über einen Kanal braucht. */
export interface ServableLink {
  readonly info: DeviceInfo | null;
  readonly status: DeviceStatus;
  send(cmd: Command): Promise<CommandResult>;
  subscribe(fn: (s: DeviceStatus) => void): () => void;
}

/**
 * Serverseitige Brücke: hängt ein Gerät (Simulator, später der echte Adapter) an einen
 * Kanal. Befehle werden geprüft, bevor sie das Gerät erreichen. Der Status geht auch
 * ohne Änderung alle `keepAliveMs` hinaus, daran erkennt die App eine tote Leitung.
 */
export function serveLink(link: ServableLink, channel: Channel, { keepAliveMs = 5000 } = {}): () => void {
  let closed = false;
  const push = (m: ServerMessage) => { if (!closed) channel.send(JSON.stringify(m)); };
  const answer = async (id: number, cmd: unknown) => {
    const refused = checkCommand(cmd);
    let result: CommandResult;
    try {
      result = refused ? { ok: false, reason: refused } : await link.send(cmd as Command);
    } catch {
      result = { ok: false, reason: 'not_connected' };
    }
    push({ t: 'result', id, result });
  };
  channel.onmessage = (data) => {
    const m = parse(data);
    if (m?.t === 'cmd' && Number.isInteger(m.id)) void answer(m.id as number, m.cmd);
  };
  push({ t: 'info', info: link.info });
  const unsubscribe = link.subscribe((status) => push({ t: 'status', status }));
  const timer = setInterval(() => push({ t: 'status', status: link.status }), keepAliveMs);
  return () => {
    closed = true;
    clearInterval(timer);
    unsubscribe();
  };
}
