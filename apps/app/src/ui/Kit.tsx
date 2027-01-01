import type { ComponentChildren } from 'preact';
import { store } from '../store';
import { Stage, Still } from './Stage';

/** Der Dampfgaraufsatz in 3D: Schalen und Deckel setzen sich zusammen, mit dem Finger lässt er sich drehen. */
export function KitView({ children }: { children?: ComponentChildren }) {
  return (
    <div class="kit">
      <Stage view={{ kind: 'scene', scene: 'steamer-fill' }} label={store.t('kit.steamer')} instead={<Still scene="steamer-fill" />} />
      {children && <div class="kit-text">{children}</div>}
    </div>
  );
}

/** Steht vor dem Start, wenn laut Einstellungen der Dampfgaraufsatz fehlt. Kein Fenster, damit STOPP erreichbar bleibt. */
export function MissingKit() {
  const t = store.t;
  const own = () => { store.settings({ steamer: true }); void store.startCooking(true); };
  return (
    <div class="single">
      <section class="card missing" role="alert">
        <h2>{t('kit.title')}</h2>
        <KitView />
        <p>{t('kit.lead', { title: store.current?.recipe.title ?? '' })}</p>
        <button type="button" class="go" onClick={() => store.set({ screen: 'overview', tab: 'recipes' })}>{t('kit.other')}</button>
        <button type="button" class="ghost" onClick={own}>{t('kit.own')}</button>
        <button type="button" class="ghost" onClick={() => void store.startCooking(true)}>{t('kit.anyway')}</button>
      </section>
    </div>
  );
}
