/** So viel darf die Waage zittern und gilt trotzdem als ruhig. */
const CALM_G = 2;
/** So lange muss sie dafür stehen. Der Compact wird alle 0,5 s abgefragt. */
const CALM_S = 0.7;
/** Ab hier ist es der Deckel, darunter der Messbecher. */
const LID_MIN_G = 100;
/** Fällt es um mehr, ist der ganze Topf weg. Nur ein voller Dampfgaraufsatz ist schwerer, und der kam vorher genauso schwer drauf. */
const LID_MAX_G = 1200;
/** So viel darf das Essen im Aufsatz beim Dämpfen schwerer oder leichter werden. */
const FOOD_SHIFT_G = 100;
/** Gleicht ein Zuwachs so genau dem Deckel, liegt er wohl auf und ist nur noch nicht verriegelt. */
const SAME_LID_G = 8;
/** Dasselbe für den Messbecher. Beide Male kann die Waage um CALM_G danebenliegen. */
const SAME_CUP_G = 2 * CALM_G;
const LID_LOCK_S = 4;
/** Der Deckelschalter kann etwas früher gemeldet werden als das neue Gewicht. */
const LAG_S = 1.2;
/** Steht die Waage nicht still, weil gleich eingefüllt wird, reicht nach dieser Zeit der niedrigste Wert. */
const LIFT_MAX_S = 2;
const SMOOTH_N = 6;

/**
 * Rechnet Deckel und Messbecher aus der Waage heraus, denn sie liegen auf ihr mit auf. Ohne das fehlte beim Abnehmen
 * das Gewicht des Deckels, und die App hielte es für herausgenommenes Essen.
 *
 * Wie schwer der Deckel ist, muss niemand wissen: Solange er drauf ist, kann nichts aus dem Topf heraus. Fällt das
 * Gewicht deutlich, war es also der Deckel. Und meldet das Gerät „zu“, war der letzte Sprung nach oben der Deckel.
 */
export class LidScale {
  /** Rohwert, bei dem der Inhalt 0 ist. */
  private zero = 0;
  /** Liegt der Deckel auf? `null` = noch nicht bekannt. */
  private lid: boolean | null = null;
  private closed: boolean | undefined;
  private closingAt: number | null = null;
  private raw: number | null = null;
  private calmFrom = 0;
  /** Letzte Ruhewerte ohne Deckel, der jüngste zuletzt. Mit Deckel genau einer. */
  private rests: number[] = [];
  /** Beim Verbinden oder nach Tara. Darunter kommt man nur, wenn etwas vom Topf genommen wird. */
  private floor = 0;
  private drop: { since: number; low: number } | null = null;
  private lidG = 0;
  private cupG = 0;
  /** Wohl der aufgelegte Deckel: seit wann, und was davor im Topf war. */
  private loose: { at: number; from: number } | null = null;
  private noisy: number[] = [];
  private tared = false;
  private out = 0;

  /** Inhalt in g. `closed` ist der Deckelschalter, `undefined`, solange das Gerät ihn noch nicht gemeldet hat. */
  feed(raw: number, closed: boolean | undefined, running: boolean, now: number): number {
    if (this.raw === null) {
      this.floor = raw;
      this.rests = [raw];
      this.calmFrom = now;
    } else if (Math.abs(raw - this.raw) > CALM_G) this.calmFrom = now;
    const before = this.raw ?? raw;
    this.raw = raw;
    if (closed !== undefined) {
      if (this.closed === undefined) { if (closed) this.lid = true; }
      else if (closed !== this.closed) this.closingAt = closed && !this.lid ? now : null;
      this.closed = closed;
    }
    this.out = this.settle(raw, before, running, now) - this.zero;
    return this.out;
  }

  tare(): void {
    const at = this.zero + this.out;
    // Zeigt die Waage gerade alles an, was auf ihr liegt, zählt auch ein lose aufliegender Deckel zur neuen Null.
    if (at === this.raw) this.rests = [at];
    this.zero = this.floor = at;
    this.out = 0;
    this.tared = true;
  }

  private get rest(): number { return this.rests[this.rests.length - 1]!; }

