import { sharedLink } from './links';
import { store } from './store';

/** Geteiltes und Schnellzugriffe: in der Web-App über den Service Worker (pwa.ts), in der Android-App über native/incoming.ts. */
export function onLaunch(_take: (text: string) => void): void {}

/** Eine Webseite darf keine andere lesen. Kommt nur ein Link, sagt die App, wie es trotzdem geht. */
export async function resolveText(text: string): Promise<string | null> {
  if (!sharedLink(text)) return text;
  store.toast(store.t('rec.linkOnly'), 9000);
  return '';
}
