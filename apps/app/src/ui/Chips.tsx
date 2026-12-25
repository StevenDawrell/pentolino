import { useState } from 'preact/hooks';
import { store } from '../store';

/** Auswahl zum Antippen, eigene Einträge lassen sich dazuschreiben. `known` sind die festen Vorschläge. */
export function Chips({ known, on, onChange, add, label = (x) => x }: {
  known: readonly string[];
  on: readonly string[];
  onChange: (on: string[]) => void;
  /** Beschriftung des Eingabefelds. */
  add: string;
  label?: (x: string) => string;
}) {
  const t = store.t;
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const toggle = (x: string) => onChange(on.includes(x) ? on.filter((y) => y !== x) : [...on, x]);
  const take = () => {
    const v = text.trim();
    // Wer einen Vorschlag abtippt, meint den Vorschlag.
    const same = known.find((x) => label(x).toLowerCase() === v.toLowerCase()) ?? v;
    if (v && !on.includes(same)) onChange([...on, same]);
    setText('');
    setAdding(false);
  };
  return (
    <>
      <div class="presets">
        {[...known, ...on.filter((x) => !known.includes(x))].map((x) => (
          <button type="button" class={`chip${on.includes(x) ? ' on' : ''}`} aria-pressed={on.includes(x)} onClick={() => toggle(x)}>{label(x)}</button>
        ))}
        {!adding && <button type="button" class="chip" aria-label={add} title={add} onClick={() => setAdding(true)}>＋</button>}
      </div>
      {adding && (
        <div class="row">
          <input class="field" ref={(e) => e?.focus()} value={text} placeholder={add} aria-label={add} maxLength={60}
            onInput={(e) => setText((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && take()} />
          <button type="button" class="ghost small" onClick={take}>{t('ai.add')}</button>
        </div>
      )}
    </>
  );
}
