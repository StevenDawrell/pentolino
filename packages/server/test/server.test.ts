import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { SimLink, WlanLink, type DeviceStatus } from '@pentolino/device';
import { startServer, type ServerHandle } from '../src/index';

const key = 'geheim & sicher';
let handle: ServerHandle | null = null;
afterEach(async () => {
  await handle?.close();
  handle = null;
});

async function setup(o: { heartbeatMs?: number } = {}) {
  const sim = new SimLink({ autoTick: false });
  await sim.connect();
  handle = await startServer(sim, { port: 0, key, ...o });
  return { sim, url: (k: string) => `ws://127.0.0.1:${handle!.port}/?key=${encodeURIComponent(k)}` };
}
const until = (link: WlanLink, ok: (s: DeviceStatus) => boolean) => vi.waitFor(() => expect(ok(link.status)).toBe(true));

describe('Lokaler Server (end-to-end über echtes WebSocket)', () => {
  it('spiegelt Status und führt Befehle am Simulator aus', async () => {
    const { url } = await setup();
    const link = new WlanLink({ url: url(key), autoReconnect: false });
    await link.connect();
    await until(link, (s) => s.connected);
    expect(link.info).toMatchObject({ model: 'SMCC 1100 A1' });
    expect(await link.send({ kind: 'set', temp_c: 80, speed: 3, time_s: 120 })).toEqual({ ok: true });
    await until(link, (s) => s.targetTempC === 80);
    await link.disconnect();
    expect(link.status.connected).toBe(false);
  });

  it('lässt ohne richtigen Schlüssel niemanden ans Gerät', async () => {
    const { url } = await setup();
    for (const bad of [url(''), url('falsch'), url(key).split('?')[0]!]) {
      const link = new WlanLink({ url: bad, autoReconnect: false });
      await link.connect();
      expect(await link.send({ kind: 'start' })).toEqual({ ok: false, reason: 'not_connected' });
    }
    await expect(startServer(new SimLink({ autoTick: false }), { port: 0, key: '' })).rejects.toThrow();
  });

  it('übersteht Unsinn und zu große Nachrichten', async () => {
    const { sim, url } = await setup();
    const ws = new WebSocket(url(key));
    await new Promise((r) => ws.once('open', r));
    const results: unknown[] = [];
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'result') results.push(m); });
    for (const x of ['kein json', 'null', '{"t":"cmd"}', '{"t":"cmd","id":1,"cmd":{"kind":"set","temp_c":"150"}}', '{"t":"cmd","id":2,"cmd":{"kind":"explode"}}']) ws.send(x);
    await vi.waitFor(() => expect(results).toEqual([
      { t: 'result', id: 1, result: { ok: false, reason: 'out_of_range' } },
      { t: 'result', id: 2, result: { ok: false, reason: 'invalid' } },
    ]));
    expect(sim.status.targetTempC).toBeNull();
    const closed = new Promise((r) => ws.once('close', r));
    ws.send('x'.repeat(5000));
    await closed;
    const link = new WlanLink({ url: url(key), autoReconnect: false });
    await link.connect();
    await until(link, (s) => s.connected);
    await link.disconnect();
  });

  it('trennt Gegenstellen, die nicht mehr antworten', async () => {
    const { url } = await setup({ heartbeatMs: 30 });
    const ws = new WebSocket(url(key), { autoPong: false });
    await new Promise((r) => ws.once('close', r));
  });
});
