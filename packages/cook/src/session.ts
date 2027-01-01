import {
  LIMITS, adaptFactor, beforeMachine, countsAsMass, inBowl, isMachineStep, scaleIngredients, scaleSteps, seasonGrams, sizeFor, stepIngredient, weighWindow, WEIGH_TOLERANCE_PCT,
  type Handle, type MachineStep, type Recipe, type ScaledIngredient, type Step,
} from '@pentolino/recipe';
import { isMachineError, type Command, type CommandResult, type DeviceLink, type DeviceStatus, type Rejection } from '@pentolino/device';

export type StepKind = 'weigh' | 'season' | 'topup' | 'machine' | 'manual';
export type Phase =
  | 'filling'   // Waage läuft mit, weiter geht es von selbst
  | 'settling'  // Ziel erreicht, kurz warten bis das Gewicht ruhig ist
  | 'over'      // zu viel auf der Waage: reduzieren oder bestätigen
  | 'ready'     // wartet auf „Start“, „Erledigt“ oder „Weiter“, vor einem Programm auch nur auf den Deckel
  | 'armed'     // Werte übertragen, wartet auf die Start-Taste am Gerät
  | 'running'   // Gerät arbeitet
  | 'paused'    // angehalten (Nutzer oder Deckel offen)
  | 'done'      // Schritt fertig, gleich geht es weiter
  | 'finished'; // Rezept fertig

/** Für Sprachansagen und Hinweise. Die App übersetzt `code` mit @pentolino/i18n. */
export type CookEvent =
  | { type: 'announce'; code: AnnounceCode; params: Record<string, string | number> }
  | { type: 'adapted'; factor: number; ingredient: string }
  | { type: 'clamped'; field: string; to: number }
  | { type: 'rejected'; reason: Rejection }
  | { type: 'finished' };

export type AnnounceCode =
  | 'weigh' | 'weigh_count' | 'weigh_taste' | 'season' | 'topup' | 'machine' | 'cup_on' | 'cup_off'
  | 'manual' | 'step_done' | 'finished' | 'lid_open' | 'adapted' | 'too_much' | 'removed' | 'press_start' | 'press_next' | 'hold_turbo' | 'already_thick' | 'raise_speed'
  | 'steam_heating' | 'steam_ready' | 'check_device';

export interface CookOptions {
  servings?: number;
  /** Persönliches Salzprofil, −0,1 = 10 % weniger. */
  saltAdj?: number;
  /** Sekunden zwischen „Ziel erreicht“ und Weiterschalten. */
  advanceDelayS?: number;
  /** Sekunden, die das Gewicht ruhig sein muss. */
  settleS?: number;
  /** Erlaubte Übermenge beim Wiegen in Prozent. Darüber warnt die App und wartet. */
  weighTolerancePct?: number;
  /** Nach dem Wiegen und am Programmende von selbst weiterschalten. Aus = auf „Weiter“ warten. */
  autoAdvance?: boolean;
  onEvent?: (e: CookEvent) => void;
}

/** Alles, was nötig ist, um nach einem Abbruch der App im selben Schritt weiterzumachen. */
export interface CookProgress {
  index: number;
  servings: number;
  factor: number;
  /** Zuletzt gewogener Inhalt in g. */
  contentG: number;
  /** Je Wiegeschritt: was darin eingefüllt wurde und welcher Faktor vorher galt. */
  filled: { step: number; got: number; factor: number }[];
  /** In diesem Schritt war schon ein Programm übertragen, angehalten oder am Laufen. */
  ran: boolean;
}

export interface CookView {
  index: number;
  total: number;
  kind: StepKind;
  phase: Phase;
  step: Step | null;
  ingredient?: ScaledIngredient;
  /** Ziel auf der Waage in g (relativ zum Schrittbeginn) bzw. Zielgewicht beim Einkochen. */
  target?: number;
  got?: number;
  /** Gramm über dem Ziel, nur in der Phase „over“. */
  excess?: number;
  /** So viel g wurden in diesem Schritt aus dem Topf genommen. Gezählt wird ab dort neu von 0. */
  removed?: number;
  /** Der Topf steht nicht auf dem Gerät. */
  potOff?: boolean;
  /** Restzeit in s, sobald der Maschinenschritt begonnen hat, auch beim Warten nach „Fortsetzen“. */
  remainingS?: number;
  /** Dampfgaren: Das Gerät läuft, zählt aber noch nicht herunter. */
  heating?: boolean;
  /** 0–1 für den Ring. */
  progress: number;
  /** false bei Stück, EL, TL, Prise und allem außerhalb des Topfs: dann „Erledigt“ statt Waage. */
  measurable: boolean;
  /** Alles ist bereit, die Werte gehen gerade ans Gerät. Gleich blinkt dort die Taste. */
  sending?: boolean;
  /** Man ist hierher zurückgegangen: Es geht erst nach „Weiter“ oder „Start“ weiter. */
  returned: boolean;
  /** Nach einem Abbruch der App hier gelandet. `program` = hier lief schon etwas, `step` = noch nicht. */
  resumed?: 'program' | 'step';
  /** Es gibt einen Schritt davor. */
  canBack: boolean;
  /** Diese Stufe bitte jetzt am Gerät einstellen, die App kann sie im Lauf nicht senden. */
  raiseTo?: number;
  cup?: 'on' | 'off';
  factor: number;
  servings: number;
  contentG: number;
  status: DeviceStatus;
  /** Was man währenddessen schon bereitstellen kann. */
  prep: ScaledIngredient[];
  upcoming: { index: number; step: Step }[];
}

