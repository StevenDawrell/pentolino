import { LIMITS } from '@pentolino/recipe';
import { useState } from 'preact/hooks';
import { link, sim as simLink, store, useStore } from '../store';

const TEMPS = [null, 50, 70, 90, 100, 120] as const;
const TIMES = [30, 60, 300, 600, 1200, 1800];
const SPEEDS = [1, 2, 4, 6, 8, 10];
type Knob = 'temp' | 'time' | 'speed';
let lastKnob: Knob = 'temp';

/**
 * Selbst steuern. Auf dem Handy sind die Anzeigen zugleich die Wahltasten:
 * Wert antippen, darunter erscheint nur dessen Einstellung – kein Scrollen.
 * Auf breiten Bildschirmen stehen alle Einstellungen nebeneinander.
 */
export function Manual() {
  const s = useStore();
  const t = store.t;
  const i = store.i18n;
  const st = s.status;
  const [knob, setKnobState] = useState<Knob>(lastKnob);
  const setKnob = (k: Knob) => { lastKnob = k; setKnobState(k); };
  const [temp, setTemp] = useState<number | null>(st.targetTempC);
  const [time, setTime] = useState(st.timerS || 300);
  const [speed, setSpeed] = useState(st.speed || 2);
  const hot = st.tempC > LIMITS.hotThresholdC || (temp ?? 0) > LIMITS.hotThresholdC;
  const speedMax = hot ? LIMITS.hotSpeedMax : LIMITS.speedMax;
  const spd = Math.min(speed, speedMax);

  const send = (p: { temp_c?: number | null; time_s?: number; speed?: number; reverse?: boolean }) => void link.send({ kind: 'set', ...p });
  const chT = (v: number | null) => { setTemp(v); send({ temp_c: v }); };
  const chTime = (v: number) => { const x = Math.max(0, Math.min(LIMITS.timeMaxS, v)); setTime(x); send({ time_s: x }); };
  const chSpeed = (v: number) => { const x = Math.max(1, Math.min(speedMax, v)); setSpeed(x); send({ speed: x }); };
  const toggle = async () => {
    if (st.running) return void link.send({ kind: 'pause' });
    await link.send({ kind: 'set', temp_c: temp, speed: spd, time_s: st.remainingS > 0 ? undefined : time });
    const r = await link.send({ kind: 'start' });
    if (!r.ok) store.toast(r.reason === 'lid_open' ? t('cook.lidOpen') : r.reason);
  };
  const chip = (on: boolean, blue = false) => `chip${blue ? ' blue' : ''}${on ? ' on' : ''}`;
  const pct = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const gauge = (k: Knob) => ({
    type: 'button' as const,
    'aria-pressed': knob === k,
    'aria-controls': `knob-${k}`,
    onClick: () => setKnob(k),
  });
  const sel = (k: Knob) => `ctl${knob === k ? ' sel' : ''}`;

  return (
    <div class="manual">
      <section class="card m-stat" aria-label="Status">
        <div class="gauges">
          <button class={`g heat pick${knob === 'temp' ? ' sel' : ''}`} {...gauge('temp')}>
            <span class="lbl">{t('man.temp')}</span>
            <span class="big">{i.num(st.tempC)}<small>°C</small></span>
            <span class="sub">{t('man.target', { v: temp ? `${temp} °C` : t('man.off') })}</span>
            <span class="bar"><i style={{ width: pct(st.tempC, 130) }} /></span>
          </button>
          <button class={`g pick${knob === 'time' ? ' sel' : ''}`} {...gauge('time')}>
            <span class="lbl">{t('man.remaining')}</span>
            <span class="big">{i.time(st.remainingS || (st.running ? 0 : time))}</span>
            <span class="sub">{st.running ? t('man.running') : t('man.stopped')}</span>
            <span class="bar"><i style={{ width: st.timerS ? pct(st.timerS - st.remainingS, st.timerS) : '0%' }} /></span>
          </button>
          <button class={`g spd pick${knob === 'speed' ? ' sel' : ''}`} {...gauge('speed')}>
            <span class="lbl">{t('man.speedShort')}</span>
            <span class="big">{st.turbo ? 'T' : st.running ? st.speed : spd}</span>
            <span class="sub">{st.reverse ? t('man.reverse') : t('man.forward')}</span>
            <span class="bar b"><i style={{ width: pct(st.running ? st.speed : spd, 10) }} /></span>
          </button>
          <div class="g">
            <span class="lbl">{t('man.scale')}</span>
            <span class="big">{i.num(st.scaleG)}<small>g</small></span>
            <span class="sub">{st.lidClosed ? t('man.lidClosed') : t('man.lidOpen')}</span>
            <span class="bar b"><i style={{ width: pct(st.scaleG, LIMITS.scaleMaxG) }} /></span>
          </div>
        </div>
        {/* SIM-ENTFERNEN: Simulator-Hände (+100 g, Deckel) */}
        {simLink && (
          <div class="row sim m-sim">
            <button type="button" class="ghost small" onClick={() => simLink?.hands((x) => x.addContent(100))}>{t('man.simAdd')}</button>
            <button type="button" class="ghost small" onClick={() => simLink?.hands((x) => x.setLid(!st.lidClosed))}>{t('cook.simLid')}</button>
          </div>
        )}
      </section>

      <section class="card m-ctl" aria-label={t('nav.manual')}>
        <div id="knob-temp" class={sel('temp')}>
          <span class="lbl">{t('man.temp')}</span>
          <div class="row">
            <button type="button" class="sq" aria-label="−" onClick={() => chT(temp === null ? null : temp - 5 < LIMITS.tempMinC ? null : temp - 5)}>−</button>
            <span class="val">{temp === null ? t('man.off') : `${temp}°`}</span>
            <button type="button" class="sq" aria-label="+" onClick={() => chT(temp === null ? LIMITS.tempMinC : Math.min(LIMITS.tempMaxC, temp + 5))}>+</button>
          </div>
          <div class="presets">{TEMPS.map((v) => <button type="button" class={chip(temp === v)} onClick={() => chT(v)}>{v === null ? t('man.off') : `${v}°`}</button>)}</div>
        </div>
        <div id="knob-time" class={sel('time')}>
          <span class="lbl">{t('man.time')}</span>
          <div class="row">
            <button type="button" class="sq" aria-label="−" onClick={() => chTime(time - (time > 120 ? 60 : 10))}>−</button>
            <span class="val">{i.time(time)}</span>
            <button type="button" class="sq" aria-label="+" onClick={() => chTime(time + (time >= 120 ? 60 : 10))}>+</button>
          </div>
          <div class="presets">{TIMES.map((v) => <button type="button" class={chip(time === v)} onClick={() => chTime(v)}>{i.time(v)}</button>)}</div>
        </div>
        <div id="knob-speed" class={sel('speed')}>
          <span class="lbl">{t('man.speed', { n: String(spd), max: String(speedMax) })}</span>
          <div class="row">
            <button type="button" class="sq" aria-label="−" onClick={() => chSpeed(spd - 1)}>−</button>
            <span class="val">{spd}</span>
            <button type="button" class="sq" aria-label="+" onClick={() => chSpeed(spd + 1)}>+</button>
            <button type="button" class={chip(st.reverse, true)} aria-pressed={st.reverse} onClick={() => send({ reverse: !st.reverse })}>⟲ {t('man.reverse')}</button>
          </div>
          <div class="presets">
            {SPEEDS.map((v) => <button type="button" class={chip(spd === v, true)} disabled={v > speedMax} onClick={() => chSpeed(v)}>{v}</button>)}
            <button type="button" class={chip(st.turbo, true)} disabled={hot} onClick={() => void link.send({ kind: 'turbo', time_s: 2 })}>{t('man.turbo')}</button>
          </div>
          {hot && <div class="hint">{t('man.hotLimit')}</div>}
        </div>
      </section>

      <div class="dock m-run">
        <button type="button" class={`go${st.running ? ' pause' : ''}`} onClick={() => void toggle()}>{st.running ? t('cook.pause') : t('cook.start')}</button>
        <button type="button" class="ghost" onClick={() => void link.send({ kind: 'tare' })}>{t('man.tare')}</button>
      </div>
    </div>
  );
}
