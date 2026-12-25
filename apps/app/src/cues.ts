import type { AnnounceCode } from '@pentolino/cook';

/** `ok` = Menge passt, `over` = zu viel, `done` = fertig, `timer` = Küchentimer abgelaufen. */
export type Tone = 'ok' | 'over' | 'done' | 'timer';

const BY_CODE: Partial<Record<AnnounceCode, Tone>> = { too_much: 'over', step_done: 'done', finished: 'done' };
/** Nach dem letzten Programm folgen „Fertig“ und „Guten Appetit“ gleich aufeinander. Das ist ein Ende, nicht zwei. */
const SAME_END_MS = 3000;

/** Welcher Ton gehört zu einer Ansage? Die meisten haben keinen, damit ein Ton etwas bedeutet. */
export class ToneOf {
  private doneAt = -Infinity;

  of(code: AnnounceCode, now = Date.now()): Tone | null {
    const tone = BY_CODE[code] ?? null;
    if (tone !== 'done') return tone;
    const again = now - this.doneAt < SAME_END_MS;
    this.doneAt = now;
    return again ? null : tone;
  }
}

/**
 * Klingelt Pentolino selbst? Steht die Ansage als Meldung im System, hat das schon geklingelt. Nur wenn die Meldung
 * still zu einer früheren dazukam, darf der Küchentimer trotzdem läuten, sonst ginge er unter.
 */
export const ownTone = (tone: Tone | null, notice: { shown: boolean; silent: boolean }): Tone | null =>
  !notice.shown || (notice.silent && tone === 'timer') ? tone : null;

export interface Window { min: number; max: number }

/** Wo liegt die Menge gerade? Gilt für den Topf auf dem Bildschirm, ohne zu warten, bis die Waage ruhig steht. */
export const fillState = (got: number, { min, max }: Window): 'low' | 'ok' | 'over' => (got < min ? 'low' : got <= max ? 'ok' : 'over');

/** So lange muss zu viel ruhig liegen: Beim Einschütten schießt die Waage kurz über das Ziel hinaus. */
const REST_MS = 2000;
/** Zittert die Waage um die Grenze, ist das noch kein Herausnehmen. */
const SHAKE_G = 3;

/** Verfolgt ein Gewicht und sagt einmal Bescheid, wenn es passt oder zu viel geworden ist. */
export class WeighCue {
  private at: ReturnType<typeof fillState> | null = null;
  private g = 0;
  private since = 0;

  /** Neues Ziel: Was jetzt schon daliegt, ist keine Neuigkeit. */
  reset(): void {
    this.at = null;
  }

  update(got: number, window: Window, now = Date.now()): 'ok' | 'over' | null {
    if (this.at === null || Math.abs(got - this.g) > 2) {
      this.g = got;
      this.since = now;
    }
    const was = this.at;
    if (was === null) {
      this.at = fillState(got, window);
      return null;
    }
    const is = fillState(got, window);
    if (is === 'low') {
      if (got < window.min - SHAKE_G) this.at = 'low';
      return null;
    }
    if (is === 'ok') {
      this.at = 'ok';
      return was === 'ok' ? null : 'ok';
    }
    if (was === 'over' || now - this.since < REST_MS) return null;
    this.at = 'over';
    return 'over';
  }
}
