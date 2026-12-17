import { useState } from 'preact/hooks';
import { buildAiBrief } from '@mijote/recipe';
import { copy, download, paste, shareBrief } from '../share';
import { store, useStore } from '../store';
import { useImport } from '../ui/useImport';
import { ImportResult } from './Recipes';

const STYLES = ['creamy', 'chunky', 'light', 'hearty'] as const;

/** KI ohne Konto: Auftrag teilen, Antwort einlesen. */
export function Ai() {
  const s = useStore();
  const t = store.t;
  const loc = store.i18n.locale;
  const [wish, setWish] = useState('');
  const [pantry, setPantry] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [style, setStyle] = useState<(typeof STYLES)[number] | null>('creamy');
  const [servings, setServings] = useState(4);
  const [answer, setAnswer] = useState(s.incoming ?? '');
  const imp = useImport();
  const PANTRY = t('ai.pantryList').split(',').map((x) => x.trim()).filter(Boolean);

  const brief = () => buildAiBrief({
    lang: loc.code,
    languageName: loc.aiName,
    languageRules: loc.aiRules,
    header: { title: t('ai.brief.title'), howto: t('ai.brief.howto') },
    wish: wish.trim() || undefined,
    pantry: pantry.length ? pantry : undefined,
    servings,
    style: style ? t(`ai.style.${style}`) : undefined,
    profile: { saltAdj: s.settings.saltAdj || undefined },
  });
  const file = 'mijote-auftrag.md';
  const share = async () => {
    const o = await shareBrief(brief(), file, t('ai.shareText'));
    if (o === 'copied') store.toast(t('ai.copied'));
  };
  const toggle = (p: string) => setPantry(pantry.includes(p) ? pantry.filter((x) => x !== p) : [...pantry, p]);
  const addExtra = () => {
    const v = extra.trim();
    if (v && !pantry.includes(v)) setPantry([...pantry, v]);
    setExtra('');
  };
  const all = [...PANTRY, ...pantry.filter((p) => !PANTRY.includes(p))];
  const salt = Math.round(s.settings.saltAdj * 100);

  return (
    <div class="grid2">
      <section class="card">
        <h2>{t('ai.title')}</h2>
        <p class="sub">{t('ai.how')}</p>
        <div class="sect first">
          <label class="lbl" for="wish">{t('ai.wish')}</label>
          <input id="wish" class="field" value={wish} placeholder={t('ai.wishPh')} onInput={(e) => setWish((e.target as HTMLInputElement).value)} />
        </div>
        <div class="sect">
          <span class="lbl">{t('ai.pantry')}</span>
          <div class="row">
            {all.map((p) => <button type="button" class={`chip${pantry.includes(p) ? ' on' : ''}`} aria-pressed={pantry.includes(p)} onClick={() => toggle(p)}>{p}</button>)}
          </div>
          <div class="row" style={{ marginTop: '8px' }}>
            <input class="field" value={extra} placeholder={t('ai.addPh')} aria-label={t('ai.addPh')}
              onInput={(e) => setExtra((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && addExtra()} />
            <button type="button" class="ghost small" onClick={addExtra}>{t('ai.add')}</button>
          </div>
        </div>
        <div class="sect">
          <span class="lbl">{t('ai.style')}</span>
          <div class="row">
            {STYLES.map((k) => <button type="button" class={`chip${style === k ? ' on' : ''}`} aria-pressed={style === k} onClick={() => setStyle(style === k ? null : k)}>{t(`ai.style.${k}`)}</button>)}
            <span class="stepper" style={{ marginLeft: 'auto' }}>
              <button type="button" class="sq" aria-label="−" onClick={() => setServings(Math.max(1, servings - 1))}>−</button>
              <b>{servings}</b>
              <button type="button" class="sq" aria-label="+" onClick={() => setServings(Math.min(12, servings + 1))}>+</button>
            </span>
          </div>
          {salt !== 0 && <p class="sub" style={{ marginTop: '8px' }}>{t('ai.profile')}: {t('ai.profileSalt', { adj: `${salt > 0 ? '+' : ''}${salt}` })}</p>}
        </div>
        <div class="row" style={{ marginTop: '14px' }}>
          <button type="button" class="go" onClick={() => void share()}>{t('ai.share')}</button>
          <button type="button" class="ghost small" onClick={() => void copy(brief()).then((ok) => ok && store.toast(t('ai.copied')))}>{t('ai.copy')}</button>
          <button type="button" class="ghost small" onClick={() => download(brief(), file)}>{t('ai.download')}</button>
        </div>
        <p class="hint">{t('ai.offline')}</p>
      </section>
      <section class="card">
        <h2>{t('ai.answer')}</h2>
        <textarea class="json" rows={10} value={answer} placeholder={t('ai.answerPh')} spellcheck={false} aria-label={t('ai.answer')}
          onInput={(e) => setAnswer((e.target as HTMLTextAreaElement).value)} />
        <div class="row" style={{ marginTop: '10px' }}>
          <button type="button" class="go small" disabled={!answer.trim()} onClick={() => imp.check(answer)}>{t('ai.read')}</button>
          <button type="button" class="ghost small" onClick={() => void paste().then((x) => { if (x) { setAnswer(x); imp.check(x); } })}>{t('rec.paste')}</button>
        </div>
        <ImportResult imp={imp} />
      </section>
    </div>
  );
}
