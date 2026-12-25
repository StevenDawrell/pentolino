import type { CookView } from '@pentolino/cook';
import { isMachineStep } from '@pentolino/recipe';
import { useRef } from 'preact/hooks';
import { secondsLeft, steadyEnd } from '../recipeInfo';
import { sim as simLink, store } from '../store';
import { useTick } from './tick';

/** Alle Schritte des Rezepts auf einen Blick, dazu wann es ungefähr fertig ist. Hand und Maschine haben die Farben von Topf und Ring. */
export function StepBar({ v }: { v: CookView }) {
  const steps = store.session?.steps ?? [];
  const end = useRef(0);
  // Wer trödelt, wird später fertig, auch wenn sich das Gerät gerade nicht meldet.
  useTick(15_000);
  end.current = steadyEnd(end.current, Date.now() + secondsLeft(steps, v, simLink?.timeScale) * 1000);
  const filled = (n: number) => (n < v.index ? 1 : n === v.index ? v.progress : 0);
  return (
    <div class="prog" aria-live="off">
      <span class="prog-bar" aria-hidden="true">
        {steps.map((st, n) => <i class={`${isMachineStep(st) ? 'm' : ''}${n === v.index ? ' now' : ''}`}><b style={{ width: `${Math.round(filled(n) * 100)}%` }} /></i>)}
      </span>
      <span class="sub">{store.t('prog.end', { time: store.i18n.clock(end.current) })}</span>
    </div>
  );
}
