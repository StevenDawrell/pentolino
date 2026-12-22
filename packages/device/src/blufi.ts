/**
 * BluFi: der Einrichtungskanal des Compact (Espressif). Darüber nennt er sichtbare WLANs und nimmt
 * neue Zugangsdaten an, unverschlüsselt als JSON und ohne Konto. Am Gerät gemessen am 2026-12-21.
 *
 * Rahmen: [Typ][Flags][laufende Nummer][Länge][Daten][CRC16 LE]. Zugangsdaten nie protokollieren.
 */
export const BLUFI = { service: 0xffff, write: 0xff01, notify: 0xff02 } as const;

/** Eigene Daten (custom data). */
const TYPE = 0x4d;
const FLAG_CRC = 0x02;
const FLAG_FRAG = 0x10;
/** Nutzdaten je Rahmen. Das Gerät selbst teilt bei 246 Byte. */
const CHUNK = 240;

const TABLE = Array.from({ length: 256 }, (_, i) => {
  let c = i << 8;
  for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  return c;
});

export function crc16(data: ArrayLike<number>): number {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) crc = ((crc << 8) ^ TABLE[(data[i]! ^ (crc >> 8)) & 0xff]!) & 0xffff;
  return ~crc & 0xffff;
}

/** Baut die Rahmen für eine Nachricht. Lange Nachrichten werden geteilt, jedes Teilstück nennt vorn die Restlänge. */
export function blufiFrames(data: Uint8Array, nextSeq: () => number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let at = 0; at === 0 || at < data.length;) {
    const rest = data.length - at;
    const more = rest > CHUNK;
    const part = data.subarray(at, at + (more ? CHUNK : rest));
    const body = more ? [rest & 0xff, rest >> 8, ...part] : [...part];
    const checked = [nextSeq() & 0xff, body.length, ...body];
    const crc = crc16(checked);
    out.push(Uint8Array.from([TYPE, FLAG_CRC | (more ? FLAG_FRAG : 0), ...checked, crc & 0xff, crc >> 8]));
    at += Math.max(1, part.length);
  }
  return out;
}

export interface BlufiMessage { uri: string; result?: number; params?: unknown }

/** Setzt geteilte Antworten zusammen. */
export class BlufiReader {
  private parts: number[] = [];
  push(p: Uint8Array): BlufiMessage | null {
    if (p.length < 4 || (p[0]! & 0x03) !== 1) return null;
    const frag = !!(p[1]! & FLAG_FRAG);
    this.parts.push(...p.subarray(frag ? 6 : 4, 4 + p[3]!));
    if (frag) return null;
    const text = new TextDecoder().decode(Uint8Array.from(this.parts));
    this.parts = [];
    try {
      const m = JSON.parse(text) as BlufiMessage;
      return typeof m?.uri === 'string' ? m : null;
    } catch {
      return null;
    }
  }
}

export interface BlufiChannel { write(data: Uint8Array): Promise<void>; onData?: (d: Uint8Array) => void }

export type WifiSecurity = 'open' | 'wpa' | 'wpa2' | 'wpa3';
export interface WifiNetwork { ssid: string; rssi: number; security: WifiSecurity; /** Rohwert des Geräts, geht so zurück. */ auth: number }

export const securityOf = (auth: number): WifiSecurity => (auth === 0 ? 'open' : auth === 6 || auth === 7 ? 'wpa3' : auth === 1 || auth === 2 ? 'wpa' : 'wpa2');
/** Für von Hand eingetippte Netze. */
const AUTH: Record<WifiSecurity, number> = { open: 0, wpa: 2, wpa2: 3, wpa3: 6 };

/** Adresse des Herstellers ab Werk. Nur falls das Gerät keine nennt; wir ändern sie nie. */
const FACTORY_URL = 'https://mc-esp-api.tecpal.com/';

export type WifiFailure = 'timeout' | 'rejected' | 'notJoined' | 'notRemoved';
export class WifiError extends Error {
  constructor(readonly reason: WifiFailure) { super(reason); }
}

export class BlufiClient {
  private seq = 0;
  private readonly reader = new BlufiReader();
  private readonly waiting = new Map<string, (m: BlufiMessage) => void>();

