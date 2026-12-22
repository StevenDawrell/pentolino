import { mergeLibrary } from '@pentolino/recipe';
import { useEffect, useRef, useState } from 'preact/hooks';
import { store, useStore } from '../store';

/** Zeigt vor dem Einspielen einer Sicherung, was passiert. Gelöscht wird nie etwas. */
export function Restore() {
  const s = useStore();
  const t = store.t;
  const [withSettings, setWithSettings] = useState(false);
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => main.current?.focus({ preventScroll: true }), []);
  const { backup, skipped } = s.restore!;
  const { added, updated } = mergeLibrary(s.library, backup.recipes);
  const day = new Date(backup.createdAt);
  return (
    <div class="gate" role="dialog" aria-modal="true" aria-labelledby="rs-t">
      <div class="gate-card">
        <h2 id="rs-t">{t('bak.title')}</h2>
        {!Number.isNaN(day.getTime()) && <p class="gate-lead">{t('bak.from', { date: day.toLocaleDateString(store.i18n.locale.code, { dateStyle: 'long' }) })}</p>}
        <div class="gate-fix">
          <p style={{ margin: 0 }}>{t('bak.summary', { added, updated, same: backup.recipes.length - added - updated })}</p>
          {skipped > 0 && <p class="gate-no">{t('bak.skipped', { n: skipped })}</p>}
          <p class="sub" style={{ margin: '8px 0 0' }}>{t('bak.keeps')}</p>
          {backup.settings && (
            <label class="row" style={{ marginTop: '12px', flexWrap: 'nowrap' }}>
              <input type="checkbox" class="switch" checked={withSettings} onChange={(e) => setWithSettings((e.target as HTMLInputElement).checked)} />
              <span>{t('bak.withSettings')}</span>
            </label>
          )}
        </div>
        <button ref={main} type="button" class="go" onClick={() => store.restoreBackup(withSettings)}>{t('bak.take')}</button>
        <button type="button" class="ghost" onClick={() => store.set({ restore: null })}>{t('wlan.cancel')}</button>
      </div>
    </div>
  );
}
