import { withGear } from '@pentolino/recipe';
import { store, useStore } from '../store';
import { estimateMinutes } from '../recipeInfo';
import { Hero } from '../ui/Hero';
import { IconAdd, IconAi, IconManual } from '../ui/icons';
import { InstallItem } from '../ui/Install';
import { Resume } from '../ui/Resume';
import { showPage } from './Recipes';

export function Home() {
  const s = useStore();
  const t = store.t;
  const cur = store.current;
  return (
    <div class="home">
      {s.saved ? <Resume saved={s.saved} /> : cur && (
        <Hero label={t('home.suggestion')} title={cur.recipe.title} meta={[
          `${estimateMinutes(cur.recipe)} min`,
          t('home.servings', { n: cur.recipe.servings }),
          t('home.steps', { n: withGear(cur.recipe).steps.length }),
        ]}>
          <button type="button" class="go" onClick={() => store.openRecipe(cur.id)}>{t('home.cook')}</button>
        </Hero>
      )}
      <section class="fast">
        <h2>{t('home.quick')}</h2>
        <div class="list">
          <button type="button" class="item" onClick={() => store.set({ tab: 'ai' })}>
            <span class="n"><IconAi /></span>
            <span class="t"><b>{t('home.quick.ai')}</b><br /><span class="sub">{t('home.quick.aiSub')}</span></span>
          </button>
          <button type="button" class="item" onClick={() => store.set({ tab: 'manual' })}>
            <span class="n"><IconManual /></span>
            <span class="t"><b>{t('home.quick.manual')}</b><br /><span class="sub">{t('home.quick.manualSub')}</span></span>
          </button>
          <button type="button" class="item" onClick={() => { showPage('import'); store.set({ tab: 'recipes' }); }}>
            <span class="n"><IconAdd /></span>
            <span class="t"><b>{t('home.quick.import')}</b><br /><span class="sub">{t('home.quick.importSub')}</span></span>
          </button>
          <InstallItem />
        </div>
      </section>
      <section class="mine">
        <h2>{t('rec.library')}</h2>
        <div class="tiles">
          {s.library.slice(0, 6).map((e) => (
            <button type="button" class="tile" onClick={() => store.openRecipe(e.id)}>
              <b>{e.recipe.title}</b>
              <span class="sub">{estimateMinutes(e.recipe)} min</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
