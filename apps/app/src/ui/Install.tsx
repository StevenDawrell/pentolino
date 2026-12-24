import { useEffect, useRef, useState } from 'preact/hooks';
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

/** Knopf unten in der Seitenleiste. Verschwindet, sobald Pentolino installiert ist oder es hier nicht geht. */
export function InstallTab() {
  const { install: how } = useStore();
  const t = store.t;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [open]);
  if (!how) return null;
  return (
    <div class="get" ref={box}>
      <button type="button" class="tab" aria-expanded={how === 'ios' ? open : undefined} onClick={() => (how === 'ios' ? setOpen(!open) : void install())}>
        <IconInstall />
        <span>{t('inst.title')}<small>{t(how === 'ios' ? 'inst.iosWhy' : 'inst.why')}</small></span>
      </button>
      {open && <Steps />}
    </div>
  );
}

/** Dasselbe auf der Startseite, wo die Leiste keinen Platz dafür hat (Handy). */
export function InstallItem() {
  const { install: how } = useStore();
  const t = store.t;
  const [open, setOpen] = useState(false);
  if (!how) return null;
  return (
    <div class="get-item">
      <button type="button" class="item" aria-expanded={how === 'ios' ? open : undefined} onClick={() => (how === 'ios' ? setOpen(!open) : void install())}>
        <span class="n">↓</span>
        <span class="t"><b>{t('inst.title')}</b><br /><span class="sub">{t(how === 'ios' ? 'inst.iosWhy' : 'inst.why')}</span></span>
      </button>
      {open && <Steps />}
    </div>
  );
}
