import type { CookView } from '@pentolino/cook';
import { isMachineError, type DeviceError, type DeviceStatus } from '@pentolino/device';
import type { I18n } from '@pentolino/i18n';

/** Was gerade läuft, in zwei Zeilen: für Statusleiste, Sperrbildschirm und Seitentitel. */
export interface Live {
  title: string;
  text: string;
  /** Volle Minuten, solange die Zeit wirklich herunterzählt. */
  minutes?: number;
  /** Zeitpunkt (ms), zu dem die Zeit um ist. Damit zählt das System selbst sekundengenau. */
  endsAt?: number;
  /** 0–100 */
  percent?: number;
  /** Sehr kurz, für das Feld in der Statusleiste, wenn keine Zeit läuft. */
  short?: string;
}

/** `ask` = noch nicht gefragt, `blocked` = abgelehnt, `none` = geht hier nicht. */
export type NotifyState = 'on' | 'ask' | 'blocked' | 'none';

export interface Snapshot {
  cook: CookView | null;
  status: DeviceStatus;
  /** Name des Rezepts. */
  recipe: string;
}

/** So kurze Aussetzer behebt die App meist selbst, die meldet sie nicht. */
const LOST_MS = 15_000;
/** Nach dem Ende bleibt die App noch kurz wach, damit die letzte Ansage durchkommt. */
const LINGER_MS = 20_000;
/** Läuft so lange nichts und tut niemand etwas, darf das Handy wieder schlafen. */
const QUIET_MS = 30 * 60_000;
/** Lebenszeichen an das System, auch wenn sich nichts ändert. */
const BEAT_MS = 120_000;
const TICK_MS = 15_000;
/** Meldungen, die so dicht aufeinander folgen, stehen zusammen in einer. */
const JOIN_MS = 5000;

export function stepTitle(v: CookView, i: I18n): string {
  if (v.kind === 'topup') return i.t('cook.topupName');
  if (v.kind === 'weigh' || v.kind === 'season') return v.ingredient?.name ?? '';
  if (v.kind === 'manual') return v.step && 'text' in v.step ? v.step.text ?? '' : '';
  return i.stepName(v.step?.type ?? '');
}

interface Running { leftS: number; timerS: number }

/** Restzeit nur, solange sie wirklich läuft. */
export function withTime(title: string, text: string, run: Running | null, i: I18n): Live {
  if (!run || run.leftS <= 0) return { title, text };
  const minutes = Math.ceil(run.leftS / 60);
  const live: Live = { title: `${title} · ${run.leftS > 30 ? i.t('live.left', { min: minutes }) : i.t('live.soon')}`, text, minutes };
  if (run.timerS > 0) live.percent = Math.max(0, Math.min(100, Math.round((1 - run.leftS / run.timerS) * 100)));
  return live;
}

function cooking(v: CookView, s: Snapshot, i: I18n): Live {
  const { status } = s;
  const amount = v.target ?? v.ingredient?.scaled;
  const unit = v.kind === 'weigh' ? v.ingredient?.unit ?? 'g' : 'g';
  const name = stepTitle(v, i);
  const weighLike = v.kind === 'weigh' || v.kind === 'season' || v.kind === 'topup';
  const title = weighLike && amount !== undefined ? `${i.amount(amount, unit)} ${name}` : v.kind === 'manual' ? i.stepName('manual') : name;
  const step = `${i.t('cook.stepOf', { n: v.index + 1, total: v.total })} · ${s.recipe}`;

  if (!status.connected) return { title, text: i.t('reject.not_connected') };
  if (isMachineError(status.error)) return { title, text: i.t(`err.${status.error}`) };
  if (v.kind === 'manual') return { title, text: name };
  if (v.potOff) return { title, text: i.t('cook.potOff') };
  if (v.phase === 'over') return { title, text: i.t('cook.over', { excess: v.excess ?? 0 }) };
  if (v.phase === 'armed') {
    const turbo = v.step?.type === 'turbo' ? v.step.time_s : null;
    return { title, text: turbo !== null ? i.t('cook.holdTurbo', { seconds: turbo }) : i.t(v.status.awaitingStart === false ? 'cook.startExpired' : 'cook.pressStart') };
  }
  if (v.phase === 'paused') return { title, text: status.error === 'lid_open' ? i.t('cook.lidOpen') : i.t('live.paused') };
  if (v.phase === 'ready') return { title, text: i.t('live.waits') };
  if (v.heating) return { title, text: i.t('cook.heating', { temp: i.num(status.tempC) }), short: `${i.num(status.tempC)} °C` };
  return withTime(title, step, v.phase === 'running' && v.remainingS !== undefined ? { leftS: v.remainingS, timerS: v.status.timerS } : null, i);
}

function manual({ status }: Snapshot, i: I18n): Live {
  const title = 'Compact';
  if (!status.connected) return { title, text: i.t('reject.not_connected') };
  if (isMachineError(status.error)) return { title, text: i.t(`err.${status.error}`) };
  if (status.awaitingStart) return { title, text: i.t('cook.pressStart') };
  if (!status.running) return { title, text: i.t('live.paused') };
  const text = [`${i.num(status.tempC)} °C`, status.speed ? `${i.t('man.speedShort')} ${status.speed}` : ''].filter(Boolean).join(' · ');
  return withTime(title, text, { leftS: status.remainingS, timerS: status.timerS }, i);
}

export interface WatchOptions {
  i18n: () => I18n;
  /** Laufenden Status zeigen, `null` = nichts läuft mehr. */
  show: (live: Live | null) => void;
  /** Etwas ist passiert, das man wissen muss. `done` = eine Zeit ist zu Ende. */
  tell: (text: string, done?: boolean) => void;
  /** Zeitraffer im Demo-Modus. */
  scale?: () => number;
}

