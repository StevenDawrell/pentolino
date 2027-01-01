import { fillMass, LIMITS, maxServings, needsSteamer, scaleIngredients, sizeFor, sizesOf, steamLimit, withGear } from '@pentolino/recipe';
import { useEffect } from 'preact/hooks';
import { store, useStore } from '../store';
import { estimateMinutes } from '../recipeInfo';
import { PlusMinus } from '../ui/Hold';
import { KitView } from '../ui/Kit';
import { loadStage } from '../stage';

export function Overview() {
  const s = useStore();
  const t = store.t;
  const i = store.i18n;
  const cur = store.current;
  // Schon hier laden, damit beim Kochen das erste 3D-Bild gleich da ist.
  useEffect(loadStage, []);
  if (!cur) return null;
  const r = withGear(sizeFor(cur.recipe, s.servings));
  const max = maxServings(cur.recipe);
  const sizes = sizesOf(cur.recipe);
  const grams = fillMass(cur.recipe, s.servings);
  const list = [...scaleIngredients(r, s.servings).values()];
  return (
    <div class="grid2">
      <section class="card">
        <span class="lbl">{t('over.before')}</span>
        <p class="what" style={{ margin: '8px 0' }}>{r.title}</p>
        <div class="row">
          <span class="sen">≈ {estimateMinutes(r)} min</span>
          <span class="sen">{t('rec.meta', { servings: s.servings, steps: r.steps.length })}</span>
        </div>
        <div class="sect" style={{ marginTop: '12px' }}>
          <span class="lbl">{t('over.servings')}</span>
          <div class="row">
            <PlusMinus name={t('over.servings')} value={s.servings} min={s.servings <= 1} max={s.servings >= max}
              step={(d) => store.set({ servings: Math.max(1, Math.min(max, s.servings + d)) })} />
          </div>
          {s.servings >= max && <div class="hint">{t(max === steamLimit(cur.recipe) && max < LIMITS.servingsMax ? 'over.maxSteam' : 'over.maxHint', { n: max })}</div>}
          {grams > LIMITS.fillMaxG && <div class="hint">{t('over.full', { g: i.num(grams) })}</div>}
          {!sizes.includes(s.servings) && <div class="hint blue">{t('over.converted', { list: sizes.join(', ') })}</div>}
        </div>
        {store.lacksKit(r) && <div class="hint">{t('kit.need')} {t('kit.missing')}</div>}
        <p class="sub ready">{t('over.emptyBowl')} {t('over.stay')}</p>
        {r.notes && (
          <details class="legal"><summary>{t('over.notes')}</summary><p style={{ whiteSpace: 'pre-line' }}>{r.notes}</p></details>
        )}
        <div class="dock">
          <button type="button" class="go" onClick={() => void store.startCooking()}>{t('over.go')}</button>
          <button type="button" class="ghost" onClick={() => { store.putInBasket(cur.id, s.servings); store.toast(t('shop.added')); }}>{t('shop.put')}</button>
        </div>
      </section>
      <section class="card">
        <h2>{t('over.standBy')}</h2>
        {needsSteamer(r) && <KitView><b>{t('kit.steamer')}</b><span class="sub">{t('kit.hot')}</span></KitView>}
        <div class="list">
          {list.map((g) => (
            <div class="item" style={{ minHeight: '46px' }}>
              <span class="t">{g.name}{g.note && <><br /><span class="sub">{g.note}</span></>}</span>
              <b>{i.amount(g.scaled, g.unit)}</b>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
