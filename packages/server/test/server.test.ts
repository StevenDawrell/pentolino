import { afterEach, describe, expect, it } from 'vitest';
import { SimLink, WlanLink } from '@pentolino/device';
import { startServer, type ServerHandle } from '../src/index';

let handle: ServerHandle | null = null;
afterEach(async () => {
  await handle?.close();
  handle = null;
});

describe('Lokaler Server (end-to-end über echtes WebSocket)', () => {
  it('spiegelt Status und führt Befehle am Simulator aus', async () => {
    const sim = new SimLink({ autoTick: false });
    await sim.connect();
    handle = await startServer(sim, 0);

    const link = new WlanLink({ url: `ws://localhost:${handle.port}`, autoReconnect: false });
    await link.connect();
    await new Promise((r) => setTimeout(r, 50));

    expect(link.status.connected).toBe(true);
    expect(link.info).toMatchObject({ model: 'SMCC 1100 A1' });

    const r = await link.send({ kind: 'set', temp_c: 80, speed: 3, time_s: 120 });
    expect(r).toEqual({ ok: true });
    await new Promise((r) => setTimeout(r, 50));
    expect(link.status.targetTempC).toBe(80);

    await link.disconnect();
  });
});
