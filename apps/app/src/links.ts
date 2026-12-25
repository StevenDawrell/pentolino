import type { MessageKey } from '@pentolino/i18n';
import { withSource } from '@pentolino/recipe';

/** Schnellzugriffe am App-Symbol: Ziel und Aufschrift. Die Web-App nennt dieselben in manifest.webmanifest. */
export const SHORTCUTS = {
  shop: 'shop.title',
  manual: 'home.quick.manual',
  import: 'home.quick.import',
  ai: 'nav.ai',
} as const satisfies Record<string, MessageKey>;

/** Die Datenschutzerklärung im Projekt, auf Deutsch oder Englisch. */
export const privacyUrl = (lang: string): string =>
  `https://github.com/StevenDawrell/pentolino/blob/main/docs/${lang.startsWith('de') ? 'DATENSCHUTZ.md' : 'PRIVACY.en.md'}`;

/** Browser teilen meist Titel und Link. Steht mehr da, ist es schon das Rezept selbst. */
export function sharedLink(text: string): string | null {
  const url = /https:\/\/[^\s"<>]+/.exec(text)?.[0];
  return url && text.replace(url, '').trim().length < 300 ? url : null;
}

/** Was eine andere App über „Teilen“ gibt: an die Web-App (manifest.webmanifest, sw.js) oder die Android-App (PentolinoPlugin). */
export interface Shared { title?: string; text?: string; url?: string; files?: string[] }

/** Macht daraus einen Text für den Import. Eine Datei ist immer das Rezept selbst, der Text dazu nur Begleitung. */
export function sharedText({ title = '', text = '', url = '', files = [] }: Shared): string {
  if (files.length) return files.join('\n\n');
  if (!url || text.includes(url)) return text || title;
  return text.trim() ? withSource(text, url) : url;
}
