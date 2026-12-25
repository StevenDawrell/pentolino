import { useEffect, useState } from 'preact/hooks';
import good from '../../../../examples/kuerbis-ingwer-suppe.json';
import sample from '../../../../examples/kartoffel-lauch-suppe.txt?raw';
import bad from '../../../../examples/fehlerhaft.json';
import { importRecipes, isBackup, sourceUrl } from '@pentolino/recipe';
import { bookmarklet } from '../bookmarklet';
import { estimateMinutes } from '../recipeInfo';
import { resolveText } from '../incoming';
import { paste, shareBrief } from '../share';
import { store, useStore } from '../store';
import { IssueList } from '../ui/IssueList';
import { Seg } from '../ui/Seg';
import { Shopping } from '../ui/Shopping';
import { useImport } from '../ui/useImport';

type Page = 'library' | 'shop' | 'import';
let lastPage: Page = 'library';
let mounted: ((p: Page) => void) | null = null;
/** Wählt den Unterreiter von außen, auch wenn „Rezepte“ schon offen ist. */
export const showPage = (p: Page) => { lastPage = p; mounted?.(p); };

export function Recipes() {
  const s = useStore();
  const t = store.t;
  const [text, setText] = useState('');
  const imp = useImport();
  const [page, setPageState] = useState<Page>(lastPage);
  const setPage = (p: Page) => { lastPage = p; setPageState(p); };
  useEffect(() => { mounted = setPageState; return () => { mounted = null; }; }, []);

  /** Ein Link wird in der Android-App erst zur Seite, im Browser sagt `resolveText`, wie es geht. */
  const read = async (input: string) => {
    if (isBackup(input)) return store.openBackup(input);
    const txt = await resolveText(input);
    if (!txt) return;
    setText(txt);
    imp.check(txt);
  };
  useEffect(() => {
    if (!s.incoming) return;
    setPage('import');
    setText(s.incoming);
    imp.check(s.incoming);
    store.set({ incoming: null });
  }, [s.incoming]);

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const txt = await f.text();
    if (isBackup(txt)) return store.openBackup(txt);
    setText(txt);
    imp.check(txt);
  };
  const fromClipboard = async () => {
    const txt = await paste();
    if (!txt?.trim()) return store.toast(t('rec.pasteFail'), 6000);
    await read(txt);
  };
  const example = (txt: string) => {
    setText(txt);
    imp.check(txt);
  };
  /** Holt die Seite neu. Im Browser geht das nur von Hand, dort führt der Link zur Quelle. */
  const refresh = async (url: string) => {
    const txt = await resolveText(url);
    if (!txt) return;
    const [item, ...more] = importRecipes(txt);
    if (!item?.result.recipe || more.length) return store.toast(t('rec.updateFailed'), 6000);
    store.addRecipes([item.result.recipe]);
    store.toast(t('rec.updated'));
  };
  const remove = (id: string) => store.saveLibrary(s.library.filter((e) => e.id !== id));

  return (
    <div class="grid2 paged">
      <Seg narrow label={t('nav.recipes')} value={page} onChange={setPage} options={[
        { id: 'library', label: t('rec.tab.library') },
        { id: 'shop', label: t('shop.tab') },
        { id: 'import', label: t('rec.tab.import') },
      ]} />
      <section class={`card pg${page === 'library' ? ' sel' : ''}`}>
        <h2 class="wide-only">{t('rec.library')}</h2>
        {!s.library.length && <p class="sub">{t('rec.empty')}</p>}
        <div class="list libs">
          {s.library.map((e) => (
            <div class="item lib">
              <div class="thumb" aria-hidden="true">{e.recipe.title.slice(0, 1)}</div>
              <div class="txt">
                <b>{e.recipe.title}</b>
                <span>{t('rec.meta', { servings: String(e.recipe.servings), steps: String(e.recipe.steps.length) })} · ~{estimateMinutes(e.recipe)} min</span>
              </div>
              <div class="acts">
              {sourceUrl(e.recipe) && (import.meta.env.MODE === 'android'
                ? <button type="button" class="ghost small" aria-label={`${t('rec.update')}: ${e.recipe.title}`} title={t('rec.update')} onClick={() => void refresh(sourceUrl(e.recipe)!)}>↻</button>
                : <a class="ghost small" href={sourceUrl(e.recipe)!} target="_blank" rel="noreferrer" aria-label={`${t('rec.openSource')}: ${e.recipe.title}`} title={t('rec.openSource')}>↗</a>)}
              <button type="button" class="ghost small cook" onClick={() => store.openRecipe(e.id)}>{t('rec.cook')}</button>
              {e.id !== 'example-kuerbis' && (
                <button type="button" class="ghost small" aria-label={`${t('rec.delete')}: ${e.recipe.title}`} onClick={() => remove(e.id)}>✕</button>
              )}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section class={`card pg shopcard${page === 'shop' ? ' sel' : ''}`}><Shopping /></section>
      <section class={`card pg impcard${page === 'import' ? ' sel' : ''}`}>
        <h2>{t('rec.import')}</h2>
        <p class="sub">{t('rec.importSub')}</p>
        <div class="row">
          <button type="button" class="go small" onClick={() => void fromClipboard()}>{t('rec.paste')}</button>
          <label class="ghost small filebtn">{t('rec.file')}<input type="file" accept=".json,.txt,.md,.html,.htm,application/json,text/plain,text/html" onChange={(e) => void onFile(e)} /></label>
        </div>
        <details class="how" open={!imp.items}>
          <summary>{t('rec.how')}</summary>
          <div class="how-ways">
            {import.meta.env.MODE === 'android' && (
              <div>
                <b>{t('rec.how.share')}</b>
                <ol><li>{t('rec.how.c1')}</li><li>{t('rec.how.s2')}</li><li>{t('rec.how.s3')}</li><li>{t('rec.how.last')}</li></ol>
              </div>
            )}
            <div>
              <b>{t('rec.how.copy')}</b>
              <ol><li>{t('rec.how.c1')}</li><li>{t('rec.how.c2')}</li><li>{t('rec.how.c3')}</li><li>{t('rec.how.last')}</li></ol>
            </div>
            <div class="how-pc" hidden={import.meta.env.MODE === 'android'}>
              <b>{t('rec.how.mark')}</b>
              <ol>
                <li>{t('rec.how.m1')}</li>
                <li><a class="chip" href={bookmarklet(t('rec.bookmarkDone'))} onClick={(e) => { e.preventDefault(); store.toast(t('rec.how.drag'), 6000); }}>{t('rec.bookmark')}</a> {t('rec.how.m2')}</li>
                <li>{t('rec.how.m3')}</li>
                <li>{t('rec.how.c3')}</li>
              </ol>
            </div>
          </div>
        </details>
        <textarea class="json" rows={6} value={text} spellcheck={false} aria-label={t('rec.import')}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <div class="row" style={{ marginTop: '10px' }}>
          <button type="button" class="ghost small" disabled={!text.trim()} onClick={() => void read(text)}>{t('rec.check')}</button>
        </div>
        <div class="row" style={{ marginTop: '8px' }}>
          <button type="button" class="chip" onClick={() => example(sample)}>{t('rec.exampleText')}</button>
          <button type="button" class="chip" onClick={() => example(JSON.stringify(good, null, 2))}>{t('rec.exampleGood')}</button>
          <button type="button" class="chip" onClick={() => example(JSON.stringify(bad, null, 2))}>{t('rec.exampleBad')}</button>
        </div>
        <ImportResult imp={imp} onEdit={setText} />
      </section>
    </div>
  );
}

export function ImportResult({ imp, onEdit }: { imp: ReturnType<typeof useImport>; onEdit: (json: string) => void }) {
  const t = store.t;
  const { items, cookable } = imp;
  if (!items) return null;
  if (!items.length) return <div class="err-list" role="status"><div class="err">{t(imp.broken ? 'rec.brokenJson' : 'rec.noJson')}</div></div>;
  const many = items.length > 1;
  return (
    <>
      {many && <p class="sub" role="status">{t('rec.found', { n: items.length, ok: cookable.length })}</p>}
      {items.map((item) => {
        const { ok, recipe, errors, warnings } = item.result;
        const edit = <button type="button" class="ghost small" onClick={() => onEdit(item.json)}>{t('rec.edit')}</button>;
        const take = ok && <button type="button" class={many ? 'go small' : 'go'} onClick={() => imp.take(item)}>{t('rec.take')}</button>;
        // Fehlende Werte kennt auch die KI nicht, sie würde sie erfinden.
        const fix = (!ok || warnings.length > 0) && errors[0]?.code !== 'values.missing' && (
          <button type="button" class={many ? 'ghost small' : 'ghost'} onClick={() => void shareBrief(imp.fixBrief(item), 'pentolino-fix.txt', t('ai.shareText')).then((o) => (o === 'copied' || o === 'failed') && store.toast(t(o === 'copied' ? 'ai.copied' : 'ai.shareFail'), 6000))}>
            {t('rec.fixBrief')}
          </button>
        );
        const info = (
          <>
            {recipe && <b>{recipe.title}</b>}
            {recipe && <p class="sub">{t('rec.meta', { servings: recipe.servings, steps: recipe.steps.length })}</p>}
            <IssueList item={item} />
          </>
        );
        // Bei nur einem Rezept klebt der Hauptknopf unten; dafür darf ihn kein eigener Rahmen umschließen.
        return many
          ? <div class="sect">{info}<div class="row">{take}{edit}{fix}</div></div>
          : <>{info}<div class="row">{edit}</div><div class="dock">{take}{fix}</div></>;
      })}
      {many && cookable.length > 1 && <div class="dock"><button type="button" class="go" onClick={imp.saveAll}>{t('rec.saveAll', { n: cookable.length })}</button></div>}
    </>
  );
}
