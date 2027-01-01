import { useLayoutEffect, useState } from 'preact/hooks';
import { CookSession, type AnnounceCode, type CookEvent, type CookView } from '@pentolino/cook';
import { ownTone, ToneOf, WeighCue, type Tone } from './cues';
import { BleLink, NoLink, SimLink, WlanLink, accessFromError, accessSteps, assessAccess, normalizeServerUrl, type AccessProblem, type AccessStep, type Command, type DeviceLink, type DeviceStatus, type LinkKind, type Platform } from '@pentolino/device';
import { hasBluetooth, pickCompact } from './bluetooth';
import { buzz, type Haptic } from './haptics';
import { Joiner, Watch, withTime, type Live } from './live';
import { askNotify, notice, showLive } from './notify';
import { devPreview, onBluetoothChange, probeAccess } from './access';
import { createI18n, resolveLocale, type I18n, type MessageKey } from '@pentolino/i18n';
import { mergeLibrary, needsSteamer, readBackup, sizeFor, sourceUrl, validateRecipe, weighWindow, writeBackup, type Backup, type Basket, WEIGH_TOLERANCE_PCT, type Recipe } from '@pentolino/recipe';
import example from '../../../examples/kuerbis-ingwer-suppe.json';
import { isDirty, readDraft, writeDraft, type Draft } from './draft';
import { speak } from './speech';
import { record } from './protocol';
import { CookKeeper, outdated, readSaved, type SavedCook } from './resume';
import { play, soundLeft } from './sounds';
import { leftS, readTimers, TimerClock, type Timer } from './timers';
import { keepAwake } from './wakelock';

export type Tab = 'cook' | 'manual' | 'recipes' | 'ai' | 'settings';
export type CookScreen = 'home' | 'overview' | 'cook' | 'done' | 'kit';
export type Theme = 'dark' | 'salbei' | 'markt' | 'apri';

export interface Settings {
  locale: string;
  theme: Theme;
  voice: boolean;
  /** −0,3 … +0,3 */
  saltAdj: number;
  /** Nach dem Wiegen von selbst weiterschalten. */
  weighAuto: boolean;
  /** Erlaubte Übermenge beim Wiegen in Prozent. */
  weighTolerancePct: number;
  /** Zeitraffer im Demo-Modus. */
  timeScale: number;
  /** Bildschirm beim Kochen anlassen (Screen Wake Lock). */
  wakeLock: boolean;
  /** Status, Meldungen und Ansagen auch, wenn die App nicht zu sehen ist. */
  notify: boolean;
  /** Kurz vibrieren, wenn ein Schritt wechselt. */
  vibrate: boolean;
  /** Signaltöne für „passt“, „zu viel“, „fertig“ und den Küchentimer. */
  sounds: boolean;
  /** Sprechtempo der Ansagen, 0,85 … 1,2. */
  speechRate: number;
  /** Der Dampfgaraufsatz ist vorhanden. Er liegt dem Gerät nicht bei. */
  steamer: boolean;
  /** Eigener Name für das Gerät, nur in Pentolino. */
  deviceAlias?: string;
  /** Adresse des lokalen Servers (ws://…). Leer = Bluetooth. */
  serverUrl?: string;
}

export interface LibraryEntry {
  id: string;
  recipe: Recipe;
  addedAt: number;
  rating?: { consistency?: 'thin' | 'perfect' | 'thick'; taste?: 'bland' | 'perfect' | 'salty' };
  favorite?: boolean;
  /** Zuletzt bis zum Ende gekocht (ms). */
  cookedAt?: number;
  /** Von Hand geändert, siehe `addRecipes`. */
  edited?: boolean;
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
  /** Text, der per „Teilen“ an die App kam. */
  incoming: string | null;
  /** Rezepte auf der Einkaufsliste und was schon im Wagen liegt. */
  basket: Basket;
  /** Rezept im Editor. Bleibt auch nach einem Neustart, bis es gespeichert oder verworfen ist. */
  draft: Draft | null;
  /** Soll als Nächstes in den Editor, wartet aber, weil dort noch Ungespeichertes liegt. */
  draftNext: Draft | null;
  /** Dieses Rezept soll die KI umschreiben. */
  rewrite: string | null;
  /** Gelesene Sicherung, die auf Bestätigung wartet. */
  restore: { backup: Backup; skipped: number } | null;
  /** Rezept, das beim Kochen unterbrochen wurde. Wartet auf „Weiter“ oder „Verwerfen“. */
  saved: SavedCook | null;
  timers: Timer[];
  /** Küchentimer stellen ist offen. */
  timerPanel: boolean;
  /** Das kleine Geheimnis hinter dem Namen ist offen. */
  egg: boolean;
  /** Verbindungshilfe ist offen. */
  guide: boolean;
  /** Pentolino lässt sich hier installieren: per Knopf oder am iPhone von Hand. */
  install: 'prompt' | 'ios' | null;
  /** Fehlende Freigabe für Bluetooth oder WLAN. Dann ist die App hier nicht nutzbar. */
  access: { problem: AccessProblem; steps: AccessStep[]; platform: Platform } | null;
}

