import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { withSource } from '@pentolino/recipe';
import { store } from '../store';

interface PentolinoPlugin {
  addListener(event: 'shared', fn: (e: { text: string }) => void): Promise<PluginListenerHandle>;
  /** Zeigt die Seite an. Der Text kommt erst zurück, wenn jemand auf „übernehmen“ tippt. */
  readPage(o: { url: string; prepare: string; take: string; cancel: string }): Promise<{ text: string | null }>;
}
const native = registerPlugin<PentolinoPlugin>('Pentolino');

/** Wählt wie das Lesezeichen die genauere Ansicht „Schritte“, falls es sie gibt. */
const PREPARE = `(()=>{const b=[...document.querySelectorAll('button,a,span,div,p,label')].filter(e=>!e.children.length&&e.textContent.trim()==='Schritte').pop();if(b)b.click()})()`;

/** Browser teilen meist Titel und Link. Steht mehr da, ist es schon das Rezept selbst. */
export function sharedLink(text: string): string | null {
  const url = /https:\/\/[^\s"<>]+/.exec(text)?.[0];
  return url && text.replace(url, '').trim().length < 300 ? url : null;
}

export async function resolveText(text: string): Promise<string | null> {
  const url = sharedLink(text);
  if (!url) return text;
  const page = await native.readPage({ url, prepare: PREPARE, take: store.t('rec.page.take'), cancel: store.t('wlan.cancel') });
  return page.text && withSource(page.text, url);
}

export function onShared(fn: (text: string) => void): void {
  void native.addListener('shared', (e) => fn(e.text));
}
