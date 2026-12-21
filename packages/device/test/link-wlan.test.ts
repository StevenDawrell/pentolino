import { describe, expect, it, vi } from 'vitest';
import { SimLink, WlanLink, checkCommand, normalizeServerUrl, offlineStatus, parseServerMessage, serveLink, type Channel } from '../src/index';

/**
 * Zwei verbundene Attrappen-Kanäle (Client-Ende, Server-Ende), die sich
 * gegenseitig die Nachrichten zustellen. So lässt sich die ganze WLAN-Strecke
 * ohne echtes Netz testen.
 */
function pair(): { client: Channel; server: Channel; openClient: () => void } {
  const client: Channel = { send: (d) => queueMicrotask(() => server.onmessage?.(d)), close: () => client.onclose?.() };
  const server: Channel = { send: (d) => queueMicrotask(() => client.onmessage?.(d)), close: () => server.onclose?.() };
  return { client, server, openClient: () => client.onopen?.() };
}

describe('WlanLink', () => {
  it('meldet erst nach dem Öffnen verbunden und liefert Stammdaten', async () => {
    const { client, openClient } = pair();
    const link = new WlanLink({ channelFactory: () => client, autoReconnect: false });
    expect(link.info).toBeNull();
    const p = link.connect();
    openClient();
    await p;
    expect(link.info).toBeNull(); // noch keine info-Nachricht vom Server
  });

  it('spiegelt den Status des Simulators über die Draht-Strecke', async () => {
    const { client, server, openClient } = pair();
    const sim = new SimLink({ autoTick: false });
    await sim.connect();
    serveLink(sim, server); // Server-Seite: Simulator an den Kanal hängen

    const link = new WlanLink({ channelFactory: () => client, autoReconnect: false });
    const seen: boolean[] = [];
    link.subscribe((s) => seen.push(s.connected));
    const p = link.connect();
    openClient();
    await p;
    await new Promise((r) => setTimeout(r, 0));

    expect(link.info).toMatchObject({ transport: 'sim', model: 'SMCC 1100 A1' });
    expect(link.status.connected).toBe(true);
  });

  it('schickt Befehle zum Simulator und bekommt das Ergebnis zurück', async () => {
    const { client, server, openClient } = pair();
    const sim = new SimLink({ autoTick: false });
    await sim.connect();
    serveLink(sim, server);
    const link = new WlanLink({ channelFactory: () => client, autoReconnect: false });
    const p = link.connect();
    openClient();
    await p;
    await new Promise((r) => setTimeout(r, 0));

    const ok = await link.send({ kind: 'set', temp_c: 60, speed: 2, time_s: 300 });
    expect(ok).toEqual({ ok: true });
    const bad = await link.send({ kind: 'set', temp_c: 200 });
    expect(bad).toEqual({ ok: false, reason: 'out_of_range' });
    await new Promise((r) => setTimeout(r, 0));
    expect(link.status.targetTempC).toBe(60);
  });

  it('lehnt Befehle ohne Verbindung ab', async () => {
    const link = new WlanLink({ autoReconnect: false });
    expect(await link.send({ kind: 'stop' })).toEqual({ ok: false, reason: 'not_connected' });
  });

  it('meldet link_lost und löst offene Befehle auf, wenn der Kanal abbricht', async () => {
    const { client, server, openClient } = pair();
    const sim = new SimLink({ autoTick: false });
    await sim.connect();
    serveLink(sim, server);
    const link = new WlanLink({ channelFactory: () => client, autoReconnect: false });
    const p = link.connect();
    openClient();
    await p;
    await new Promise((r) => setTimeout(r, 0));
    expect(link.status.connected).toBe(true);

    client.onclose?.();
    expect(link.status.connected).toBe(false);
    expect(link.status.error).toBe('link_lost');
    expect(await link.send({ kind: 'stop' })).toEqual({ ok: false, reason: 'not_connected' });
  });

  it('verbindet nach einem Abbruch automatisch neu', async () => {
    let made = 0;
    const channels: Channel[] = [];
    const factory = () => {
      made++;
      const ch: Channel = { send: () => {}, close: () => ch.onclose?.() };
      channels.push(ch);
      return ch;
    };
    vi.useFakeTimers();
    const link = new WlanLink({ channelFactory: factory, autoReconnect: true });
    void link.connect();
    channels[0]!.onopen?.();
    channels[0]!.onclose?.(); // Abbruch
    await vi.advanceTimersByTimeAsync(600);
    expect(made).toBe(2);
    vi.useRealTimers();
    void link.disconnect();
  });
});

