import { withSource } from '@pentolino/recipe';

/** Browser teilen meist Titel und Link. Steht mehr da, ist es schon das Rezept selbst. */
export function sharedLink(text: string): string | null {
  const url = /https:\/\/[^\s"<>]+/.exec(text)?.[0];
  return url && text.replace(url, '').trim().length < 300 ? url : null;
}

/** Was eine andere App über „Teilen“ an die Web-App gibt (Felder aus manifest.webmanifest, gelesen in sw.js). */
export interface Shared { title?: string; text?: string; url?: string; files?: string[] }

/** Macht daraus einen Text für den Import. Eine Datei ist immer das Rezept selbst, der Text dazu nur Begleitung. */
export function sharedText({ title = '', text = '', url = '', files = [] }: Shared): string {
  if (files.length) return files.join('\n\n');
  if (!url || text.includes(url)) return text || title;
  return text.trim() ? withSource(text, url) : url;
}
