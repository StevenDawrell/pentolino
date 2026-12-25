import { useEffect, useState } from 'preact/hooks';

/** Zeichnet die Komponente alle `ms` neu, z. B. für eine laufende Uhr. */
export function useTick(ms: number, on = true): void {
  const [, force] = useState(0);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => force((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms, on]);
}