const SMOOTH_N = 6;
/** Ab so viel weniger gilt etwas als herausgenommen, darunter schwankt nur die Waage. */
const REMOVED_MIN_G = 3;
/** So lange muss die Waage dafür ruhig stehen, damit ein Rütteln am Topf nicht zählt. */
const REMOVED_REST_S = 1.5;
/** Der Compact meldet die Restzeit jede Sekunde. Steht sie beim Dampfgaren so lange, heizt er noch auf. */
const STEAM_STILL_S = 4;
/** So weit unter der leeren Waage kommt man nur ohne Topf. */
const POT_OFF_G = -200;

/** So lange muss der Deckel zu sein, bevor die Werte von selbst ans Gerät gehen. Wer Schritte überspringt, löst so nichts aus. */
const SEND_AFTER_S = 1;
/** Kommt der Messbecher noch hinein oder heraus, bleibt dafür Zeit. Ob er im Deckel steckt, meldet das Gerät nicht. */
const SEND_AFTER_CUP_S = 5;

/** Kann die Waage im Gerät diesen Schritt messen? */
const onScale = (step: Step, g: ScaledIngredient): boolean => countsAsMass(g.unit) && !('where' in step && !inBowl(step.where));

/**
 * Führt ein geprüftes Rezept aus. Reagiert nur auf Statusmeldungen des Geräts,
 * hat also keine eigenen Timer und läuft im Simulator genauso wie am echten Gerät.
 */
export class CookSession {
  readonly recipe: Recipe;
  private readonly link: DeviceLink;
  private o: Required<Omit<CookOptions, 'onEvent' | 'servings'>> & { onEvent: (e: CookEvent) => void };
  servings: number;
  factor = 1;
  index = -1;
  phase: Phase = 'ready';
  kind: StepKind = 'manual';
  private startG = 0;
  private target = 0;
  private stableSince: number | null = null;
  private lastG = 0;
  private advanceAt: number | null = null;
  private rampAt: number | null = null;
  private curSpeed = 0;
  private raiseByHand = false;
  private readings: number[] = [];
  private sawRunning = false;
  /** Die Warnung „zu viel“ wurde für die Menge, die gerade drin ist, schon angesagt. */
  private warned = false;
  /** Weniger drin als zu Beginn: Gewicht und seit wann es ruhig steht. */
  private low: { g: number; since: number } | null = null;
  /** Gewicht zu Beginn des Schritts, wenn danach etwas herausgenommen wurde. */
  private outFrom: number | null = null;
  /** Dampfgaren: Restzeit und seit wann sie steht. */
  private still: { left: number; since: number } | null = null;
  private heating = false;
  private returned = false;
  private resumed: CookView['resumed'];
  /** Inhalt beim Fortsetzen. Rührt sich dort etwas, hat der Hinweis seinen Dienst getan. */
  private resumedG = 0;
  /** So viel g lagen beim Fortsetzen schon im Topf. Die Waage steht dann auf null und weiß davon nichts. */
  private offsetG = 0;
  /** Letztes Gewicht mit Topf auf dem Gerät. */
  private lastPotG = 0;
  /** Nach einer Pause geht es weiter: Es gilt die Restzeit, nicht die volle Zeit. */
  private resuming = false;
  /** Faktor zu Beginn dieses Schritts. */
  private factorBefore = 1;
  /** Je Schritt: was darin eingefüllt wurde und welcher Faktor vorher galt. Nur so stimmt die Menge nach „Zurück“. */
  private filled = new Map<number, { got: number; factor: number }>();
  /** Ein Startbefehl ist unterwegs (Schutz vor Doppeltippen). */
  private starting = false;
  /** Zählt hoch, sobald ein Startbefehl, der noch unterwegs ist, nicht mehr gelten soll. */
  private turn = 0;
  /** In diesem Schritt gehen die Werte von selbst ans Gerät, sobald alles bereit ist. */
  private auto = false;
  /** Das ist schon geschehen, seit der Deckel zuletzt zuging. */
  private sent = false;
  /** Dann gehen sie los. */
  private sendAt: number | null = null;
  /** Was vor diesem Programm außer dem Deckel noch zu tun ist. */
  private todo: Handle | null = null;
  /** Der Deckel war in diesem Schritt ab. Ist er wieder zu, ist auch das Zubehör an seinem Platz. */
  private opened = false;
  /** Das Programm ist noch nicht angesagt, das geschieht zusammen mit der Start-Taste. */
  private untold = false;
  private unsub: (() => void) | null = null;
  private st: DeviceStatus;
  private listeners = new Set<(v: CookView) => void>();

  constructor(recipe: Recipe, link: DeviceLink, o: CookOptions = {}) {
    this.servings = o.servings ?? recipe.servings;
    // Nennt das Rezept mehrere Portionsgrößen, gilt beim Kochen nur noch die passende.
    this.recipe = sizeFor(recipe, this.servings);
    this.link = link;
    this.o = { saltAdj: o.saltAdj ?? 0, advanceDelayS: o.advanceDelayS ?? 1.2, settleS: o.settleS ?? 3,
      weighTolerancePct: o.weighTolerancePct ?? WEIGH_TOLERANCE_PCT, autoAdvance: o.autoAdvance ?? true, onEvent: o.onEvent ?? (() => {}) };
    this.st = link.status;
  }

