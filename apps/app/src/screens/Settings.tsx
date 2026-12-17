import { LOCALES } from '@mijote/i18n';
import { store, useStore, type Theme } from '../store';

const THEMES: Theme[] = ['dark', 'salbei', 'markt', 'apri'];
const SPEEDS = [1, 10, 30, 60];

export function SettingsScreen() {
  const s = useStore();
  const t = store.t;
  const st = s.settings;
  const salt = Math.round(st.saltAdj * 100);
  return (
    <div class="grid2">
      <section class="card">
        <div class="sect first">
          <label class="lbl" for="lang">{t('set.language')}</label>
          <select id="lang" class="field" value={st.locale} onChange={(e) => store.settings({ locale: (e.target as HTMLSelectElement).value })}>
            {LOCALES.map((l) => <option value={l.code}>{l.label}</option>)}
          </select>
        </div>
        <div class="sect">
          <span class="lbl">{t('set.theme')}</span>
          <div class="themes">
            {THEMES.map((th) => (
              <button type="button" class={`theme-chip t-${th}${st.theme === th ? ' on' : ''}`} aria-pressed={st.theme === th} onClick={() => store.settings({ theme: th })}>
                <span class="sw" aria-hidden="true"><i /><i /><i /></span>{t(`set.theme.${th}`)}
              </button>
            ))}
          </div>
        </div>
        <div class="sect">
          <label class="row" style={{ justifyContent: 'space-between' }}>
            <span class="lbl" style={{ margin: 0 }}>{t('set.voice')}</span>
            <input type="checkbox" class="switch" checked={st.voice} onChange={(e) => store.settings({ voice: (e.target as HTMLInputElement).checked })} />
          </label>
        </div>
        <div class="sect">
          <span class="lbl">{t('set.salt')}</span>
          <div class="row">
            <button type="button" class="sq" aria-label="−" onClick={() => store.settings({ saltAdj: Math.max(-0.3, Math.round((st.saltAdj - 0.1) * 10) / 10) })}>−</button>
            <span class="val">{salt > 0 ? '+' : ''}{salt} %</span>
            <button type="button" class="sq" aria-label="+" onClick={() => store.settings({ saltAdj: Math.min(0.3, Math.round((st.saltAdj + 0.1) * 10) / 10) })}>+</button>
          </div>
        </div>
      </section>
      <section class="card">
        <div class="sect first">
          <span class="lbl">{t('set.sim')}</span>
          <p class="sub">{t('set.simSub')}</p>
          <div class="row">
            {SPEEDS.map((n) => <button type="button" class={`chip${st.timeScale === n ? ' on' : ''}`} onClick={() => store.settings({ timeScale: n })}>{t('man.timeLapse', { n: String(n) })}</button>)}
          </div>
        </div>
        <div class="sect">
          <span class="lbl">{t('set.about')}</span>
          <p class="sub">{t('set.aboutText')}</p>
          <p class="sub">Mijote 0.1 · MIT</p>
        </div>
      </section>
    </div>
  );
}
