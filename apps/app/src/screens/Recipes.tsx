import { useState } from 'preact/hooks';
import good from '../../../../examples/kuerbis-ingwer-suppe.json';
import bad from '../../../../examples/fehlerhaft.json';
import { estimateMinutes } from '../recipeInfo';
import { paste, shareBrief } from '../share';
import { store, useStore } from '../store';
import { IssueList } from '../ui/IssueList';
import { useImport } from '../ui/useImport';

export function Recipes() {
  const s = useStore();
  const t = store.t;
  const [text, setText] = useState('');
  const imp = useImport();

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const txt = await f.text();
    setText(txt);
    imp.check(txt);
  };
  const fromClipboard = async () => {
    const txt = await paste();
    if (txt) { setText(txt); imp.check(txt); }
  };
  const example = (o: unknown) => {
    const txt = JSON.stringify(o, null, 2);
    setText(txt);
    imp.check(txt);
  };
  const remove = (id: string) => store.saveLibrary(s.library.filter((e) => e.id !== id));

  return (
    <div class="grid2">
      <section class="card">
        <h2>{t('rec.library')}</h2>
        {!s.library.length && <p class="sub">{t('rec.empty')}</p>}
        <div class="list">
          {s.library.map((e) => (
            <div class="item">
              <div class="thumb" aria-hidden="true">{e.recipe.title.slice(0, 1)}</div>
              <div class="txt">
                <b>{e.recipe.title}</b>
                <span>{t('rec.meta', { servings: String(e.recipe.servings), steps: String(e.recipe.steps.length) })} · ~{estimateMinutes(e.recipe)} min</span>
              </div>
              <button type="button" class="ghost small" onClick={() => store.openRecipe(e.id)}>{t('rec.cook')}</button>
              {e.id !== 'example-kuerbis' && (
                <button type="button" class="ghost small" aria-label={`${t('rec.delete')}: ${e.recipe.title}`} onClick={() => remove(e.id)}>✕</button>
              )}
            </div>
          ))}
        </div>
      </section>
      <section class="card">
        <h2>{t('rec.import')}</h2>
        <p class="sub">{t('rec.importSub')}</p>
        <textarea class="json" rows={9} value={text} spellcheck={false} aria-label={t('rec.import')}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <div class="row" style={{ marginTop: '10px' }}>
          <button type="button" class="go small" disabled={!text.trim()} onClick={() => imp.check(text)}>{t('rec.check')}</button>
          <button type="button" class="ghost small" onClick={() => void fromClipboard()}>{t('rec.paste')}</button>
          <label class="ghost small filebtn">{t('rec.file')}<input type="file" accept=".json,.txt,.md,application/json,text/plain" onChange={(e) => void onFile(e)} /></label>
        </div>
        <div class="row" style={{ marginTop: '8px' }}>
          <button type="button" class="chip" onClick={() => example(good)}>{t('rec.exampleGood')}</button>
          <button type="button" class="chip" onClick={() => example(bad)}>{t('rec.exampleBad')}</button>
        </div>
        <ImportResult imp={imp} />
      </section>
    </div>
  );
}

export function ImportResult({ imp }: { imp: ReturnType<typeof useImport> }) {
  const t = store.t;
  const c = imp.checked;
  if (!c) return null;
  if (c.noJson || !c.result) return <div class="err-list" role="status"><div class="err">{t('rec.noJson')}</div></div>;
  const r = c.result;
  return (
    <>
      <IssueList result={r} repaired={c.repaired} />
      <div class="row" style={{ marginTop: '10px' }}>
        {r.ok && <button type="button" class="go" onClick={imp.take}>{t('rec.take')}</button>}
        {(!r.ok || r.warnings.length > 0) && (
          <button type="button" class="ghost" onClick={() => void shareBrief(imp.fixBrief(), 'mijote-fix.md', t('ai.shareText')).then((o) => o === 'copied' && store.toast(t('ai.copied')))}>
            {t('rec.fixBrief')}
          </button>
        )}
      </div>
    </>
  );
}
