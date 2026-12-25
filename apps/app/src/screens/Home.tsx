import { store, useStore } from '../store';
import { estimateMinutes } from '../recipeInfo';
import { InstallItem } from '../ui/Install';
import { Resume } from '../ui/Resume';
import { showPage } from './Recipes';

export function Home() {
  const s = useStore();
  const t = store.t;
  const cur = store.current;
  return (
    <div class="grid2">
      {s.saved ? <Resume saved={s.saved} /> : cur && (
        <section class="hero">
          <span class="lbl">{t('home.suggestion')}</span>
          <p class="what">{cur.recipe.title}</p>
          <span class="sub">{t('home.meta', { min: estimateMinutes(cur.recipe), servings: cur.recipe.servings, steps: cur.recipe.steps.length })}</span>
          <button type="button" class="go" onClick={() => store.openRecipe(cur.id)}>{t('home.cook')}</button>
        </section>
      )}
      <section class="card">
        <h2>{t('home.quick')}</h2>
        <div class="list">
          {(!s.status.connected || s.status.transport === 'sim') && (
            <button type="button" class="item" onClick={() => store.askConnect()}>
              <span class="n">⌁</span>
              <span class="t"><b>{t('home.quick.connect')}</b><br /><span class="sub">{t('home.quick.connectSub')}</span></span>
            </button>
          )}
          <InstallItem />
          <button type="button" class="item" onClick={() => store.set({ tab: 'ai' })}>
            <span class="n">✦</span>
            <span class="t"><b>{t('home.quick.ai')}</b><br /><span class="sub">{t('home.quick.aiSub')}</span></span>
          </button>
          <button type="button" class="item" onClick={() => store.set({ tab: 'manual' })}>
            <span class="n">≡</span>
            <span class="t"><b>{t('home.quick.manual')}</b><br /><span class="sub">{t('home.quick.manualSub')}</span></span>
          </button>
          <button type="button" class="item" onClick={() => { showPage('import'); store.set({ tab: 'recipes' }); }}>
            <span class="n">+</span>
            <span class="t"><b>{t('home.quick.import')}</b><br /><span class="sub">{t('home.quick.importSub')}</span></span>
          </button>
        </div>
      </section>
      <section class="card wide-card tall">
        <h2>{t('rec.library')}</h2>
        <div class="tiles">
          {s.library.slice(0, 6).map((e) => (
            <button type="button" class="tile" onClick={() => store.openRecipe(e.id)}>
              <span class="lbl">{t('rec.meta', { servings: e.recipe.servings, steps: e.recipe.steps.length })}</span>
              <b>{e.recipe.title}</b>
              <span class="sub">{estimateMinutes(e.recipe)} min</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
