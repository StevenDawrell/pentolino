import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error reines JavaScript, läuft so bei Cloudflare
import worker from '../cloudflare/_worker.js';
import { createI18n } from '@pentolino/i18n';
import { sharedLink, sharedText, SHORTCUTS } from '../src/links';

const file = (path: string) => new URL(path, import.meta.url);

describe('Geteiltes', () => {
  it('erkennt einen Link mit Titel, aber kein Rezept mit Link', () => {
    expect(sharedLink('Suppe https://example.org/suppe')).toBe('https://example.org/suppe');
    expect(sharedLink('https://example.org/suppe')).toBe('https://example.org/suppe');
    expect(sharedLink(`${'Zutaten und Schritte. '.repeat(20)} https://example.org/suppe`)).toBeNull();
    expect(sharedLink('nur Text')).toBeNull();
  });

  it('setzt die Felder des Teilen-Menüs zusammen', () => {
    expect(sharedText({ files: ['{"a":1}'], text: 'Mein Rezept' })).toBe('{"a":1}');
    expect(sharedText({ title: 'Suppe', text: 'https://example.org/s' })).toBe('https://example.org/s');
    expect(sharedText({ title: 'Suppe', url: 'https://example.org/s' })).toBe('https://example.org/s');
    expect(sharedText({ text: 'Rezept', url: 'https://example.org/s' })).toContain('Rezept');
    expect(sharedText({})).toBe('');
  });
});

describe('Manifest', () => {
  const manifest = JSON.parse(readFileSync(file('../public/manifest.webmanifest'), 'utf8'));

  it('nennt nur Bilder, die es gibt, in der richtigen Größe', () => {
    const all = [
      ...manifest.icons.map((i: { src: string }) => ({ ...i, at: `../public/${i.src}` })),
      ...manifest.screenshots.map((i: { src: string }) => ({ ...i, at: `../../../docs/media/${i.src.split('/').pop()}` })),
    ];
    for (const i of all) {
      expect(existsSync(file(i.at)), i.src).toBe(true);
      if (i.type !== 'image/png') continue;
      const png = readFileSync(file(i.at));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.src).toBe(i.sizes);
    }
  });

  it('nennt dieselben Schnellzugriffe wie die Android-App', () => {
    const { t } = createI18n('de');
    const web = manifest.shortcuts.map((s: { name: string; url: string }) => [new URL(s.url, 'https://x').searchParams.get('go'), s.name]);
    expect(web).toEqual(Object.entries(SHORTCUTS).map(([id, key]) => [id, t(key)]));
  });

  it('nimmt beim Teilen dieselben Dateiarten an wie die Android-App', () => {
    const android = readFileSync(file('../android/app/src/main/AndroidManifest.xml'), 'utf8');
    const accept: string[] = manifest.share_target.params.files[0].accept;
    expect([...android.matchAll(/android:mimeType="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(accept.filter((a) => a.includes('/')).sort());
  });
});

describe('Cloudflare', () => {
  const source = vi.fn<(url: string, init: { cf?: unknown; cache?: string; headers: Headers }) => Promise<Response>>();
  vi.stubGlobal('fetch', source);
  afterEach(() => source.mockReset());
  const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request(`https://pentolino.pages.dev${path}`, init)) as Promise<Response>;
  const page = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html', etag: '"1"', 'x-github-request-id': 'geheim', 'cache-control': 'max-age=600' } });

  it('reicht die Startseite frisch und mit Sicherheitskopf durch', async () => {
    source.mockResolvedValue(page());
    const res = await call('/?go=start');
    expect(source.mock.calls[0]![0]).toBe('https://stevendawrell.github.io/pentolino/');
    expect(source.mock.calls[0]![1].cache).toBe('no-store');
    expect(await res.text()).toBe('<!doctype html>');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('etag')).toBe('"1"');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('permissions-policy')).toContain('bluetooth=(self)');
    expect(res.headers.has('x-github-request-id')).toBe(false);
  });

  it('gibt keine Kopfzeilen des Besuchers weiter, nur die Frage nach Neuem', async () => {
    source.mockResolvedValue(new Response(null, { status: 304 }));
    const res = await call('/sw.js', { headers: { 'if-none-match': '"1"', cookie: 'a=b', 'user-agent': 'x' } });
    expect(res.status).toBe(304);
    expect([...source.mock.calls[0]![1].headers.keys()]).toEqual(['if-none-match']);
  });

  it('merkt sich Dateien mit Hash im Namen', async () => {
    source.mockResolvedValue(new Response('js'));
    const res = await call('/assets/app-1.js');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(source.mock.calls[0]![1].cf).toBeTruthy();
  });

  it('fehlende Seite öffnet die App, fehlende Datei bleibt ein Fehler', async () => {
    source.mockImplementation(async () => new Response('404', { status: 404 }));
    const nav = await call('/gibtsnicht', { headers: { 'sec-fetch-mode': 'navigate' } });
    expect([nav.status, nav.headers.get('location')]).toEqual([303, '/']);
    const res = await call('/assets/alt.js');
    expect([res.status, res.headers.get('cache-control')]).toEqual([404, 'no-store']);
    expect((await call('/', { headers: { 'sec-fetch-mode': 'navigate' } })).status).toBe(404);
  });

  it('Teilen ohne Service Worker öffnet die App, anderes Schreiben ist verboten', async () => {
    expect((await call('/share', { method: 'POST', body: 'x' })).headers.get('location')).toBe('/');
    expect((await call('/', { method: 'POST', body: 'x' })).status).toBe(405);
    expect(source).not.toHaveBeenCalled();
  });
});
