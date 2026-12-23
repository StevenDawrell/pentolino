// Offline zuerst: einmal geladen, läuft Pentolino ohne Netz. Neue Versionen holt der Browser im Hintergrund.
// __VERSION__ und __FILES__ füllt der Build (offline.ts): Jede Version bringt ihre Dateiliste und einen eigenen Speicher mit.
const CACHE = 'pentolino-__VERSION__';
const FILES = __FILES__;
/** Geteiltes wartet hier, bis die Seite offen ist (src/pwa.ts holt es ab). */
const SHARED = 'pentolino.shared';

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
      // Kam die Startseite noch von einer älteren Fassung, würde sie Dateien suchen, die es nicht mehr gibt. Dann später noch einmal.
      const page = await (await cache.match('./')).text();
      if (FILES.some((f) => /\/app-[^/]+\.(js|css)$/.test(f) && !page.includes(f.slice(2)))) {
        await caches.delete(CACHE);
        throw new Error('Startseite passt nicht zu dieser Version');
      }
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pentolino-') && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Tipp auf eine Meldung holt das offene Pentolino nach vorn.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => (all[0] ? all[0].focus() : self.clients.openWindow('./'))));
});

/** Übernimmt dieses Fenster den Start? Antwortet es nicht (z. B. eingefroren), gilt das als Nein. */
const ask = (client, launch) =>
  new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => done(e.data === true);
    setTimeout(done, 800, false);
    client.postMessage(launch, [port2]);
  });

/**
 * Start über Symbol, Schnellzugriff oder „Teilen“. Ist die App schon offen, bekommt sie nur eine Nachricht.
 * Die Antwort 204 lässt die Seite stehen, denn neu laden hieße: Kochen und Bluetooth weg.
 */
async function open(launch, load) {
  for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
    if (await ask(client, launch)) return new Response(null, { status: 204 });
  }
  return load();
}

async function share(req) {
  const form = await req.formData();
  const text = (name) => String(form.get(name) ?? '');
  const files = await Promise.all(form.getAll('files').filter((f) => typeof f !== 'string').map((f) => f.text()));
  const shared = { title: text('title'), text: text('text'), url: text('url'), files };
  return open({ go: 'shared', shared }, async () => {
    await (await caches.open(SHARED)).put('./shared', Response.json(shared));
    return Response.redirect('./?go=shared', 303);
  });
}

async function file(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    // Schriften für andere Alphabete stehen nicht in der Liste, bleiben nach dem ersten Mal aber auch da.
    if (res.ok && /\.woff2$/.test(new URL(req.url).pathname)) await cache.put(req, res.clone());
    return res;
  } catch (e) {
    if (req.mode === 'navigate') return Response.redirect('./', 302); // ohne Netz gibt es nur die App
    throw e;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === 'POST' && url.pathname === new URL('./share', self.location).pathname) {
    // Unlesbares nicht als Fehlerseite zeigen, dann eben nur die App öffnen.
    return e.respondWith(share(req).catch(() => Response.redirect('./', 303)));
  }
  if (req.method !== 'GET') return;
  const go = req.mode === 'navigate' && url.searchParams.get('go');
  e.respondWith(go && go !== 'shared' ? open({ go }, () => file(req)) : file(req));
});
