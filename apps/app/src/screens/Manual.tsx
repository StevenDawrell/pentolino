import { LIMITS } from '@mijote/recipe';
import { useState } from 'preact/hooks';
import { link, store, useStore } from '../store';

const TEMPS = [null, 50, 70, 90, 100, 120] as const;
const TIMES = [30, 60, 300, 600, 1200, 1800];

/** Selbst steuern: alles, was das Display des Compact können würde. */
export function Manual() {
  const s = useStore();
  const t = store.t;
  const i = store.i18n;
  const st = s.status;
  const [temp, setTemp] = useState<number | null>(st.targetTempC);
  const [time, setTime] = useState(st.timerS || 300);
  const [speed, setSpeed] = useState(st.speed || 2);
  const hot = st.tempC > LIMITS.hotThresholdC || (temp ?? 0) > LIMITS.hotThresholdC;
  const speedMax = hot ? LIMITS.hotSpeedMax : LIMITS.speedMax;

  const send = (p: { temp_c?: number | null; time_s?: number; speed?: number; reverse?: boolean }) => void link.send({ kind: 'set', ...p });
  const chT = (v: number | null) => { setTemp(v); send({ temp_c: v }); };
  const chTime = (v: number) => { const x = Math.max(0, Math.min(LIMITS.timeMaxS, v)); setTime(x); send({ time_s: x }); };
  const chSpeed = (v: number) => { const x = Math.max(1, Math.min(speedMax, v)); setSpeed(x); send({ speed: x }); };
  const toggle = async () => {
    if (st.running) return void link.send({ kind: 'pause' });
    await link.send({ kind: 'set', temp_c: temp, speed: Math.min(speed, speedMax), time_s: st.remainingS > 0 ? undefined : time });
    const r = await link.send({ kind: 'start' });
    if (!r.ok) store.toast(r.reason === 'lid_open' ? t('cook.lidOpen') : r.reason);
  };
  const chip = (on: boolean, blue = false) => `chip${blue ? ' blue' : ''}${on ? ' on' : ''}`;
  const pct = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;

  return (
    <div class="grid2">
      <section class="card" aria-label="Status">
        <div class="gauges">
          <div class="g heat"><span class="lbl">{t('man.temp')}</span><span class="big">{i.num(st.tempC)}<small>°C</small></span><span class="sub">{t('man.target', { v: st.targetTempC ? `${st.targetTempC} °C` : t('man.off') })}</span><div class="bar"><i style={{ width: pct(st.tempC, 130) }} /></div></div>
          <div class="g"><span class="lbl">{t('man.remaining')}</span><span class="big">{i.time(st.remainingS)}</span><span class="sub">{st.running ? t('man.running') : t('man.stopped')}</span><div class="bar"><i style={{ width: st.timerS ? pct(st.timerS - st.remainingS, st.timerS) : '0%' }} /></div></div>
          <div class="g spd"><span class="lbl">{t('man.speedShort')}</span><span class="big">{st.turbo ? 'T' : st.speed}</span><span class="sub">{st.reverse ? t('man.reverse') : t('man.forward')}</span><div class="bar b"><i style={{ width: pct(st.speed, 10) }} /></div></div>
          <div class="g"><span class="lbl">{t('man.scale')}</span><span class="big">{i.num(st.scaleG)}<small>g</small></span><span class="sub">≤ {i.num(LIMITS.scaleMaxG)} g</span><div class="bar b"><i style={{ width: pct(st.scaleG, LIMITS.scaleMaxG) }} /></div></div>
        </div>
        <div class="row senrow" style={{ marginTop: '12px', gap: '8px' }}>
          <span class="sen">{st.lidClosed ? t('man.lidClosed') : t('man.lidOpen')} <span class="src">{st.transport.toUpperCase()}</span></span>
        </div>
        <div class="row" style={{ marginTop: '14px' }}>
          <button type="button" class={`go${st.running ? ' pause' : ''}`} onClick={() => void toggle()}>{st.running ? t('cook.pause') : t('cook.start')}</button>
          <button type="button" class="ghost" onClick={() => void link.send({ kind: 'tare' })}>{t('man.tare')}</button>
        </div>
        {st.transport === 'sim' && (
          <div class="row sim" style={{ marginTop: '12px', padding: '8px', borderRadius: '14px' }}>
            <button type="button" class="ghost" onClick={() => link.hands((x) => x.addContent(100))}>{t('man.simAdd')}</button>
            <button type="button" class="ghost" onClick={() => link.hands((x) => x.setLid(!st.lidClosed))}>{t('cook.simLid')}</button>
          </div>
        )}
      </section>
      <section class="card" aria-label={t('nav.manual')}>
        <div class="sect first">
          <span class="lbl">{t('man.temp')}</span>
          <div class="row">
            <button type="button" class="sq" aria-label="−" onClick={() => chT(temp === null ? null : temp - 5 < LIMITS.tempMinC ? null : temp - 5)}>−</button>
            <span class="val">{temp === null ? t('man.off') : `${temp}°`}</span>
            <button type="button" class="sq" aria-label="+" onClick={() => chT(temp === null ? LIMITS.tempMinC : Math.min(LIMITS.tempMaxC, temp + 5))}>+</button>
          </div>
          <div class="row">{TEMPS.map((v) => <button type="button" class={chip(temp === v)} onClick={() => chT(v)}>{v === null ? t('man.off') : `${v}°`}</button>)}</div>
        </div>
        <div class="sect">
          <span class="lbl">{t('man.time')}</span>
          <div class="row">
            <button type="button" class="sq" aria-label="−" onClick={() => chTime(time - (time > 120 ? 60 : 10))}>−</button>
            <span class="val">{i.time(time)}</span>
            <button type="button" class="sq" aria-label="+" onClick={() => chTime(time + (time >= 120 ? 60 : 10))}>+</button>
          </div>
          <div class="row">{TIMES.map((v) => <button type="button" class={chip(time === v)} onClick={() => chTime(v)}>{i.time(v)}</button>)}</div>
        </div>
        <div class="sect">
          <span class="lbl">{t('man.speed', { n: Math.min(speed, speedMax), max: speedMax })}</span>
          <div class="row">
            <input type="range" min={1} max={speedMax} step={1} value={Math.min(speed, speedMax)} aria-label={t('man.speedShort')} onInput={(e) => chSpeed(Number((e.target as HTMLInputElement).value))} />
            <button type="button" class={chip(st.turbo, true)} disabled={hot} onClick={() => void link.send({ kind: 'turbo', time_s: 2 })}>{t('man.turbo')}</button>
            <button type="button" class={chip(st.reverse, true)} aria-pressed={st.reverse} onClick={() => send({ reverse: !st.reverse })}>{t('man.reverse')}</button>
          </div>
          {hot && <div class="hint">{t('man.hotLimit')}</div>}
        </div>
      </section>
    </div>
  );
}
