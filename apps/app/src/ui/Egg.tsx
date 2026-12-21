import { useEffect, useRef, useState } from 'preact/hooks';
import { buzz } from '../haptics';
import { speak } from '../speech';
import { store } from '../store';

// Kleines Geheimnis: Dreimal schnell auf „Pentolino“ tippen.
let taps = 0;
let last = 0;

const say = (key: 'egg.cook' | 'egg.stop') => {
  const { voice, speechRate } = store.state.settings;
  if (voice) speak(store.t(key), store.i18n.locale.voice, speechRate);
};

export function eggTap(): void {
  const now = Date.now();
  taps = now - last < 600 ? taps + 1 : 1;
  last = now;
  if (taps < 3) return;
  taps = 0;
  store.set({ egg: true });
  say('egg.cook');
}

/** Höher steigt der Brei nicht. „Deins hört von selbst auf, wenn es fertig ist.“ */
const FULL = 62;
const BUBBLES = [8, 21, 35, 47, 62, 74, 88];

/** Das Zaubertöpfchen kocht, der Brei steigt, und erst „Töpfchen, steh!“ lässt ihn wieder sinken. */
export function Egg() {
  const t = store.t;
  const close = useRef<HTMLButtonElement>(null);
  const [level, setLevel] = useState(0);
  const [stopping, setStopping] = useState(false);

  const stop = () => {
    if (stopping) return;
    setStopping(true);
    setLevel(0);
    say('egg.stop');
    buzz('stop');
    setTimeout(() => store.set({ egg: false }), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 700);
  };
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && stop();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  });
  useEffect(() => {
    if (stopping || level >= FULL) return;
    const id = setTimeout(() => { setLevel(Math.min(FULL, level + 6)); buzz('bubble'); }, level ? 900 : 300);
    return () => clearTimeout(id);
  }, [level, stopping]);

  return (
    <div class={`egg${stopping ? ' bye' : ''}`} role="dialog" aria-modal="true" aria-labelledby="egg-t" onClick={(e) => e.target === e.currentTarget && stop()}>
      <div class="egg-brei" aria-hidden="true" style={{ height: `${level}%` }}>
        {BUBBLES.map((x, i) => <i style={{ left: `${x}%`, animationDelay: `${i * 0.37}s` }} />)}
      </div>
      <div class="egg-card">
        <button type="button" class="egg-tap" aria-label={t('egg.cook')} onClick={() => { setLevel(Math.min(FULL, level + 8)); buzz('bubble'); }}>
          <svg class="egg-pot" viewBox="0 0 512 400" aria-hidden="true">
            <g class="steam" fill="none" stroke="currentColor" stroke-width="18" stroke-linecap="round">
              <path d="M206 150c0-26 22-26 22-52" /><path d="M256 150c0-26 22-26 22-52" /><path d="M306 150c0-26 22-26 22-52" />
            </g>
            <path d="M120 196h272v78a90 90 0 0 1-90 90h-92a90 90 0 0 1-90-90z" fill="var(--acc)" />
            <g class="pot-lid"><rect x="92" y="182" width="328" height="34" rx="17" fill="var(--acc)" /><circle cx="256" cy="174" r="15" fill="var(--acc)" /></g>
            <g class="face" fill="none" stroke="var(--card)" stroke-width="12" stroke-linecap="round"><path d="M212 262v10M300 262v10M228 302q28 24 56 0" /></g>
          </svg>
        </button>
        <h2 id="egg-t">Pentolino</h2>
        <p class="egg-means">{t('egg.means')}</p>
        <p>{t('egg.story')}</p>
        <p class="sub">{t('egg.ps')}</p>
        <button ref={close} type="button" class="go" onClick={stop}>{t('egg.stop')}</button>
      </div>
    </div>
  );
}
