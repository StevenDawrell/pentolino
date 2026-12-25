import { useEffect, useRef } from 'preact/hooks';
import { isMachineError } from '@pentolino/device';
import { isMachineStep, stepIngredient, type MachineStep, type Step } from '@pentolino/recipe';
import { stepTitle } from '../live';
import { sceneOf } from '../scene';
import { Hold } from '../ui/Hold';
import { IconBack, IconSkip } from '../ui/icons';
import { Weighing } from '../ui/Pot';
import { StepBar } from '../ui/StepBar';
import { Handgrip } from '../ui/Stage';
import { sim as simLink, store, useStore } from '../store';

/** Wie auf der Anzeige des Geräts: immer zwei Stellen. */
const clock = (s: number) => [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');

export function Cook() {
  const s = useStore();
  const t = store.t;
  const i = store.i18n;
  const v = s.cook;
  const pourTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (pourTimer.current) clearInterval(pourTimer.current); }, []);
  if (!v) return null;
  if (v.phase === 'finished') return null;

  const step = v.step;
  const ms = step && isMachineStep(step) ? step : null;
  const weighLike = v.kind === 'weigh' || v.kind === 'season' || v.kind === 'topup';
  const name = stepTitle(v, i);
  const kindLabel = i.stepName(v.kind === 'topup' ? 'topup' : step?.type ?? 'manual');
  const pct = Math.round(v.progress * 100);
  const canHands = simLink !== null;

  const pour = () => {
    if (pourTimer.current) return;
    pourTimer.current = setInterval(() => {
      const c = store.state.cook;
      const missing = c?.target !== undefined ? c.target - (c.got ?? 0) : 0;
      if (!c || missing <= 0 || !(c.phase === 'filling' || c.phase === 'settling')) {
        clearInterval(pourTimer.current!);
        pourTimer.current = null;
        return;
      }
      simLink?.hands((x) => x.addContent(Math.min(18, missing)));
    }, 120);
  };

  let big = '';
  let sub = '';
  // Nach dem Fortsetzen kann das Gerät noch arbeiten. Dann zählt, was es meldet.
  const runsOn = v.resumed === 'program' && v.status.running;
  if (ms?.type === 'reduce') {
    big = i.num(v.contentG);
    sub = t('cook.reduceTo', { target: i.num(ms.target_g ?? 0) });
  } else if (ms) {
    big = v.remainingS !== undefined ? i.time(v.remainingS) : runsOn ? i.time(v.status.remainingS) : v.phase === 'done' ? '✓' : i.time(ms.time_s);
    sub = v.heating ? t('cook.heating', { temp: i.num(s.status.tempC) }) : s.status.running ? `${i.num(s.status.tempC)} °C` : '';
  }

  // Programm fertig und „Automatisch weiter“ aus: Der Knopf wartet auf den Nutzer.
  const waits = v.kind === 'machine' && v.phase === 'done' && !s.settings.weighAuto;
  const goLabel =
    v.kind === 'machine'
      ? v.phase === 'running' ? t('cook.pause') : v.phase === 'paused' ? t('cook.resume') : v.phase === 'armed' ? t('cook.resend') : v.phase === 'done' ? (waits ? t('cook.next') : '✓') : t('cook.start')
      : v.phase === 'over' ? t('cook.overNext')
    : v.kind === 'manual' || !v.measurable ? t('cook.doneBtn') : t('cook.next');
  const onGo = () => (v.phase === 'running' ? void store.session?.pause() : void store.session?.confirm());
  // Stimmt die Menge nicht, steht das direkt über den Tasten und ist auch auf kleinen Bildschirmen zu sehen.
  const scaleHint = v.potOff ? t('cook.potOff')
    : v.phase === 'over' ? t('cook.over', { excess: v.excess ?? 0 }) : '';
  const hand = sceneOf(v, store.session?.recipe.steps ?? []);
  const where = step?.type === 'weigh' && step.where === 'basket' ? step.where : undefined;
  const adapt = s.adapted && v.factor !== 1 ? s.adapted : null;

  return (
    <div class="grid2">
      <section class="card now" aria-live="polite">
        <div class="cookbar">
          <span class="lbl">{t('cook.stepOf', { n: v.index + 1, total: v.total })}<i> · {kindLabel}</i></span>
          <label class="pill auto">
            {t('cook.auto')}
            <input type="checkbox" role="switch" class="switch" checked={s.settings.weighAuto} onChange={(e) => store.settings({ weighAuto: (e.target as HTMLInputElement).checked })} />
          </label>
        </div>
        <StepBar v={v} />
        {weighLike && <span class="sub tall">{t('cook.putIn')}</span>}
        <p class="what">{name}</p>
        {v.kind === 'weigh' && !v.measurable && v.ingredient && v.ingredient.unit !== 'taste' && <span class="big">{i.amount(v.ingredient.scaled, v.ingredient.unit)}</span>}
        {ms && <span class="sub">{params(ms)}</span>}
        {weighLike && v.measurable ? <Weighing got={v.got ?? 0} target={v.target ?? 0} off={v.potOff} where={where} hand={hand} /> : hand ? (
          <Handgrip scene={hand} program={ms ? { temperatur: ms.temp_c, zeit: clock(ms.time_s), tempo: ms.speed } : undefined} />
        ) : ms ? (
          <div class="ring" style={{ background: `conic-gradient(var(--blue) ${pct}%, var(--sq) 0)` }}>
            <div>
              <span class="big">{big}</span>
              <span class="sub">{sub}</span>
            </div>
          </div>
        ) : null}
        {!scaleHint && <span class="sub">{v.removed ? t('cook.removed', { grams: v.removed }) : note(v.kind, step, v)}</span>}
        {step?.type === 'weigh' && step.where && <div class="hint blue">{t(`cook.where.${step.where}`)}</div>}
        {!s.status.connected && <div class="hint" role="alert">{t('reject.not_connected')}</div>}
        {isMachineError(s.status.error) && <div class="hint" role="alert">{t(`err.${s.status.error}`)}</div>}
        {weighLike && v.measurable && v.phase === 'ready' && <div class="hint blue">{t('cook.weighOk')}</div>}
        {waits && <div class="hint blue">{t('cook.doneNext')}</div>}
        {v.resumed && <div class={`hint${v.resumed === 'step' ? ' blue' : ''}`} role="status">{t(runsOn ? 'resume.runs' : v.resumed === 'program' ? 'resume.ran' : 'resume.step', { g: i.num(v.contentG) })}</div>}
        {v.returned && !v.resumed && v.kind === 'machine' && v.phase === 'ready' && <div class="hint">{t('cook.returned')}</div>}
        {v.cup && <div class="hint blue">{v.cup === 'on' ? t('cook.cupOn') : t('cook.cupOff')}</div>}
        {v.phase === 'paused' && s.status.error === 'lid_open' && <div class="hint">{t('cook.lidOpen')}</div>}
        {adapt && v.kind === 'weigh' && (
          <div class="hint blue">
            {t(adapt.factor > 1 ? 'cook.adapted' : 'cook.adaptedLess', { percent: Math.round(Math.abs(adapt.factor - 1) * 100), name: adapt.name })}
          </div>
        )}
        <div class="dock steps">
          {v.phase === 'armed' && <div class="hint blue press" role="alert">{step?.type === 'turbo' ? t('cook.holdTurbo', { seconds: step.time_s }) : t(v.status.awaitingStart === false ? 'cook.startExpired' : 'cook.pressStart')}</div>}
          {scaleHint && <div class="hint press still" role="alert">{scaleHint}</div>}
          {v.heating && <div class="hint blue press still" role="status">{t('cook.steamWait')}</div>}
          {v.raiseTo && <div class="hint blue press" role="alert">{t('cook.raiseSpeed', { speed: v.raiseTo })}</div>}
          <button type="button" class="ghost step" disabled={!v.canBack} aria-label={t('cook.back')} title={t('cook.back')} onClick={() => void store.session?.back()}>
            <IconBack /><span>{t('cook.backShort')}</span>
          </button>
          <button type="button" class={`go${v.phase === 'running' ? ' pause' : ''}`} disabled={(v.phase === 'done' && v.kind === 'machine' && !waits) || v.potOff || runsOn} onClick={onGo}>{goLabel}</button>
          <button type="button" class="ghost step" aria-label={t('cook.skip')} onClick={() => void store.session?.skip()}><IconSkip /><span>{t('cook.skip')}</span></button>
        </div>
        {/* Demo-Modus: Simulator-Hände (Einfüllen, Deckel) */}
        {canHands && (
          <div class="row sim" style={{ justifyContent: 'center', padding: '8px', borderRadius: '14px' }}>
            {weighLike && v.measurable && (
              <>
                <button type="button" class="ghost" onClick={pour}>{t('cook.simPour')}</button>
                {[-5, 5].map((g) => <Hold class="ghost" label={`${g > 0 ? '+' : '−'}5 g`} step={() => simLink?.hands((x) => x.addContent(g))}>{g > 0 ? '+' : '−'}5 g</Hold>)}
              </>
            )}
            <button type="button" class="ghost" onClick={() => simLink?.hands((x) => x.setLid(!s.status.lidClosed))}>{t('cook.simLid')}</button>
          </div>
        )}
      </section>
      <section class="card">
        {v.prep.length > 0 && (
          <div class="hint" style={{ marginBottom: '12px' }}>
            <b>{t('cook.meanwhile')}</b> {v.prep.map((g) => `${i.amount(g.scaled, g.unit)} ${g.name}`).join(', ')}
          </div>
        )}
        <h2>{t('cook.upNext')}</h2>
        <div class="list">
          {v.upcoming.map(({ index, step: st }) => (
            <div class="item">
              <span class="n">{index + 1}</span>
              <span class="t">{title(st)}<br /><span class="sub">{detail(st)}</span></span>
            </div>
          ))}
        </div>
        <div class="row tall" style={{ marginTop: '12px' }}>
          <span class="sen">{i.num(s.status.tempC)} °C</span>
          <span class="sen">{t('cook.content', { g: i.num(v.contentG) })}</span>
          <span class="sen">{s.status.lidClosed ? t('man.lidClosed') : t('man.lidOpen')}</span>
        </div>
      </section>
    </div>
  );

  function title(st: Step): string {
    if (st.type === 'weigh' || st.type === 'season') return store.session?.ingredients.get(st.ingredient)?.name ?? st.ingredient;
    if (st.type === 'manual') return i.stepName('manual');
    return i.stepName(st.type);
  }
  function detail(st: Step): string {
    if (st.type === 'weigh') {
      const g = store.session?.ingredients.get(st.ingredient);
      return g ? [i.amount(stepIngredient(st, g).scaled, g.unit), st.where && t(`cook.where.${st.where}`)].filter(Boolean).join(' · ') : '';
    }
    if (st.type === 'season') return `${i.num(st.percent, 1)} %`;
    if (st.type === 'manual') return st.text;
    return params(st);
  }
  function params(st: MachineStep): string {
    const out: string[] = [];
    if (st.type === 'reduce' && st.target_g) out.push(t('cook.reduceTo', { target: i.num(st.target_g) }));
    else out.push(i.time(st.time_s));
    if (st.temp_c) out.push(`${i.num(st.temp_c)} °C`);
    if (st.speed) out.push(`${t('man.speedShort')} ${st.speed}${st.ramp_to ? `→${st.ramp_to}` : ''}`);
    if (st.reverse) out.push(t('man.reverse'));
    return out.join(' · ');
  }
  function note(kind: string, st: Step | null, view: typeof v): string {
    if (!view) return '';
    if (kind === 'topup') return t('cook.topupHint', { amount: i.num(view.target ?? 0) });
    if (kind === 'season' && st?.type === 'season') {
      return t('cook.seasonHint', { percent: i.num(st.percent, 1), content: i.num(view.contentG - (view.got ?? 0)), adj: Math.round(s.settings.saltAdj * 100) });
    }
    if (kind === 'weigh' && !view.measurable && view.ingredient) {
      // Die Menge steht schon groß darüber.
      const hint = t(view.ingredient.unit === 'taste' ? 'cook.tasteHint' : 'cook.countHint');
      return st && 'text' in st && st.text ? `${st.text} ${hint}` : hint;
    }
    if (kind === 'weigh') return st && 'text' in st && st.text ? st.text : t(s.settings.weighAuto ? 'cook.autoNext' : 'cook.manualNext');
    if (kind === 'machine' && st && 'text' in st && st.text) return st.text;
    return '';
  }
}