  /** Geänderte Einstellungen gelten sofort, auch mitten im Rezept. */
  configure(o: Pick<CookOptions, 'saltAdj' | 'weighTolerancePct' | 'autoAdvance'>): void {
    const was = this.o.autoAdvance;
    this.o = { ...this.o, ...o };
    if (this.o.autoAdvance === was) return;
    // Wartet gerade ein fertiger Schritt, gilt der Schalter auch für ihn.
    const weighing = this.kind !== 'machine' && this.target > 0;
    if (this.o.autoAdvance && (this.phase === 'done' || (weighing && this.phase === 'ready'))) {
      this.returned = false;
      this.phase = 'done';
      this.advanceAt = this.st.clockS + this.o.advanceDelayS;
    } else if (!this.o.autoAdvance && this.phase === 'done') {
      this.advanceAt = null;
      if (weighing) this.phase = 'ready';
    }
    this.emit();
  }

  private scaled: { k: number; steps: Step[] } | null = null;
  /** Schritte für die gewählte Menge. Zu langes Kneten kürzt die App, so stimmt auch die angezeigte Zeit. */
  get steps(): Step[] {
    const k = (this.servings / this.recipe.servings) * this.factor;
    if (this.scaled?.k !== k) this.scaled = { k, steps: scaleSteps(this.recipe, k).map((s) => (s.type === 'knead' && s.time_s > LIMITS.kneadMaxS ? { ...s, time_s: LIMITS.kneadMaxS } : s)) };
    return this.scaled.steps;
  }
  get ingredients(): Map<string, ScaledIngredient> { return scaleIngredients(this.recipe, this.servings, this.factor); }

  /** Leere Schüssel auf die Waage, Tara, erster Schritt. */
  async start(): Promise<void> {
    this.unsub = this.link.subscribe((s) => this.onStatus(s));
    await this.link.send({ kind: 'tare' });
    this.see(this.link.status);
    this.enter(0);
  }

  /** Stand zum Speichern. `null`, solange nichts läuft oder nichts mehr zu tun ist. */
  progress(): CookProgress | null {
    if (this.index < 0 || this.phase === 'finished') return null;
    // Programm schon durch, nur noch nicht weitergeschaltet: Dann geht es mit dem nächsten Schritt weiter.
    const next = this.kind === 'machine' && this.phase === 'done';
    const index = this.index + (next ? 1 : 0);
    if (index >= this.steps.length) return null;
    const filled = new Map(this.filled);
    if (this.kind === 'weigh' || this.kind === 'season') filled.set(this.index, { got: Math.max(0, this.lastPotG - this.startG), factor: this.factorBefore });
    return {
      index, servings: this.servings, factor: this.factor, contentG: Math.round(this.lastPotG),
      filled: [...filled].map(([step, f]) => ({ step, got: Math.round(f.got), factor: f.factor })),
      ran: this.phase === 'armed' || this.phase === 'running' || this.phase === 'paused' || (this.resumed === 'program' && !next),
    };
  }

  /**
   * Nach einem Abbruch der App im selben Schritt weiter, mit denselben Mengen. Gestartet, angehalten oder
   * weitergeschaltet wird dabei nichts: Was am Gerät inzwischen passiert ist, weiß nur, wer davorsteht.
   * Der Topf muss samt Inhalt auf dem Gerät stehen, denn die Waage beginnt hier neu.
   */
  async resume(p: CookProgress): Promise<void> {
    this.unsub = this.link.subscribe((s) => this.onStatus(s));
    await this.link.send({ kind: 'tare' });
    this.servings = p.servings;
    this.factor = p.factor;
    this.filled = new Map(p.filled.map((f) => [f.step, { got: f.got, factor: f.factor }]));
    this.offsetG = p.contentG - this.link.status.scaleG;
    this.see(this.link.status);
    this.resumedG = this.contentG();
    this.enter(p.index, true, p.ran ? 'program' : 'step');
  }

  dispose(): void {
    this.turn++;
    // Ohne das Rezept soll am Gerät keine Taste mehr auf dieses Programm warten.
    if (this.starting || (this.st.awaitingStart && !this.st.running)) void this.link.send({ kind: 'stop' });
    this.unsub?.();
    this.unsub = null;
  }

  onChange(fn: (v: CookView) => void): () => void {
    this.listeners.add(fn);
    fn(this.view());
    return () => this.listeners.delete(fn);
  }

  /** „Start“, „Erledigt“, „Weiter“ oder „Fortsetzen“, je nach Lage. */
  async confirm(): Promise<void> {
    if (this.phase === 'finished') return;
    if (this.kind === 'machine' && (this.phase === 'ready' || this.phase === 'paused' || this.phase === 'armed')) {
      // Nach dem Fortsetzen kann das Gerät noch arbeiten. Dann keine neuen Werte dazwischenschicken.
      if (this.starting || (this.resumed && this.st.running)) return;
      this.starting = true;
      try {
        await this.runMachine(this.phase === 'paused' || (this.phase === 'armed' && this.resuming));
      } finally {
        this.starting = false;
      }
      return;
    }
    if (this.phase === 'running' || this.potOff()) return;
    this.finishStep();
  }

