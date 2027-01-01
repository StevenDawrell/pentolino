import type { Command, CommandResult, DeviceLink, DeviceStatus } from './types';
import { offlineStatus } from './wire';

/** Platzhalter, solange kein Gerät verbunden ist. Nimmt nichts an und täuscht nichts vor. */
export class NoLink implements DeviceLink {
  readonly info = null;
  readonly startsByKey = false;
  readonly status: DeviceStatus = { ...offlineStatus(), transport: 'ble' };
  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}
  async send(_: Command): Promise<CommandResult> { return { ok: false, reason: 'not_connected' }; }
  subscribe(fn: (s: DeviceStatus) => void): () => void {
    fn(this.status);
    return () => {};
  }
}