  constructor(private readonly ch: BlufiChannel, private readonly wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))) {
    ch.onData = (d) => {
      const m = this.reader.push(d);
      if (m) this.waiting.get(m.uri)?.(m);
    };
  }

  private async request(uri: string, params: object = {}, timeoutMs = 10_000): Promise<BlufiMessage> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = new Promise<BlufiMessage>((resolve, reject) => {
      timer = setTimeout(() => reject(new WifiError('timeout')), timeoutMs);
      this.waiting.set(uri, resolve);
    });
    answer.catch(() => {}); // falls schon das Schreiben scheitert
    try {
      const data = new TextEncoder().encode(JSON.stringify({ uri, seq: this.seq + 1, params }));
      for (const f of blufiFrames(data, () => ++this.seq)) await this.ch.write(f);
      return await answer;
    } finally {
      clearTimeout(timer);
      this.waiting.delete(uri);
    }
  }

  private async status(): Promise<{ ssid?: string; ip_addr?: string; serverUrl?: string }> {
    const p = (await this.request('/query_status', {}, 5000)).params;
    return typeof p === 'object' && p !== null ? p : {};
  }

  /** Name des hinterlegten WLANs, `null` wenn keins hinterlegt ist. */
  async current(): Promise<string | null> {
    return (await this.status()).ssid?.trim() || null;
  }

  /** Löscht die Zugangsdaten im Gerät und fragt nach, ob sie wirklich weg sind. */
  async forget(): Promise<void> {
    // Bleibt die Quittung aus, entscheidet trotzdem die Nachfrage.
    const r = await this.request('/delete_wifi', {}, 8000).catch((e: unknown) => {
      if (e instanceof WifiError) return null;
      throw e;
    });
    if (r?.result) throw new WifiError('rejected');
    let answered = false;
    for (let i = 0; i < 5; i++) {
      await this.wait(2000);
      const s = await this.status().catch(() => null);
      if (!s) continue;
      answered = true;
      if (!s.ssid?.trim() && (!s.ip_addr || s.ip_addr === '0.0.0.0')) return;
    }
    throw new WifiError(answered ? 'notRemoved' : 'timeout');
  }

  /** Sichtbare Netze, stärkstes zuerst, jedes nur einmal. */
  async scan(): Promise<WifiNetwork[]> {
    const { params } = await this.request('/query_wifi', {}, 20_000);
    const best = new Map<string, WifiNetwork>();
    for (const n of Array.isArray(params) ? params as { ssid?: unknown; rssi?: unknown; auth?: unknown }[] : []) {
      if (typeof n.ssid !== 'string' || !n.ssid) continue;
      const net = { ssid: n.ssid, rssi: Number(n.rssi ?? -100), auth: Number(n.auth ?? 3), security: securityOf(Number(n.auth ?? 3)) };
      if ((best.get(net.ssid)?.rssi ?? -Infinity) < net.rssi) best.set(net.ssid, net);
    }
    return [...best.values()].sort((a, b) => b.rssi - a.rssi);
  }

  /** Sendet neue Zugangsdaten und wartet, bis das Gerät im neuen Netz eine Adresse hat. */
  async join(n: { ssid: string; password: string; security: WifiSecurity; auth?: number }): Promise<void> {
    const { serverUrl } = await this.status().catch(() => ({ serverUrl: undefined }));
    const r = await this.request('/config_wifi', {
      ssid: n.ssid, auth: n.auth ?? AUTH[n.security], pwd: n.security === 'open' ? '' : n.password,
      serverUrl: serverUrl || FACTORY_URL, serverIP: ' ', user_id: 'pentolino', app_id: 'pentolino', timestamp: String(Date.now()),
    });
    if (r.result !== 0) throw new WifiError('rejected');
    // Das Gerät verlässt erst das alte Netz. Ein altes „verbunden“ darf hier nicht zählen.
    await this.wait(4000);
    for (let i = 0; i < 12; i++) {
      const s = await this.status().catch(() => null);
      if (s?.ssid === n.ssid && s.ip_addr && s.ip_addr !== '0.0.0.0') return;
      await this.wait(3000);
    }
    throw new WifiError('notJoined');
  }
}
