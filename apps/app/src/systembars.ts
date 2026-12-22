import type { Theme } from './store';

/** Farbe der Browserleiste passend zum Design. */
export function tintSystemBars(_theme: Theme): void {
  const app = document.querySelector('.app');
  if (app) document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(app).backgroundColor);
}
