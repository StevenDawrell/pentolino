import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { withSource } from '@pentolino/recipe';
import { goTo } from '../goto';
import { sharedLink, sharedText, SHORTCUTS, type Shared } from '../links';
import { PAGE_LINE, SHOW_STEPS } from '../page-script';
import { store } from '../store';

interface PentolinoPlugin {
  addListener(event: 'shared', fn: (e: Shared) => void): Promise<PluginListenerHandle>;
  addListener(event: 'go', fn: (e: { to: string }) => void): Promise<PluginListenerHandle>;
  /** Schnellzugriffe am App-Symbol, in dieser Reihenfolge. Ersetzt die bisherigen. */
  setShortcuts(o: { items: { id: string; label: string }[] }): Promise<void>;
  /** Zeigt die Seite an. Der Text kommt erst zurück, wenn jemand auf „übernehmen“ tippt. */
  readPage(o: { url: string; prepare: string; take: string; cancel: string }): Promise<{ text: string | null }>;
}
const native = registerPlugin<PentolinoPlugin>('Pentolino');

/** Die Rezeptdaten hängt das Skript unten an die Seite. So stehen sie mit im Text, den die App danach liest. */
const PREPARE = `(()=>{${SHOW_STEPS};const p=document.createElement('pre');p.textContent=${PAGE_LINE};document.body.append(p)})()`;

export async function resolveText(text: string): Promise<string | null> {
  const url = sharedLink(text);
  if (!url) return text;
  const page = await native.readPage({ url, prepare: PREPARE, take: store.t('rec.page.take'), cancel: store.t('wlan.cancel') });
  return page.text && withSource(page.text, url);
}

/** Die Aufschriften folgen der Sprache der App, nicht der des Handys. */
function publishShortcuts(): void {
  const items = Object.entries(SHORTCUTS).map(([id, key]) => ({ id, label: store.t(key) }));
  void native.setShortcuts({ items }).catch(() => {}); // manche Startbildschirme kennen keine
}

export function onLaunch(take: (text: string) => void): void {
  void native.addListener('shared', (e) => {
    const text = sharedText(e);
    if (text) take(text);
  });
  void native.addListener('go', (e) => goTo(e.to));
  let shown = store.state.settings.locale;
  publishShortcuts();
  store.subscribe(() => {
    if (store.state.settings.locale === shown) return;
    shown = store.state.settings.locale;
    publishShortcuts();
  });
}
