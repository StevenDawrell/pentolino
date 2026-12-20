/**
 * WLAN-Kopplung („WLAN am Compact ändern“) – Logik-Schicht.
 *
 * Der Compact wird per Bluetooth (Espressif BluFi) auf ein neues WLAN
 * provisioniert, genau wie in der Original-App: Gerät in den Kopplungsmodus
 * bringen (blau blinkend), suchen, verbinden, WLAN wählen, Daten senden.
 *
 * Diese Datei kapselt NUR den Ablauf. Die eigentliche Bluetooth-Umsetzung tritt
 * später über `createProvisioner()` an die Stelle der Vorschau – die
 * Benutzerführung (WlanSetup.tsx) bleibt gleich.
 */

/** Verschlüsselung eines gefundenen Netzes (aus BluFi `auth`-Code abgeleitet). */
export type WifiSecurity = 'open' | 'wpa' | 'wpa2' | 'wpa3';

export interface WifiNetwork {
  ssid: string;
  /** Signalstärke in dBm (−30 stark … −90 schwach). */
  rssi: number;
  security: WifiSecurity;
}

export interface FoundDevice {
  /** Anzeigename, wie er beim Koppeln erscheint, z. B. „MCCompact-…“. */
  name: string;
}

export interface ProvisionInput {
  ssid: string;
  password: string;
  security: WifiSecurity;
}

/**
 * Ein Provisioner führt den Kopplungsablauf aus. Jede Methode ist ein Schritt,
 * den die Benutzerführung nacheinander aufruft.
 */
export interface WlanProvisioner {
  /** `true`, solange es noch eine Vorschau ohne echtes Gerät ist. */
  readonly preview: boolean;
  /** Nach dem Kopplungsmodus: Gerät in der Nähe suchen und verbinden. */
  findDevice(): Promise<FoundDevice>;
  /** Vom verbundenen Gerät die sichtbaren WLANs holen. */
  scanNetworks(): Promise<WifiNetwork[]>;
  /** Neue WLAN-Daten an das Gerät senden. */
  provision(input: ProvisionInput): Promise<void>;
  /** Verbindung wieder trennen (Abbruch oder Ende). */
  close(): void;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Vorschau-Provisioner: spielt den Ablauf realistisch durch, ohne ein echtes
 * Gerät zu berühren. So lässt sich die Benutzerführung schon heute testen.
 */
export class PreviewProvisioner implements WlanProvisioner {
  readonly preview = true;

  async findDevice(): Promise<FoundDevice> {
    await wait(1600);
    return { name: 'MCCompact-0000' };
  }

  async scanNetworks(): Promise<WifiNetwork[]> {
    await wait(1200);
    // Beispielnetze – im echten Betrieb liefert das Gerät diese Liste.
    return [
      { ssid: 'FRITZ!Box 7590', rssi: -48, security: 'wpa2' },
      { ssid: 'Kuechen-WLAN', rssi: -61, security: 'wpa3' },
      { ssid: 'Gaeste', rssi: -72, security: 'wpa2' },
      { ssid: 'Nachbar offen', rssi: -80, security: 'open' },
    ];
  }

  async provision(input: ProvisionInput): Promise<void> {
    await wait(1800);
    if (!input.ssid.trim()) throw new Error('empty-ssid');
    // Vorschau: immer erfolgreich.
  }

  close(): void {
    /* nichts zu tun */
  }
}

/**
 * Wählt den passenden Provisioner. Heute immer die Vorschau; sobald die
 * Bluetooth-Brücke steht, wird hier der echte BluFi-Provisioner eingesetzt
 * (Web Bluetooth: Dienst ffff, schreiben ff01, melden ff02).
 */
export function createProvisioner(): WlanProvisioner {
  // TODO (Verbindung): Web-Bluetooth-Provisioner, wenn verfügbar.
  return new PreviewProvisioner();
}

/** Balkenanzahl (0–3) für die Signalstärke, für die Anzeige. */
export function signalBars(rssi: number): 0 | 1 | 2 | 3 {
  if (rssi >= -55) return 3;
  if (rssi >= -68) return 2;
  if (rssi >= -80) return 1;
  return 0;
}
