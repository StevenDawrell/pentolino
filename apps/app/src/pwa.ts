import { platform } from './access';
import { sharedText, type Shared } from './links';
import { showPage } from './screens/Recipes';
import { store } from './store';

/**
 * Pentolino als installierte Web-App: läuft ohne Netz, nimmt Geteiltes an, öffnet Schnellzugriffe
 * und hält sich selbst aktuell. Die Gegenseite steht in sw.js, die Ziele in manifest.webmanifest.
 */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
interface Launch { go: string; shared?: Shared }

const HOUR = 3_600_000;
let prompt: InstallPrompt | null = null;

export const installed = (): boolean =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Zeigt die Installationsfrage des Browsers. Jede darf nur einmal benutzt werden. */
export async function install(): Promise<void> {
  const p = prompt;
  if (!p) return;
  prompt = null;
  await p.prompt();
  await p.userChoice;
  store.set({ install: null });
}

/** Bittet den Browser, die Rezepte auch bei vollem Speicher zu behalten. */
const keep = () => void navigator.storage?.persist?.().catch(() => {});

/** Nichts offen, was beim Neuladen verloren ginge. Die Verbindungshilfe zählt nicht, sie kommt von selbst wieder. */
function idle(): boolean {
  const s = store.state;
  return s.tab === 'cook' && s.screen === 'home' && !store.session && !s.status.connected && !s.restore && !s.access;
}

/** Cache Storage überlebt den Wechsel vom Service Worker zur frisch geladenen Seite. */
async function takeShared(): Promise<Shared> {
  const hit = await caches.match('./shared');
  await caches.delete('pentolino.shared');
  return hit ? ((await hit.json()) as Shared) : {};
}

/** iOS zeigt beim Start nur dann ein Startbild, wenn es genau so groß ist wie der Bildschirm. Also malen wir es hier. */
function drawSplash(): void {
  const icon = new Image();
  icon.onload = () => {
    const { width: w, height: h } = screen;
    for (const [x, y, side] of [[w, h, 'portrait'], [h, w, 'landscape']] as const) {
      const c = document.createElement('canvas');
      c.width = x * devicePixelRatio;
      c.height = y * devicePixelRatio;
      const g = c.getContext('2d');
      if (!g) return;
      const size = Math.min(c.width, c.height) * 0.32;
      g.fillStyle = '#121417';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(icon, (c.width - size) / 2, (c.height - size) / 2, size, size);
      const link = document.createElement('link');
      link.rel = 'apple-touch-startup-image';
      link.media = `(orientation: ${side})`;
      link.href = c.toDataURL();
      document.head.append(link);
    }
  };
  icon.src = 'icon-512.png';
}

/** Neue Version: still laden, sobald die App verdeckt ist und nichts offen ist. Beim Kochen nie. */
function stayCurrent(reg: ServiceWorkerRegistration): void {
  let fresh = false;
  let checked = Date.now();
  let had = !!navigator.serviceWorker.controller;
  const reload = () => { if (fresh && document.hidden && idle()) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    fresh = had; // beim allerersten Mal ist nichts neu
    had = true;
    reload();
  });
  document.addEventListener('visibilitychange', () => {
    reload();
    // Auf dem Handy bleibt die App oft tagelang offen, dann sieht der Browser von selbst nicht nach.
    if (document.hidden || Date.now() - checked < HOUR) return;
    checked = Date.now();
    void reg.update().catch(() => {});
  });
}

export function startPwa(take: (text: string) => void): void {
  const goTo: Record<string, () => void> = {
    manual: () => store.set({ tab: 'manual' }),
    ai: () => store.set({ tab: 'ai' }),
    shop: () => { showPage('shop'); store.set({ tab: 'recipes' }); },
    import: () => { showPage('import'); store.set({ tab: 'recipes' }); },
  };
  const launch = ({ go, shared }: Launch) => {
    if (go === 'shared') {
      const text = sharedText(shared ?? {});
      if (text) take(text);
      return;
    }
    if (!goTo[go]) return; // „start“: einfach da sein
    store.set({ guide: false });
    goTo[go]();
  };

  const url = new URL(location.href);
  const go = url.searchParams.get('go');
  if (go) {
    url.searchParams.delete('go');
    history.replaceState(null, '', url); // sonst ginge es bei jedem Neuladen wieder dorthin
    if (go === 'shared') void takeShared().then((shared) => launch({ go, shared }));
    else launch({ go });
  }

  // Die App ist schon offen, und jemand startet sie noch einmal oder teilt etwas: ohne Neuladen übernehmen.
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<Launch>) => {
    const mine = installed();
    e.ports[0]?.postMessage(mine);
    if (mine) launch(e.data);
  });
  navigator.serviceWorker.startMessages();
  void navigator.serviceWorker.register('./sw.js').then(stayCurrent, () => {});

  if (installed()) return keep();
  const before = store.state.library;
  const off = store.subscribe(() => {
    if (store.state.library === before) return;
    off();
    keep();
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // Pentolino zeigt dafür einen eigenen Eintrag
    prompt = e as InstallPrompt;
    store.set({ install: 'prompt' });
  });
  window.addEventListener('appinstalled', () => {
    store.set({ install: null });
    keep();
  });
  if (platform() === 'ios') {
    store.set({ install: 'ios' });
    drawSplash();
  }
}
