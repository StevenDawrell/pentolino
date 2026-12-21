import { useEffect, useRef } from 'preact/hooks';
import { store } from '../store';
import { speak } from '../speech';

// Kleines Geheimnis: Dreimal schnell auf „Pentolino“ tippen.
let taps = 0;
let last = 0;

export function eggTap(): void {
  const now = Date.now();
  taps = now - last < 600 ? taps + 1 : 1;
  last = now;
  if (taps >= 3) {
    taps = 0;
    store.set({ egg: true });
    const { voice, speechRate, vibrate } = store.state.settings;
    if (voice) speak(store.t('egg.cook'), store.i18n.locale.voice, speechRate);
    // Kleines Blubbern in der Hand, wenn Vibration erlaubt ist.
    if (vibrate && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([20, 60, 20, 60, 140]);
    }
  }
}

export function Egg() {
  const t = store.t;
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && store.set({ egg: false });
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  return (
    <div class="egg" role="dialog" aria-modal="true" aria-labelledby="egg-t" onClick={(e) => e.target === e.currentTarget && store.set({ egg: false })}>
      <div class="egg-card">
        <svg class="egg-pot" viewBox="0 0 512 400" aria-hidden="true">
          <g class="steam" fill="none" stroke="currentColor" stroke-width="18" stroke-linecap="round">
            <path d="M206 150c0-26 22-26 22-52" /><path d="M256 150c0-26 22-26 22-52" /><path d="M306 150c0-26 22-26 22-52" />
          </g>
          <path d="M120 196h272v78a90 90 0 0 1-90 90h-92a90 90 0 0 1-90-90z" fill="var(--acc)" />
          <rect x="92" y="182" width="328" height="34" rx="17" fill="var(--acc)" opacity=".7" />
        </svg>
        <h2 id="egg-t">Pentolino</h2>
        <p class="egg-means">{t('egg.means')}</p>
        <p>{t('egg.story')}</p>
        <p class="sub">{t('egg.ps')}</p>
        <button ref={close} type="button" class="go" onClick={() => store.set({ egg: false })}>{t('egg.stop')}</button>
      </div>
    </div>
  );
}
