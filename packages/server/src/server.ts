import { createHash, timingSafeEqual } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { serveLink, type Channel, type ServableLink } from '@pentolino/device';

export interface ServerOptions {
  /** `0` wählt einen freien Port. */
  port?: number;
  /** Standard ist nur dieser Rechner. `0.0.0.0` öffnet den Server fürs Heimnetz. */
  host?: string;
  /**
   * Geheimer Schlüssel, den die App als `?key=…` mitschickt. Pflicht, denn sonst könnte
   * jede beliebige Webseite im Browser den Server ansprechen und das Gerät starten:
   * Für WebSockets gilt die Same-Origin-Regel der Browser nicht.
   */
  key: string;
  /** Abstand der Lebenszeichen in ms. Wer eines verpasst, wird getrennt. */
  heartbeatMs?: number;
}

export interface ServerHandle {
  readonly port: number;
  close(): Promise<void>;
}

/** Macht aus einer ws-Verbindung den neutralen Channel des Draht-Vertrags. */
function wsChannel(ws: WebSocket): Channel {
  const ch: Channel = {
    send: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); },
    close: () => ws.close(),
  };
  ws.on('message', (data: unknown) => ch.onmessage?.(String(data)));
  return ch;
}

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Startet den lokalen Server. Jede App-Verbindung hängt über `serveLink` am selben Gerät. */
export function startServer(link: ServableLink, { port = 8787, host = '127.0.0.1', key, heartbeatMs = 15_000 }: ServerOptions): Promise<ServerHandle> {
  if (!key) return Promise.reject(new Error('Der Server braucht einen Schlüssel (key).'));
  const expected = digest(key);
  const wss = new WebSocketServer({
    port,
    host,
    maxPayload: 4096, // Befehle sind winzig
    verifyClient: ({ req }: { req: { url?: string } }) => {
      const given = new URLSearchParams(req.url?.split('?')[1]).get('key') ?? '';
      return timingSafeEqual(digest(given), expected);
    },
  });

  const alive = new WeakSet<WebSocket>();
  wss.on('connection', (ws) => {
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    ws.on('error', () => ws.terminate()); // z. B. zu große Nachricht; „close“ räumt auf
    ws.on('close', serveLink(link, wsChannel(ws)));
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, heartbeatMs);

  return new Promise((resolve, reject) => {
    wss.on('error', (e) => {
      clearInterval(heartbeat);
      reject(e);
    });
    wss.on('listening', () => {
      const addr = wss.address();
      resolve({
        port: typeof addr === 'object' && addr ? addr.port : port,
        close: () => new Promise((done) => {
          clearInterval(heartbeat);
          for (const c of wss.clients) c.terminate();
          wss.close(() => done());
        }),
      });
    });
  });
}
