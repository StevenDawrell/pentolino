import { isMachineError, type Command, type DeviceMode } from '@pentolino/device';
import { LIMITS, maxSpeed, weighWindow } from '@pentolino/recipe';
import { useEffect, useRef, useState } from 'preact/hooks';
import { WeighCue } from '../cues';
import { buzz } from '../haptics';
import { FIXED, lacking, QUICK, quickHand, underway, type Quick } from '../quick';
import { play } from '../sounds';
import { clock } from '../stage';
import { link, sim as simLink, store, useStore } from '../store';
import { PlusMinus } from '../ui/Hold';
import { Live, Weighing } from '../ui/Pot';
import { Handgrip } from '../ui/Stage';

const TEMPS = [null, 50, 70, 90, 100, 120] as const;
const TIMES = [30, 60, 300, 600, 1200, 1800];
const SPEEDS = [1, 2, 4, 6, 8, 10];
const TARGETS = [100, 250, 500, 1000];
/** Beim Gedrückthalten soll nicht jeder Zwischenwert ans Gerät. */
const SEND_MS = 200;
const TURBO_S = 2;
/** So lange bleibt das Bild mit der Turbo-Taste stehen, wenn niemand sie drückt. */
const HOLD_MS = 15_000;
type Knob = 'temp' | 'time' | 'speed' | 'scale';
type Values = Omit<Extract<Command, { kind: 'set' }>, 'kind'>;
let lastKnob: Knob = 'temp';
/** Bleibt beim Blättern zwischen den Seiten stehen. */
let lastTarget: number | null = null;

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
  /** „Turbo“ läuft am echten Gerät nur, solange jemand seine Taste hält. Bis dahin zeigt das Bild, welche. */
  const [hold, setHold] = useState(false);
  const setKnob = (k: Knob) => { lastKnob = k; setKnobState(k); setHold(false); };
  // Kneten und Dampfgaren regelt das Gerät selbst. Läuft oder wartet so ein Programm, gilt das auch hier.
  const [mode, setMode] = useState<DeviceMode>(st.running || st.awaitingStart || st.remainingS > 0 ? st.mode : 'normal');
  const fixed = mode === 'normal' ? null : FIXED[mode];
  const [temp, setTemp] = useState<number | null>(fixed ? fixed.temp_c : st.targetTempC);
  const [time, setTime] = useState(st.timerS || 300);
  const [speed, setSpeed] = useState(fixed?.speed ?? (st.speed || 2));
  const [reverse, setReverse] = useState(st.reverse);
  const [quick, setQuick] = useState<Quick | null>(null);
  const [target, setTargetState] = useState(lastTarget);
  /** „Start“ wurde getippt, obwohl laut Waage zu wenig im Topf ist. */
  const [askedAt, setAskedAt] = useState<number | null>(null);
  /** Angehalten oder am Gerät wartend ist das Programm schon unterwegs, dann fragt niemand mehr nach der Menge. */
  const begun = underway(st);
  const missing = quick && !begun && st.connected ? lacking(quick, st.scaleG) : 0;
  // Kommt danach noch etwas in den Topf, gilt die Rückfrage nicht mehr.
  const asked = askedAt !== null && Math.abs(askedAt - missing) <= 5;
  const goal = quick ? quick.goal ?? null : target;
  const hot = st.tempC > LIMITS.hotThresholdC || (temp ?? 0) > LIMITS.hotThresholdC;
  const gentle = maxSpeed(temp, reverse) < LIMITS.speedMax;
  const speedMax = Math.min(hot ? LIMITS.hotSpeedMax : LIMITS.speedMax, maxSpeed(temp, reverse));
  const spd = Math.min(speed, speedMax);

  const cue = useRef(new WeighCue());
  const waiting = useRef<{ values: Values; timer: ReturnType<typeof setTimeout> } | null>(null);
  /** Schickt ab, was sich zuletzt geändert hat. */
  const flush = () => {
    const p = waiting.current;
    waiting.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    // Ohne Gerät darf man die Regler bewegen, gesendet wird dann erst beim Start.
    if (!link.status.connected) return;
    void store.send({ kind: 'set', ...p.values }).then((ok) => {
      // Nimmt das laufende Gerät die Stufe nicht an, zeigt der Regler wieder, was wirklich läuft.
      if (!ok && p.values.speed && link.status.running) setSpeed(link.status.speed || p.values.speed);
    });
  };
  const send = (p: Values) => {
    clearTimeout(waiting.current?.timer);
    waiting.current = { values: { ...waiting.current?.values, ...p }, timer: setTimeout(flush, SEND_MS) };
  };
  useEffect(() => flush, []);
  useEffect(() => {
    if (st.turbo || st.running || !st.connected) setHold(false);
    const timer = hold && setTimeout(() => setHold(false), HOLD_MS);
    return () => { if (timer) clearTimeout(timer); };
  }, [hold, st.turbo, st.running, st.connected]);
  const turbo = () => void store.send({ kind: 'turbo', time_s: TURBO_S }).then((ok) => setHold(ok && !link.status.turbo));
  const pick = (q: Quick | null) => { setQuick(q); setAskedAt(null); cue.current.reset(); };
  /** Von Hand verstellt, das ist dann kein festes Programm mehr. */
  const own = (): Values => {
    pick(null);
    if (mode === 'normal') return {};
    setMode('normal');
    return { mode: 'normal', temp_c: temp, speed: spd };
  };
  const chT = (v: number | null) => { setTemp(v); send({ ...own(), temp_c: v }); };
  const stepT = (d: number) => chT(temp === null ? (d > 0 ? LIMITS.tempMinC : null) : temp + d * 5 < LIMITS.tempMinC ? null : Math.min(LIMITS.tempMaxC, temp + d * 5));
  const chTime = (v: number) => { const x = Math.max(0, Math.min(mode === 'knead' ? LIMITS.kneadMaxS : LIMITS.timeMaxS, v)); setTime(x); send({ time_s: x }); };
  const chSpeed = (v: number) => {
    const x = Math.max(1, Math.min(speedMax, v));
    setSpeed(x);
    send({ ...own(), speed: x });
  };
  const chReverse = () => { setReverse(!reverse); send({ ...own(), reverse: !reverse }); };
  /** Kneten und Dampfgaren kennen keine eigene Temperatur und Stufe, die setzt das Gerät. */
  const values = (m: DeviceMode, v: { temp_c: number | null; speed: number }, rev: boolean): Values =>
    (m === 'normal' ? { mode: m, ...v, reverse: rev } : { mode: m, temp_c: null, speed: 0, reverse: false });
  /** Stellt nur ein. Losgehen darf nichts, bevor jemand die Mengen gelesen und „Start“ getippt hat. */
  const prepare = (q: Quick) => {
    pick(q);
    setMode(q.mode);
    setTemp(q.temp_c);
    setSpeed(q.speed);
    setReverse(false);
    setTime(q.time_s);
    // Als Nächstes kommt etwas in den Topf, also gleich das Gerät mit der Waage zeigen.
    setKnob('scale');
    send({ ...values(q.mode, { temp_c: q.temp_c, speed: Math.min(q.speed, st.tempC > LIMITS.hotThresholdC ? LIMITS.hotSpeedMax : LIMITS.speedMax) }, false), time_s: q.time_s });
  };
  const toggle = async () => {
    flush();
    if (st.running) return void store.send({ kind: 'pause' });
    if (missing && !asked) return setAskedAt(missing);
    setAskedAt(null);
    // Nur starten, wenn die Werte angekommen sind. Sonst liefe das Gerät mit alten.
    if (await store.send({ kind: 'set', ...values(mode, { temp_c: temp, speed: spd }, reverse), time_s: link.status.remainingS > 0 ? undefined : time })) await store.send({ kind: 'start' });
  };

  const setTarget = (g: number | null) => { if (quick) pick(null); lastTarget = g === null ? null : Math.max(5, Math.min(LIMITS.scaleMaxG, g)); setTargetState(lastTarget); cue.current.reset(); };
  /** Kleine Mengen genau, große in größeren Schritten. */
  const stepTarget = (d: number) => {
    const g = target ?? 0;
    const by = (d > 0 ? g : g - 1) >= 500 ? 50 : (d > 0 ? g : g - 1) >= 100 ? 10 : 5;
    setTarget(g + d * by < 5 ? null : g + d * by);
  };
  useEffect(() => {
    // Beim Rühren zappelt die Waage, dann ist sie kein Maß. Und beim Kochen nach Rezept klingelt schon das Rezept.
    if (goal === null || !st.connected || begun || store.session) return;
    const w = weighWindow(goal, s.settings.weighTolerancePct);
    const hit = cue.current.update(st.scaleG, quick ? { min: w.min, max: LIMITS.fillMaxG } : w);
    if (!hit) return;
    play(hit);
    buzz(hit === 'ok' ? 'hit' : 'tooMuch');
  }, [st.clockS, goal]);
  /** Diese Taste ist jetzt am Gerät zu drücken. */
  const key = st.awaitingStart ? 'start' : hold ? 'turbo' : null;
  // Auf dem Handy läge das Gerät sonst halb unter „Start“.
  const potBox = useRef<HTMLElement>(null);
  useEffect(() => { if (knob === 'scale' || key) potBox.current?.firstElementChild?.scrollIntoView({ block: 'nearest' }); }, [knob, key, quick, goal === null]);
  // Beim Rühren zappelt die Waage, der Inhalt bleibt aber derselbe.
  const resting = useRef(0);
  if (!st.running) resting.current = st.connected ? st.scaleG : 0;
  const potOff = st.connected && !st.running && st.scaleG <= -200;
  const display = { temperatur: (st.running ? st.targetTempC : temp) ?? undefined, zeit: clock(begun ? st.remainingS : time), tempo: st.running ? st.speed : spd };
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
      <section class="m-quick" aria-label={t('quick.title')}>
        <div class="quicks">
          {/* Wartet das Gerät schon auf seine Taste, hat es noch die alten Werte. Dann hier nichts anderes zeigen. */}
          {QUICK.map((q) => <button type="button" class={`chip${quick?.id === q.id ? ' on' : ''}`} aria-pressed={quick?.id === q.id} disabled={st.running || st.awaitingStart} onClick={() => prepare(q)}>{t(`quick.${q.id}`)}</button>)}
        </div>
        {quick && !st.running && <div class="hint blue" role="status">{t(`quick.${quick.id}.info`, quick.info)}{st.transport !== 'sim' && ` ${t('quick.ready')}`}</div>}
      </section>
      <section class="card m-stat" aria-label="Status">
        <div class="gauges">
          <button class={`g heat pick${knob === 'temp' ? ' sel' : ''}`} {...gauge('temp')}>
            <span class="lbl">{t('man.temp')}</span>
            <span class="big">{st.connected ? i.num(st.tempC) : '–'}<small>°C</small></span>
            <span class="sub">{t('man.target', { v: temp ? `${temp} °C` : t('man.off') })}</span>
            <span class="bar"><i style={{ width: pct(st.connected ? st.tempC : 0, 130) }} /></span>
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
            <span class="sub">{(st.running ? st.reverse : reverse) ? t('man.reverse') : t('man.forward')}</span>
            <span class="bar b"><i style={{ width: pct(st.running ? st.speed : spd, 10) }} /></span>
          </button>
          <button class={`g pick${knob === 'scale' ? ' sel' : ''}`} {...gauge('scale')}>
            <span class="lbl">{t('man.scale')}</span>
            <span class="big">{st.connected ? i.num(st.scaleG) : '–'}<small>g</small></span>
            <span class="sub">{!st.connected ? t('conn.off') : st.lidClosed ? t('man.lidClosed') : t('man.lidOpen')}</span>
            <span class="bar b"><i style={{ width: pct(st.scaleG, target ?? LIMITS.scaleMaxG) }} /></span>
          </button>
        </div>
        {/* Demo-Modus: Simulator-Hände (+100 g, Deckel) */}
        {simLink && (
          <div class="row sim m-sim">
            <button type="button" class="ghost small" onClick={() => simLink?.hands((x) => x.addContent(100))}>{t('man.simAdd')}</button>
            {key && <button type="button" class="ghost small" onClick={() => simLink?.hands((x) => (key === 'start' ? x.pressStart() : x.holdTurbo(TURBO_S)))}>{t(key === 'start' ? 'cook.simStart' : 'cook.simTurbo')}</button>}
            <button type="button" class="ghost small" onClick={() => simLink?.hands((x) => x.setLid(!st.lidClosed))}>{t('cook.simLid')}</button>
          </div>
        )}
      </section>

      <section class={`card m-dev${knob === 'scale' || key ? ' sel' : ''}`} ref={potBox} aria-label={t('man.device')}>
        {key ? <Handgrip scene={key} program={display} />
          : goal !== null && !begun
            ? <Weighing got={resting.current} target={goal} max={quick ? LIMITS.fillMaxG : undefined} off={potOff} water={quick?.water} lid={st.lidClosed} hand={quick && st.connected && !potOff ? quickHand(quick, st.scaleG, st.lidClosed) : null} />
            : <Live grams={resting.current} water={quick?.water} lid={st.lidClosed} off={potOff} display={display} speed={st.turbo ? LIMITS.speedMax : st.running ? (st.reverse ? -1 : 1) * st.speed : 0} />}
      </section>

      <section id="knob-scale" class={`card m-scale${knob === 'scale' && !quick ? ' sel' : ''}`} aria-labelledby="target-t">
        <h2 id="target-t">{t('target.title')}</h2>
        <div class="row">
          <PlusMinus name={t('target.title')} value={target === null ? t('target.off') : `${i.num(target)} g`} min={target === null} max={target === LIMITS.scaleMaxG} step={stepTarget} />
        </div>
        <div class="presets tpre">
          <button type="button" class={chip(target === null)} aria-pressed={target === null} onClick={() => setTarget(null)}>{t('target.off')}</button>
          {TARGETS.map((g) => <button type="button" class={chip(target === g)} aria-pressed={target === g} onClick={() => setTarget(g)}>{i.num(g)} g</button>)}
        </div>
        {target === null && <p class="sub">{t('target.hint')}</p>}
      </section>

      <section class={`card m-ctl${knob === 'scale' || key ? ' away' : ''}`} aria-label={t('nav.manual')}>
        <div id="knob-temp" class={sel('temp')}>
          <span class="lbl">{t('man.temp')}</span>
          <div class="row">
            <PlusMinus name={t('man.temp')} value={temp === null ? t('man.off') : `${temp}°`} step={stepT} />
          </div>
          <div class="presets">{TEMPS.map((v) => <button type="button" class={chip(temp === v)} onClick={() => chT(v)}>{v === null ? t('man.off') : `${v}°`}</button>)}</div>
        </div>
        <div id="knob-time" class={sel('time')}>
          <span class="lbl">{t('man.time')}</span>
          <div class="row">
            <PlusMinus name={t('man.time')} value={i.time(time)} step={(d) => chTime(time + d * ((d > 0 ? time >= 120 : time > 120) ? 60 : 10))} />
          </div>
          <div class="presets">{TIMES.map((v) => <button type="button" class={chip(time === v)} disabled={mode === 'knead' && v > LIMITS.kneadMaxS} onClick={() => chTime(v)}>{i.time(v)}</button>)}</div>
        </div>
        <div id="knob-speed" class={sel('speed')}>
          <span class="lbl">{t('man.speed', { n: String(spd), max: String(speedMax) })}</span>
          <div class="row">
            <PlusMinus name={t('man.speedShort')} value={spd} step={(d) => chSpeed(spd + d)} />
            <button type="button" class={chip(reverse, true)} aria-pressed={reverse} onClick={chReverse}>⟲ {t('man.reverse')}</button>
          </div>
          <div class="presets">
            {SPEEDS.map((v) => <button type="button" class={chip(spd === v, true)} disabled={v > speedMax} onClick={() => chSpeed(v)}>{v}</button>)}
            <button type="button" class={chip(st.turbo, true)} disabled={hot} onClick={turbo}>{t('man.turbo')}</button>
          </div>
          {gentle ? <div class="hint">{t('man.gentleLimit')}</div> : hot && <div class="hint">{t('man.hotLimit')}</div>}
        </div>
      </section>

      {isMachineError(st.error) && <div class="hint" role="alert">{t(`err.${st.error}`)}</div>}
      <div class="dock m-run">
        {key && <div class="hint blue press" role="alert">{key === 'start' ? t('cook.pressStart') : t('cook.holdTurbo', { seconds: TURBO_S })}</div>}
        {missing > 0 && asked && <div class="hint press" role="alert">{t('quick.lack', { g: i.num(Math.max(0, st.scaleG)) })}</div>}
        {st.connected
          ? <button type="button" class={`go${st.running ? ' pause' : missing && !asked ? ' wait' : ''}`} onClick={() => void toggle()}>{st.running ? t('cook.pause') : !missing ? t('cook.start') : asked ? t('kit.anyway') : quick?.water ? t('quick.needWater', { ml: i.num(missing) }) : t('quick.needFood')}</button>
          : <button type="button" class="go" onClick={() => store.askConnect()}>{t('home.quick.connect')}</button>}
        <button type="button" class="ghost" disabled={!st.connected} onClick={() => void store.send({ kind: 'tare' })}>{t('man.tare')}</button>
      </div>
    </div>
  );
}
