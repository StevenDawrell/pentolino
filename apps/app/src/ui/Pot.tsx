import { LIMITS, weighWindow } from '@pentolino/recipe';
import device from '../assets/compact.webp?inline';
import { fillState } from '../cues';
import type { Scene } from '../scene';
import type { Display, Fitted } from '../stage';
import { store } from '../store';
import { Stage, Still, useStage } from './Stage';

/** Innenraum des Topfs in der Zeichnung: oberer Rand, Boden und wie hoch die Ziellinie liegt. */
const TOP = 30;
const BOTTOM = 152;
const LINE = 0.72;
/** Zu viel soll man auch bei ein paar Gramm sehen, der Topf läuft aber nie über. */
const OVER_MIN = 0.07;
const FULL = 0.95;

const y = (share: number) => BOTTOM - share * (BOTTOM - TOP);
const INSIDE = 'M36 30H184L174 136Q172 152 156 152H64Q48 152 46 136Z';

/** Füllhöhe 0–1. Unter dem Ziel folgt sie genau dem Gewicht. */
function level(got: number, target: number, over: boolean): number {
  const share = (Math.max(0, got) / target) * LINE;
  return over ? Math.min(FULL, Math.max(share, LINE + OVER_MIN)) : Math.min(share, FULL);
}

interface Amount { got: number; target: number; /** Ab hier ist es zu viel. Ohne Angabe gilt die Toleranz aus den Einstellungen. */ max?: number; /** Es steht kein Topf auf dem Gerät. */ off?: boolean }

const stateOf = ({ got, target, max, off }: Amount) => {
  const w = weighWindow(target, store.state.settings.weighTolerancePct);
  return off ? 'off' : fillState(got, { min: w.min, max: max ?? w.max });
};

/**
 * Menge auf der Waage: das Gerät in 3D mit aufgeschnittenem Topf, darunter die Zahlen. Der Inhalt steigt bis zur Ziellinie,
 * egal wie viel Gramm das sind. `hand` ist ein Handgriff, der vorher ansteht, etwa der Deckel.
 */
export function Weighing({ where, hand, lid, water, gear, cup, ...a }: Amount & Fitted & { where?: 'basket'; hand?: Scene | null; water?: boolean; /** Deckel mitzeigen, wenn er drauf ist. */ lid?: boolean }) {
  const stage = useStage();
  const state = stateOf(a);
  const text = hand && store.t(`scene.${hand}`);
  if (stage === null) return <>{hand && <div class="hand small"><Still scene={hand} /><span>{text}</span></div>}<Pot {...a} /></>;
  return (
    <div class={`fill3d is-${state}`}>
      <Stage label={text || undefined} instead={null} view={hand ? { kind: 'scene', scene: hand, gear, cup }
        : { kind: 'fill', gear, cup, grams: Math.max(0, a.got), level: state === 'off' ? 0 : level(a.got, a.target, state === 'over'), line: LINE, state, where, lid, water }} />
      {text && <span class="hand-text">{text}</span>}
      <PotText {...a} />
    </div>
  );
}

/** Das Gerät, wie es gerade dasteht: Deckel, Füllhöhe, Messer und Anzeige. Hier zählt die echte Füllhöhe, 1,5 l sind voll. */
export function Live({ grams, lid, speed, display, water, off = false }: { grams: number; water?: boolean; lid: boolean; speed: number; display: Display; off?: boolean }) {
  return (
    <Stage instead={<img class="snap" src={device} alt="" />}
      view={{ kind: 'fill', grams, level: Math.min(FULL, Math.max(0, grams) / LIMITS.fillMaxG), state: off ? 'off' : 'low', lid, speed, display, water }} />
  );
}

/** Ob es passt oder zu viel ist, sagen Text und Zeichen, nicht nur die Farbe. */
function PotText(a: Amount) {
  const i = store.i18n;
  const { got, target } = a;
  const state = stateOf(a);
  // Zahl groß, Wörter klein, in der Reihenfolge der Sprache: „noch 150 g“, „150 g to go“.
  const amount = (key: 'pot.left' | 'pot.over', grams: number) => {
    const [before, after] = store.t(key, { g: '|' }).split('|');
    return <span class="pot-big"><small>{before}</small>{i.num(Math.max(1, Math.round(grams)))}<small>{after}</small></span>;
  };
  return (
    <>
      <div class="pot-text" aria-live="off">
        {state === 'off' ? <span class="pot-word">{store.t('pot.none')}</span>
          : state === 'low' ? amount('pot.left', target - Math.max(0, got))
          : state === 'over' ? <><Sign over />{amount('pot.over', got - target)}</>
          : <><Sign /><span class="pot-word">{store.t('pot.ok')}</span></>}
        {state !== 'off' && <span class="pot-of">{store.t('pot.of', { got: i.num(Math.max(0, got)), target: i.num(target) })}</span>}
      </div>
      <span class="sr" role="status">{state === 'ok' ? store.t('pot.ok') : ''}</span>
    </>
  );
}

/** Gezeichneter Topf für Geräte ohne 3D. */
function Pot(a: Amount) {
  const state = stateOf(a);
  const over = state === 'over';
  const top = a.off ? 0 : level(a.got, a.target, over);
  return (
    <div class={`pot is-${state}`}>
      <svg viewBox="6 22 208 136" aria-hidden="true">
        <defs>
          <clipPath id="pot-in"><path d={INSIDE} /></clipPath>
          <pattern id="pot-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" class="hatch" /></pattern>
        </defs>
        <path d="M39 82H22a8 8 0 0 0-8 8v6a8 8 0 0 0 8 8h19M181 82h17a8 8 0 0 1 8 8v6a8 8 0 0 1-8 8h-19" class="ear" />
        <path d={INSIDE} class="in" />
        <g clip-path="url(#pot-in)">
          <g class="fill" style={{ transform: `translateY(${y(top) - TOP}px)` }}>
            <rect x="30" y={TOP} width="160" height={BOTTOM - TOP} class="food" />
            <path d={`M30 ${TOP}H190`} class="top" />
          </g>
          {over && <rect x="30" y={y(top)} width="160" height={y(LINE) - y(top)} fill="url(#pot-hatch)" />}
        </g>
        <path d={INSIDE} class="wall" />
        <path d="M28 30H192" class="rim" />
        <path d={`M34 ${y(LINE)}H186`} class="line" />
        <path d={`M22 ${y(LINE) - 6}l10 6-10 6zM198 ${y(LINE) - 6}l-10 6 10 6z`} class="mark" />
      </svg>
      <PotText {...a} />
    </div>
  );
}

/** Haken im Kreis oder Ausrufezeichen im Dreieck. */
const Sign = ({ over = false }: { over?: boolean }) => (
  <svg viewBox="0 0 32 32" class="pot-sign" aria-hidden="true">
    {over ? <path d="M16 4L30 28H2zM16 12v8M16 24v.5" /> : <path d="M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26zM10 16.5l4.5 4.5 8-9" />}
  </svg>
);
