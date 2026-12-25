import type { Tone } from './cues';
import { hush } from './speech';
import { store } from './store';

/**
 * Kurze Signaltöne, selbst erzeugt, ohne Dateien. Steigt = gut, fällt = zu viel, Dreiklang = fertig.
 * Je Klang: Frequenz in Hz, Beginn und Länge in ms.
 */
type Note = readonly [hz: number, at: number, ms: number];
const DONE: Note[] = [[784, 0, 180], [988, 170, 180], [1175, 340, 380]];
const TONES: Record<Tone, readonly Note[]> = {
  ok: [[880, 0, 120], [1319, 110, 240]],
  over: [[392, 0, 200], [294, 230, 200], [392, 520, 200], [294, 750, 260]],
  done: DONE,
  // Dreimal hintereinander, damit man ihn auch im Nebenzimmer nicht für etwas anderes hält.
  timer: [0, 950, 1900].flatMap((d) => DONE.map(([hz, at, ms]) => [hz, at + d, ms] as const)),
};
/** Luft zwischen Ton und Ansage. */
const GAP_MS = 80;

let ctx: AudioContext | null = null;
/** Bis dahin klingt noch etwas (ms, `Date.now()`). */
let until = 0;

/** Browser erlauben Ton erst nach einem Tipp. Darum bei jedem Tipp nachsehen, auch iPhones halten ihn zwischendurch an. */
function unlock(): void {
  if (!store.state.settings.sounds || ctx?.state === 'running') return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume().catch(() => {});
  } catch {
    /* ohne WebAudio bleiben Ansage, Vibration und Bild */
  }
}
for (const e of ['click', 'touchend', 'keydown']) window.addEventListener(e, unlock, { capture: true, passive: true });

/** Hörprobe beim Einschalten, der Tipp darauf hat den Ton gerade erst erlaubt. */
export async function sample(): Promise<void> {
  unlock();
  await ctx?.resume().catch(() => {});
  play('ok');
}

/** Seit dem Laden hat noch niemand getippt: Ein Ton käme jetzt nicht durch. */
export const soundLocked = (): boolean => store.state.settings.sounds && ctx?.state !== 'running';

/** So lange klingt noch ein Ton. Ansagen warten darauf. */
export const soundLeft = (): number => Math.max(0, until - Date.now());

/** Spielt einen Ton, nie zwei übereinander. Gibt zurück, nach wie vielen ms Ruhe ist, 0 = es kam keiner. */
export function play(tone: Tone): number {
  if (!store.state.settings.sounds || ctx?.state !== 'running') return soundLeft();
  hush();
  const wait = soundLeft();
  const start = ctx.currentTime + wait / 1000 + 0.02;
  let end = 0;
  for (const [hz, at, ms] of TONES[tone]) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = tone === 'over' ? 'triangle' : 'sine';
    osc.frequency.value = hz;
    // Weich an und aus, ein harter Schnitt knackt.
    const t = start + at / 1000;
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.exponentialRampToValueAtTime(tone === 'over' ? 0.5 : 0.35, t + 0.012);
    vol.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.02);
    end = Math.max(end, at + ms);
  }
  until = Date.now() + wait + end + GAP_MS;
  return soundLeft();
}
