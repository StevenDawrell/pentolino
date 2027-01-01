import { blankRecipe, findRecipes, importRecipes, sourceUrl, toEditable, withGear, type RecipeFilter } from '@pentolino/recipe';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isDirty, newDraft, type Draft } from '../draft';
import { resolveText } from '../incoming';
import { estimateMinutes } from '../recipeInfo';
import { EXAMPLE_ID, store, useStore, type LibraryEntry } from '../store';
import { IconAi, IconEdit, IconStar } from './icons';

/** Bis hierhin überblickt man die Liste ohne Suche. */
const FEW = 5;
const TIMES = [30, 60];

/** Dieses Jahr ohne Jahreszahl, am Handy ist die Zeile sonst zu lang. */
const day = (ms: number) => {
  const d = new Date(ms);
  const old = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(store.i18n.locale.code, { day: 'numeric', month: 'short', ...(old && { year: 'numeric' as const }) });
};
/** Filter und Stelle in der Liste bleiben, solange die App offen ist. */
let lastFilter: RecipeFilter = {};
let lastScroll = 0;

export function Library({ onEdit }: { onEdit: (d: Draft) => void }) {
  const s = useStore();
  const t = store.t;
  const root = useRef<HTMLDivElement>(null);
  const [filter, setFilterState] = useState(lastFilter);
  const setFilter = (p: RecipeFilter) => { lastFilter = { ...filter, ...p }; setFilterState(lastFilter); };
  useEffect(() => { if (lastScroll) root.current?.closest('.main')?.scrollTo(0, lastScroll); lastScroll = 0; }, []);

  const many = s.library.length > FEW;
  const f = many ? filter : {};
  const active = !!(f.query?.trim() || f.favorites || f.cooked || f.maxMinutes);
  const { list, similar } = findRecipes(s.library, f, estimateMinutes);

  const open = (d: Draft) => { lastScroll = root.current?.closest('.main')?.scrollTop ?? 0; onEdit(d); };
  const edit = (e: LibraryEntry) => {
    const recipe = toEditable(e.recipe)!;
    // Das Beispiel kommt immer aus der App und wäre beim nächsten Start wieder das alte.
    if (e.id === EXAMPLE_ID) open(newDraft(null, { ...recipe, title: t('ed.copyOf', { title: recipe.title }) }, true, { kind: 'copy' }));
    else open(newDraft(e.id, recipe, true));
  };
  const blank = () => open(newDraft(null, blankRecipe(store.i18n.locale.code), true));
  /** Holt die Seite neu. Im Browser geht das nur von Hand, dort führt der Link zur Quelle. */
  const refresh = async (url: string) => {
    const txt = await resolveText(url);
    if (!txt) return;
    const [item, ...more] = importRecipes(txt);
    if (!item?.result.recipe || more.length) return store.toast(t('rec.updateFailed'), 6000);
    const [entry] = store.addRecipes([item.result.recipe]);
    // Blieb eine eigene Fassung stehen, hat das schon addRecipes gesagt.
    if (s.library.some((e) => e.id === entry!.id)) store.toast(t('rec.updated'));
  };
  const remove = (id: string) => store.saveLibrary(s.library.filter((e) => e.id !== id));
  const chip = (on: boolean, label: string, p: RecipeFilter) => <button type="button" class={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setFilter(p)}>{label}</button>;
  const draft = s.draft && isDirty(s.draft) ? s.draft : null;

  return (
    <div ref={root}>
      <div class="lib-top">
        <h2 class="wide-only">{t('rec.library')}</h2>
        <button type="button" class="ghost small" onClick={blank}>＋ {t('ed.titleNew')}</button>
      </div>
      {draft && (
        <div class="hint row lib-draft">
          <span class="grow">{t('ed.unsaved', { name: draft.recipe.title.trim() || t('ed.titleNew') })}</span>
          <button type="button" class="ghost small" onClick={() => open(draft)}>{t('ed.resume')}</button>
        </div>
      )}
      {many && (
        <div class="lib-find" role="search">
          <div class="row">
            <input type="search" class="field" value={f.query ?? ''} placeholder={t('lib.search')} aria-label={t('lib.search')} autocomplete="off" enterkeyhint="search"
              onInput={(e) => setFilter({ query: (e.target as HTMLInputElement).value })} />
            {/* Ein Filter ohne einen einzigen Treffer hilft niemandem. */}
            {(f.favorites || s.library.some((e) => e.favorite)) && (
              <button type="button" class={`star${f.favorites ? ' on' : ''}`} aria-pressed={!!f.favorites} aria-label={t('lib.favorites')} title={t('lib.favorites')} onClick={() => setFilter({ favorites: !f.favorites })}><IconStar /></button>
            )}
          </div>
          <div class="presets">
            {(f.cooked || s.library.some((e) => e.cookedAt)) && chip(!!f.cooked, t('lib.cooked'), { cooked: !f.cooked })}
            {TIMES.map((n) => chip(f.maxMinutes === n, t('lib.upTo', { min: n }), { maxMinutes: f.maxMinutes === n ? null : n }))}
          </div>
          <p class="sub" role="status">{!active ? '' : !list.length ? t('lib.none') : similar ? t('lib.similar') : t('lib.hits', { n: list.length, total: s.library.length })}</p>
          {active && !list.length && <button type="button" class="ghost small" onClick={() => setFilter({ query: '', favorites: false, cooked: false, maxMinutes: null })}>{t('lib.reset')}</button>}
        </div>
      )}
      {!s.library.length && <p class="sub">{t('rec.empty')}</p>}
      <div class="list libs">
        {list.map((e) => {
          const { title, servings, steps } = withGear(e.recipe);
          const url = sourceUrl(e.recipe);
          return (
            <div key={e.id} class="item lib">
              <div class="thumb" aria-hidden="true">{title.slice(0, 1)}</div>
              <div class="txt">
                <b>{title}</b>
                <span>{t('rec.meta', { servings: String(servings), steps: String(steps.length) })} · ~{estimateMinutes(e.recipe)} min</span>
                {!!e.cookedAt && <span>{t('lib.cookedOn', { date: day(e.cookedAt) })}</span>}
              </div>
              <button type="button" class={`star${e.favorite ? ' on' : ''}`} aria-pressed={!!e.favorite} aria-label={`${t('lib.favorite')}: ${title}`} title={t('lib.favorite')} onClick={() => store.mark(e.id, { favorite: !e.favorite || undefined })}><IconStar /></button>
              <div class="acts">
                <button type="button" class="ghost small edit" aria-label={`${t('ed.open')}: ${title}`} title={t('ed.open')} onClick={() => edit(e)}><IconEdit /><span>{t('ed.open')}</span></button>
                <button type="button" class="ghost small pic" aria-label={`${t('ai.rewrite.open')}: ${title}`} title={t('ai.rewrite.open')} onClick={() => store.set({ tab: 'ai', rewrite: e.id })}><IconAi /></button>
                {url && (import.meta.env.MODE === 'android'
                  ? <button type="button" class="ghost small pic" aria-label={`${t('rec.update')}: ${title}`} title={t('rec.update')} onClick={() => void refresh(url)}>↻</button>
                  : <a class="ghost small pic" href={url} target="_blank" rel="noreferrer" aria-label={`${t('rec.openSource')}: ${title}`} title={t('rec.openSource')}>↗</a>)}
                <button type="button" class="ghost small cook" onClick={() => store.openRecipe(e.id)}>{t('rec.cook')}</button>
                {e.id !== EXAMPLE_ID && (
                  <button type="button" class="ghost small pic" aria-label={`${t('rec.delete')}: ${title}`} onClick={() => remove(e.id)}>✕</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