  async pause(): Promise<void> {
    if (this.phase !== 'running') return;
    const r = await this.link.send({ kind: 'pause' });
    // Kam die Pause nicht an, läuft das Gerät weiter. Dann darf die App nichts anderes zeigen.
    if (!r.ok) return this.o.onEvent({ type: 'rejected', reason: r.reason });
    this.phase = 'paused';
    this.emit();
  }

  /**
   * Not-Stopp: Gerät sofort anhalten. Ein Maschinenschritt beginnt danach mit
   * „Start“ von vorn, damit nichts unbemerkt weiterläuft. Der Aufrufer muss ein
   * Fehlschlagen anzeigen: Dann läuft das Gerät womöglich weiter.
   */
  async emergencyStop(): Promise<CommandResult> {
    // Danach geht auch kein Programm mehr von selbst ans Gerät.
    this.turn++;
    this.auto = false;
    this.sendAt = null;
    const r = await this.link.send({ kind: 'stop' });
    if (r.ok && this.kind === 'machine' && (this.phase === 'armed' || this.phase === 'running' || this.phase === 'paused' || this.phase === 'done')) {
      this.phase = 'ready';
      this.advanceAt = null;
      this.sawRunning = false;
      this.emit();
    }
    return r;
  }

  /** Schritt überspringen, z. B. wenn die Zwiebel schon geschnitten ist. */
  async skip(): Promise<void> {
    if (this.phase === 'finished') return;
    const to = this.index + 1;
    // Nach „Zurück“ ist die Zutat meist schon drin. Dann zählt sie auch beim Überspringen.
    if (this.returned && this.kind === 'weigh') return this.finishStep();
    if (await this.halt()) this.enter(to);
  }

  /**
   * Einen Schritt zurück. Läuft das Gerät, wird es zuerst angehalten. Danach startet oder
   * wechselt nichts von selbst. Schon Eingefülltes zählt weiter zu dem Schritt, in dem es in den Topf kam.
   */
  async back(): Promise<void> {
    if (this.index <= 0) return;
    const to = this.index - 1;
    if (!(await this.halt())) return;
    this.remember();
    this.takeOut(this.removed() ?? 0);
    this.factor = this.filled.get(to)?.factor ?? this.factor;
    this.enter(to, true);
  }

  /** Hält das Gerät an, falls dieser Schritt es benutzt. false = Stopp kam nicht an, also hierbleiben. */
  private async halt(): Promise<boolean> {
    const stillOn = (this.resumed && this.kind === 'machine' && this.st.running) || this.starting || this.st.awaitingStart;
    this.turn++;
    this.sendAt = null;
    if (this.phase !== 'armed' && this.phase !== 'running' && this.phase !== 'paused' && !stillOn) return true;
    const r = await this.link.send({ kind: 'stop' });
    if (!r.ok) this.o.onEvent({ type: 'rejected', reason: r.reason });
    return r.ok;
  }

  private remember(): void {
    if (this.kind !== 'weigh' && this.kind !== 'season') return;
    this.filled.set(this.index, { got: this.got(), factor: this.factorBefore });
  }

  /** Herausgenommenes gehört zu den vorigen Schritten: dort abziehen, das Letzte zuerst. */
  private takeOut(g: number): void {
    for (let i = this.index - 1; i >= 0 && g > 0; i--) {
      const f = this.filled.get(i);
      if (!f) continue;
      const cut = Math.min(f.got, g);
      f.got -= cut;
      g -= cut;
    }
  }

  /** Was herausgenommen wurde, bleibt draußen: Dieser Schritt zählt ab dem jetzigen Gewicht neu von 0. */
  private recount(grams: number): void {
    this.takeOut(grams);
    this.outFrom ??= this.startG;
    this.startG = this.contentG();
    this.low = null;
    const step = this.steps[this.index];
    if (!step || !('ingredient' in step)) return;
    const g = this.ingredients.get(step.ingredient);
    if (step.type === 'season') this.target = seasonGrams(this.startG, step.percent, this.o.saltAdj);
    this.say('removed', { grams: Math.round(this.outFrom - this.startG), amount: this.target, unit: step.type === 'season' ? 'g' : g?.unit ?? 'g', name: g?.name ?? '' });
  }

