import { BleClient, numberToUUID } from '@capacitor-community/bluetooth-le';
import { BLUFI, MC_BLE, type BlePort, type BlufiChannel } from '@pentolino/device';

// Dieselben Funktionen wie ../bluetooth.ts, für die Android-App. Vite tauscht sie beim Bauen aus.
const SERVICE = numberToUUID(MC_BLE.service);
const NOTIFY = numberToUUID(MC_BLE.notify);
const WRITE = numberToUUID(MC_BLE.write);
const INFO = { service: numberToUUID(0x180a), firmware: numberToUUID(0x2a28), hardware: numberToUUID(0x2a27) } as const;

export const hasBluetooth = (): boolean => true;

/** Fehler so benennen, wie der Browser es tut. Dann erklärt die App sie an einer Stelle (`accessFromError`). */
function explain(e: unknown): Error {
  const msg = String((e as Error | null)?.message ?? e);
  if (/denied/i.test(msg)) return new DOMException(msg, 'NotAllowedError');
  if (/cancel|no device/i.test(msg)) return new DOMException('cancelled', 'NotFoundError');
  if (/not (available|supported|enabled)/i.test(msg)) return new DOMException('Bluetooth adapter not available', 'NotFoundError');
  return e instanceof Error ? e : new Error(msg);
}

/** Bittet um die Freigabe, schaltet auf Nachfrage Bluetooth ein und zeigt die gefundenen Geräte. */
export async function pickCompact(): Promise<BlePort> {
  let device;
  try {
    await BleClient.initialize({ androidNeverForLocation: true });
    if (!(await BleClient.isEnabled())) await BleClient.requestEnable().catch(() => {});
    if (!(await BleClient.isEnabled())) throw new Error('Bluetooth not enabled');
    device = await BleClient.requestDevice({ namePrefix: MC_BLE.namePrefix });
  } catch (e) {
    throw explain(e);
  }
  const id = device.deviceId;
  let open = false;

  const port: BlePort = {
    name: device.name ?? MC_BLE.namePrefix,
    async open() {
      await BleClient.connect(id, () => { open = false; port.onClose?.(); });
      await BleClient.startNotifications(id, SERVICE, NOTIFY, (v) => port.onData?.(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)));
      open = true;
      return { firmware: await read(id, INFO.firmware), hardware: await read(id, INFO.hardware) };
    },
    async write(data) {
      if (!open) throw new Error('not connected');
      await BleClient.write(id, SERVICE, WRITE, new DataView(data.buffer, data.byteOffset, data.byteLength));
    },
    async blufi() {
      const service = numberToUUID(BLUFI.service);
      const ch: BlufiChannel = {
        write: (d) => BleClient.write(id, service, numberToUUID(BLUFI.write), new DataView(d.buffer, d.byteOffset, d.byteLength)),
      };
      await BleClient.startNotifications(id, service, numberToUUID(BLUFI.notify), (v) => ch.onData?.(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)));
      return ch;
    },
    close() {
      open = false;
      void BleClient.disconnect(id).catch(() => {});
    },
  };
  return port;
}

async function read(id: string, uuid: string): Promise<string | null> {
  try {
    return new TextDecoder().decode(await BleClient.read(id, INFO.service, uuid)).replace(/\0+$/, '') || null;
  } catch {
    return null;
  }
}
