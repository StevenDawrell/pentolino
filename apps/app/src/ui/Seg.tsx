/**
 * Unterreiter als große Segmente. `narrow` blendet sie auf breiten Bildschirmen aus,
 * wo ohnehin alle Teile nebeneinander Platz haben.
 */
export function Seg<T extends string>({ value, options, onChange, label, narrow = false }: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  narrow?: boolean;
}) {
  return (
    <div class={`seg${narrow ? ' narrow' : ''}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button type="button" role="tab" aria-selected={value === o.id} class={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
