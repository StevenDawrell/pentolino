import { useEffect, useRef, useState } from 'preact/hooks';
import { platform } from '../access';
import { notifyIsNative } from '../notify';
import { soundLocked } from '../sounds';
import { store, useStore } from '../store';
import { leftS, MAX_TIMERS, NAME_MAX, TIMER_MAX_MIN, type Timer } from '../timers';
import { PlusMinus } from './Hold';
import { IconBell, IconTimer } from './icons';
import { useTick } from './tick';

const MINUTES = [3, 5, 8, 10, 12, 20, 45];
/** Zuletzt gestellte Dauer, solange die App offen ist. */
let lastMinutes = 10;

/** Knopf in der Kopfzeile. */
export function TimerButton() {
  const { timerPanel } = useStore();
  return (
    <button type="button" class={`tbtn${timerPanel ? ' on' : ''}`} aria-label={store.t('timer.title')} title={store.t('timer.title')} aria-expanded={timerPanel}
      onClick={() => store.set({ timerPanel: !timerPanel })}><IconTimer /></button>
  );
}

/** Laufende Timer unter der Kopfzeile, auf jeder Seite. Abgelaufene schaltet ein Tipp aus. */
export function TimerRow({ inert }: { inert: boolean }) {
  const { timers } = useStore();
  const t = store.t;
  useTick(1000, timers.length > 0);
  if (!timers.length) return null;
  return (
    <div class="timers" inert={inert}>
      {timers.map((x) => {
        const name = store.timerName(x);
        const left = leftS(x);
        return left > 0
          ? <button key={x.id} type="button" class="timer" onClick={() => store.set({ timerPanel: true })}><IconTimer /><b>{name}</b><span>{store.i18n.time(left)}</span></button>
          : <button key={x.id} type="button" class="timer up" aria-label={t('timer.ok', { name })} onClick={() => store.removeTimer(x.id)}><IconBell /><b>{name}</b><span>{t('timer.up')} ✕</span></button>;
      })}
      {soundLocked() && <span class="timer-tap" role="status">{t('timer.tap')}</span>}
    </div>
  );
}

/** Timer stellen und löschen. Steht im Fluss der Seite, damit STOPP darüber frei bleibt. */
export function TimerPanel() {
  const s = useStore();
  const t = store.t;
  const [name, setName] = useState('');
  const [minutes, setMinutesState] = useState(lastMinutes);
  const setMinutes = (n: number) => { lastMinutes = Math.max(1, Math.min(TIMER_MAX_MIN, n)); setMinutesState(lastMinutes); };
  const box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.closest('.main')?.scrollTo(0, 0); box.current?.focus({ preventScroll: true }); }, []);
  useTick(1000, s.timers.length > 0);
  const full = s.timers.length >= MAX_TIMERS;
  const start = () => {
    store.addTimer(name, minutes);
    setName('');
    store.set({ timerPanel: false });
  };
  const phoneBrowser = !notifyIsNative && platform() !== 'desktop';
  const when = (x: Timer) => {
    const late = Math.floor((Date.now() - x.endsAt) / 60_000);
    if (leftS(x) > 0) return t('timer.at', { time: store.i18n.clock(x.endsAt) });
    return late > 0 ? `${t('timer.up')} (${t('timer.since', { min: late })})` : t('timer.up');
  };
  return (
    <section ref={box} tabIndex={-1} class="card tpanel" aria-labelledby="timer-t" onKeyDown={(e) => e.key === 'Escape' && store.set({ timerPanel: false })}>
      <div class="row between">
        <h2 id="timer-t">{t('timer.title')}</h2>
        <button type="button" class="ghost small" aria-label={t('timer.close')} onClick={() => store.set({ timerPanel: false })}>✕</button>
      </div>
      {s.timers.length > 0 && (
        <div class="list">
          {s.timers.map((x) => (
            <div class="item" key={x.id}>
              <span class="t"><b>{store.timerName(x)}</b><br /><span class="sub">{when(x)}</span></span>
              <b class="num">{store.i18n.time(leftS(x))}</b>
              <button type="button" class="ghost small" aria-label={t('timer.delete', { name: store.timerName(x) })} onClick={() => store.removeTimer(x.id)}>✕</button>
            </div>
          ))}
        </div>
      )}
      <div class="tform">
        <div class="stack">
          <input class="field" value={name} maxLength={NAME_MAX} aria-label={t('timer.name')} placeholder={t('timer.namePh')} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          <div class="presets">
            {t('timer.names').split(', ').map((x) => <button type="button" class={`chip${name === x ? ' on' : ''}`} aria-pressed={name === x} onClick={() => setName(name === x ? '' : x)}>{x}</button>)}
          </div>
        </div>
        <div class="stack">
          <div class="row">
            <PlusMinus name={t('timer.length')} value={t('timer.min', { n: minutes })} min={minutes <= 1} max={minutes >= TIMER_MAX_MIN} step={(d) => setMinutes(minutes + d)} />
          </div>
          <div class="presets">{MINUTES.map((n) => <button type="button" class={`chip${minutes === n ? ' on' : ''}`} aria-pressed={minutes === n} onClick={() => setMinutes(n)}>{n}</button>)}</div>
        </div>
      </div>
      <button type="button" class="go" disabled={full} onClick={start}>{t('timer.start')}</button>
      <p class="sub">{full ? t('timer.full', { n: MAX_TIMERS }) : t(phoneBrowser ? 'timer.onlyPhone' : 'timer.only')}</p>
    </section>
  );
}
