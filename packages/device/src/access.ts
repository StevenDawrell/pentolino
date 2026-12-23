/**
 * Darf Pentolino auf diesem Gerät überhaupt mit dem Compact sprechen?
 *
 * Geprüft wird nur, was die gewählte Verbindung wirklich braucht:
 * Der Simulator braucht nichts, Bluetooth braucht Web Bluetooth (oder die
 * Android-App) samt Freigabe, WLAN braucht Zugriff aufs Heimnetz.
 * Was sich nicht feststellen lässt („unknown“), gilt nie als Problem.
 * Lieber einmal zu wenig warnen als die App grundlos sperren.
 */

export type LinkKind = 'sim' | 'ble' | 'wlan';
export type PermState = 'granted' | 'prompt' | 'denied' | 'unknown';
export type Platform = 'android' | 'ios' | 'desktop';

export type AccessProblem =
  /** Browser kennt kein Web Bluetooth (Firefox, Safari, jeder Browser auf iPhone/iPad). */
  | 'unsupported'
  /** Seite läuft ohne https, dann gibt es kein Bluetooth. */
  | 'insecure'
  /** Bluetooth am Gerät ausgeschaltet oder kein Funkmodul. */
  | 'off'
  /** Freigabe verweigert (Website-Berechtigung oder Android „Geräte in der Nähe“). */
  | 'denied'
  /** Zugriff aufs lokale Netzwerk verweigert. */
  | 'lanDenied';

export interface AccessProbe {
  platform: Platform;
  /** Läuft als installierte Android-App (Capacitor), nicht im Browser. */
  native: boolean;
  secure: boolean;
  webBluetooth: boolean;
  /** `navigator.bluetooth.getAvailability()`, null wenn unbekannt. */
  bluetoothOn: boolean | null;
  bluetoothPermission: PermState;
  lanPermission: PermState;
}

export function assessAccess(need: LinkKind, p: AccessProbe): AccessProblem | null {
  if (need === 'sim') return null;
  if (need === 'wlan') return p.lanPermission === 'denied' ? 'lanDenied' : null;
  if (!p.native) {
    if (!p.secure) return 'insecure';
    if (!p.webBluetooth) return 'unsupported';
  }
  if (p.bluetoothPermission === 'denied') return 'denied';
  if (p.bluetoothOn === false) return 'off';
  return null;
}

/** Fehler beim Verbinden einordnen. Abbrechen der Geräteauswahl ist kein Problem. */
export function accessFromError(err: unknown): AccessProblem | null {
  const name = (err as { name?: string } | null)?.name;
  const msg = String((err as { message?: string } | null)?.message ?? '');
  if (name === 'SecurityError' || name === 'NotAllowedError') return 'denied';
  if (name === 'NotFoundError' && /adapter|bluetooth.*(off|unavailable|not available)/i.test(msg)) return 'off';
  return null;
}

export type AccessStep =
  | 'otherBrowser' | 'copyLink' | 'ios' | 'iosBluefy' | 'https'
  | 'btOnPhone' | 'btOnPc' | 'site' | 'androidBrowser' | 'androidApp'
  | 'lanSite' | 'retry';

/** Schritte zur Behebung, passend zu Plattform und Browser oder App. */
export function accessSteps(problem: AccessProblem, p: Pick<AccessProbe, 'platform' | 'native'>): AccessStep[] {
  const androidWeb = p.platform === 'android' && !p.native;
  switch (problem) {
    case 'unsupported':
      return p.platform === 'ios' ? ['ios', 'iosBluefy', 'copyLink'] : ['otherBrowser', 'copyLink'];
    case 'insecure':
      return ['https'];
    case 'off':
      if (p.platform === 'desktop') return ['btOnPc', 'retry'];
      return androidWeb ? ['btOnPhone', 'androidBrowser', 'retry'] : ['btOnPhone', 'retry'];
    case 'denied':
      if (p.native) return ['androidApp', 'retry'];
      return androidWeb ? ['site', 'androidBrowser', 'retry'] : ['site', 'retry'];
    case 'lanDenied':
      return ['lanSite', 'retry'];
  }
}
