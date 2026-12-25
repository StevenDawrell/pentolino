import { useState } from 'preact/hooks';
import { install } from '../pwa';
import { store, useStore } from '../store';
import { IconInstall } from './icons';

/** iOS lässt keine Seite selbst fragen, dort geht es nur über das Teilen-Menü. */
function Steps() {
  const t = store.t;
  return (
    <div class="hint blue inst">
      <ol><li>{t('inst.ios1')}</li><li>{t('inst.ios2')}</li></ol>
      {store.state.library.length > 1 && <p>{t('inst.move')}</p>}
    </div>
  );
}

/** Steht auf der Startseite unter „Schnell“. Verschwindet, sobald Pentolino installiert ist oder es hier nicht geht. */
export function InstallItem() {
  const { install: how } = useStore();
  const t = store.t;
  const [open, setOpen] = useState(false);
  if (!how) return null;
  return (
    <div class="get-item">
      <button type="button" class="item" aria-expanded={how === 'ios' ? open : undefined} onClick={() => (how === 'ios' ? setOpen(!open) : void install())}>
        <span class="n"><IconInstall /></span>
        <span class="t"><b>{t('inst.title')}</b><br /><span class="sub">{t(how === 'ios' ? 'inst.iosWhy' : 'inst.why')}</span></span>
      </button>
      {open && <Steps />}
    </div>
  );
}
