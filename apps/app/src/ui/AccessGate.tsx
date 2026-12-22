import { useEffect, useRef, useState } from 'preact/hooks';
import type { MessageKey } from '@pentolino/i18n';
import { store, type State } from '../store';
import { browserName } from '../access';

/**
 * Großer Hinweis, wenn Bluetooth oder WLAN nicht freigegeben sind.
 * Ohne Freigabe kann die App den Compact nicht steuern, also deckt er alles ab
 * und sagt in wenigen Schritten, wie man es behebt.
 */
export function AccessGate({ access }: { access: NonNullable<State['access']> }) {
  const t = store.t;
  const { problem, steps } = access;
  const lan = problem === 'lanDenied';
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => main.current?.focus({ preventScroll: true }), [problem]);

  const retry = async () => {
    setChecking(true);
    await store.checkAccess();
    setChecking(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href.split('?')[0]!);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const canRetry = steps.includes('retry');
  const canCopy = steps.includes('copyLink');

  return (
    <div class="gate" role="alertdialog" aria-modal="true" aria-labelledby="gate-t" aria-describedby="gate-d">
      <div class="gate-card">
        <svg class="gate-ic" viewBox="0 0 64 64" aria-hidden="true">
          {lan ? (
            <g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
              <path d="M10 26a32 32 0 0 1 44 0M17 34a22 22 0 0 1 30 0M24 42a12 12 0 0 1 16 0" />
              <circle cx="32" cy="50" r="3" fill="currentColor" />
            </g>
          ) : (
            <path d="M20 20l24 24-12 12V8l12 12-24 24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
          )}
          <path d="M8 8l48 48" stroke="var(--err)" stroke-width="6" stroke-linecap="round" />
        </svg>
        <h2 id="gate-t">{t(`acc.${problem}.title` as MessageKey)}</h2>
        <p id="gate-d" class="gate-lead">{t(`acc.${problem}.text` as MessageKey)}</p>
        <p class="gate-no">{t('acc.cannot')}</p>
        <div class="gate-fix">
          <span class="lbl">{t('acc.fix')}</span>
          <ol>
            {steps.map((s) => <li>{t(`acc.step.${s}` as MessageKey, { browser: browserName() })}</li>)}
          </ol>
        </div>
        {canCopy && (
          <button ref={main} type="button" class="go" onClick={() => void copy()}>
            {copied ? t('acc.copied') : t('acc.copy')}
          </button>
        )}
        {canRetry && (
          <button ref={canCopy ? undefined : main} type="button" class="go" disabled={checking} onClick={() => void retry()}>
            {t('acc.retry')}
          </button>
        )}
        <button type="button" class="ghost" onClick={() => { store.set({ access: null }); store.closeGuide(true); }}>{t('acc.later')}</button>
      </div>
    </div>
  );
}
