import { describe, expect, it } from 'vitest';
import { BlufiClient, BlufiReader, blufiFrames, bytesToHex, type BlufiChannel } from '../src/index';

const enc = (s: string) => new TextEncoder().encode(s);

/** Antwortet wie das gemessene Gerät: lange Antworten in Stücken zu 246 Byte mit Restlänge vorn. */
class FakeDevice implements BlufiChannel {
  onData?: (d: Uint8Array) => void;
  got: { uri: string; params: Record<string, unknown> }[] = [];
  reader = new BlufiReader();
  joined = '';
  good = 'geheim-123';
  async write(d: Uint8Array) {
    const m = this.reader.push(d) as { uri: string; params: Record<string, unknown> } | null;
    if (!m) return;
    this.got.push(m);
    const say = (uri: string, params: unknown, result = 0) => this.say(JSON.stringify({ uri, seq: 1, result, params }));
    if (m.uri === '/query_wifi') say(m.uri, Array.from({ length: 12 }, (_, i) => ({ ssid: i === 3 ? 'Küche' : `Netz ${i % 10}`, auth: [6, 4, 3, 0][i % 4], rssi: -90 + i })));
    if (m.uri === '/config_wifi') { if (m.params.pwd === this.good) this.joined = String(m.params.ssid); say(m.uri, {}); }
    if (m.uri === '/query_status') say(m.uri, this.joined ? { status: 5, ssid: this.joined, ip_addr: '10.0.0.7', serverUrl: 'https://werk.example/' } : { status: 2 });
  }
  say(s: string) {
    const b = enc(s);
    for (let at = 0; at < b.length;) {
      const rest = b.length - at;
      const more = rest > 246;
      const part = b.subarray(at, at + (more ? 244 : rest));
      const body = more ? [rest & 255, rest >> 8, ...part] : [...part];
      this.onData?.(Uint8Array.from([0x4d, more ? 0x10 : 0, 0, body.length, ...body]));
      at += part.length;
    }
  }
}
const client = (d: FakeDevice) => new BlufiClient(d, async () => {});

describe('BluFi', () => {
  it('baut denselben Rahmen, den das Gerät beantwortet hat', () => {
    const [f] = blufiFrames(enc('{"uri":"/query_status","seq":1,"params":{}}'), () => 1);
    expect(bytesToHex(f!).toLowerCase()).toBe('4d02012b7b22757269223a222f71756572795f737461747573222c22736571223a312c22706172616d73223a7b7d7ddee7');
  });

  it('teilt lange Nachrichten und setzt sie wieder zusammen', () => {
    const text = JSON.stringify({ uri: '/x', params: 'ä'.repeat(300) });
    let n = 0;
    const frames = blufiFrames(enc(text), () => ++n);
    expect(frames.length).toBeGreaterThan(2);
    expect(frames.every((f) => f.length <= 250)).toBe(true);
    const r = new BlufiReader();
    expect(frames.map((f) => r.push(f)).at(-1)).toEqual(JSON.parse(text));
  });

  it('liest die Netzliste: stärkstes zuerst, ohne Doppelte, Umlaute heil', async () => {
    const nets = await client(new FakeDevice()).scan();
    expect(nets).toHaveLength(10);
    expect(nets[0]).toMatchObject({ ssid: 'Netz 1', rssi: -79, security: 'open' });
    expect(nets.map((x) => x.ssid)).toContain('Küche');
  });

  it('meldet Erfolg erst, wenn das Gerät im neuen Netz ist, und lässt die Herstelleradresse stehen', async () => {
    const d = new FakeDevice();
    d.joined = 'Altes Netz';
    await client(d).join({ ssid: 'Küche', password: 'geheim-123', security: 'wpa3', auth: 7 });
    expect(d.got.find((m) => m.uri === '/config_wifi')!.params).toMatchObject({ ssid: 'Küche', auth: 7, serverUrl: 'https://werk.example/' });
  });

  it('erkennt ein falsches Passwort', async () => {
    const d = new FakeDevice();
    d.joined = 'Altes Netz';
    await expect(client(d).join({ ssid: 'Küche', password: 'falsch-123', security: 'wpa2' })).rejects.toMatchObject({ reason: 'notJoined' });
  });

  it('schreibt kein Passwort in Fehlermeldungen', async () => {
    const e = await client(new FakeDevice()).join({ ssid: 'X', password: 'falsch-123', security: 'wpa2' }).catch((x: Error) => x);
    expect(String(e) + JSON.stringify(e)).not.toContain('falsch-123');
  });
});
