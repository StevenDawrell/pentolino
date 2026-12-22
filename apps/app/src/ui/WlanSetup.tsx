import { useEffect, useRef, useState } from 'preact/hooks';
import { WifiError, type WifiFailure } from '@pentolino/device';
import { store } from '../store';
import {
  createProvisioner, signalBars, type WifiNetwork, type WifiSecurity, type WlanProvisioner,
} from '../wlan';

type Step = 'wifi' | 'working' | 'done' | 'error' | 'ask' | 'gone';

/** Kleines WLAN-Signal-Symbol mit 0–3 Balken. */
function Signal({ rssi }: { rssi: number }) {
  const bars = signalBars(rssi);
  return (
    <span class="wlan-sig" aria-hidden="true">
      {[0, 1, 2].map((i) => <i class={i < bars ? 'on' : ''} />)}
    </span>
  );
}

/**
 * „WLAN am Compact ändern“ über die bestehende Bluetooth-Verbindung, ohne Konto: Netz wählen,
 * Passwort eingeben, warten, bis das Gerät im neuen Netz ist. Das Passwort wird nirgends gespeichert.
 * Oder das hinterlegte WLAN löschen, dann bleibt der Compact offline.
 */
export function WlanSetup({ onClose }: { onClose: () => void }) {
  const t = store.t;
  const [step, setStep] = useState<Step>('wifi');
  const [scan, setScan] = useState<'busy' | 'done' | 'failed'>('busy');
  const [auth, setAuth] = useState<number | undefined>();
  const [why, setWhy] = useState<WifiFailure>('timeout');
  /** Hinterlegtes WLAN: `undefined` = unbekannt, `null` = keins. */
  const [now, setNow] = useState<string | null | undefined>();
  const [removing, setRemoving] = useState(false);
  const [nets, setNets] = useState<WifiNetwork[]>([]);
  const [ssid, setSsid] = useState('');
  const [pwd, setPwd] = useState('');
  const [security, setSecurity] = useState<WifiSecurity>('wpa2');
  const [showPwd, setShowPwd] = useState(false);
  const prov = useRef<WlanProvisioner | null>(null);
  const first = useRef<HTMLButtonElement>(null);

  const search = async () => {
    setScan('busy');
    try {
      setNets(await prov.current!.scanNetworks());
      setScan('done');
    } catch { setScan('failed'); } // Eintippen geht trotzdem
  };
  useEffect(() => {
    prov.current = createProvisioner();
    void prov.current.current().then(setNow, () => {}).then(search);
  }, []);
  useEffect(() => first.current?.focus({ preventScroll: true }), [step]);

  const pick = (n: WifiNetwork) => {
    setSsid(n.ssid);
    setSecurity(n.security);
    setAuth(n.auth);
    if (n.security === 'open') setPwd('');
  };

  const run = async (remove: boolean) => {
    setRemoving(remove);
    setStep('working');
    try {
      if (remove) await prov.current!.forget();
      else await prov.current!.provision({ ssid, password: pwd, security, auth });
      setPwd('');
      setNow(remove ? null : ssid);
      setStep(remove ? 'gone' : 'done');
    } catch (e) {
      setWhy(e instanceof WifiError ? e.reason : 'timeout');
      setStep('error');
    }
  };

  const open = security === 'open';
  const canSend = ssid.trim().length > 0 && (open || pwd.length >= 8);

  return (
    <div class="gate wlan" role="dialog" aria-modal="true" aria-labelledby="wlan-t">
      <div class="gate-card wlan-card">
        <div class="wlan-top">
          <h2 id="wlan-t">{t('wlan.title')}</h2>
          <button type="button" class="wlan-x" aria-label={t('wlan.close')} onClick={onClose}>✕</button>
        </div>
        {prov.current?.preview && <p class="wlan-preview">{t('wlan.preview')}</p>}

        {step === 'wifi' && (
          <div class="wlan-body">
            {now && (
              <div class="sect">
                <span class="lbl">{t('wlan.now')}</span>
                <div class="row">
                  <b class="wlan-ssid">{now}</b>
                  <button type="button" class="ghost small" onClick={() => setStep('ask')}>{t('wlan.forget')}</button>
                </div>
              </div>
            )}
            {now === null && <p class="sub">{t('wlan.nowNone')}</p>}
            <p class="gate-lead">{t('wlan.wifi.title')}</p>
            <div class="sect">
              <span class="lbl">{t('wlan.wifi.networks')}</span>
              {scan === 'failed' ? (
                <p class="sub">{t('wlan.wifi.none')} <button type="button" class="ghost small" onClick={() => void search()}>{t('wlan.err.retry')}</button></p>
              ) : scan === 'busy' ? (
                <p class="sub wlan-scan"><span class="wlan-spin sm" aria-hidden="true" />{t('wlan.wifi.scan')}</p>
              ) : (
                <ul class="wlan-nets">
                  {nets.map((n) => (
                    <li>
                      <button type="button" class={`wlan-net${ssid === n.ssid ? ' on' : ''}`} onClick={() => pick(n)}>
                        <Signal rssi={n.rssi} />
                        <span class="wlan-ssid">{n.ssid}</span>
                        {n.security !== 'open' && <span class="wlan-lock" aria-hidden="true" />}
                        <span class="wlan-sec">{t(`wlan.sec.${n.security}`)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div class="sect">
              <label class="lbl" for="wlan-ssid">{t('wlan.wifi.ssid')}</label>
              <input id="wlan-ssid" class="field" value={ssid} maxLength={32} autoComplete="off"
                onInput={(e) => { setSsid((e.target as HTMLInputElement).value); setAuth(undefined); }} />
            </div>
            {!open && (
              <div class="sect">
                <label class="lbl" for="wlan-pwd">{t('wlan.wifi.pwd')}</label>
                <div class="row" style={{ flexWrap: 'nowrap' }}>
                  <input id="wlan-pwd" class="field" type={showPwd ? 'text' : 'password'} value={pwd} maxLength={63} autoComplete="off"
                    onInput={(e) => setPwd((e.target as HTMLInputElement).value)} />
                  <button type="button" class="ghost small" aria-pressed={showPwd} onClick={() => setShowPwd(!showPwd)}>
                    {showPwd ? t('wlan.wifi.hide') : t('wlan.wifi.show')}
                  </button>
                </div>
              </div>
            )}
            <label class="row wlan-open">
              <input type="checkbox" class="switch" checked={open}
                onChange={(e) => { setSecurity((e.target as HTMLInputElement).checked ? 'open' : 'wpa2'); setAuth(undefined); }} />
              <span class="sub" style={{ margin: 0 }}>{t('wlan.wifi.open')}</span>
            </label>
            <button type="button" class="go" disabled={!canSend} onClick={() => void run(false)}>{t('wlan.wifi.send')}</button>
          </div>
        )}

        {step === 'ask' && (
          <div class="wlan-body wlan-center">
            <p class="gate-lead">{t('wlan.forget.ask')}</p>
            <p class="sub">{t('wlan.forget.text')}</p>
            <div class="row">
              <button ref={first} type="button" class="ghost small" onClick={() => setStep('wifi')}>{t('wlan.cancel')}</button>
              <button type="button" class="go small" onClick={() => void run(true)}>{t('wlan.forget')}</button>
            </div>
          </div>
        )}

        {step === 'gone' && (
          <div class="wlan-body wlan-center">
            <span class="wlan-ok" aria-hidden="true">✓</span>
            <p class="gate-lead">{t('wlan.gone.title')}</p>
            <p class="sub">{t('wlan.gone.text')}</p>
            <button ref={first} type="button" class="go" onClick={onClose}>{t('wlan.done.close')}</button>
          </div>
        )}

        {step === 'working' && (
          <div class="wlan-body wlan-center">
            <span class="wlan-spin" aria-hidden="true" />
            <p class="gate-lead">{t(removing ? 'wlan.forget.work' : 'wlan.work.title')}</p>
            {!removing && <p class="sub">{t('wlan.work.hint')}</p>}
          </div>
        )}

        {step === 'done' && (
          <div class="wlan-body wlan-center">
            <span class="wlan-ok" aria-hidden="true">✓</span>
            <p class="gate-lead">{t('wlan.done.title')}</p>
            <p class="sub">{t('wlan.done.text', { ssid })}</p>
            <button ref={first} type="button" class="go" onClick={onClose}>{t('wlan.done.close')}</button>
          </div>
        )}

        {step === 'error' && (
          <div class="wlan-body wlan-center">
            <span class="wlan-err" aria-hidden="true">!</span>
            <p class="gate-lead">{t('wlan.err.title')}</p>
            <p class="sub">{t(`wlan.err.${why}`)}</p>
            <div class="row">
              <button type="button" class="ghost small" onClick={onClose}>{t('wlan.cancel')}</button>
              <button ref={first} type="button" class="go small" onClick={() => (removing ? void run(true) : setStep('wifi'))}>{t('wlan.err.retry')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
