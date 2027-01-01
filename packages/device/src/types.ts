/**
 * Protokollneutrale Sicht auf das Gerät. Die App kennt nur diese Typen;
 * ob dahinter der Simulator, Bluetooth oder der WLAN-Ersatzserver steckt,
 * entscheidet allein die DeviceLink-Implementierung.
 */
export type DeviceMode = 'normal' | 'knead' | 'steam';

export interface DeviceStatus {
  connected: boolean;
  /** Woher der Status kommt, für die Anzeige („Simulator“, „Bluetooth“ …). */
  transport: 'sim' | 'ble' | 'wlan';
  lidClosed: boolean;
  /** Messbecher im Deckel (nur im Simulator bekannt, das echte Gerät meldet es wohl nicht). */
  cupOn: boolean | null;
  /** Anzeige der Waage in g (nach Tara). */
  scaleG: number;
  tempC: number;
  targetTempC: number | null;
  /** 0 = steht. */
  speed: number;
  turbo: boolean;
  reverse: boolean;
  mode: DeviceMode;
  running: boolean;
  /** Eingestellte Laufzeit und Restzeit in s. */
  timerS: number;
  remainingS: number;
  /** Werte sind übertragen, am Gerät blinkt die Start/Stopp-Taste und wartet auf den Druck. */
  awaitingStart?: boolean;
  error: DeviceError | null;
  /** Gerätezeit in s, nur zum Vergleichen. */
  clockS: number;
}

/** Störungen, die das Gerät selbst meldet, in der Reihenfolge seiner Codes: E01–E05, dann HHHH. */
export const MACHINE_ERRORS = ['sensor', 'bowl', 'motor_hot', 'bowl_hot', 'power', 'dry'] as const;
/** `fault` = das Gerät meldet einen Code, den wir nicht kennen. */
export type MachineError = (typeof MACHINE_ERRORS)[number] | 'fault';
export type DeviceError = MachineError | 'lid_open' | 'link_lost';

export const isMachineError = (e: DeviceError | null): e is MachineError => e !== null && e !== 'lid_open' && e !== 'link_lost';

export type Command =
  | { kind: 'tare' }
  | { kind: 'set'; temp_c?: number | null; speed?: number; reverse?: boolean; time_s?: number; mode?: DeviceMode }
  | { kind: 'start' }
  | { kind: 'pause' }
  | { kind: 'stop' }
  | { kind: 'turbo'; time_s: number };

export type Rejection = 'lid_open' | 'turbo_hot' | 'out_of_range' | 'invalid' | 'unsupported' | 'not_connected' | 'timeout';

export type CommandResult =
  | { ok: true; /** Wert wurde begrenzt, z. B. Stufe 8 → 6 bei heißem Inhalt. */ clamped?: { field: string; to: number };
    /** Es läuft erst, wenn jemand am Gerät die Start- bzw. Turbo-Taste drückt. */ confirm?: true }
  | { ok: false; reason: Rejection };

/**
 * Stammdaten des Geräts.
 * Am echten Compact heißt das Gerät per Bluetooth "MCCompact…" mit einer
 * gerätespezifischen Kennung dahinter (beobachtet in der offiziellen App).
 */
export interface DeviceInfo {
  /** Name, den das Gerät selbst meldet, z. B. "MCCompact…". */
  name: string;
  model: string;
  firmware: string | null;
  hardware: string | null;
  transport: DeviceStatus['transport'];
}

export interface DeviceLink {
  /** Stammdaten, sobald verbunden; vorher null. */
  readonly info: DeviceInfo | null;
  /** Ein Start überträgt nur die Werte. Los geht es erst, wenn jemand am Gerät die Taste drückt. */
  readonly startsByKey: boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(cmd: Command): Promise<CommandResult>;
  /** Ruft `fn` bei jeder Statusänderung auf. Gibt eine Abmeldefunktion zurück. */
  subscribe(fn: (s: DeviceStatus) => void): () => void;
  readonly status: DeviceStatus;
}
