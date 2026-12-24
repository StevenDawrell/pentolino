import type { SHORTCUTS } from './links';
import { showPage } from './screens/Recipes';
import { store } from './store';

const TARGETS: Record<keyof typeof SHORTCUTS, () => void> = {
  shop: () => { showPage('shop'); store.set({ tab: 'recipes' }); },
  manual: () => store.set({ tab: 'manual' }),
  import: () => { showPage('import'); store.set({ tab: 'recipes' }); },
  ai: () => store.set({ tab: 'ai' }),
};

/** Öffnet das Ziel eines Schnellzugriffs. Unbekanntes (auch „start“ der Web-App) heißt: einfach da sein. */
export function goTo(to: string): void {
  if (!Object.hasOwn(TARGETS, to)) return;
  store.set({ guide: false });
  TARGETS[to as keyof typeof TARGETS]();
}
