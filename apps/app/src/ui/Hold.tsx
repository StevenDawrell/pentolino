import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { store } from '../store';

/** So lange halten, bis es von selbst weiterzählt. */
const FIRST_MS = 450;
const SLOW_MS = 180;
const FAST_MS = 60;

/**
 * Knopf, der beim Gedrückthalten weiterzählt, erst langsam, dann schneller. Ein kurzer Tipp, Tastatur und
 * Vorlesehilfen lösen wie jeder andere Knopf genau einen Schritt aus.
 */
export function Hold({ step, label, disabled = false, class: cls = 'sq', children }: {
  step: () => void;
  label: string;
  disabled?: boolean;
  class?: string;
  children: ComponentChildren;
}) {
  // Der Takt läuft über mehrere Zeichnungen hinweg und braucht jedes Mal die neuesten Werte.
  const now = useRef({ step, disabled });
  now.current = { step, disabled };
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const counted = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    counted.current = false;
    let wait = SLOW_MS;
    const again = () => {
      if (now.current.disabled) return;
      counted.current = true;
      now.current.step();
      timer.current = setTimeout(again, wait);
      wait = Math.max(FAST_MS, wait * 0.9);
    };
    stop();
    timer.current = setTimeout(again, FIRST_MS);
  };
  const click = (e: MouseEvent) => {
    stop();
    // Das Loslassen nach dem Halten ist kein weiterer Tipp. `detail` 0 heißt Tastatur oder Vorlesehilfe.
    if (e.detail !== 0 && counted.current) counted.current = false;
    else step();
  };
  return (
    <button type="button" class={`${cls} hold`} aria-label={label} disabled={disabled} onClick={click}
      onPointerDown={down} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop} onContextMenu={(e) => e.preventDefault()}>
      {children}
    </button>
  );
}

/** Minus, Wert, Plus. `min`/`max` = Ende erreicht. */
export function PlusMinus({ name, value, step, min = false, max = false, small = false }: {
  /** Was verstellt wird, für Vorlesehilfen. */
  name: string;
  value: ComponentChildren;
  step: (d: 1 | -1) => void;
  min?: boolean;
  max?: boolean;
  small?: boolean;
}) {
  return (
    <>
      <Hold label={store.t('hold.less', { name })} disabled={min} step={() => step(-1)}>−</Hold>
      {small ? <b aria-live="polite">{value}</b> : <span class="val" aria-live="polite">{value}</span>}
      <Hold label={store.t('hold.more', { name })} disabled={max} step={() => step(1)}>+</Hold>
    </>
  );
}
