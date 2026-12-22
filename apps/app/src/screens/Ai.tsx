import { useEffect, useState } from 'preact/hooks';
import { buildAiBrief } from '@pentolino/recipe';
import { copy, download, paste, shareBrief } from '../share';
import { store, useStore } from '../store';
import { Seg } from '../ui/Seg';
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
  const [adding, setAdding] = useState(false);
  const [style, setStyle] = useState<(typeof STYLES)[number] | null>('creamy');
  const [servings, setServings] = useState(4);
  const [answer, setAnswer] = useState(s.incoming ?? '');
  const imp = useImport();
  const [step, setStep] = useState<'wish' | 'reply'>(s.incoming ? 'reply' : 'wish');
  useEffect(() => { if (store.state.incoming) store.set({ incoming: null }); }, []); // ist übernommen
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
  const file = 'pentolino-auftrag.txt';
  const share = async () => {
    const o = await shareBrief(brief(), file, t('ai.shareText'));
    if (o === 'copied') store.toast(t('ai.copied'), 6000);
    if (o === 'failed') store.toast(t('ai.shareFail'), 8000);
    if (o !== 'cancelled' && o !== 'failed') setStep('reply');
  };
  const toggle = (p: string) => setPantry(pantry.includes(p) ? pantry.filter((x) => x !== p) : [...pantry, p]);
  const addExtra = () => {
    const v = extra.trim();
    if (v && !pantry.includes(v)) setPantry([...pantry, v]);
    setExtra('');
    setAdding(false);
  };
  const all = [...PANTRY, ...pantry.filter((p) => !PANTRY.includes(p))];
  const salt = Math.round(s.settings.saltAdj * 100);

  return (
    <div class="grid2 paged">
      <Seg narrow label={t('ai.title')} value={step} onChange={setStep} options={[
        { id: 'wish', label: t('ai.step1') },
        { id: 'reply', label: t('ai.step2') },
      ]} />
      <section class={`card pg${step === 'wish' ? ' sel' : ''}`}>
        <h2 class="wide-only">{t('ai.title')}</h2>
        <p class="sub how">{t('ai.how')}</p>
        <div class="ai-form">
          <div class="f-wish">
            <label class="lbl" for="wish">{t('ai.wish')}</label>
            <input id="wish" class="field" value={wish} placeholder={t('ai.wishPh')} onInput={(e) => setWish((e.target as HTMLInputElement).value)} />
          </div>
          <div class="f-pantry">
            <span class="lbl">{t('ai.pantry')}</span>
            <div class="presets">
              {all.map((p) => <button type="button" class={`chip${pantry.includes(p) ? ' on' : ''}`} aria-pressed={pantry.includes(p)} onClick={() => toggle(p)}>{p}</button>)}
              {!adding && <button type="button" class="chip" aria-label={t('ai.add')} onClick={() => setAdding(true)}>＋</button>}
            </div>
            {adding && (
              <div class="row">
                <input class="field" autoFocus value={extra} placeholder={t('ai.addPh')} aria-label={t('ai.addPh')}
                  onInput={(e) => setExtra((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && addExtra()} />
                <button type="button" class="ghost small" onClick={addExtra}>{t('ai.add')}</button>
              </div>
            )}
          </div>
          <div class="f-style">
            <span class="lbl">{t('ai.style')}</span>
            <div class="presets">
              {STYLES.map((k) => <button type="button" class={`chip${style === k ? ' on' : ''}`} aria-pressed={style === k} onClick={() => setStyle(style === k ? null : k)}>{t(`ai.style.${k}`)}</button>)}
              <span class="stepper" aria-label={t('over.servings')}>
                <button type="button" class="sq" aria-label="−" onClick={() => setServings(Math.max(1, servings - 1))}>−</button>
                <b>{servings}</b>
                <button type="button" class="sq" aria-label="+" onClick={() => setServings(Math.min(12, servings + 1))}>+</button>
              </span>
            </div>
            {salt !== 0 && <p class="sub" style={{ margin: 0 }}>{t('ai.profile')}: {t('ai.profileSalt', { adj: `${salt > 0 ? '+' : ''}${salt}` })}</p>}
          </div>
          <div class="dock f-dock">
            <button type="button" class="go" onClick={() => void share()}>{t('ai.share')}</button>
            <button type="button" class="ghost icon" title={t('ai.copy')} aria-label={t('ai.copy')} onClick={() => void copy(brief()).then((ok) => { store.toast(t(ok ? 'ai.copied' : 'ai.shareFail'), 6000); if (ok) setStep('reply'); })}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
            </button>
            <button type="button" class="ghost icon" title={t('ai.download')} aria-label={t('ai.download')} onClick={() => { download(brief(), file); setStep('reply'); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
            </button>
          </div>
        </div>
        <p class="sub wide-only">{t('ai.offline')}</p>
      </section>
      <section class={`card pg${step === 'reply' ? ' sel' : ''}`}>
        <h2>{t('ai.answer')}</h2>
        <textarea class="json" rows={10} value={answer} placeholder={t('ai.answerPh')} spellcheck={false} aria-label={t('ai.answer')}
          onInput={(e) => setAnswer((e.target as HTMLTextAreaElement).value)} />
        <div class="row" style={{ marginTop: '10px' }}>
          <button type="button" class={answer.trim() ? 'ghost small' : 'go small'} onClick={() => void paste().then((x) => { if (!x?.trim()) return store.toast(t('rec.pasteFail'), 6000); setAnswer(x); imp.check(x); })}>{t('rec.paste')}</button>
          <button type="button" class={answer.trim() ? 'go small' : 'ghost small'} disabled={!answer.trim()} onClick={() => imp.check(answer)}>{t('ai.read')}</button>
        </div>
        <ImportResult imp={imp} onEdit={setAnswer} />
      </section>
    </div>
  );
}
