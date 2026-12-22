import { BleLink, BlufiClient, type WifiNetwork, type WifiSecurity } from '@pentolino/device';
import { link } from './store';

export type { WifiNetwork, WifiSecurity };
export interface ProvisionInput { ssid: string; password: string; security: WifiSecurity; /** Rohwert aus der Netzsuche. */ auth?: number }

/** Die Schritte hinter „WLAN ändern oder entfernen“. */
export interface WlanProvisioner {
  /** `true` im Demo-Modus: Es wird kein Gerät angesprochen. */
  readonly preview: boolean;
  scanNetworks(): Promise<WifiNetwork[]>;
  /** Fertig, wenn das Gerät im neuen Netz ist. Wirft sonst `WifiError`. */
  provision(input: ProvisionInput): Promise<void>;
  /** Name des hinterlegten WLANs oder `null`. */
  current(): Promise<string | null>;
  /** Löscht die Zugangsdaten im Gerät. Wirft `WifiError`, wenn sie danach noch da sind. */
  forget(): Promise<void>;
}

class BluetoothProvisioner implements WlanProvisioner {
  readonly preview = false;
  private client: Promise<BlufiClient> | null = null;
  constructor(private readonly ble: BleLink) {}
  private open(): Promise<BlufiClient> {
    this.client ??= this.ble.blufi().then((ch) => new BlufiClient(ch));
    this.client.catch(() => { this.client = null; });
    return this.client;
  }
  async scanNetworks(): Promise<WifiNetwork[]> { return (await this.open()).scan(); }
  async provision(n: ProvisionInput): Promise<void> { return (await this.open()).join(n); }
  async current(): Promise<string | null> { return (await this.open()).current(); }
  async forget(): Promise<void> { return (await this.open()).forget(); }
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

class DemoProvisioner implements WlanProvisioner {
  readonly preview = true;
  private net: string | null = 'Küche';
  async scanNetworks(): Promise<WifiNetwork[]> {
    await wait(1200);
    return [
      { ssid: 'Küche', rssi: -48, security: 'wpa2', auth: 3 },
      { ssid: 'Wohnzimmer', rssi: -61, security: 'wpa3', auth: 6 },
      { ssid: 'Gäste', rssi: -80, security: 'open', auth: 0 },
    ];
  }
  async provision(n: ProvisionInput): Promise<void> { await wait(1800); this.net = n.ssid; }
  async current(): Promise<string | null> { return this.net; }
  async forget(): Promise<void> { await wait(1800); this.net = null; }
}

/** Setzt eine Bluetooth-Verbindung voraus, sonst Demo. */
export const createProvisioner = (): WlanProvisioner => (link instanceof BleLink ? new BluetoothProvisioner(link) : new DemoProvisioner());

/** Balkenanzahl (0–3) für die Signalstärke. */
export function signalBars(rssi: number): 0 | 1 | 2 | 3 {
  if (rssi >= -55) return 3;
  if (rssi >= -68) return 2;
  if (rssi >= -80) return 1;
  return 0;
}
