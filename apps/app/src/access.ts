import type { AccessProbe, AccessProblem, PermState, Platform } from '@pentolino/device';

interface BluetoothLike extends EventTarget {
  getAvailability?: () => Promise<boolean>;
}

const nav = navigator as Navigator & { bluetooth?: BluetoothLike };

export function platform(): Platform {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

/** Name des Browsers für die Android-Einstellungen („Apps › Chrome › …“). */
export function browserName(): string {
  const ua = navigator.userAgent;
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/EdgA?\//.test(ua)) return 'Edge';
  if (/OPR\//.test(ua)) return 'Opera';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome\//.test(ua)) return 'Chrome';
  return 'Browser';
}

function isNative(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() ?? false;
}

async function permission(name: string): Promise<PermState> {
  try {
    const r = await navigator.permissions.query({ name: name as PermissionName });
    return r.state;
  } catch {
    return 'unknown';
  }
}

export async function probeAccess(): Promise<AccessProbe> {
  let bluetoothOn: boolean | null = null;
  try {
    if (nav.bluetooth?.getAvailability) bluetoothOn = await nav.bluetooth.getAvailability();
  } catch {
    bluetoothOn = null;
  }
  return {
    platform: platform(),
    native: isNative(),
    secure: window.isSecureContext,
    webBluetooth: !!nav.bluetooth,
    bluetoothOn,
    bluetoothPermission: isNative() ? 'unknown' : await permission('bluetooth'), // die App fragt beim Verbinden selbst
    lanPermission: await permission('local-network-access'),
  };
}

/** Meldet sich, wenn Bluetooth ein- oder ausgeschaltet wird. */
export function onBluetoothChange(fn: () => void): void {
  nav.bluetooth?.addEventListener?.('availabilitychanged', fn);
}

const PROBLEMS: AccessProblem[] = ['unsupported', 'insecure', 'off', 'denied', 'lanDenied'];

/** Nur beim Entwickeln: `?access=off&platform=android` zeigt den Hinweis zur Ansicht. */
export function devPreview(): { problem: AccessProblem; platform: Platform | null } | null {
  if (!import.meta.env.DEV) return null;
  const q = new URLSearchParams(location.search);
  const problem = q.get('access') as AccessProblem | null;
  if (!problem || !PROBLEMS.includes(problem)) return null;
  const pf = q.get('platform') as Platform | null;
  return { problem, platform: pf === 'android' || pf === 'ios' || pf === 'desktop' ? pf : null };
}