const LS_SETTINGS = 'pentolino.settings';
const LS_LIBRARY = 'pentolino.library';
const LS_BASKET = 'pentolino.basket';
const LS_ASKED = 'pentolino.notifyAsked';
const LS_COOKING = 'pentolino.cooking';
const LS_TIMERS = 'pentolino.timers';
/** Was mit umzieht. Verbindung und Gerätename gehören zum Gerät, auf dem sie eingestellt sind. */
const PORTABLE = ['locale', 'theme', 'voice', 'saltAdj', 'weighAuto', 'weighTolerancePct', 'wakeLock', 'notify', 'vibrate', 'sounds', 'speechRate', 'steamer'] as const satisfies readonly (keyof Settings)[];

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Angefangenes Rezept. Lässt der Browser nichts speichern, gibt es später eben nichts fortzusetzen. */
const cookStore = {
  read(): SavedCook | null {
    try {
      const raw = localStorage.getItem(LS_COOKING);
      const saved = readSaved(raw);
      if (raw && !saved) this.write(null);
      return saved;
    } catch {
      return null;
    }
  },
  write(text: string | null): void {
    try {
      if (text === null) localStorage.removeItem(LS_COOKING);
      else localStorage.setItem(LS_COOKING, text);
    } catch {
      /* siehe oben */
    }
  },
};

