import { useEffect, useRef, useState } from 'preact/hooks';
import { store } from '../store';
import {
  createProvisioner, signalBars, type WifiNetwork, type WifiSecurity, type WlanProvisioner,
} from '../wlan';

type Step = 'intro' | 'searching' | 'found' | 'wifi' | 'working' | 'done' | 'error';

/** Kleines WLAN-Signal-Symbol mit 0–3 Balken. */
function Signal({ rssi }: { rssi: number }) {
  const bars = signalBars(rssi);
  return (
    <span class="wlan-sig" aria-hidden="true">
      {[0, 1, 2].map((i) => <i class={i < bars ? 'on' : ''} />)}
    </span>
  );
}

/** Gerät im Kopplungsmodus – eigene Zeichnung mit blau pulsierendem Ring. */
function PairingArt() {
  return (
    <svg class="wlan-art" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="44" class="wlan-ring" />
      <rect x="30" y="22" width="36" height="6" rx="3" class="lid" />
      <path d="M32 28h32l-3 30H35z" class="bowl" />
      <rect x="24" y="58" width="48" height="20" rx="6" class="base" />
      <circle cx="48" cy="68" r="5" class="knob" />
    </svg>
  );
}

/**
 * Geführter Ablauf „WLAN am Compact ändern“ – wie in der Original-App, aber
 * ohne Lidl-Konto. Bringt das Gerät in den Kopplungsmodus, sucht es, lässt ein
 * WLAN wählen und sendet die Daten per Bluetooth (BluFi).
 */
export function WlanSetup({ onClose }: { onClose: () => void }) {
  const t = store.t;
  const [step, setStep] = useState<Step>('intro');
  const [device, setDevice] = useState<string>('');
  const [nets, setNets] = useState<WifiNetwork[]>([]);
  const [ssid, setSsid] = useState('');
  const [pwd, setPwd] = useState('');
  const [security, setSecurity] = useState<WifiSecurity>('wpa2');
  const [showPwd, setShowPwd] = useState(false);
  const prov = useRef<WlanProvisioner | null>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    prov.current = createProvisioner();
    first.current?.focus();
    return () => prov.current?.close();
  }, []);

  const fail = () => setStep('error');

  const search = async () => {
    setStep('searching');
    try {
      const d = await prov.current!.findDevice();
      setDevice(d.name);
      setStep('found');
    } catch { fail(); }
  };

  const connect = async () => {
    setStep('wifi');
    try {
      const list = await prov.current!.scanNetworks();
      setNets(list);
    } catch { /* Netze optional – man kann manuell eingeben */ }
  };

  const pick = (n: WifiNetwork) => {
    setSsid(n.ssid);
    setSecurity(n.security);
    if (n.security === 'open') setPwd('');
  };

  const send = async () => {
    setStep('working');
    try {
      await prov.current!.provision({ ssid, password: pwd, security });
      setStep('done');
    } catch { fail(); }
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

        {step === 'intro' && (
          <div class="wlan-body">
            <PairingArt />
            <p class="gate-lead">{t('wlan.intro.lead')}</p>
            <ol class="wlan-steps">
              <li>{t('wlan.intro.s1')}</li>
              <li>{t('wlan.intro.s2')}</li>
              <li>{t('wlan.intro.s3')}</li>
            </ol>
            <button ref={first} type="button" class="go" onClick={() => void search()}>{t('wlan.intro.search')}</button>
          </div>
        )}

        {step === 'searching' && (
          <div class="wlan-body wlan-center">
            <span class="wlan-spin" aria-hidden="true" />
            <p class="gate-lead">{t('wlan.search.title')}</p>
            <p class="sub">{t('wlan.search.hint')}</p>
            <button type="button" class="ghost small" onClick={onClose}>{t('wlan.cancel')}</button>
          </div>
        )}

        {step === 'found' && (
          <div class="wlan-body">
            <p class="gate-lead">{t('wlan.found.title')}</p>
            <div class="wlan-dev"><span class="wlan-bt" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7l10 10-5 4V3l5 4L7 17" /></svg></span><b>{device}</b></div>
            <button type="button" class="go" onClick={() => void connect()}>{t('wlan.found.connect')}</button>
          </div>
        )}

        {step === 'wifi' && (
          <div class="wlan-body">
            <p class="gate-lead">{t('wlan.wifi.title')}</p>
            <div class="sect">
              <span class="lbl">{t('wlan.wifi.networks')}</span>
              {nets.length === 0 ? (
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
                onInput={(e) => setSsid((e.target as HTMLInputElement).value)} />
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
                onChange={(e) => setSecurity((e.target as HTMLInputElement).checked ? 'open' : 'wpa2')} />
              <span class="sub" style={{ margin: 0 }}>{t('wlan.wifi.open')}</span>
            </label>
            <button type="button" class="go" disabled={!canSend} onClick={() => void send()}>{t('wlan.wifi.send')}</button>
          </div>
        )}

        {step === 'working' && (
          <div class="wlan-body wlan-center">
            <span class="wlan-spin" aria-hidden="true" />
            <p class="gate-lead">{t('wlan.work.title')}</p>
            <p class="sub">{t('wlan.work.hint')}</p>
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
            <p class="sub">{t('wlan.err.text')}</p>
            <div class="row">
              <button type="button" class="ghost small" onClick={onClose}>{t('wlan.cancel')}</button>
              <button ref={first} type="button" class="go small" onClick={() => setStep('intro')}>{t('wlan.err.retry')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
