import { useLayoutEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { readNumber } from '@pentolino/recipe';
import { store } from '../store';

type Attrs = Omit<JSX.IntrinsicElements['input'], 'value' | 'onChange' | 'onInput' | 'onBlur'>;
/** Schreibt die Sprache Dezimalzahlen mit Komma? */
const withComma = () => store.i18n.num(1.5, 1).includes(',');
const show = (v: unknown, comma: boolean): string => {
  if (typeof v !== 'number') return typeof v === 'string' ? v : '';
  const s = String(Math.round(v * 1000) / 1000);
  return comma ? s.replace('.', ',') : s;
};

/**
 * Zahlenfeld, das beim Tippen nicht stört: „1,“ darf kurz dastehen. Unlesbares bleibt als Text im Rezept,
 * dann meldet es die normale Prüfung. `type="number"` würde es still verschlucken.
 */
export function NumField({ value, onChange, ...rest }: Attrs & { value: unknown; onChange: (v: number | string | undefined) => void }) {
  const comma = withComma();
  const [text, setText] = useState(show(value, comma));
  // Von außen geändert, z. B. umgerechnet oder rückgängig gemacht.
  useLayoutEffect(() => { if (readNumber(text, comma) !== value) setText(show(value, comma)); }, [value]);
  return (
    <input {...rest} class={`field num ${rest.class ?? ''}`} type="text" inputMode="decimal" autocomplete="off" value={text}
      onInput={(e) => { const s = (e.target as HTMLInputElement).value; setText(s); onChange(readNumber(s, comma)); }}
      onBlur={() => setText(show(value, comma))} />
  );
}

/** Zeit als Minuten und Sekunden, gespeichert wird in Sekunden. */
export function TimeField({ value, onChange, label, ...rest }: Attrs & { value: unknown; onChange: (v: number | string | undefined) => void; label: string }) {
  const comma = withComma();
  const split = (v: unknown): [string, string] => (typeof v === 'number' ? [show(Math.floor(v / 60), comma), show(v % 60, comma)] : [show(v, comma), '']);
  const join = ([m, s]: readonly [string, string]): number | string | undefined => {
    const [a, b] = [readNumber(m, comma), readNumber(s, comma)];
    if (a === undefined && b === undefined) return undefined;
    if (typeof a === 'string' || typeof b === 'string') return typeof a === 'string' ? a : String(b);
    return Math.round((a ?? 0) * 60 + (b ?? 0));
  };
  const [text, setText] = useState(split(value));
  useLayoutEffect(() => { if (join(text) !== value) setText(split(value)); }, [value]);
  const input = (n: 0 | 1, unit: string) => (
    <label class="ed-time">
      <input {...rest} {...(n === 1 && { 'data-path': undefined })} class="field num" type="text" inputMode="numeric" autocomplete="off" value={text[n]} aria-label={`${label} (${unit})`}
        onInput={(e) => {
          const next: [string, string] = [...text];
          next[n] = (e.target as HTMLInputElement).value;
          setText(next);
          onChange(join(next));
        }}
        onBlur={() => typeof value === 'number' && setText(split(value))} />
      {unit}
    </label>
  );
  return <span class="ed-line">{input(0, 'min')}{input(1, 's')}</span>;
}
