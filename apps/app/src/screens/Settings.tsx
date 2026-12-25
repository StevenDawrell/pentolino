import licenses from '../../../../THIRD-PARTY-LICENSES.txt?raw';
import { LOCALES } from '@pentolino/i18n';
import { DEFAULT_SERVER_URL } from '@pentolino/device';
import { weighWindow } from '@pentolino/recipe';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { platform } from '../access';
import { buzz } from '../haptics';
import type { NotifyState } from '../live';
import { askNotify, notifyIsNative, notifyState, openNotifySettings } from '../notify';
import { link, sim as simLink, store, useStore, type Theme } from '../store';
import { privacyUrl } from '../links';
import { save, sendFile } from '../share';
import { hasProtocol, saveProtocol } from '../protocol';
import { eggTap } from '../ui/Egg';
import { Seg } from '../ui/Seg';
import { WlanSetup } from '../ui/WlanSetup';

const THEMES: Theme[] = ['dark', 'salbei', 'markt', 'apri'];
const SPEEDS = [1, 10, 30, 60];
const RATES = [['set.rate.slow', 0.85], ['set.rate.normal', 1], ['set.rate.fast', 1.2]] as const;

function Toggle({ label, on, set, children }: { label: string; on: boolean; set: (v: boolean) => void; children?: ComponentChildren }) {
  return (
    <div class="sect">
      <label class="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <span class="lbl" style={{ margin: 0 }}>{label}</span>
        <input type="checkbox" class="switch" checked={on} onChange={(e) => set((e.target as HTMLInputElement).checked)} />
      </label>
      {children}
    </div>
  );
}

/** Schalter für Meldungen und Hintergrundbetrieb. Fehlt die Freigabe, steht der Weg dorthin gleich darunter. */
function NotifyBox({ on }: { on: boolean }) {
  const t = store.t;
  const [state, setState] = useState<NotifyState | null>(null);
  useEffect(() => {
    const check = () => void notifyState().then(setState);
    check();
    // Aus den Systemeinstellungen zurück: gleich neu nachsehen.
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, []);
  const ask = () => void askNotify().then((x) => { setState(x); if (x === 'on') store.settings({ notify: true }); });
  const phone = !notifyIsNative && platform() !== 'desktop';
  return (
    <Toggle label={t('set.notify')} on={on} set={(notify) => { store.settings({ notify }); if (notify && state === 'ask') ask(); }}>
      <span class="sub">{t(notifyIsNative ? 'set.notifyApp' : phone ? 'set.notifyPhone' : 'set.notifyWeb')}</span>
      {on && state === 'ask' && <div class="row"><button type="button" class="go small" onClick={ask}>{t('set.notifyAllow')}</button></div>}
      {on && state === 'blocked' && (notifyIsNative
        ? <div class="row"><button type="button" class="go small" onClick={openNotifySettings}>{t('set.notifyAllow')}</button></div>
        : <div class="hint">{t('set.notifyBlocked')}</div>)}
      {on && state === 'none' && !notifyIsNative && <div class="hint">{t(platform() === 'ios' ? 'set.notifyIos' : 'set.notifyNone')}</div>}
    </Toggle>
  );
}

/** Alles in einer Datei. Damit zieht man auch vom Handy auf den PC um und zurück. */
function BackupBox() {
  const t = store.t;
  const file = () => `pentolino-sicherung-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`;
  const onSave = async () => {
    const name = file();
    const where = await save(store.backupText(), name);
    if (where === 'shared') return; // iPhone: Das Teilen-Menü hat schon alles gesagt
    store.toast(t(where === 'failed' ? 'bak.saveFailed' : where === 'documents' ? 'bak.savedDocs' : 'bak.savedDown', { name }), 7000);
  };
  const onFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (f) store.openBackup(await f.text());
    input.value = ''; // dieselbe Datei noch einmal wählen können
  };
  return (
    <div class="sect">
      <span class="lbl">{t('bak.lbl')}</span>
      <div class="row">
        <button type="button" class="go small" onClick={() => void onSave()}>{t('bak.save')}</button>
        {import.meta.env.MODE === 'android' && (
          <button type="button" class="ghost small" onClick={() => void sendFile(store.backupText(), file()).then((o) => { if (o === 'failed') store.toast(t('bak.saveFailed'), 6000); })}>{t('bak.send')}</button>
        )}
        <label class="ghost small filebtn">{t('bak.load')}<input type="file" onChange={(e) => void onFile(e)} /></label>
      </div>
      <p class="sub" style={{ margin: 0 }}>{t('bak.hint')}</p>
    </div>
  );
}

/** Eigene, schlichte Zeichnung einer Küchenmaschine (kein Herstellerbild). */
function DeviceArt() {
  return (
    <svg class="dev-art" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="46" class="halo" />
      <rect x="40" y="16" width="16" height="7" rx="2" class="lid" />
      <rect x="30" y="22" width="36" height="6" rx="3" class="lid" />
      <path d="M32 28h32l-3 34H35z" class="bowl" />
      <path d="M64 34h6a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-7" class="handle" />
      <rect x="22" y="60" width="52" height="20" rx="6" class="base" />
      <circle cx="48" cy="70" r="4" class="knob" />
    </svg>
  );
}

