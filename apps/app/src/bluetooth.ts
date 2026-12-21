import { BLUFI, MC_BLE, type BlePort, type BlufiChannel } from '@pentolino/device';

// Web Bluetooth fehlt in den TypeScript-Bibliotheken; hier nur, was wir brauchen.
interface Characteristic extends EventTarget {
  readonly value?: DataView;
  readValue(): Promise<DataView>;
  writeValueWithResponse(data: BufferSource): Promise<void>;
  startNotifications(): Promise<Characteristic>;
}
interface Service { getCharacteristic(uuid: number | string): Promise<Characteristic> }
interface Gatt { connected: boolean; connect(): Promise<Gatt>; disconnect(): void; getPrimaryService(uuid: number | string): Promise<Service> }
interface Device extends EventTarget { name?: string; gatt: Gatt }
interface Bluetooth { requestDevice(o: { filters: { namePrefix: string }[]; optionalServices: (number | string)[] }): Promise<Device> }

const INFO = { service: 'device_information', firmware: 'software_revision_string', hardware: 'hardware_revision_string' } as const;

export const hasBluetooth = (): boolean => 'bluetooth' in navigator;

/** Öffnet die Geräteauswahl des Browsers. Muss direkt aus einem Tipp heraus aufgerufen werden. */
export async function pickCompact(): Promise<BlePort> {
  const { bluetooth } = navigator as unknown as { bluetooth: Bluetooth };
  const device = await bluetooth.requestDevice({ filters: [{ namePrefix: MC_BLE.namePrefix }], optionalServices: [MC_BLE.service, BLUFI.service, INFO.service] });
  let tx: Characteristic | null = null;

  const port: BlePort = {
    name: device.name ?? MC_BLE.namePrefix,
    async open() {
      const gatt = await device.gatt.connect();
      const service = await gatt.getPrimaryService(MC_BLE.service);
      const rx = await service.getCharacteristic(MC_BLE.notify);
      rx.addEventListener('characteristicvaluechanged', onValue); // derselbe Zuhörer zählt nur einmal
      await rx.startNotifications();
      tx = await service.getCharacteristic(MC_BLE.write);
      return { firmware: await read(gatt, INFO.firmware), hardware: await read(gatt, INFO.hardware) };
    },
    async write(data) {
      if (!tx) throw new Error('not connected');
      await tx.writeValueWithResponse(data as BufferSource);
    },
    async blufi() {
      const service = await device.gatt.getPrimaryService(BLUFI.service);
      const [out, rx] = [await service.getCharacteristic(BLUFI.write), await service.getCharacteristic(BLUFI.notify)];
      const ch: BlufiChannel = { write: (d) => out.writeValueWithResponse(d as BufferSource) };
      rx.addEventListener('characteristicvaluechanged', () => {
        const v = rx.value;
        if (v) ch.onData?.(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
      });
      await rx.startNotifications();
      return ch;
    },
    close() {
      tx = null;
      device.gatt.disconnect();
    },
  };
  const onValue = (e: Event) => {
    const v = (e.target as Characteristic).value;
    if (v) port.onData?.(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  };
  device.addEventListener('gattserverdisconnected', () => { tx = null; port.onClose?.(); });
  return port;
}

/** Version als Text. Nur Anzeige, darum nie ein Grund, die Verbindung scheitern zu lassen. */
async function read(gatt: Gatt, uuid: string): Promise<string | null> {
  try {
    const c = await (await gatt.getPrimaryService(INFO.service)).getCharacteristic(uuid);
    return new TextDecoder().decode(await c.readValue()).replace(/\0+$/, '') || null;
  } catch {
    return null;
  }
}