  view(): CookView {
    const step = this.steps[this.index] ?? null;
    const ing = this.ingredients;
    const all = step && 'ingredient' in step ? ing.get(step.ingredient) : undefined;
    const g = all && step?.type === 'weigh' ? stepIngredient(step, all) : all;
    const removed = this.removed();
    const potOff = this.potOff();
    const got = removed || potOff ? this.delta() : this.got();
    const measurable = this.kind !== 'weigh' || (g && step ? onScale(step, g) : false);
    const ms = step && isMachineStep(step) ? step : null;
    let progress = 0;
    if (this.phase === 'finished') progress = 1;
    else if (this.kind === 'weigh' || this.kind === 'season' || this.kind === 'topup') progress = this.target ? Math.min(1, Math.max(0, got) / this.target) : 0;
    else if (ms?.type === 'reduce') {
      const span = Math.max(1, this.startG - (ms.target_g ?? 0));
      progress = Math.min(1, Math.max(0, (this.startG - this.contentG()) / span));
    } else if (this.st.timerS > 0 && (this.phase === 'running' || this.phase === 'paused' || (this.phase === 'armed' && this.resuming))) progress = 1 - this.st.remainingS / this.st.timerS;
    else if (this.phase === 'done') progress = 1;

    const view: CookView = {
      index: this.index, total: this.steps.length, kind: this.kind, phase: this.phase, step,
      got, progress, measurable, returned: this.returned, canBack: this.index > 0, factor: this.factor, servings: this.servings, contentG: this.contentG(), status: this.st,
      prep: this.prepList(), upcoming: this.upcoming(),
    };
    if (g) view.ingredient = g;
    if (this.kind === 'weigh' || this.kind === 'season' || this.kind === 'topup') view.target = this.target;
    else if (ms?.type === 'reduce') view.target = ms.target_g;
    if (this.phase === 'over') view.excess = Math.round(got - this.target);
    if (ms && (this.phase === 'running' || this.phase === 'paused')) view.remainingS = this.st.remainingS;
    // Beim Fortsetzen wartet das Gerät mit der Restzeit auf den Tastendruck.
    else if (this.phase === 'armed' && this.resuming && this.st.remainingS > 0) view.remainingS = this.st.remainingS;
    if (this.outFrom !== null && this.phase === 'filling' && !potOff) view.removed = Math.round(this.outFrom - this.startG);
    if (this.heating && this.phase === 'running') view.heating = true;
    if (potOff) view.potOff = true;
    if (this.resumed) view.resumed = this.resumed;
    if (this.kind === 'machine' && this.phase === 'ready' && this.link.startsByKey && (this.starting || (this.sendAt !== null && this.todo?.part !== 'cup'))) view.sending = true;
    if (ms?.cup) view.cup = ms.cup;
    if (this.raiseByHand && this.phase === 'running' && ms?.ramp_to && this.st.speed < ms.ramp_to) view.raiseTo = ms.ramp_to;
    return view;
  }

  // ——— intern ———

  private contentG(): number { return this.st.scaleG; }
  private delta(): number { return this.st.scaleG - this.startG; }
  private got(): number { return Math.max(0, this.delta()); }
  /** Zählt die Waage in diesem Schritt gerade mit? */
  private weighing(): boolean { return this.kind !== 'machine' && this.target > 0 && this.st.connected && this.phase !== 'finished'; }
  private potOff(): boolean { return this.weighing() && this.st.scaleG <= POT_OFF_G; }
  /** Beim Auffüllen auf ein Zielgewicht zählt ohnehin alles im Topf, dort gibt es nichts neu zu zählen. */
  private removed(): number | undefined {
    const g = Math.round(-this.delta());
    return this.weighing() && this.kind !== 'topup' && !this.potOff() && g >= REMOVED_MIN_G ? g : undefined;
  }
  private say(code: AnnounceCode, params: Record<string, string | number> = {}): void { this.o.onEvent({ type: 'announce', code, params }); }

  /** Neue Meldung vom Gerät merken. Was vor dem Fortsetzen im Topf war, zählt mit. */
  private see(s: DeviceStatus): void {
    this.st = this.offsetG ? { ...s, scaleG: s.scaleG + this.offsetG } : s;
    if (this.st.connected && this.st.scaleG > POT_OFF_G) this.lastPotG = this.st.scaleG;
  }

  private enter(i: number, returned = false, resumed?: CookView['resumed']): void {
    if (!returned) this.remember();
    this.index = i;
    this.returned = returned;
    this.resumed = resumed;
    this.factorBefore = this.factor;
    this.stableSince = null;
    this.advanceAt = null;
    this.rampAt = null;
    this.raiseByHand = false;
    this.readings = [];
    this.sawRunning = false;
    this.warned = false;
    this.low = null;
    this.outFrom = null;
    this.still = null;
    this.heating = false;
    this.turn++;
    this.auto = !returned && !resumed;
    this.sent = false;
    this.sendAt = null;
    this.todo = null;
    this.opened = false;
    this.untold = false;
    const step = this.steps[i];
    const before = step?.type === 'weigh' || step?.type === 'season' ? this.filled.get(i)?.got ?? 0 : 0;
    this.startG = this.contentG() - before;
    this.target = 0;
    if (!step) {
      this.kind = 'manual';
      this.phase = 'finished';
      this.say('finished');
      this.o.onEvent({ type: 'finished' });
      this.emit();
      return;
    }
    const ing = this.ingredients;
    switch (step.type) {
      case 'weigh': {
        const g = stepIngredient(step, ing.get(step.ingredient)!);
        this.kind = 'weigh';
        if (onScale(step, g)) {
          this.target = g.scaled;
          this.phase = 'filling';
          if (this.missing()) this.say('weigh', { amount: g.scaled, unit: g.unit, name: g.name });
        } else {
          this.phase = 'ready';
          this.say(g.unit === 'taste' ? 'weigh_taste' : 'weigh_count', { amount: g.scaled, unit: g.unit, name: g.name });
        }
        break;
      }
      case 'season': {
        const g = ing.get(step.ingredient)!;
        this.kind = 'season';
        this.target = seasonGrams(this.startG, step.percent, this.o.saltAdj);
        this.phase = 'filling';
        if (this.missing()) this.say('season', { amount: this.target, name: g.name });
        break;
      }
      case 'manual':
        this.kind = 'manual';
        this.phase = 'ready';
        this.say('manual', { text: step.text });
        break;
      default: {
        if (step.type === 'reduce' && step.target_g !== undefined) {
          const missing = step.target_g - this.contentG();
          if (missing > 15) {
            // Schon zu dick: erst mit Wasser auf Zielgewicht bringen.
            this.kind = 'topup';
            this.target = Math.round(missing);
            this.phase = 'filling';
            this.say('already_thick', { amount: this.target });
            break;
          }
          if (missing > -5 && !returned) {
            this.say('step_done');
            this.kind = 'machine';
            this.phase = 'done';
            this.advanceAt = this.o.autoAdvance ? this.st.clockS + this.o.advanceDelayS : null;
            break;
          }
        }
        this.kind = 'machine';
        this.phase = 'ready';
        if (resumed === 'program') {
          this.say('check_device');
          break;
        }
        this.todo = beforeMachine(this.steps, i).todo;
        this.watchReady(this.st);
        if (this.sendAt !== null) {
          // Der Deckel ist schon zu: Gleich heißt es „Start-Taste drücken“, vorher braucht es keine Ansage.
          this.untold = true;
          break;
        }
        this.say('machine', { kind: step.type });
        if (step.cup) this.say(step.cup === 'on' ? 'cup_on' : 'cup_off');
      }
    }
    this.emit();
  }

