import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { Still } from './Stage';

/** Eigene, schlichte Zeichnungen der Tasten, um die es geht. */
const Key = ({ children, blue, note }: { children: ComponentChildren; blue?: boolean; note?: string }) => (
  <span class={`cg-key${blue ? ' blue' : ''}`} aria-hidden="true">
    <svg viewBox="0 0 32 32">{children}</svg>
    {note && <i>{note}</i>}
  </span>
);

/**
 * Fragt beim Start nach dem Gerät und zeigt, welche Taste wie lange zu drücken ist.
 * Verbinden darf der Browser nur nach einem Tipp, deshalb der Knopf statt einer Suche von selbst.
 */
export function ConnectGuide() {
  const t = store.t;
  const { status } = useStore();
  const [state, setState] = useState<'idle' | 'busy' | 'cancelled' | 'failed'>('idle');
  const main = useRef<HTMLButtonElement>(null);
  const linked = status.connected && status.transport === 'ble';
  useEffect(() => main.current?.focus({ preventScroll: true }), []);
  // Eine abgerissene Verbindung kann von selbst zurückkommen.
  useEffect(() => { if (linked) store.closeGuide(); }, [linked]);

  const search = async () => {
    setState('busy');
    setState(await store.connectCompact());
  };

  return (
    <div class="gate" role="dialog" aria-modal="true" aria-labelledby="cg-t">
      <div class="gate-card cg">
        <h2 id="cg-t">{t('guide.title')}</h2>
        <ol class="cg-steps">
          <li><Key><path d="M16 5v11M9.5 9.5a10 10 0 1 0 13 0" /></Key><span>{t('guide.s1')}</span></li>
          <li class="shot"><Still scene="pair" /><Key note="3 s"><path d="M7 10h18M7 16h18M7 22h18" /></Key><span>{t('guide.s2')}</span></li>
          <li><Key blue><path d="M10 24v-6a5 5 0 1 1 2-9.6 5 5 0 0 1 8 0A5 5 0 1 1 22 18v6zM10 20.5h12" /></Key><span>{t('guide.s3')}</span></li>
          <li><Key><path d="M10 11l12 10-6 5V6l6 5-12 10" /></Key><span>{t('guide.s4')}</span></li>
        </ol>
        <p class="hint cg-hat"><b>{t('guide.hatTitle')}</b> {t('guide.hat')}</p>
        {(state === 'cancelled' || state === 'failed') && <p class="hint blue" role="alert" style={{ margin: 0 }}>{t(`guide.${state}`)}</p>}
        <button ref={main} type="button" class="go" disabled={state === 'busy'} onClick={() => void search()}>
          {state === 'busy' ? t('conn.connecting') : t('wlan.intro.search')}
        </button>
        <button type="button" class="ghost" onClick={() => store.closeGuide(true)}>{t('acc.later')}</button>
      </div>
    </div>
  );
}
