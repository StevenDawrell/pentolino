import { shoppingList, type ShoppingItem } from '@pentolino/recipe';
import { copy, shareText } from '../share';
import { store, useStore } from '../store';

/** Einkaufsliste aus mehreren Rezepten. Die Mengen rechnen mit den Portionen mit. */
export function Shopping() {
  const s = useStore();
  const t = store.t;
  const i = store.i18n;
  const { recipes, done } = s.basket;
  const picks = recipes.flatMap(({ id, servings }) => {
    const e = s.library.find((x) => x.id === id);
    return e ? [{ id, servings, recipe: e.recipe }] : [];
  });
  const items = shoppingList(picks, i.locale.code);
  const left = s.library.filter((e) => !recipes.some((r) => r.id === e.id));
  const amount = (g: ShoppingItem) => g.amounts.map((a) => i.amount(a.amount, a.unit)).join(' + ');
  const open = items.filter((g) => !done.includes(g.key));
  const tick = (key: string) => store.setBasket({ done: done.includes(key) ? done.filter((k) => k !== key) : [...done, key] });
  const text = () => [t('shop.title'), ...open.map((g) => `- ${[amount(g), g.name].filter(Boolean).join(' ')}`)].join('\n');
  const share = async () => {
    const o = await shareText(text(), t('shop.title'));
    if (o === 'copied') store.toast(t('shop.copied'));
    if (o === 'failed') store.toast(t('ai.shareFail'), 6000);
  };

  return (
    <>
      <h2 class="wide-only">{t('shop.title')}</h2>
      {!picks.length && <p class="sub">{t('shop.empty')}</p>}
      <div class="list libs">
        {picks.map(({ id, servings, recipe }) => (
          <div class="item lib">
            <div class="txt"><b>{recipe.title}</b></div>
            <div class="acts">
              <span class="stepper" aria-label={t('over.servings')}>
                <button type="button" class="sq" aria-label="−" disabled={servings <= 1} onClick={() => store.putInBasket(id, servings - 1)}>−</button>
                <b>{servings}</b>
                <button type="button" class="sq" aria-label="+" disabled={servings >= 24} onClick={() => store.putInBasket(id, servings + 1)}>+</button>
              </span>
              <button type="button" class="ghost small" aria-label={`${t('shop.remove')}: ${recipe.title}`} onClick={() => store.putInBasket(id, 0)}>✕</button>
            </div>
          </div>
        ))}
      </div>
      {left.length > 0 && (
        <div class="sect">
          <span class="lbl">{t('shop.add')}</span>
          <div class="presets">{left.map((e) => <button type="button" class="chip" onClick={() => store.putInBasket(e.id, e.recipe.servings)}>＋ {e.recipe.title}</button>)}</div>
        </div>
      )}
      {items.length > 0 && (
        <>
          <div class="sect shop">
            <span class="lbl">{t('shop.open', { n: open.length, total: items.length })}</span>
            {[...open, ...items.filter((g) => done.includes(g.key))].map((g) => (
              <label key={g.key} class={`shop-item${done.includes(g.key) ? ' done' : ''}`}>
                <input type="checkbox" checked={done.includes(g.key)} onChange={() => tick(g.key)} />
                <span>{g.name}{picks.length > 1 && <small>{g.from.join(', ')}</small>}</span>
                <b>{amount(g)}</b>
              </label>
            ))}
          </div>
          <div class="dock">
            <button type="button" class="go" disabled={!open.length} onClick={() => void share()}>{t('shop.share')}</button>
            <button type="button" class="ghost" onClick={() => void copy(text()).then((ok) => store.toast(t(ok ? 'shop.copied' : 'ai.shareFail')))}>{t('shop.copy')}</button>
          </div>
        </>
      )}
    </>
  );
}
