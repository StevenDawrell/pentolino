import { useState } from 'preact/hooks';
import { sizeFor, type Recipe } from '@pentolino/recipe';
import { store } from '../store';

type C = 'thin' | 'perfect' | 'thick';
type T = 'bland' | 'perfect' | 'salty';

/** Zielgewicht beim Einkochen ±5 %: so lernt das Rezept die Konsistenz. */
function adjustReduce(r: Recipe, servings: number, c: C | null): { recipe: Recipe; g: number | null } {
  const cooked = sizeFor(r, servings);
  const idx = cooked.steps.findIndex((s) => s.type === 'reduce');
  const st = cooked.steps[idx];
  if (idx < 0 || !st || st.type !== 'reduce' || !st.target_g || !c || c === 'perfect') return { recipe: r, g: null };
  const g = Math.round(st.target_g * (c === 'thin' ? 0.95 : 1.05));
  const steps = cooked.steps.map((s, i) => (i === idx ? { ...st, target_g: g } : s));
  if (cooked.servings === r.servings) return { recipe: { ...r, steps }, g };
  return { recipe: { ...r, sizes: r.sizes!.map((x) => (x.servings === cooked.servings ? { ...x, steps } : x)) }, g };
}

export function Done() {
  const t = store.t;
  const [c, setC] = useState<C | null>(null);
  const [tt, setT] = useState<T | null>(null);
  const cur = store.current;
  const { recipe, g } = cur ? adjustReduce(cur.recipe, store.session?.servings ?? cur.recipe.servings, c) : { recipe: null, g: null };

  const learned: string[] = [];
  if (c === 'thin' && g) learned.push(t('done.learn.thin', { g }));
  if (c === 'thick' && g) learned.push(t('done.learn.thick', { g }));
  if (tt === 'bland') learned.push(t('done.learn.bland'));
  if (tt === 'salty') learned.push(t('done.learn.salty'));
  if (c === 'perfect' && tt === 'perfect') learned.push(t('done.learn.perfect'));

  const save = () => {
    if (cur && recipe) {
      store.saveLibrary(store.state.library.map((e) => (e.id === cur.id ? { ...e, recipe, addedAt: Date.now(), rating: { consistency: c ?? undefined, taste: tt ?? undefined } } : e)));
    }
    if (tt === 'bland' || tt === 'salty') {
      const adj = Math.max(-0.3, Math.min(0.3, store.state.settings.saltAdj + (tt === 'bland' ? 0.1 : -0.1)));
      store.settings({ saltAdj: Math.round(adj * 10) / 10 });
    }
    store.endCooking();
  };

  const chip = (on: boolean) => `chip${on ? ' on' : ''}`;
  return (
    <div class="single">
      <section class="card now">
        <button type="button" class="ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => void store.stepBack()}>‹ {t('cook.back')}</button>
        <p class="what">{t('done.title')}</p>
        <span class="sub">{t('done.sub')}</span>
        <div class="sect" style={{ width: '100%' }}>
          <span class="lbl">{t('done.consistency')}</span>
          <div class="row" style={{ justifyContent: 'center' }}>
            {(['thin', 'perfect', 'thick'] as C[]).map((k) => (
              <button type="button" class={chip(c === k)} aria-pressed={c === k} onClick={() => setC(k)}>
                {t(k === 'thin' ? 'done.tooThin' : k === 'thick' ? 'done.tooThick' : 'done.perfect')}
              </button>
            ))}
          </div>
        </div>
        <div class="sect" style={{ width: '100%' }}>
          <span class="lbl">{t('done.taste')}</span>
          <div class="row" style={{ justifyContent: 'center' }}>
            {(['bland', 'perfect', 'salty'] as T[]).map((k) => (
              <button type="button" class={chip(tt === k)} aria-pressed={tt === k} onClick={() => setT(k)}>
                {t(k === 'bland' ? 'done.bland' : k === 'salty' ? 'done.salty' : 'done.perfect')}
              </button>
            ))}
          </div>
        </div>
        {learned.length > 0 && (
          <div class="learned" role="status"><b>{t('done.learned')}</b>{learned.map((m) => <span>{m}</span>)}</div>
        )}
        <div class="dock">
          <button type="button" class="go" onClick={save}>{t('done.save')}</button>
        </div>
      </section>
    </div>
  );
}