  /** Rohwert ohne das, was nicht zum Inhalt gehört. */
  private settle(raw: number, before: number, running: boolean, now: number): number {
    const calm = now - this.calmFrom >= CALM_S;
    if (this.closingAt !== null) return this.putOn(raw, running, calm, now);
    if (running) {
      // Beim Rühren zappelt die Waage, und beim Kochen verdampft etwas. Danach gilt der Mittelwert als letzter Stand.
      this.noisy = [...this.noisy, raw].slice(-SMOOTH_N);
      this.rests = [this.noisy.reduce((a, b) => a + b, 0) / this.noisy.length];
      return raw;
    }
    const lifted = this.lid ? this.rest - raw >= LID_MIN_G : this.lid === null && this.floor - raw >= LID_MIN_G;
    if (lifted) return this.takeOff(raw, calm, now);
    this.drop = null;
    return this.lid ? this.withLid(raw, calm) : this.open(raw, before, calm, now);
  }

  /** Deckel drauf: Durch die Öffnung kommt etwas dazu, aber nichts heraus. Leichter wird es nur ohne Messbecher. */
  private withLid(raw: number, calm: boolean): number {
    if (!calm) return Math.max(raw, this.rest);
    const by = raw - this.rest;
    if (this.noisy.length) this.noisy = [];
    else if (by < -CALM_G) { this.cupG = -by; this.zero += by; }
    else if (this.cupG && Math.abs(by - this.cupG) <= SAME_CUP_G) { this.zero += by; this.cupG = 0; }
    this.rests = [raw];
    return raw;
  }

  private open(raw: number, before: number, calm: boolean, now: number): number {
    const lidOn = (from: number) => this.lidG > 0 && Math.abs(raw - from - this.lidG) <= SAME_LID_G;
    // Der Deckel kommt auf einmal, Eingefülltes nach und nach.
    if (!this.loose && lidOn(this.rest) && Math.abs(before - this.rest) <= CALM_G) this.loose = { at: now, from: this.rest };
    else if (this.loose && (!lidOn(this.loose.from) || now - this.loose.at >= LID_LOCK_S)) this.loose = null;
    if (calm) this.rests = [...(Math.abs(raw - this.rest) > CALM_G ? this.rests : this.rests.slice(0, -1)), raw].slice(-SMOOTH_N);
    return this.loose?.from ?? raw;
  }

  private takeOff(raw: number, calm: boolean, now: number): number {
    const d = this.drop ??= { since: now, low: raw };
    d.low = Math.min(d.low, raw);
    if (!calm && now - d.since < LIFT_MAX_S) return this.rest;
    const is = (g: number) => Math.abs(this.rest - g - this.lidG) <= SAME_LID_G;
    // Wurde sofort eingefüllt, verrät der niedrigste Wert den Deckel.
    const without = calm && !(this.lidG && !is(raw) && is(d.low)) ? raw : d.low;
    const g = this.rest - without;
    if (g > Math.max(LID_MAX_G, this.lidG + FOOD_SHIFT_G)) return raw;
    this.lid = false;
    this.lidG = g;
    this.drop = null;
    this.noisy = [];
    // Vor dem ersten Tara zählt, was das Gerät ohne Deckel anzeigt. Unter leer geht es aber nicht.
    if (this.tared || without < -SAME_LID_G) this.zero -= g;
    this.rests = [without];
    return raw;
  }

  private putOn(raw: number, running: boolean, calm: boolean, now: number): number {
    const jump = raw - this.rest >= LID_MIN_G;
    if (jump && !calm && !running) return this.rest;
    // Noch kein Sprung: Entweder liegt der Deckel schon länger auf, oder sein Gewicht kommt erst noch.
    if (!jump && !running && now - this.closingAt! < LAG_S) return this.loose?.from ?? raw;
    const before = this.rests.filter((r) => raw - r >= LID_MIN_G).pop();
    if (before !== undefined) {
      this.lidG = raw - before;
      this.zero += this.lidG;
    }
    this.closingAt = this.loose = null;
    this.lid = true;
    this.rests = [raw];
    return raw;
  }
}
