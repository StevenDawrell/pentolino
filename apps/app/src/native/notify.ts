import { registerPlugin } from '@capacitor/core';
import type { Live, NotifyState } from '../live';
import { store } from '../store';

// Dieselben Funktionen wie ../notify.ts, für die Android-App. Gegenstück: LivePlugin.java.
interface LivePlugin {
  show(o: Live & { channel: string }): Promise<void>;
  hide(): Promise<void>;
  notice(o: { title: string; text: string; silent: boolean; channel: string }): Promise<{ shown: boolean }>;
  state(): Promise<{ state: NotifyState }>;
  ask(): Promise<{ state: NotifyState }>;
  settings(): Promise<void>;
}
const plugin = registerPlugin<LivePlugin>('Live');

export const notifyIsNative = true;

const state = (r: Promise<{ state: NotifyState }>): Promise<NotifyState> => r.then((x) => x.state).catch(() => 'none');
export const notifyState = (): Promise<NotifyState> => state(plugin.state());
export const askNotify = (): Promise<NotifyState> => state(plugin.ask());
export function openNotifySettings(): void { void plugin.settings().catch(() => {}); }

/** Status in der Leiste. Solange er steht, laufen App, Bluetooth und Ansagen auch bei gesperrtem Handy weiter. */
export function showLive(live: Live | null): void {
  void (live ? plugin.show({ ...live, channel: store.t('live.channel') }) : plugin.hide()).catch(() => {});
}

/** Ob die App gerade zu sehen ist, weiß Android am besten. */
export const notice = (title: string, text: string, silent: boolean): Promise<boolean> =>
  plugin.notice({ title, text, silent, channel: store.t('live.news') }).then((r) => r.shown).catch(() => false);