function DevicePage() {
  const s = useStore();
  const t = store.t;
  const st = s.settings;
  const info = link.info;
  const [editing, setEditing] = useState(false);
  const [wlanOpen, setWlanOpen] = useState(false);
  const [alias, setAlias] = useState(st.deviceAlias ?? '');
  const [askServer, setAskServer] = useState(false);
  const [serverUrl, setServerUrl] = useState(st.serverUrl ?? DEFAULT_SERVER_URL);
  const name = st.deviceAlias || info?.name || 'Monsieur Cuisine compact';
  const saveAlias = () => { store.settings({ deviceAlias: alias.trim() || undefined }); setEditing(false); };
  const sim = s.status.transport === 'sim';
  /** Demo-Modus: Der Simulator läuft im Browser. */
  const local = simLink !== null;
  const onBle = s.status.transport === 'ble' && s.status.connected;
  const onServer = s.status.transport === 'wlan';
  const rows: [string, string][] = [
    [t('dev.model'), info?.model ?? '–'],
    [t('dev.firmware'), info?.firmware ?? '–'],
    [t('dev.hardware'), info?.hardware ?? '–'],
    [t('dev.via'), s.status.connected ? t(`conn.${s.status.transport}`) : t('conn.off')],
  ];
  return (
    <section class="card dev" role="tabpanel">
      <div class="dev-head">
        <DeviceArt />
        <span class={`dev-dot${s.status.connected ? ' on' : ''}`} aria-hidden="true" />
        {editing ? (
          <div class="row" style={{ width: '100%' }}>
            <input class="field" autoFocus value={alias} maxLength={40} aria-label={t('dev.rename')} placeholder={info?.name}
              onInput={(e) => setAlias((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && saveAlias()} />
            <button type="button" class="go small" onClick={saveAlias}>{t('dev.save')}</button>
          </div>
        ) : (
          <button type="button" class="dev-name" onClick={() => setEditing(true)} aria-label={`${t('dev.rename')}: ${name}`}>
            <b>{name}</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" /></svg>
          </button>
        )}
        <span class="sub">{editing ? t('dev.renameHint') : sim ? t('dev.simulated') : s.status.connected ? t('dev.connected') : t('conn.off')}</span>
        {st.deviceAlias && info && !editing && <span class="sub mono">{info.name}</span>}
      </div>
      <div class="dev-body">
        <dl class="kv">
          {rows.map(([k, v]) => <div><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div class="sect">
          <span class="lbl">{t('dev.conn')}</span>
          <div class="row">
            <button type="button" class={`chip${onBle ? ' on' : ''}`} aria-pressed={onBle}
              onClick={() => { if (!onBle) store.askConnect(); }}>{t('conn.ble')}</button>
            <button type="button" class={`chip${onServer ? ' on' : ''}`} aria-pressed={onServer}
              aria-expanded={askServer || onServer} onClick={() => (onServer ? store.setConnection(null) : setAskServer(!askServer))}>{t('dev.connServer')}</button>
          </div>
          {(askServer || onServer) && <div class="row">
            <input class="field" value={serverUrl} aria-label={t('dev.serverUrl')} placeholder={`${DEFAULT_SERVER_URL}/?key=…`}
              onInput={(e) => setServerUrl((e.target as HTMLInputElement).value)} />
            <button type="button" class="go small" onClick={() => store.setConnection(serverUrl)}>{t('dev.connect')}</button>
          </div>}
          {(askServer || onServer) && <p class="sub" style={{ margin: 0 }}>{onServer ? t(s.status.connected ? 'dev.connServerActive' : 'reject.not_connected') : t('dev.connNote')}</p>}
        </div>
        <div class="sect">
          <span class="lbl">{t('dev.wlanTitle')}</span>
          <div class="row">
            <button type="button" class="go small" onClick={() => (onBle || local ? setWlanOpen(true) : store.askConnect(() => setWlanOpen(true)))}>{t('dev.wifi')}</button>
          </div>
          <p class="sub" style={{ margin: 0 }}>{t('dev.wlanNote')}</p>
        </div>
        {wlanOpen && <WlanSetup onClose={() => setWlanOpen(false)} />}
        {hasProtocol() && (
          <div class="sect">
            <span class="lbl">{t('dev.log')}</span>
            <div class="row"><button type="button" class="ghost small" onClick={saveProtocol}>{t('dev.logSave')}</button></div>
            <p class="sub" style={{ margin: 0 }}>{t('dev.logNote')}</p>
          </div>
        )}
        <Toggle label={t('set.demo')} on={local} set={(on) => (st.serverUrl && !on ? store.setConnection(st.serverUrl) : store.setDemo(on))} />
        <p class="sub" style={{ margin: 0 }}>{t('set.demoSub')}</p>
        {local && (
          <div class="sect">
            <div class="row">
              {SPEEDS.map((n) => <button type="button" class={`chip${st.timeScale === n ? ' on' : ''}`} onClick={() => store.settings({ timeScale: n })}>{t('man.timeLapse', { n: String(n) })}</button>)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
type Page = 'general' | 'look' | 'device';
/** Merkt sich den Unterreiter, solange die App offen ist. */
let lastPage: Page = 'general';

export function SettingsScreen() {
  const s = useStore();
  const t = store.t;
  const st = s.settings;
  const [page, setPageState] = useState<Page>(lastPage);
  const setPage = (p: Page) => { lastPage = p; setPageState(p); };
  const salt = Math.round(st.saltAdj * 100);
  const tolerance = (d: number) => store.settings({ weighTolerancePct: Math.max(0, Math.min(30, st.weighTolerancePct + d)) });
  const salted = (d: number) => store.settings({ saltAdj: Math.max(-0.3, Math.min(0.3, Math.round((st.saltAdj + d) * 10) / 10)) });

  return (
    <div class="single">
      <Seg label={t('nav.settings')} value={page} onChange={setPage} options={[
        { id: 'general', label: t('set.tab.general') },
        { id: 'look', label: t('set.tab.look') },
        { id: 'device', label: t('set.tab.device') },
      ]} />

      {page === 'general' && (
        <section class="card set-cols" role="tabpanel">
          <div class="sect first">
            <label class="lbl" for="lang">{t('set.language')}</label>
            <select id="lang" class="field" value={st.locale} onChange={(e) => store.settings({ locale: (e.target as HTMLSelectElement).value })}>
              {LOCALES.map((l) => <option value={l.code}>{l.label}</option>)}
            </select>
          </div>
          <Toggle label={t('set.voice')} on={st.voice} set={(v) => store.settings({ voice: v })} />
          {st.voice && (
            <div class="sect">
              <span class="lbl">{t('set.rate')}</span>
              <div class="row">
                {RATES.map(([k, r]) => <button type="button" class={`chip${st.speechRate === r ? ' on' : ''}`} aria-pressed={st.speechRate === r} onClick={() => store.settings({ speechRate: r })}>{t(k)}</button>)}
              </div>
            </div>
          )}
          <Toggle label={t('set.wake')} on={st.wakeLock} set={(v) => store.settings({ wakeLock: v })} />
          <NotifyBox on={st.notify} />
          <Toggle label={t('set.vibrate')} on={st.vibrate} set={(v) => { store.settings({ vibrate: v }); buzz('hit'); }} />
          <div class="sect">
            <span class="lbl">{t('set.salt')}</span>
            <div class="row">
              <button type="button" class="sq" aria-label="−" disabled={st.saltAdj <= -0.3} onClick={() => salted(-0.1)}>−</button>
              <span class="val">{salt > 0 ? '+' : ''}{salt} %</span>
              <button type="button" class="sq" aria-label="+" disabled={st.saltAdj >= 0.3} onClick={() => salted(0.1)}>+</button>
            </div>
          </div>
          <Toggle label={t('set.weighAuto')} on={st.weighAuto} set={(v) => store.settings({ weighAuto: v })} />
          <div class="sect">
            <span class="lbl">{t('set.weighTol')}</span>
            <div class="row">
              <button type="button" class="sq" aria-label="−" disabled={st.weighTolerancePct <= 0} onClick={() => tolerance(-1)}>−</button>
              <span class="val">{st.weighTolerancePct} %</span>
              <button type="button" class="sq" aria-label="+" disabled={st.weighTolerancePct >= 30} onClick={() => tolerance(1)}>+</button>
            </div>
            <p class="sub" style={{ margin: 0 }}>{t('set.weighTolHint', { target: 50, max: Math.floor(weighWindow(50, st.weighTolerancePct).max) })}</p>
          </div>
          <BackupBox />
          <details class="legal">
            <summary>{t('set.legal')}</summary>
            <p><b>{t('set.safety')}</b> {t('over.safety')}</p>
            <p><b>{t('set.privacy')}</b> {t('set.privacyText')}</p>
            <p><b>{t('set.licenses')}</b></p>
            <pre tabIndex={0}>{licenses}</pre>
          </details>
          <p class="sub about"><b>{t('set.about')}</b> · {t('set.aboutText')} · <b class="egg-name" onClick={eggTap}>Pentolino</b> {__APP_VERSION__} · MIT · <a href={privacyUrl(store.i18n.locale.lang)} target="_blank" rel="noreferrer">{t('set.privacyLink')}</a></p>
        </section>
      )}

      {page === 'look' && (
        <section class="card" role="tabpanel">
          <div class="themes">
            {THEMES.map((th) => (
              <button type="button" class={`theme-tile t-${th}${st.theme === th ? ' on' : ''}`} aria-pressed={st.theme === th} onClick={() => store.settings({ theme: th })}>
                <span class="pv" aria-hidden="true"><i class="r" /><i class="c"><i class="a" /><i class="l" /><i class="l s" /></i></span>
                <span class="nm">{st.theme === th && '✓ '}{t(`set.theme.${th}`)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {page === 'device' && <DevicePage />}
    </div>
  );
}
