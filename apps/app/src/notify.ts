import type { Live, NotifyState } from './live';

/**
 * Systemmeldungen über den Browser (Windows, macOS, Linux). Für die Android-App tauscht Vite
 * diese Datei gegen native/notify.ts aus: Dort läuft die App auch bei gesperrtem Handy weiter.
 */
const TAG = 'pentolino';
const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
let open: Notification | null = null;

const registration = async () => ('serviceWorker' in navigator && location.protocol.startsWith('http') ? navigator.serviceWorker.getRegistration() : undefined);

/** Im Hintergrund heißt: verdeckt, minimiert, anderer Tab oder ein anderes Fenster ist vorn. */
const away = () => document.hidden || !document.hasFocus();

export const notifyIsNative = false;

export async function notifyState(): Promise<NotifyState> {
  if (typeof Notification === 'undefined' || !window.isSecureContext) return 'none';
  return Notification.permission === 'granted' ? 'on' : Notification.permission === 'denied' ? 'blocked' : 'ask';
}

/** Nur aus einem Tipp heraus aufrufen, sonst fragt mancher Browser gar nicht. */
export async function askNotify(): Promise<NotifyState> {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission();
  } catch {
    /* sehr alte Browser: dann eben ohne */
  }
  return notifyState();
}

/** Die Einstellungen eines Browsers kann keine Seite öffnen. */
export function openNotifySettings(): void {}

/** Restzeit im Tab, in der Taskleiste und bei installierter App als Zahl am Symbol. */
export function showLive(live: Live | null): void {
  document.title = live ? `${live.minutes ? live.title : `${live.title} · ${live.text}`} – Pentolino` : 'Pentolino';
  void (live?.minutes ? nav.setAppBadge?.(live.minutes) : nav.clearAppBadge?.())?.catch(() => {});
}

/** Zeigt die Meldung nur, wenn Pentolino gerade nicht zu sehen ist. `true` = sie steht jetzt da. */
export async function notice(title: string, text: string, silent: boolean): Promise<boolean> {
  if (!away() || (await notifyState()) !== 'on') return false;
  const web = location.protocol.startsWith('http');
  const options = { body: text, tag: TAG, silent, renotify: !silent, lang: document.documentElement.lang, ...(web ? { icon: 'icon-192.png', badge: 'icon-mono-512.png' } : {}) } as NotificationOptions;
  try {
    const sw = await registration();
    if (sw?.active) {
      await sw.showNotification(title, options);
    } else {
      open = new Notification(title, options);
      open.onclick = () => { window.focus(); open?.close(); };
    }
    return true;
  } catch {
    return false; // Handy-Browser erlauben Meldungen nur mit Service Worker
  }
}

/** Wieder da: Die Meldung hat ihren Zweck erfüllt. */
async function clear(): Promise<void> {
  if (away()) return;
  open?.close();
  open = null;
  for (const n of (await (await registration())?.getNotifications({ tag: TAG })) ?? []) n.close();
}
window.addEventListener('focus', () => void clear());
document.addEventListener('visibilitychange', () => void clear());