  /** Fehlt noch etwas auf der Waage? Sonst braucht es keine Ansage. */
  private missing(): boolean { return this.got() < weighWindow(this.target, this.o.weighTolerancePct).min; }

  /**
   * Sobald der Deckel zu ist und nichts mehr fehlt, gehen die Werte von selbst ans Gerät. Dort blinkt dann die
   * Start-Taste, und ohne einen Druck darauf läuft nichts. Das geschieht einmal, und nach jedem Schließen des Deckels wieder.
   * Ist noch Zubehör oder der Messbecher dran, muss der Deckel dafür in diesem Schritt ab gewesen sein. Blieb er zu, weiß die App
   * nicht, ob jemand davorsteht: Heiße Suppe ohne Messbecher zu pürieren wäre gefährlich, also wartet sie dann auf „Start“.
   * Auch wer „Automatisch weiter“ ausschaltet, zurückgeht oder auf STOPP drückt, startet selbst.
   */
  private watchReady(s: DeviceStatus): void {
    if (s.connected && !s.lidClosed) {
      this.opened = true;
      this.sent = false;
    }
    const waits = this.phase === 'ready' || (this.phase === 'armed' && !this.resuming);
    const ready = this.kind === 'machine' && waits && this.auto && this.o.autoAdvance && this.link.startsByKey && !this.sent
      && s.connected && s.lidClosed && !s.running && !s.turbo && !isMachineError(s.error) && (!this.todo || this.opened);
    if (!ready) this.sendAt = null;
    else this.sendAt ??= s.clockS + (this.todo?.part === 'cup' && this.phase === 'ready' ? SEND_AFTER_CUP_S : SEND_AFTER_S);
  }

  private async runMachine(resume: boolean): Promise<void> {
    this.resuming = resume;
    const step = this.steps[this.index] as MachineStep;
    if (!this.st.lidClosed) {
      this.say('lid_open');
      return;
    }
    const { turn } = this;
    this.sent = true;
    if (resume) {
      const r = await this.link.send({ kind: 'start' });
      if (turn !== this.turn) return;
      if (!r.ok) return this.o.onEvent({ type: 'rejected', reason: r.reason });
      this.started(r.confirm);
      return;
    }
    let cmds: Command[];
    if (step.type === 'turbo') {
      cmds = [{ kind: 'turbo', time_s: step.time_s }];
    } else {
      this.curSpeed = step.speed ?? 0;
      cmds = [
        {
          kind: 'set',
          mode: step.type === 'knead' ? 'knead' : step.type === 'steam' ? 'steam' : 'normal',
          temp_c: step.temp_c ?? null,
          speed: step.type === 'knead' || step.type === 'steam' ? 0 : this.curSpeed,
          reverse: step.reverse ?? false,
          time_s: step.time_s,
        },
        { kind: 'start' },
      ];
      this.raiseByHand = false;
      if (step.ramp_to) this.rampAt = this.st.clockS + this.rampEvery(step);
    }
    this.startG = this.contentG();
    this.returned = false;
    this.resumed = undefined;
    let confirm: true | undefined;
    for (const c of cmds) {
      const r = await this.link.send(c);
      // Inzwischen übersprungen, zurückgegangen oder gestoppt: Dann geht kein Start mehr hinaus.
      if (turn !== this.turn) return;
      if (!r.ok) return this.reject(r.reason);
      confirm = r.confirm;
      if (r.clamped) this.o.onEvent({ type: 'clamped', ...r.clamped });
    }
    this.started(confirm);
  }

