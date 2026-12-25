import type { Theme } from './store';

/** Die Browserleiste nimmt die Farbe der Kopfzeile auf. */
export function tintSystemBars(_theme: Theme): void {
  const top = document.querySelector('.top');
  if (top) document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(top).backgroundColor);
}
