import { store } from '../store';
import type { SavedCook } from '../resume';

/** Angebot auf der Startseite, wenn das Handy die App mitten im Kochen geschlossen hat. */
export function Resume({ saved }: { saved: SavedCook }) {
  const t = store.t;
  const n = saved.progress.index + 1;
  return (
    <section class="hero" aria-labelledby="resume-t">
      <h2 id="resume-t">{t('resume.title')}{saved.demo && ` (${t('resume.demo')})`}</h2>
      <p class="what">{saved.recipe.title}</p>
      <span class="sub">{t('resume.sub', { time: store.i18n.clock(saved.at), n, total: saved.recipe.steps.length })}</span>
      <span class="sub">{t('resume.pot')}</span>
      <div class="row">
        <button type="button" class="go" onClick={() => void store.resumeCooking()}>{t('resume.go', { n })}</button>
        <button type="button" class="ghost" onClick={() => store.dropSaved()}>{t('resume.drop')}</button>
      </div>
    </section>
  );
}
