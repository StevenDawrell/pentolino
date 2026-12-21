import { useEffect, useState } from 'preact/hooks';
import { CookSession, type CookEvent, type CookView } from '@pentolino/cook';
import { SimLink, WlanLink, accessFromError, accessSteps, assessAccess, type AccessProblem, type AccessStep, type DeviceLink, type DeviceStatus, type LinkKind, type Platform } from '@pentolino/device';
import { devPreview, onBluetoothChange, probeAccess } from './access';
import { createI18n, resolveLocale, type I18n, type MessageKey } from '@pentolino/i18n';
import { validateRecipe, type Recipe } from '@pentolino/recipe';
import example from '../../../examples/kuerbis-ingwer-suppe.json';
import { speak } from './speech';
import { keepAwake } from './wakelock';

export type Tab = 'cook' | 'manual' | 'recipes' | 'ai' | 'settings';
export type CookScreen = 'home' | 'overview' | 'cook' | 'done';
export type Theme = 'dark' | 'salbei' | 'markt' | 'apri';

export interface Settings {
  locale: string;
  theme: Theme;
  voice: boolean;
  /** −0,3 … +0,3 */
  saltAdj: number;
  /** SIM-ENTFERNEN: Zeitraffer gibt es nur im Simulator. */
  timeScale: number;
  /** Bildschirm beim Kochen anlassen (Screen Wake Lock). */
  wakeLock: boolean;
  /** Kurz vibrieren, wenn ein Schritt wechselt. */
  vibrate: boolean;
  /** Sprechtempo der Ansagen, 0,85 … 1,2. */
  speechRate: number;
  /** Eigener Name für das Gerät, nur in Pentolino. */
  deviceAlias?: string;
  /** Adresse des lokalen Servers (ws://…). Leer = Simulator im Browser. */
  serverUrl?: string;
}

export interface LibraryEntry {
  id: string;
  recipe: Recipe;
  addedAt: number;
  rating?: { consistency?: 'thin' | 'perfect' | 'thick'; taste?: 'bland' | 'perfect' | 'salty' };
}

export interface State {
  tab: Tab;
  screen: CookScreen;
  settings: Settings;
  library: LibraryEntry[];
  currentId: string | null;
  servings: number;
  status: DeviceStatus;
  cook: CookView | null;
  /** Letzte Anpassung der Hauptzutat, für den Hinweis im Kochbildschirm. */
  adapted: { factor: number; name: string } | null;
  toast: string | null;
  /** Text, der per „Teilen“ an die App kam (KI-Antwort). */
  incoming: string | null;
  /** Das kleine Geheimnis hinter dem Namen ist offen. */
  egg: boolean;
  /** Fehlende Freigabe für Bluetooth oder WLAN. Dann ist die App hier nicht nutzbar. */
  access: { problem: AccessProblem; steps: AccessStep[]; platform: Platform } | null;
}

const LS_SETTINGS = 'pentolino.settings';
const LS_LIBRARY = 'pentolino.library';

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

const exampleEntry = (): LibraryEntry => {
  const r = validateRecipe(example);
  return { id: 'example-kuerbis', recipe: r.recipe!, addedAt: 0 };
};

const defaultSettings: Settings = {
  locale: resolveLocale(typeof navigator === 'undefined' ? [] : navigator.languages).code,
  theme: typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'apri' : 'dark',
  voice: true,
  saltAdj: 0,
  timeScale: 10,
  wakeLock: true,
  vibrate: true,
  speechRate: 1,
};

const storedSettings = load<Partial<Settings>>(LS_SETTINGS, {});
/** `?server=ws://…` in der Adresse hat Vorrang (schnelles Testen). */
const serverParam = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('server');
const initialServerUrl = serverParam ?? storedSettings.serverUrl;

/**
 * Die aktive Verbindung. Ist eine Server-Adresse gesetzt, geht es über WLAN zum
 * lokalen Server, sonst über den eingebauten Simulator.
 * SIM-ENTFERNEN: Später tritt hier der echte Geräte-Adapter an die Stelle des Simulators.
 */
export const link: DeviceLink = initialServerUrl
  ? new WlanLink({ url: initialServerUrl })
  : new SimLink({ scaleNoiseG: 1, timeScale: storedSettings.timeScale ?? defaultSettings.timeScale });

/** Nur gesetzt, wenn der Simulator im Browser läuft (für Simulator-Hände, Zeitraffer). */
export const sim: SimLink | null = link instanceof SimLink ? link : null;

