import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Scene, Shot } from '../scene';
import { loadStage, onStage, stageNow, type Fitted, type View } from '../stage';
import { store } from '../store';

const STILLS = import.meta.glob<string>('../assets/steps/*-still.webp', { eager: true, query: '?url', import: 'default' });
/** So weit darf der Finger beim Tippen wandern, ohne dass es als Drehen zählt. */
const TAP_PX = 6;
const TURN = 1 / 160;

const calmly = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/** Lädt das 3D-Modell und meldet, wenn es bereitsteht. `null` = dieses Gerät kann kein 3D. */
export function useStage() {
  const [stage, setStage] = useState(stageNow);
  useEffect(() => {
    const off = onStage(() => setStage(stageNow()));
    loadStage();
    setStage(stageNow());
    return off;
  }, []);
  return stage;
}

/**
 * Das Gerät in 3D. Seitlich ziehen dreht es. Bewegt sich etwas (`label`), hält Antippen es an;
 * wer „weniger Bewegung“ eingestellt hat, sieht ein Standbild. Ohne 3D erscheint `instead`.
 */
export function Stage({ view, label, instead }: { view: View; label?: string; instead: ComponentChildren }) {
  const t = store.t;
  const stage = useStage();
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; far: number } | null>(null);
  const [still, setStill] = useState(calmly);

  useLayoutEffect(() => {
    if (!stage || !box.current) return;
    const host = box.current;
    host.prepend(stage.el);
    stage.resize();
    const size = new ResizeObserver(() => stage.resize());
    size.observe(host);
    return () => { size.disconnect(); stage.leave(); stage.el.remove(); };
  }, [stage]);
  useEffect(() => stage?.show(view, calmly()), [stage, JSON.stringify(view)]);
  // Zählt nur die Anzeige am Gerät weiter, läuft die Bewegung durch.
  useEffect(() => setStill(calmly()), [stage, JSON.stringify({ ...view, program: 0 })]);

  if (stage === null) return <>{instead}</>;
  return (
    <div ref={box} class="stage"
      onPointerDown={(e) => { drag.current = { x: e.clientX, far: 0 }; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !stage) return;
        const dx = e.clientX - d.x;
        d.x = e.clientX;
        d.far += Math.abs(dx);
        if (d.far > TAP_PX) stage.turn(-dx * TURN);
      }}
      onPointerUp={() => setTimeout(() => { drag.current = null; })}
      onPointerCancel={() => { drag.current = null; }}
      onPointerLeave={() => { drag.current = null; }}>
      {label && (
        <button type="button" class="stage-tap" aria-pressed={still} aria-label={`${label}. ${t('scene.still')}`}
          onClick={() => { if (stage && (drag.current?.far ?? 0) <= TAP_PX) setStill(stage.toggle()); }} />
      )}
    </div>
  );
}

/** Nahaufnahmen der Tasten. Der Topf dahinter läuft oben sanft aus. */
const NEAR = new Set<Shot>(['start', 'turbo', 'speed']);

/** Standbild für Geräte ohne 3D. */
export const Still = ({ scene }: { scene: Shot }) => <img class={`snap${NEAR.has(scene) ? ' near' : ''}`} src={STILLS[`../assets/steps/${scene}-still.webp`]} alt="" />;

/** Hier ist etwas zu tun, das sonst nirgends steht. Bei den übrigen Bildern sagen es Schrittname und Hinweise. */
const SAID = new Set<Scene>(['lid-on', 'basket', 'basket-out', 'steamer', 'steamer-off', 'whisk', 'whisk-off']);

/** Ein Handgriff am Gerät, groß. `told` = der Schritt selbst sagt schon genau das. */
export function Handgrip({ scene, program, gear, cup, told }: Fitted & { scene: Scene; program?: Extract<View, { kind: 'scene' }>['program']; told?: boolean }) {
  const text = store.t(`scene.${scene}`);
  return (
    <figure class="hand">
      <Stage view={{ kind: 'scene', scene, program, gear, cup }} label={text} instead={<Still scene={scene} />} />
      {!told && SAID.has(scene) && <figcaption>{text}</figcaption>}
    </figure>
  );
}
