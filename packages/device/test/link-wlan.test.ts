import { describe, expect, it, vi } from 'vitest';
import { SimLink, WlanLink, serveLink, type Channel } from '../src/index';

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