  /** Das echte Gerät läuft erst nach einem Druck auf seine Start-Taste, der Simulator sofort. */
  private started(confirm?: true): void {
    if (confirm && !this.st.running) {
      this.phase = 'armed';
      const step = this.steps[this.index];
      if (step?.type === 'turbo') this.say('hold_turbo', { seconds: step.time_s });
      else if (this.untold) this.say('press_next', { kind: step!.type });
      else this.say('press_start');
      this.untold = false;
    } else {
      this.sawRunning = true;
      this.phase = 'running';
    }
    this.emit();
  }

  /** Nimmt das Gerät die neue Stufe nicht an, einmal darum bitten, sie dort einzustellen. */
  private askToRaise(index: number): void {
    const step = this.steps[index];
    if (this.raiseByHand || index !== this.index || this.phase !== 'running' || !step || !isMachineStep(step) || !step.ramp_to) return;
    this.raiseByHand = true;
    this.rampAt = null;
    if (this.st.speed < step.ramp_to) this.say('raise_speed', { speed: step.ramp_to });
    this.emit();
  }

  private rampEvery(step: MachineStep): number {
    const steps = Math.max(1, (step.ramp_to ?? 0) - (step.speed ?? 0));
    return Math.max(1, step.time_s / 3 / steps);
  }

  private reject(reason: Rejection): void {
    this.o.onEvent({ type: 'rejected', reason });
    // Nicht gleich noch einmal von selbst, sonst käme dieselbe Meldung immer wieder.
    this.auto = false;
    this.phase = 'ready';
    this.emit();
  }

  private finishStep(): void {
    const step = this.steps[this.index];
    if (step?.type === 'weigh') {
      const all = this.ingredients.get(step.ingredient);
      const g = all && stepIngredient(step, all);
      if (g?.base && onScale(step, g)) {
        const f = adaptFactor(g.scaled, this.got());
        if (f !== 1) {
          this.factor = f;
          this.o.onEvent({ type: 'adapted', factor: f, ingredient: g.id });
          this.say('adapted', { percent: Math.round((f - 1) * 100), name: g.name });
        }
      }
    }
    if (this.kind === 'topup') {
      // Wasser ist drin, jetzt das eigentliche Einkochen (meist schon am Ziel).
      this.kind = 'machine';
      this.phase = 'done';
    }
    this.enter(this.index + 1);
  }

  private handling = false;

  private onStatus(s: DeviceStatus): void {
    this.see(s);
    // Statusmeldungen, die während der eigenen Befehle eintreffen, nur merken.
    if (this.handling || this.index < 0 || this.phase === 'finished') return;
    this.handling = true;
    try {
      this.react(this.st);
    } finally {
      this.handling = false;
    }
    this.emit();
  }

  private react(s: DeviceStatus): void {
    const now = s.clockS;
    if (this.resumed && this.kind !== 'machine' && Math.abs(this.contentG() - this.resumedG) > 5) this.resumed = undefined;

    if (this.kind !== 'machine' && this.target > 0) this.weigh(s);
    else if (((this.phase === 'armed' || this.phase === 'paused') && s.running)
      || ((this.phase === 'ready' || this.phase === 'armed') && s.turbo && this.steps[this.index]?.type === 'turbo')) {
      // Am Gerät gestartet oder fortgesetzt. Turbo darf man dort auch drücken, ohne vorher in der App zu tippen.
      this.phase = 'running';
      this.sawRunning = true;
    } else if (this.phase === 'running') {
      const step = this.steps[this.index] as MachineStep;
      if (s.error === 'lid_open') {
        this.phase = 'paused';
        this.say('lid_open');
      } else {
        if (s.running || s.turbo) this.sawRunning = true;
        if (step.type === 'reduce' && step.target_g !== undefined) {
          this.readings.push(s.scaleG);
          if (this.readings.length > SMOOTH_N) this.readings.shift();
          const avg = this.readings.reduce((a, b) => a + b, 0) / this.readings.length;
          if (this.readings.length >= Math.min(SMOOTH_N, 3) && avg <= step.target_g) {
            this.stepDone(now, true);
          }
        }
        if (this.phase === 'running' && this.rampAt !== null && now >= this.rampAt && step.ramp_to && this.curSpeed < step.ramp_to) {
          this.curSpeed++;
          const limit = s.tempC > LIMITS.hotThresholdC ? LIMITS.hotSpeedMax : LIMITS.speedMax;
          if (this.curSpeed <= limit) {
            const at = this.index;
            void this.link.send({ kind: 'set', speed: this.curSpeed }).then((r) => { if (!r.ok && r.reason !== 'not_connected') this.askToRaise(at); });
          }
          this.rampAt = this.curSpeed < step.ramp_to ? now + this.rampEvery(step) : null;
        }
        const ended = this.sawRunning && !s.running && !s.turbo && (s.remainingS === 0 || step.type === 'turbo');
        if (this.phase === 'running' && ended) this.stepDone(now);
        // Am Gerät angehalten: Es steht, aber es ist noch Zeit übrig.
        else if (this.phase === 'running' && this.sawRunning && s.connected && !s.running && !s.turbo && s.remainingS > 0) this.phase = 'paused';
      }
    } else if (this.phase === 'paused' && s.connected && !s.running && s.remainingS === 0) {
      // Meldet das Gerät „steht“ einen Moment vor „Zeit abgelaufen“, sah das Ende kurz wie eine Pause aus.
      this.stepDone(now);
    } else if (this.phase === 'done' && this.advanceAt !== null && now >= this.advanceAt) this.enter(this.index + 1);
    this.watchSteam(s);
    this.watchReady(s);
    if (this.sendAt !== null && now >= this.sendAt) void this.confirm();
  }

