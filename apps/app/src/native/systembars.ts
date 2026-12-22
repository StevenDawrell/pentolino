import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import type { Theme } from '../store';

/** Uhr, Akku und Gestenleiste bleiben lesbar: helle Zeichen auf dunklem Grund und umgekehrt. */
export function tintSystemBars(theme: Theme): void {
  const style = (dark: boolean) => (dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light);
  void SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: style(theme === 'dark') }).catch(() => {});
  // Die untere Leiste ist nur bei „Aprikose“ hell.
  void SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: style(theme !== 'apri') }).catch(() => {});
}
