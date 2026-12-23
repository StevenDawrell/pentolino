import { useState } from 'preact/hooks';
import { install } from '../pwa';
import { store, useStore } from '../store';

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

/** Eintrag auf der Startseite. Verschwindet, sobald Pentolino installiert ist oder es hier nicht geht. */
export function InstallItem() {
  const { install: how } = useStore();
  const t = store.t;
  const [open, setOpen] = useState(false);
  if (!how) return null;
  return (
    <>
      <button type="button" class="item" aria-expanded={how === 'ios' ? open : undefined} onClick={() => (how === 'ios' ? setOpen(!open) : void install())}>
        <span class="n">↓</span>
        <span class="t"><b>{t('inst.title')}</b><br /><span class="sub">{t(how === 'ios' ? 'inst.iosWhy' : 'inst.why')}</span></span>
      </button>
      {open && <Steps />}
    </>
  );
}

/** Dasselbe in den Einstellungen. */
export function InstallBox() {
  const { install: how } = useStore();
  const t = store.t;
  if (!how) return null;
  return (
    <div class="sect">
      <span class="lbl">{t('inst.title')}</span>
      {how === 'ios' ? <Steps /> : <div class="row"><button type="button" class="go small" onClick={() => void install()}>{t('inst.go')}</button></div>}
      <p class="sub" style={{ margin: 0 }}>{t(how === 'ios' ? 'inst.iosWhy' : 'inst.why')}</p>
    </div>
  );
}
