import { KeepAwake } from '@capacitor-community/keep-awake';

export function keepAwake(on: boolean): void {
  void (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(() => {});
}
