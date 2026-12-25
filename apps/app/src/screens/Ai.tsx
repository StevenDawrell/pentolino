import { useEffect, useState } from 'preact/hooks';
import { buildAiBrief } from '@pentolino/recipe';
import { readDiet } from '../diet';
import { cleanPhoto } from '../photo';
import { canSharePhoto, copy, download, paste, shareBrief, sharePhoto, type ShareOutcome } from '../share';
import { store, useStore } from '../store';
import { Chips } from '../ui/Chips';
import { DietBox } from '../ui/DietBox';
import { Seg } from '../ui/Seg';
import { useImport } from '../ui/useImport';
import { ImportResult } from './Recipes';

const STYLES = ['creamy', 'chunky', 'light', 'hearty'] as const;
const JOBS = ['new', 'rewrite', 'photo'] as const;
const words = (list: string) => list.split(',').map((x) => x.trim()).filter(Boolean);

/** KI ohne Konto: Auftrag teilen, Antwort einlesen. */
export function Ai() {
  const s = useStore();
  const t = store.t;
  const loc = store.i18n.locale;
  const [job, setJob] = useState<(typeof JOBS)[number]>(s.rewrite ? 'rewrite' : 'new');
  const [wish, setWish] = useState('');
  const [pantry, setPantry] = useState<string[]>([]);
  const [changes, setChanges] = useState<string[]>([]);
  const [style, setStyle] = useState<(typeof STYLES)[number] | null>('creamy');
  const [servings, setServings] = useState(4);
  const [recipeId, setRecipeId] = useState(s.rewrite ?? s.library[0]?.id ?? '');
  const recipe = s.library.find((e) => e.id === recipeId)?.recipe;
  /** Portionen beim Umschreiben, `null` = wie im Rezept. */
  const [other, setOther] = useState<number | null>(null);
  const [diet, setDiet] = useState(readDiet);
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [answer, setAnswer] = useState('');
  const imp = useImport();
  const [step, setStep] = useState<'wish' | 'reply'>('wish');
  useEffect(() => { if (s.rewrite) store.set({ rewrite: null }); }, []);

  const rewriting = job === 'rewrite' && recipe;
  const count = rewriting ? other ?? recipe.servings : servings;
  const setCount = (n: number) => { const v = Math.max(1, Math.min(12, n)); if (rewriting) setOther(v); else setServings(v); };
  const brief = () => buildAiBrief({
    lang: loc.code,
    languageName: loc.aiName,
    languageRules: loc.aiRules,
    header: { title: t('ai.brief.title'), howto: t(job === 'photo' ? 'ai.photo.howto' : 'ai.brief.howto') },
    wish: [...(rewriting ? changes : []), wish.trim()].filter(Boolean).join(', ') || undefined,
    ...(job === 'new' && { pantry, style: style ? t(`ai.style.${style}`) : undefined }),
    ...(job !== 'photo' && { servings: count }),
    ...(rewriting && { rewrite: recipe }),
    photo: job === 'photo',
    allergies: diet.allergies,
    profile: { saltAdj: s.settings.saltAdj || undefined, diet: diet.diets },
  });
  const file = 'pentolino-auftrag.txt';
  /** Geht das Foto nicht mit, muss man es wissen, sonst fehlt es in der KI-App. */
  const tell = (o: ShareOutcome, withPhoto: boolean) => {
    if (o === 'failed') store.toast(t('ai.shareFail'), 8000);
    else if (job === 'photo' && o !== 'cancelled') store.toast(t(o === 'copied' ? 'ai.photo.copied' : withPhoto ? 'ai.photo.shared' : 'ai.photo.attach'), 9000);
    else if (o === 'copied') store.toast(t('ai.copied'), 6000);
    if (o !== 'cancelled' && o !== 'failed') setStep('reply');
  };
  const share = async () => (job === 'photo' && photo
    ? tell(await sharePhoto(brief(), photo.file), true)
    : tell(await shareBrief(brief(), file, t('ai.shareText')), false));
  const pick = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = ''; // dasselbe Foto noch einmal wählen können
    if (!f) return;
    const clean = await cleanPhoto(f);
    setPhoto(clean);
    if (!clean) store.toast(t('ai.photo.bad'), 8000);
  };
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
        <div class={`ai-form${job === 'new' ? '' : ' old'}`}>
          <div class="f-job" role="group" aria-label={t('ai.job')}>
            <div class="presets">
              {JOBS.map((j) => <button type="button" class={`chip${job === j ? ' on' : ''}`} aria-pressed={job === j} onClick={() => setJob(j)}>{t(`ai.job.${j}`)}</button>)}
            </div>
          </div>
          {job === 'rewrite' && (
            <div class="f-pantry">
              <label class="fl" for="ai-recipe">{t('ai.rewrite.which')}</label>
              <select id="ai-recipe" class="field" value={recipeId} onChange={(e) => { setRecipeId((e.target as HTMLSelectElement).value); setOther(null); }}>
                {s.library.map((e) => <option value={e.id}>{e.recipe.title}</option>)}
              </select>
              <span class="fl">{t('ai.rewrite.how')}</span>
              <Chips known={words(t('ai.rewrite.ideas'))} on={changes} onChange={setChanges} add={t('ai.rewrite.add')} />
            </div>
          )}
          {job === 'photo' && (
            <div class="f-pantry">
              <p class="sub">{t(canSharePhoto() ? 'ai.photo.how' : 'ai.photo.howManual')}</p>
              {canSharePhoto() && (
                <div class="row">
                  {photo && <img class="ai-photo" src={photo.preview} alt={t('ai.photo.alt')} />}
                  <label class="ghost small filebtn">{t(photo ? 'ai.photo.other' : 'ai.photo.pick')}<input type="file" accept="image/*" onChange={(e) => void pick(e)} /></label>
                  {photo && <button type="button" class="ghost small" onClick={() => setPhoto(null)}>{t('ai.photo.drop')}</button>}
                </div>
              )}
            </div>
          )}
          <div class="f-wish">
            <label class="fl" for="wish">{t(job === 'new' ? 'ai.wish' : 'ai.rewrite.else')}</label>
            <input id="wish" class="field" value={wish} placeholder={t(job === 'new' ? 'ai.wishPh' : 'ai.rewrite.elsePh')} onInput={(e) => setWish((e.target as HTMLInputElement).value)} />
          </div>
          {job === 'new' && (
            <div class="f-pantry">
              <span class="fl">{t('ai.pantry')}</span>
              <Chips known={words(t('ai.pantryList'))} on={pantry} onChange={setPantry} add={t('ai.addPh')} />
            </div>
          )}
          {(job !== 'photo' || salt !== 0) && <div class="f-style">
            {job === 'new' && <span class="fl">{t('ai.style')}</span>}
            <div class="presets">
              {job === 'new' && STYLES.map((k) => <button type="button" class={`chip${style === k ? ' on' : ''}`} aria-pressed={style === k} onClick={() => setStyle(style === k ? null : k)}>{t(`ai.style.${k}`)}</button>)}
              {job !== 'photo' && (
                <span class="stepper" role="group" aria-label={t('over.servings')}>
                  <span class="fl">{t('over.servings')}</span>
                  <button type="button" class="sq" aria-label="−" onClick={() => setCount(count - 1)}>−</button>
                  <b>{count}</b>
                  <button type="button" class="sq" aria-label="+" onClick={() => setCount(count + 1)}>+</button>
                </span>
              )}
            </div>
            {salt !== 0 && <p class="sub" style={{ margin: 0 }}>{t('ai.profile')}: {t('ai.profileSalt', { adj: `${salt > 0 ? '+' : ''}${salt}` })}</p>}
          </div>}
          <DietBox diet={diet} onChange={setDiet} />
          {/* Was mitgeht, soll man vorher lesen können, Wort für Wort. */}
          <details class="legal f-look" onToggle={(e) => setLooking((e.target as HTMLDetailsElement).open)}>
            <summary>{t('ai.look')}</summary>
            {looking && <pre tabIndex={0}>{brief()}</pre>}
          </details>
          <div class="dock f-dock">
            <button type="button" class="go" onClick={() => void share()}>{t(job === 'photo' && photo ? 'ai.photo.share' : 'ai.share')}</button>
            <button type="button" class="ghost icon" title={t('ai.copy')} aria-label={t('ai.copy')} onClick={() => void copy(brief()).then((ok) => tell(ok ? 'copied' : 'failed', false))}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
            </button>
            <button type="button" class="ghost icon" title={t('ai.download')} aria-label={t('ai.download')} onClick={() => { download(brief(), file); if (job === 'photo') store.toast(t('ai.photo.attach'), 9000); setStep('reply'); }}>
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
        <p class={diet.allergies.length ? 'hint' : 'sub'}>{t('diet.check')}</p>
        <ImportResult imp={imp} onEdit={setAnswer} />
      </section>
    </div>
  );
}