/** `false`, wenn der Browser nichts speichern lässt (voll oder privater Modus). */
function persist(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Beschädigte Einträge überspringen, statt die App beim Start abstürzen zu lassen. */
const isEntry = (e: LibraryEntry | null | undefined): e is LibraryEntry =>
  typeof e?.id === 'string' && typeof e.recipe?.title === 'string' && Array.isArray(e.recipe.ingredients) && Array.isArray(e.recipe.steps);

export const EXAMPLE_ID = 'example-kuerbis';
const exampleEntry = (): LibraryEntry => {
  const r = validateRecipe(example);
  return { id: EXAMPLE_ID, recipe: r.recipe!, addedAt: 0 };
};

const defaultSettings: Settings = {
  locale: resolveLocale(typeof navigator === 'undefined' ? [] : navigator.languages).code,
  theme: typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'apri' : 'dark',
  voice: true,
  saltAdj: 0,
  weighAuto: true,
  weighTolerancePct: WEIGH_TOLERANCE_PCT,
  timeScale: 10,
  wakeLock: true,
  notify: true,
  vibrate: true,
  sounds: true,
  speechRate: 1,
  steamer: false,
};

const storedSettings = load<Partial<Settings>>(LS_SETTINGS, {});
/** `?server=ws://…` in der Adresse hat Vorrang (schnelles Testen). */
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const serverParam = query.get('server');
const initialServerUrl = normalizeServerUrl(serverParam ?? storedSettings.serverUrl ?? '');

/**
 * Die aktive Verbindung. Ohne Server-Adresse wartet die App auf Bluetooth, denn das darf nur
 * nach einem Tipp verbinden. Den Simulator gibt es nur im Demo-Modus (Einstellungen oder `?demo`).
 */
export let link: DeviceLink = initialServerUrl
  ? new WlanLink({ url: initialServerUrl })
  : query.has('demo') ? new SimLink({ scaleNoiseG: 1, timeScale: storedSettings.timeScale ?? defaultSettings.timeScale }) : new NoLink();

/** Nur im Demo-Modus gesetzt (für Simulator-Hände, Zeitraffer). */
export let sim: SimLink | null = link instanceof SimLink ? link : null;

/** Ist ein echtes Gerät (oder der eigene Server) gewählt, also weder Demo noch gar nichts? */
const isReal = (l: DeviceLink): boolean => !(l instanceof SimLink || l instanceof NoLink);

/** So lange braucht der Ton der Meldung. Erst danach spricht die Ansage, sonst übertönt er sie. */
const CHIME_MS = 900;
/** So oft rückt der Status eines Küchentimers nach. */
const BEAT_MS = 15_000;

/** Wie sich eine Ansage anfühlt. Alles andere ist ein normaler Schrittwechsel. */
const HAPTICS: Partial<Record<AnnounceCode, Haptic>> = {
  finished: 'finished', lid_open: 'lidOpen', too_much: 'tooMuch', press_start: 'pressStart', hold_turbo: 'pressStart', step_done: 'done',
};

class Store {
  state: State;
  i18n: I18n;
  session: CookSession | null = null;
  private listeners = new Set<() => void>();
  private unlisten = () => {};
  private readonly joiner = new Joiner();
  private readonly toneOf = new ToneOf();
  private readonly cue = new WeighCue();
  private readonly keeper = new CookKeeper((text) => cookStore.write(text));
  private readonly clock: TimerClock;
  /** Was der Compact gerade tut. Hat Vorrang vor den Küchentimern. */
  private live: Live | null = null;
  private liveShown = false;
  private beat: ReturnType<typeof setInterval> | undefined;
  private awake = false;
  /** Wartet auf das Ende des Meldungstons. Was bis dahin dazukommt, wird mitgesprochen. */
  private afterChime = '';
  private readonly watch = new Watch({
    i18n: () => this.i18n,
    show: (live) => { this.live = live; this.showStatus(); },
    tell: (text, done) => this.tell(text, done ? 'done' : null),
    scale: () => sim?.timeScale ?? 1,
  });

  constructor() {
    const settings = { ...defaultSettings, ...storedSettings };
    const stored = load<LibraryEntry[]>(LS_LIBRARY, []);
    const library = Array.isArray(stored) ? stored.filter(isEntry) : [];
    // Das mitgelieferte Rezept kommt immer aus der App, die Bewertung bleibt.
    const ex = library.findIndex((e) => e.id === EXAMPLE_ID);
    if (ex >= 0) library[ex] = { ...library[ex]!, recipe: exampleEntry().recipe };
    if (!library.length) library.push(exampleEntry());
    const kept = load<Partial<Basket> | null>(LS_BASKET, null);
    const basket: Basket = { recipes: Array.isArray(kept?.recipes) ? kept.recipes : [], done: Array.isArray(kept?.done) ? kept.done : [] };
    this.i18n = createI18n(settings.locale);
    if (sim) sim.timeScale = settings.timeScale;
    const read = cookStore.read();
    const saved = read && library.some((e) => e.id === read.id) ? read : null;
    this.clock = new TimerClock(readTimers(load(LS_TIMERS, [])), {
      changed: (timers) => {
        if (!persist(LS_TIMERS, timers)) this.toast(this.t('app.storageFull'));
        this.set({ timers });
        this.watchTimers();
      },
      ring: (t, again) => this.ringTimer(t, again),
    });
    this.state = {
      tab: 'cook', screen: 'home', settings, library, currentId: library[0]!.id,
      servings: library[0]!.recipe.servings, status: link.status, cook: null, adapted: null, toast: null, basket, restore: null,
      incoming: null, egg: false, install: null, access: null, draft: readDraft(), draftNext: null, rewrite: null,
      saved, timers: this.clock.list, timerPanel: false,
      // Ohne Web Bluetooth (z. B. iPhone) wäre die Frage beim Start nur im Weg.
      guide: link instanceof NoLink && hasBluetooth(),
    };
    this.dropOutdated();
    this.unlisten = link.subscribe((status) => this.set({ status }));
    void link.connect();
    void this.checkAccess();
    this.watchTimers();
    document.addEventListener('visibilitychange', () => {
      this.clock.check();
      if (document.visibilityState === 'visible') void this.checkAccess();
    });
    onBluetoothChange(() => void this.checkAccess());
  }

  /**
   * Prüft die Freigaben, aber nur die, die die Verbindung wirklich braucht.
   * Ohne Gerät und im Demo-Modus wird gar nicht erst gefragt: Rezepte gehen immer.
   */
  async checkAccess(): Promise<void> {
    const dev = devPreview();
    const need: LinkKind = link.status.transport;
    if (!dev && (need === 'sim' || link instanceof NoLink)) {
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

  /** Tauscht die Verbindung im laufenden Betrieb, z. B. Demo gegen echtes Gerät. */
  private useLink(next: DeviceLink): void {
    if (this.session) this.endCooking(sim === null);
    this.unlisten();
    this.watch.reset();
    void link.disconnect();
    link = next;
    sim = next instanceof SimLink ? next : null;
    this.unlisten = next.subscribe((status) => this.set({ status }));
    this.dropOutdated();
  }

  private afterConnect: (() => void) | null = null;

  /** Öffnet die Verbindungshilfe. `then` läuft, sobald das Gerät verbunden ist. */
  askConnect(then?: () => void): void {
    this.afterConnect = then ?? null;
    if (hasBluetooth()) this.set({ guide: true });
    else void this.connectCompact(); // erklärt, was fehlt
  }

  closeGuide(giveUp = false): void {
    const then = this.afterConnect;
    this.afterConnect = null;
    this.set({ guide: false });
    if (!giveUp) then?.();
  }

  /** Verbindet per Bluetooth mit dem echten Compact. Nur aus einem Tipp heraus aufrufen. */
  async connectCompact(): Promise<'idle' | 'cancelled' | 'failed'> {
    if (!hasBluetooth()) {
      const probe = await probeAccess();
      const problem = assessAccess('ble', probe) ?? 'unsupported';
      this.set({ access: { problem, platform: probe.platform, steps: accessSteps(problem, probe) } });
      return 'idle';
    }
    try {
      const port = await pickCompact();
      const ble = new BleLink(port, { onTraffic: record });
      await ble.connect();
      this.useLink(ble);
      if (this.state.settings.serverUrl) this.settings({ serverUrl: undefined });
      this.toast(this.t('conn.ready', { name: port.name }));
      buzz('done');
      this.closeGuide();
      return 'idle';
    } catch (e) {
      if (accessFromError(e)) {
        this.reportLinkError(e);
        return 'idle';
      }
      if ((e as Error).name === 'NotFoundError') return 'cancelled';
      buzz('failed');
      return 'failed';
    }
  }

  /** Demo-Modus an oder aus. Bewusst nicht gespeichert: Beim nächsten Start geht es wieder ums echte Gerät. */
  setDemo(on: boolean): void {
    if (on === (sim !== null)) return;
    const next = on ? new SimLink({ scaleNoiseG: 1, timeScale: this.state.settings.timeScale }) : new NoLink();
    void next.connect();
    this.useLink(next);
  }

  get current(): LibraryEntry | undefined {
    return this.state.library.find((e) => e.id === this.state.currentId) ?? this.state.library[0];
  }

  set(p: Partial<State>): void {
    this.state = { ...this.state, ...p };
    if (p.status || p.cook !== undefined) this.watch.update({ cook: this.state.cook, status: this.state.status, recipe: this.current?.recipe.title ?? '' });
    for (const l of this.listeners) l();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  t = (key: MessageKey, params?: Record<string, string | number>) => this.i18n.t(key, params);

  settings(p: Partial<Settings>): void {
    const settings = { ...this.state.settings, ...p };
    if (!persist(LS_SETTINGS, settings)) this.toast(this.t('app.storageFull'));
    this.session?.configure({ saltAdj: settings.saltAdj, weighTolerancePct: settings.weighTolerancePct, autoAdvance: settings.weighAuto });
    if (p.locale) this.i18n = createI18n(settings.locale);
    if (p.timeScale && sim) sim.timeScale = settings.timeScale;
    document.documentElement.lang = this.i18n.locale.code;
    this.set({ settings });
    if (p.wakeLock !== undefined) this.stayAwake();
    if (p.notify === false) showLive(null);
    else if (p.notify || p.locale) {
      this.watch.refresh();
      this.showStatus();
    }
  }

  /**
   * Verbindung umschalten: `null` = Bluetooth, sonst Adresse des lokalen Servers.
   * Die Verbindung wird beim Start gewählt, darum lädt die App einmal neu.
   */
  setConnection(url: string | null): void {
    const serverUrl = url === null ? undefined : normalizeServerUrl(url);
    if (serverUrl === null) return this.toast(this.t('dev.badUrl'));
    if (!persist(LS_SETTINGS, { ...this.state.settings, serverUrl })) return this.toast(this.t('app.storageFull'));
    // `?server=` in der Adresse hätte sonst weiter Vorrang.
    location.replace(location.pathname);
  }

  saveLibrary(library: LibraryEntry[]): void {
    if (!persist(LS_LIBRARY, library)) this.toast(this.t('app.storageFull'));
    this.set({ library });
    // Gelöscht ist gelöscht, dann gibt es auch nichts mehr fortzusetzen.
    if (this.state.saved && !library.some((e) => e.id === this.state.saved?.id)) this.dropSaved();
  }

  /** Ändert nur Merkmale wie den Stern, nicht das Rezept. Darum bleibt `addedAt`. */
  mark(id: string, p: Pick<LibraryEntry, 'favorite' | 'cookedAt'>): void {
    this.saveLibrary(this.state.library.map((e) => (e.id === id ? { ...e, ...p } : e)));
  }

  setDraft(draft: Draft | null): void {
    // Nur einmal melden, nicht bei jedem Buchstaben.
    if (!writeDraft(draft)) { if (!this.draftUnsafe) this.toast(this.t('app.storageFull')); this.draftUnsafe = true; } else this.draftUnsafe = false;
    this.set({ draft, draftNext: null });
  }
  private draftUnsafe = false;

  /** Öffnet ein Rezept im Editor. Liegt dort noch Ungespeichertes, fragt der Editor erst nach. */
  openDraft(next: Draft): void {
    const { draft } = this.state;
    if (draft && draft !== next && isDirty(draft)) this.set({ draftNext: next });
    else this.setDraft(next);
  }

  /** Speichert den Entwurf als `recipe`, also in der Fassung, die durch die Prüfung kam. */
  saveDraft(recipe: Recipe): void {
    const { draft, library } = this.state;
    if (!draft) return;
    const known = library.some((e) => e.id === draft.id);
    const changed = isDirty(draft);
    this.setDraft(null);
    if (known && !changed) return;
    this.toast(this.t('ed.saved', { title: recipe.title }));
    if (known) this.saveLibrary(library.map((e) => (e.id === draft.id ? { ...e, recipe, addedAt: Date.now(), edited: true } : e)));
    else this.addRecipes([recipe], true);
    if (draft.id === this.state.currentId && this.state.screen === 'overview') this.set({ servings: recipe.servings });
  }

  setBasket(p: Partial<Basket>): void {
    const basket = { ...this.state.basket, ...p };
    if (!basket.recipes.length) basket.done = [];
    if (!persist(LS_BASKET, basket)) this.toast(this.t('app.storageFull'));
    this.set({ basket });
  }

  /** Rezept auf die Einkaufsliste setzen, Portionen ändern oder mit 0 herunternehmen. */
  putInBasket(id: string, servings: number): void {
    const { recipes } = this.state.basket;
    const at = recipes.findIndex((r) => r.id === id);
    if (servings <= 0) return this.setBasket({ recipes: recipes.filter((r) => r.id !== id) });
    this.setBasket({ recipes: at < 0 ? [...recipes, { id, servings }] : recipes.map((r) => (r.id === id ? { id, servings } : r)) });
  }

  backupText(): string {
    const { library, basket, settings } = this.state;
    return writeBackup({ createdAt: new Date().toISOString(), recipes: library, basket, settings: Object.fromEntries(PORTABLE.map((k) => [k, settings[k]])) });
  }

  /** Liest eine Sicherung und fragt erst nach, bevor sich etwas ändert. */
  openBackup(text: string): void {
    const restore = readBackup(text);
    if (restore) this.set({ restore });
    else this.toast(this.t('bak.bad'), 6000);
  }

  restoreBackup(withSettings: boolean): void {
    const r = this.state.restore;
    if (!r) return;
    const { library, added, updated, ids } = mergeLibrary(this.state.library, r.backup.recipes);
    this.set({ restore: null });
    this.saveLibrary(library as LibraryEntry[]);
    const basket = r.backup.basket;
    if (basket?.recipes.length) {
      const incoming = basket.recipes.flatMap((x) => { const id = ids.get(x.id); return id ? [{ id, servings: x.servings }] : []; });
      const own = this.state.basket;
      this.setBasket({ recipes: [...own.recipes.filter((x) => !incoming.some((y) => y.id === x.id)), ...incoming], done: [...new Set([...own.done, ...basket.done])] });
    }
    if (withSettings && r.backup.settings) {
      const from = r.backup.settings;
      // Nur Werte derselben Art übernehmen, eine veränderte Datei soll nichts kaputt machen.
      this.settings(Object.fromEntries(PORTABLE.filter((k) => typeof from[k] === typeof defaultSettings[k]
        && (k !== 'theme' || ['dark', 'salbei', 'markt', 'apri'].includes(String(from[k])))).map((k) => [k, from[k]])) as Partial<Settings>);
    }
    this.toast(this.t('bak.done', { added, updated }), 5000);
  }

  /**
   * Speichert Rezepte. Eins von derselben Seite wird aktualisiert statt verdoppelt, Bewertung und Platz bleiben.
   * Von Hand Geändertes überschreibt das nicht: Es bleibt als eigenes Rezept ohne Link stehen, die neue Fassung kommt dazu.
   */
  addRecipes(recipes: Recipe[], edited = false): LibraryEntry[] {
    const now = Date.now();
    const library = [...this.state.library];
    const entries = recipes.map((recipe, n): LibraryEntry => {
      const url = sourceUrl(recipe);
      const at = url ? library.findIndex((e) => sourceUrl(e.recipe) === url) : -1;
      const own = library[at];
      if (own && !own.edited) return (library[at] = { ...own, recipe, addedAt: now, ...(edited && { edited }) });
      if (own) {
        library[at] = { ...own, recipe: { ...own.recipe, source: undefined } };
        this.toast(this.t('ed.kept'), 6000);
      }
      return { id: `r-${now.toString(36)}-${n}`, recipe, addedAt: now, ...(edited && { edited }) };
    });
    this.saveLibrary([...entries.filter((e) => !library.includes(e)), ...library]);
    return entries;
  }

  toast(msg: string, ms = 3500): void {
    this.set({ toast: msg });
    setTimeout(() => this.state.toast === msg && this.set({ toast: null }), ms);
  }

  openRecipe(id: string): void {
    const e = this.state.library.find((x) => x.id === id);
    if (!e) return;
    this.set({ currentId: id, servings: e.recipe.servings, tab: 'cook', screen: 'overview' });
  }

  /** Fehlt für dieses Rezept laut Einstellungen der Dampfgaraufsatz? */
  lacksKit(recipe: Recipe): boolean {
    return !this.state.settings.steamer && needsSteamer(recipe);
  }

  /** `anyway` = ohne Rückfrage zum fehlenden Zubehör. */
  async startCooking(anyway = false): Promise<void> {
    const entry = this.current;
    if (!entry) return;
    if (!anyway && this.lacksKit(sizeFor(entry.recipe, this.state.servings))) return this.set({ screen: 'kit' });
    if (link instanceof NoLink) {
      this.askConnect(() => void this.startCooking(true));
      return;
    }
    this.askOnce();
    this.session?.dispose();
    // Läuft noch etwas (z. B. aus „Manuell“), erst anhalten. Neues Rezept, sauberer Anfang.
    if (link.status.running && !(await this.send({ kind: 'stop' }))) return;
    await this.follow(entry.id, entry.recipe, this.state.servings).start();
  }

  /** Nach einem Abbruch der App weiter im selben Schritt. Dabei startet nichts, und ein laufendes Gerät läuft weiter. */
  async resumeCooking(): Promise<void> {
    const { saved } = this.state;
    if (!saved || this.dropOutdated()) return;
    if (saved.demo !== (sim !== null)) this.setDemo(saved.demo);
    if (link instanceof NoLink) return this.askConnect(() => void this.resumeCooking());
    if (!link.status.connected) return this.toast(this.t('reject.not_connected'));
    this.askOnce();
    // Auch der virtuelle Topf ist nach dem Neuladen leer.
    if (saved.demo) sim?.hands((x) => x.addContent(saved.progress.contentG - x.trueContentG));
    const s = this.follow(saved.id, saved.recipe, saved.progress.servings);
    await s.resume(saved.progress);
    if (s.factor !== 1) this.set({ adapted: { factor: s.factor, name: saved.recipe.ingredients.find((g) => g.base)?.name ?? '' } });
  }

  /** Demo-Stand am echten Gerät: Das Rezept bleibt ausgewählt, gekocht wird von vorn. */
  private dropOutdated(): boolean {
    const { saved } = this.state;
    if (!saved || !outdated(saved, isReal(link))) return false;
    this.dropSaved();
    this.set({ currentId: saved.id });
    return true;
  }

  /** Unterbrochenes Rezept verwerfen. */
  dropSaved(): void {
    this.keeper.drop();
    this.set({ saved: null });
  }

  /** Neue Koch-Sitzung samt allem, was sie begleitet: Anzeige, Speichern, Töne, Vibration. */
  private follow(id: string, recipe: Recipe, servings: number): CookSession {
    const demo = sim !== null;
    const s = new CookSession(recipe, link, {
      servings,
      saltAdj: this.state.settings.saltAdj,
      weighTolerancePct: this.state.settings.weighTolerancePct,
      autoAdvance: this.state.settings.weighAuto,
      onEvent: (e) => {
        this.onCookEvent(e);
        if (e.type === 'finished') this.mark(id, { cookedAt: Date.now() });
      },
    });
    this.session = s;
    this.set({ screen: 'cook', tab: 'cook', currentId: id, servings, adapted: null, saved: null, cook: null });
    this.stayAwake();
    s.onChange((cook) => {
      const was = this.state.cook;
      if (was?.index === cook.index && was.phase === 'filling') {
        if (cook.phase === 'settling') buzz('hit');
        else if (was.progress < 0.85 && cook.progress >= 0.85) buzz('near');
      }
      this.ringFill(cook, was?.index !== cook.index || was.kind !== cook.kind);
      this.keeper.update({ id, recipe: s.recipe, demo, progress: s.progress() });
      this.set({ cook });
    });
    return s;
  }

  /** „Passt“ kommt, sobald die Menge stimmt, damit man aufhört einzufüllen. „Zu viel“ meldet die Koch-Engine. */
  private ringFill(v: CookView, fresh: boolean): void {
    if (fresh) this.cue.reset();
    if (v.kind === 'machine' || !v.target || v.potOff || v.phase === 'finished') return;
    if (this.cue.update(v.got ?? 0, weighWindow(v.target, this.state.settings.weighTolerancePct)) === 'ok') play('ok');
  }

  /** Fragt beim ersten Kochen einmal, ob Pentolino Meldungen zeigen darf. Später geht es in den Einstellungen. */
  private askOnce(): void {
    if (!this.state.settings.notify || load(LS_ASKED, false)) return;
    persist(LS_ASKED, true);
    void askNotify().then((state) => { if (state === 'on') this.watch.refresh(); });
  }

  /**
   * Sagt etwas an. Ist die App nicht zu sehen, steht es zusätzlich als Meldung im System.
   * Es klingelt höchstens einer, das System oder Pentolino. Gesprochen wird erst danach.
   */
  private tell(text: string, tone: Tone | null = null, title = (this.session && this.current?.recipe.title) || 'Pentolino'): void {
    const { voice, notify, speechRate } = this.state.settings;
    const say = (what: string) => { if (voice) speak(what, this.i18n.locale.voice, speechRate); };
    const after = (ms: number, now: string, later: string) => {
      if (this.afterChime) this.afterChime = later;
      else if (!ms) say(now);
      else {
        this.afterChime = later;
        const speakUp = () => {
          // Kam inzwischen noch ein Ton dazu, wartet die Ansage auch den ab.
          const left = soundLeft();
          if (left) return void setTimeout(speakUp, left);
          say(this.afterChime);
          this.afterChime = '';
        };
        setTimeout(speakUp, ms);
      }
    };
    const ring = (own: Tone | null) => (own ? play(own) : soundLeft());
    if (!notify) return after(ring(tone), text, text);
    const { text: all, silent } = this.joiner.add(text);
    void notice(title, all, silent).then((shown) => {
      if (!shown) this.joiner.clear();
      const ms = ring(ownTone(tone, { shown, silent }));
      after(shown && !silent ? Math.max(ms, CHIME_MS) : ms, text, all);
    });
  }

  /** Name eines Timers, auch wenn keiner vergeben ist. */
  timerName = (t: Timer): string => t.name || this.t('timer.title');

  addTimer(name: string, minutes: number): void {
    this.askOnce();
    this.clock.add(name, minutes);
  }

  removeTimer(id: string): void {
    this.clock.remove(id);
  }

  private ringTimer(t: Timer, again: boolean): void {
    buzz('timer');
    const name = this.timerName(t);
    // Die Wiederholung läutet nur, gesagt und gemeldet ist es schon.
    if (again) play('timer');
    else this.tell(this.t('timer.say', { name }), 'timer', name);
  }

  private timerLive(): Live | null {
    const t = this.clock.next();
    if (!t) return null;
    const left = leftS(t);
    if (!left) return { title: this.timerName(t), text: this.t('timer.up') };
    return { ...withTime(this.timerName(t), this.t('timer.title'), { leftS: left, timerS: t.lengthS }, this.i18n), endsAt: t.endsAt };
  }

  /** Zeigt, was läuft: zuerst der Compact, sonst der nächste Küchentimer. Solange etwas dasteht, bleibt die Android-App wach. */
  private showStatus(): void {
    const live = this.live ?? this.timerLive();
    if (!live && !this.liveShown) return;
    this.liveShown = live !== null;
    if (this.state.settings.notify) showLive(live);
  }

  /** Hält Status und Bildschirm auf dem Stand, solange ein Timer läuft. */
  private watchTimers(): void {
    this.stayAwake();
    this.showStatus();
    clearInterval(this.beat);
    if (this.clock.next()) this.beat = setInterval(() => { this.clock.check(); this.watchTimers(); }, BEAT_MS);
  }

  /** Bildschirm anlassen, solange gekocht wird oder ein Timer läuft. */
  private stayAwake(): void {
    const on = this.state.settings.wakeLock && (this.session !== null || !!this.clock.next());
    if (on !== this.awake) keepAwake(on);
    this.awake = on;
  }

  /** Vom Abschluss zurück zum letzten Schritt. */
  async stepBack(): Promise<void> {
    if (!this.session) return;
    await this.session.back();
    this.set({ screen: 'cook' });
  }

  private onCookEvent(e: CookEvent): void {
    const i = this.i18n;
    if (e.type === 'announce') {
      const params = { ...e.params };
      if (typeof params.unit === 'string') params.unit = params.unit === 'g' || params.unit === 'ml' ? i.t(`unit.say.${params.unit}`) : i.unit(params.unit as never);
      if (typeof params.amount === 'number') params.amount = i.num(params.amount, 2); // sonst würde ein Viertel zu „0,3“
      if (typeof params.kind === 'string') params.kind = i.stepName(params.kind);
      this.tell(i.t(`say.${e.code}` as MessageKey, params), this.toneOf.of(e.code));
      buzz(HAPTICS[e.code] ?? 'next');
    } else if (e.type === 'adapted') {
      const g = this.session?.recipe.ingredients.find((x) => x.id === e.ingredient);
      this.set({ adapted: { factor: e.factor, name: g?.name ?? e.ingredient } });
    } else if (e.type === 'finished') {
      this.set({ screen: 'done' });
    } else if (e.type === 'rejected') {
      this.toast(i.t(`reject.${e.reason}`));
      buzz('failed');
    }
  }

  /** Befehl ans Gerät. Eine Ablehnung sieht der Nutzer immer, sie verschwindet nie still. */
  async send(cmd: Command): Promise<boolean> {
    if (cmd.kind === 'start') this.askOnce();
    const r = await link.send(cmd);
    if (!r.ok) {
      this.toast(this.t(r.reason === 'unsupported' && cmd.kind === 'set' && cmd.speed !== undefined ? 'man.speedLive' : `reject.${r.reason}`));
      buzz('failed');
    } else if (r.confirm) {
      // Beim Start zeigt der Bildschirm den Hinweis selbst, solange das Gerät wartet.
      if (cmd.kind === 'turbo') this.toast(this.t('cook.holdTurbo', { seconds: cmd.time_s }), 8000);
      buzz('pressStart');
    }
    return r.ok;
  }

  async emergencyStop(): Promise<void> {
    const r = await (this.session?.emergencyStop() ?? link.send({ kind: 'stop' }));
    if (!r.ok) this.toast(this.t('cook.stopFailed'), 10_000);
    buzz(r.ok ? 'stop' : 'failed');
  }

  /** `keep`: Nur die Verbindung wechselt. Dann lässt sich das Rezept danach fortsetzen. */
  endCooking(keep = false): void {
    this.session?.dispose();
    this.session = null;
    this.stayAwake();
    if (!keep) this.keeper.drop();
    this.set({ screen: 'home', cook: null, saved: keep ? cookStore.read() : null });
  }
}

export const store = new Store();

/** Rendert die Komponente neu, sobald sich der Zustand ändert. */
export function useStore(): State {
  const [, force] = useState(0);
  // Gleich beim Einbau anmelden: Eine Änderung direkt nach dem ersten Zeichnen (Schnellzugriff) ginge sonst verloren.
  useLayoutEffect(() => store.subscribe(() => force((n) => n + 1)), []);
  return store.state;
}