  /**
   * Beim Dampfgaren heizt das Gerät erst auf und hält die Zeit so lange an, auch noch eine Weile
   * nach Erreichen der 120 °C, meist rund 10 Minuten. Das sieht aus wie ein Hänger, deshalb sagt die App es dazu.
   */
  private watchSteam(s: DeviceStatus): void {
    if (this.phase !== 'running' || this.steps[this.index]?.type !== 'steam' || !s.connected || !s.running || s.remainingS <= 0) {
      this.still = null;
      this.heating = false;
    } else if (s.remainingS !== this.still?.left) {
      if (this.heating && this.still && s.remainingS < this.still.left) {
        this.heating = false;
        this.say('steam_ready');
      }
      this.still = { left: s.remainingS, since: s.clockS };
    } else if (!this.heating && s.clockS - this.still.since >= STEAM_STILL_S) {
      this.heating = true;
      this.say('steam_heating');
    }
  }

  /**
   * Wiegen: mitzählen, bis genug drin ist, warten, bis die Waage ruhig steht, dann entscheiden.
   * Bewegt sich danach noch etwas, beginnt das Warten von vorn. So lässt sich zu viel
   * Eingefülltes wieder herausnehmen, ohne etwas zu tippen.
   */
  private weigh(s: DeviceStatus): void {
    const now = s.clockS;
    const got = this.got();
    const { min, max } = weighWindow(this.target, this.o.weighTolerancePct);
    if (got < min) {
      this.returned = false;
      this.phase = 'filling';
      this.advanceAt = null;
      this.warned = false;
      this.watchRemoved(s);
      return;
    }
    this.low = null;
    const moved = Math.abs(s.scaleG - this.lastG) > 2;
    // Neue Menge, neue Ansage. Ein Zittern um die Grenze herum zählt nicht.
    if (moved) this.warned = false;
    const verdictChanged = this.phase === 'over' ? got <= max : (this.phase === 'done' || this.phase === 'ready') && got > max;
    if (this.phase === 'filling' || moved || verdictChanged) {
      this.phase = 'settling';
      this.stableSince = now;
      this.lastG = s.scaleG;
      this.advanceAt = null;
      return;
    }
    if (this.phase === 'settling') {
      if (now - (this.stableSince ?? now) < this.o.settleS) return;
      if (got > max && this.outFrom !== null && Math.abs(s.scaleG - this.outFrom) <= 2) {
        // Genau das Herausgenommene liegt wieder drin (oder der Topf war nur angehoben): zählt nicht als eingefüllt.
        this.startG = this.outFrom;
        this.outFrom = null;
        this.phase = 'filling';
      } else if (got > max) {
        this.phase = 'over';
        if (!this.warned) this.say('too_much', { excess: Math.round(got - this.target) });
        this.warned = true;
      } else {
        this.warned = false;
        const auto = this.o.autoAdvance && !this.returned;
        this.phase = auto ? 'done' : 'ready';
        this.advanceAt = auto ? now + this.o.advanceDelayS : null;
      }
    } else if (this.phase === 'done' && this.advanceAt !== null && now >= this.advanceAt) this.finishStep();
  }

  /** Etwas herausgenommen: Sobald die Waage kurz ruhig steht, ab dort neu zählen. So wird nie zu viel nachgefüllt. */
  private watchRemoved(s: DeviceStatus): void {
    const grams = this.removed();
    if (!grams) this.low = null;
    else if (!this.low || Math.abs(s.scaleG - this.low.g) > 2) this.low = { g: s.scaleG, since: s.clockS };
    else if (s.clockS - this.low.since >= REMOVED_REST_S) this.recount(grams);
  }

  private stepDone(now: number, stop = false): void {
    // Erst den Zustand setzen, dann senden: Statusmeldungen können sofort zurückkommen.
    this.phase = 'done';
    this.advanceAt = this.o.autoAdvance ? now + this.o.advanceDelayS : null;
    this.say('step_done');
    if (stop) void this.link.send({ kind: 'stop' });
    // Gerät für den nächsten Schritt in einen neutralen Zustand bringen.
    void this.link.send({ kind: 'set', mode: 'normal', temp_c: null, speed: 0 });
  }

  private prepList(): ScaledIngredient[] {
    const out: ScaledIngredient[] = [];
    if (this.kind !== 'machine' && this.kind !== 'manual') return out;
    const ing = this.ingredients;
    for (let i = this.index + 1; i < this.steps.length; i++) {
      const s = this.steps[i]!;
      if (s.type !== 'weigh') break;
      const g = ing.get(s.ingredient);
      if (g) out.push(stepIngredient(s, g));
    }
    return out;
  }

  private upcoming(): { index: number; step: Step }[] {
    const out: { index: number; step: Step }[] = [];
    for (let i = this.index + 1; i < this.steps.length && out.length < 3; i++) out.push({ index: i, step: this.steps[i]! });
    return out;
  }

  private emit(): void {
    if (!this.listeners.size) return;
    const v = this.view();
    for (const l of this.listeners) l(v);
  }
}