/**
 * Verfolgt, was am Gerät läuft, egal welcher Bildschirm offen ist oder ob das Handy gesperrt ist.
 * Entscheidet, was im Status steht, wann er sich ändert und wann es nichts mehr zu zeigen gibt.
 */
export class Watch {
  private last: Snapshot | null = null;
  /** Aus „Manuell“ oder am Gerät gestartet, ohne Rezept. */
  private manual = false;
  /** Letzte Restzeit eines Laufs ohne Rezept. `null` = es lief keine Zeit. */
  private left: number | null = null;
  private lostAt: number | null = null;
  private lostTold = false;
  private error: DeviceError | null = null;
  private bye: { live: Live; until: number } | null = null;
  private mark = '';
  private markAt = 0;
  private shown = '';
  private shownAt = 0;
  private endsAt = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly o: WatchOptions) {}

  update(s: Snapshot): void {
    const now = Date.now();
    const i = this.o.i18n();
    const prev = this.last;
    this.last = s;
    const { cook, status } = s;

    const wasManual = this.manual;
    if (cook) this.manual = false;
    else if (status.running || status.awaitingStart) this.manual = true;
    else if (status.connected && status.remainingS === 0) this.manual = false;
    const scale = this.o.scale?.() ?? 1;

    let live = cook && cook.phase !== 'finished' ? cooking(cook, s, i) : this.manual ? manual(s, i) : null;
    if (live) this.bye = null;
    if (cook?.phase === 'finished' && prev?.cook && prev.cook.phase !== 'finished') {
      this.bye = { live: { title: s.recipe, text: i.t('say.finished') }, until: now + LINGER_MS };
    } else if (wasManual && !this.manual && !cook && this.left !== null && this.left <= 2 * scale) {
      // Die Zeit lief bis zum Schluss. Bei einem Stopp mittendrin gibt es nichts zu melden.
      this.o.tell(i.t('live.timeUp'), true);
      this.bye = { live: { title: 'Compact', text: i.t('live.timeUp') }, until: now + LINGER_MS };
    }
    if (!this.manual) this.left = null;
    else if (status.running && (this.left !== null || status.remainingS > 0)) this.left = status.remainingS;

    if (live || wasManual) {
      if (status.error !== this.error && isMachineError(status.error)) this.o.tell(i.t(`err.${status.error}`));
    }
    this.error = status.error;
    this.watchLink(live !== null, status.connected, now);

    const mark = [cook?.index, cook?.phase, status.connected, status.running].join();
    if (mark !== this.mark || (status.connected && status.running)) {
      this.mark = mark;
      this.markAt = now;
    } else if (now - this.markAt > QUIET_MS) live = null;
    if (!live && this.bye) {
      if (now < this.bye.until) live = this.bye.live;
      else this.bye = null;
    }
    this.emit(live, now, scale);
  }

  /** Andere Verbindung oder abgeschaltet: alles vergessen. */
  reset(): void {
    this.last = null;
    this.manual = false;
    this.left = null;
    this.bye = null;
    this.error = null;
    this.lostAt = null;
    this.lostTold = false;
    this.emit(null, Date.now(), 1);
  }

  /** Neu zeigen, z. B. in einer anderen Sprache oder nach dem Einschalten. */
  refresh(): void {
    this.shown = '';
    if (this.last) this.update(this.last);
  }

  private watchLink(live: boolean, connected: boolean, now: number): void {
    if (live && !connected) {
      this.lostAt ??= now;
      if (!this.lostTold && now - this.lostAt >= LOST_MS) {
        this.lostTold = true;
        this.o.tell(this.o.i18n().t('live.lost'));
      }
      return;
    }
    if (this.lostTold && connected) this.o.tell(this.o.i18n().t('live.back'));
    this.lostAt = null;
    this.lostTold = false;
  }

  /** Nur Änderungen weitergeben: Das Gerät meldet sich jede Sekunde, im Status zählt die Minute. */
  private emit(live: Live | null, now: number, scale: number): void {
    if (!live) {
      clearInterval(this.timer);
      this.timer = undefined;
      if (this.shown) this.o.show(null);
      this.shown = '';
      return;
    }
    this.timer ??= setInterval(() => { if (this.last) this.update(this.last); }, TICK_MS);
    const left = this.last?.cook?.remainingS ?? this.last?.status.remainingS ?? 0;
    // Im Zeitraffer stimmt keine Uhr, dann zeigt der Status nur die Minuten.
    const endsAt = live.minutes !== undefined && scale === 1 ? now + left * 1000 : 0;
    const percent = live.percent === undefined ? undefined : Math.floor(live.percent / 5) * 5;
    const key = JSON.stringify([live.title, live.text, live.short, percent, endsAt > 0]);
    if (key === this.shown && Math.abs(endsAt - this.endsAt) < 3000 && now - this.shownAt < BEAT_MS) return;
    this.shown = key;
    this.shownAt = now;
    this.endsAt = endsAt;
    this.o.show({ ...live, percent, ...(endsAt ? { endsAt } : {}) });
  }
}

/** Fasst zusammen, was kurz nacheinander passiert („Fertig. Jetzt 80 g Zwiebeln.“). Nur das Erste macht ein Geräusch. */
export class Joiner {
  private text = '';
  private at = 0;

  add(text: string, now = Date.now()): { text: string; silent: boolean } {
    const silent = this.text !== '' && now - this.at < JOIN_MS;
    this.text = silent ? `${this.text} ${text}` : text;
    this.at = now;
    return { text: this.text, silent };
  }

  /** Was nicht als Meldung erschienen ist, gehört auch nicht in die nächste. */
  clear(): void {
    this.text = '';
  }
}
