import { store } from '../store';
import type { SavedCook } from '../resume';
import { Hero } from './Hero';

/** Angebot auf der Startseite, wenn das Handy die App mitten im Kochen geschlossen hat. */
export function Resume({ saved }: { saved: SavedCook }) {
  const t = store.t;
  const n = saved.progress.index + 1;
  return (
    <Hero label={`${t('resume.title')}${saved.demo ? ` (${t('resume.demo')})` : ''}`} title={saved.recipe.title} meta={[
      t('cook.stepOf', { n, total: saved.recipe.steps.length }),
      t('resume.at', { time: store.i18n.clock(saved.at) }),
    ]}>
      <div class="again">
        <button type="button" class="go" onClick={() => void store.resumeCooking()}>{t('resume.go', { n })}</button>
        <button type="button" class="quiet" onClick={() => store.dropSaved()}>{t('resume.drop')}</button>
        <p>{t('resume.pot')}</p>
      </div>
    </Hero>
  );
}
