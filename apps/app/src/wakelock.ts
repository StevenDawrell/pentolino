/**
 * Hält den Bildschirm beim Kochen an: mit Teig an den Fingern will niemand entsperren.
 * Der Browser gibt die Sperre frei, wenn die App im Hintergrund ist; beim Zurückkehren
 * holen wir sie uns wieder.
 */
let wanted = false;
let sentinel: WakeLockSentinel | null = null;

async function acquire(): Promise<void> {
  if (!wanted || sentinel || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
  try {
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener('release', () => { sentinel = null; });
  } catch {
    /* z. B. Energiesparmodus: dann eben ohne. */
  }
}

export function keepAwake(on: boolean): void {
  wanted = on;
  if (on) void acquire();
  else if (sentinel) { void sentinel.release(); sentinel = null; }
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void acquire());
