import type { ImportItem } from '@pentolino/recipe';
import { store } from '../store';

/** Ergebnis der Prüfung, übersetzt. Wird beim Import und bei KI-Antworten gezeigt. */
export function IssueList({ item: { result, repaired, notes, fromPage } }: { item: ImportItem }) {
  const t = store.t;
  const i = store.i18n;
  const head = !result.ok ? t('rec.bad', { n: result.errors.length }) : result.warnings.length || notes.length ? t('rec.okWarn') : t('rec.ok');
  return (
    <div class="err-list" role="status">
      <div class={result.ok ? 'ok' : 'err'} style={{ marginBottom: '6px' }}>{head}</div>
      {result.recipe && !result.warnings.some((w) => w.code.startsWith('ingredient.')) && result.recipe.ingredients.length > 0 && <div class="msg">✓ {t('rec.complete', { n: result.recipe.ingredients.length })}</div>}
      {fromPage && <div class="msg">✓ {t('rec.fromPage')}</div>}
      {repaired && <div class="msg warn">{t('rec.repaired')}</div>}
      {notes.map((n) => <div class="msg warn">ℹ {i.importNote(n)}</div>)}
      {result.errors.map((e) => (
        <div class="msg err">✕ {e.path && <code>{e.path}</code>}{i.issue(e)}</div>
      ))}
      {result.warnings.map((w) => (
        <div class="msg warn">! {w.path && <code>{w.path}</code>}{i.issue(w)}</div>
      ))}
    </div>
  );
}