class Store {
  state: State;
  i18n: I18n;
  session: CookSession | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    const settings = { ...defaultSettings, ...storedSettings };
    const library = load<LibraryEntry[]>(LS_LIBRARY, []);
    if (!library.length) library.push(exampleEntry());
    this.i18n = createI18n(settings.locale);
    if (sim) sim.timeScale = settings.timeScale;
    this.state = {
      tab: 'cook', screen: 'home', settings, library, currentId: library[0]!.id,
      servings: library[0]!.recipe.servings, status: link.status, cook: null, adapted: null, toast: null,
      incoming: new URLSearchParams(location.search).get('text'), egg: false,
      access: null,
    };
    if (this.state.incoming) this.state.tab = 'ai';
    link.subscribe((status) => this.set({ status }));
    void link.connect();
    void this.checkAccess();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void this.checkAccess());
    onBluetoothChange(() => void this.checkAccess());
  }

  /**
   * Prüft die Freigaben, aber nur die, die die Verbindung wirklich braucht.
   * Der Simulator braucht keine, dann wird gar nicht erst gefragt.
   */
  async checkAccess(): Promise<void> {
    const dev = devPreview();
    const need: LinkKind = link.status.transport;
    if (!dev && need === 'sim') {
      if (this.state.access) this.set({ access: null });
      return;
    }
    const probe = await probeAccess();
    const platform = dev?.platform ?? probe.platform;
    const problem = dev?.problem ?? assessAccess(need, probe);
    this.set({ access: problem ? { problem, platform, steps: accessSteps(problem, { platform, native: probe.native }) } : null });
  }

  /** Für die echte Verbindung: ein Fehler beim Koppeln kann eine fehlende Freigabe sein. */
  reportLinkError(err: unknown): void {
    const problem = accessFromError(err);
    if (!problem) return;
    void probeAccess().then((p) => this.set({ access: { problem, platform: p.platform, steps: accessSteps(problem, p) } }));
  }

  get current(): LibraryEntry | undefined {
    return this.state.library.find((e) => e.id === this.state.currentId) ?? this.state.library[0];
  }

  set(p: Partial<State>): void {
    this.state = { ...this.state, ...p };
    for (const l of this.listeners) l();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  t = (key: MessageKey, params?: Record<string, string | number>) => this.i18n.t(key, params);

  settings(p: Partial<Settings>): void {
    const settings = { ...this.state.settings, ...p };
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    if (p.locale) this.i18n = createI18n(settings.locale);
    if (p.timeScale && sim) sim.timeScale = settings.timeScale;
    if (p.wakeLock !== undefined && this.session) keepAwake(p.wakeLock);
    document.documentElement.lang = this.i18n.locale.code;
    this.set({ settings });
  }

  /**
   * Verbindung umschalten: `null` = Simulator, sonst Adresse des lokalen Servers.
   * Die Verbindung wird beim Start gewählt, darum lädt die App einmal neu.
   */
  setConnection(url: string | null): void {
    const serverUrl = url?.trim() || undefined;
    const settings = { ...this.state.settings, serverUrl };
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    location.reload();
  }

  saveLibrary(library: LibraryEntry[]): void {
    localStorage.setItem(LS_LIBRARY, JSON.stringify(library));
    this.set({ library });
  }

  addRecipes(recipes: Recipe[]): LibraryEntry[] {
    const now = Date.now();
    const entries = recipes.map((recipe, n): LibraryEntry => ({ id: `r-${now.toString(36)}-${n}`, recipe, addedAt: now }));
    this.saveLibrary([...entries, ...this.state.library]);
    return entries;
  }

  toast(msg: string): void {
    this.set({ toast: msg });
    setTimeout(() => this.state.toast === msg && this.set({ toast: null }), 3500);
  }

  openRecipe(id: string): void {
    const e = this.state.library.find((x) => x.id === id);
    if (!e) return;
    this.set({ currentId: id, servings: e.recipe.servings, tab: 'cook', screen: 'overview' });
  }

  async startCooking(): Promise<void> {
    const entry = this.current;
    if (!entry) return;
    this.session?.dispose();
    const s = new CookSession(entry.recipe, link, {
      servings: this.state.servings,
      saltAdj: this.state.settings.saltAdj,
      onEvent: (e) => this.onCookEvent(e),
    });
    this.session = s;
    this.set({ screen: 'cook', adapted: null });
    keepAwake(this.state.settings.wakeLock);
    s.onChange((cook) => this.set({ cook }));
    await s.start();
  }

  private onCookEvent(e: CookEvent): void {
    const i = this.i18n;
    if (e.type === 'announce') {
      const params = { ...e.params };
      if (typeof params.unit === 'string') params.unit = params.unit === 'g' || params.unit === 'ml' ? i.t(`unit.say.${params.unit}`) : i.unit(params.unit as never);
      if (typeof params.kind === 'string') params.kind = i.stepName(params.kind);
      if (this.state.settings.voice) speak(i.t(`say.${e.code}` as MessageKey, params), i.locale.voice, this.state.settings.speechRate);
      if (this.state.settings.vibrate) navigator.vibrate?.(e.code === 'finished' ? [80, 80, 80, 80, 200] : e.code === 'lid_open' ? [200, 100, 200] : 60);
    } else if (e.type === 'adapted') {
      const g = this.current?.recipe.ingredients.find((x) => x.id === e.ingredient);
      this.set({ adapted: { factor: e.factor, name: g?.name ?? e.ingredient } });
    } else if (e.type === 'finished') {
      this.set({ screen: 'done' });
    } else if (e.type === 'rejected') {
      this.toast(e.reason === 'lid_open' ? i.t('cook.lidOpen') : e.reason);
    }
  }

  async emergencyStop(): Promise<void> {
    if (this.session) await this.session.emergencyStop();
    else await link.send({ kind: 'stop' });
  }

  endCooking(): void {
    this.session?.dispose();
    this.session = null;
    keepAwake(false);
    this.set({ screen: 'home', cook: null });
  }
}

export const store = new Store();

/** Rendert die Komponente neu, sobald sich der Zustand ändert. */
export function useStore(): State {
  const [, force] = useState(0);
  useEffect(() => store.subscribe(() => force((n) => n + 1)), []);
  return store.state;
}
