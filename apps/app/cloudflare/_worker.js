/**
 * https://pentolino.pages.dev: reicht die Web-App durch, die GitHub Pages aus diesem Repo baut.
 * So gibt es nur eine Fassung, und hier ist nach einem Release nichts zu tun.
 * GitHub Pages kann keine eigenen Kopfzeilen setzen, deshalb kommen Sicherheit und Zwischenspeichern hier dazu.
 * Speichert nichts und zählt nichts.
 */
const SOURCE = 'https://stevendawrell.github.io/pentolino';

const HEADERS = {
  'content-security-policy': "frame-ancestors 'none'",
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'bluetooth=(self), clipboard-read=(self), clipboard-write=(self), screen-wake-lock=(self), web-share=(self), camera=(), geolocation=(), hid=(), microphone=(), payment=(), serial=(), usb=()',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};
/** Von der Quelle nur, was der Browser braucht. */
const KEEP = ['content-type', 'etag', 'last-modified'];
const YEAR = 31_536_000;

export default {
  /** @param {Request} req */
  async fetch(req) {
    const url = new URL(req.url);
    const home = () => new Response(null, { status: 303, headers: { ...HEADERS, location: '/' } });
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      // „Teilen“ beantwortet sonst der Service Worker. Fehlt er noch, wenigstens die App öffnen.
      return url.pathname === '/share' ? home() : new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD' } });
    }

    // Namen unter /assets/ enthalten einen Hash, ihr Inhalt ändert sich nie. Alles andere immer frisch, sonst bleibt eine alte Version hängen.
    const fixed = url.pathname.startsWith('/assets/');
    const ask = new Headers();
    for (const h of ['if-none-match', 'if-modified-since']) if (req.headers.has(h)) ask.set(h, req.headers.get(h));
    const res = await fetch(SOURCE + url.pathname, {
      method: req.method,
      headers: ask,
      redirect: 'manual',
      ...(fixed ? { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': YEAR, '300-599': -1 } } } : { cache: 'no-store' }),
    });
    if (res.status !== 200 && res.status !== 304) {
      if (res.status < 500 && req.headers.get('sec-fetch-mode') === 'navigate' && url.pathname !== '/') return home();
      return new Response(null, { status: res.status < 500 ? 404 : 502, headers: { ...HEADERS, 'cache-control': 'no-store' } });
    }

    const headers = new Headers(HEADERS);
    for (const h of KEEP) if (res.headers.has(h)) headers.set(h, res.headers.get(h));
    headers.set('cache-control', fixed ? `public, max-age=${YEAR}, immutable` : 'no-cache');
    return new Response(res.body, { status: res.status, headers });
  },
};