describe('WlanLink: schlechte Leitungen', () => {
  const fake = () => {
    const made: Channel[] = [];
    return { made, factory: () => { const ch: Channel = { send: () => {}, close: () => {} }; made.push(ch); return ch; } };
  };
  const status = JSON.stringify({ t: 'status', status: { ...offlineStatus(), connected: true } });

  it('ignoriert, was ein abgelöster Kanal noch meldet', async () => {
    const { made, factory } = fake();
    const link = new WlanLink({ channelFactory: factory, autoReconnect: false });
    void link.connect();
    made[0]!.onclose?.();
    void link.connect();
    made[1]!.onopen?.();
    made[1]!.onmessage?.(status);
    made[0]!.onclose?.(); // verspätet
    expect(link.status.connected).toBe(true);
    await link.disconnect();
  });

  it('öffnet bei doppeltem connect() nur einen Kanal', async () => {
    const { made, factory } = fake();
    const link = new WlanLink({ channelFactory: factory, autoReconnect: false });
    void link.connect();
    void link.connect();
    expect(made).toHaveLength(1);
    await link.disconnect();
  });

  it('erkennt eine tote Leitung und meldet unbeantwortete Befehle', async () => {
    vi.useFakeTimers();
    try {
      const { made, factory } = fake();
      const link = new WlanLink({ channelFactory: factory, autoReconnect: false, staleMs: 15_000, commandTimeoutMs: 5000 });
      void link.connect();
      made[0]!.onopen?.();
      made[0]!.onmessage?.(status);
      const r = link.send({ kind: 'stop' });
      await vi.advanceTimersByTimeAsync(5000);
      expect(await r).toEqual({ ok: false, reason: 'timeout' });
      expect(link.status.connected).toBe(true);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(link.status).toMatchObject({ connected: false, error: 'link_lost' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('stürzt bei ungültiger Adresse nicht ab', async () => {
    const link = new WlanLink({ url: 'kein url' });
    await link.connect();
    expect(link.status.connected).toBe(false);
  });
});

describe('Prüfung an der Grenze zum Netz', () => {
  it('lässt nur gültige Befehle durch', () => {
    for (const kind of ['tare', 'start', 'pause', 'stop']) expect(checkCommand({ kind })).toBeNull();
    expect(checkCommand({ kind: 'set', temp_c: null, speed: 0, time_s: 0, reverse: true, mode: 'steam' })).toBeNull();
    for (const bad of [{ temp_c: 131 }, { temp_c: NaN }, { speed: 1.5 }, { speed: 11 }, { time_s: -1 }, { time_s: Infinity }]) expect(checkCommand({ kind: 'set', ...bad })).toBe('out_of_range');
    for (const bad of [null, 'stop', {}, { kind: 'set', mode: 'x' }, { kind: 'set', reverse: 1 }]) expect(checkCommand(bad)).toBe('invalid');
    expect(checkCommand({ kind: 'turbo' })).toBe('out_of_range');
  });

  it('ändert bei einem abgelehnten Befehl gar nichts', async () => {
    const sim = new SimLink({ autoTick: false });
    await sim.connect();
    expect((await sim.send({ kind: 'set', temp_c: 100, speed: 99 })).ok).toBe(false);
    expect(sim.status.targetTempC).toBeNull();
  });

  it('verwirft unvollständige Servernachrichten', () => {
    for (const bad of ['', '[]', '{"t":"status","status":{}}', '{"t":"result","id":"1","result":{"ok":true}}', '{"t":"info"}']) expect(parseServerMessage(bad)).toBeNull();
  });

  it('macht aus Eingaben brauchbare Adressen', () => {
    expect(normalizeServerUrl(' 192.168.0.5:8787/?key=ab ')).toBe('ws://192.168.0.5:8787/?key=ab');
    expect(normalizeServerUrl('wss://pentolino.lan#x')).toBe('wss://pentolino.lan/');
    for (const bad of ['', 'http://x', 'ws://', 'a b']) expect(normalizeServerUrl(bad)).toBeNull();
  });
});
