import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Scene } from '../scene';
import { loadStage, onStage, stageNow, type View } from '../stage';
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
    host.prepend(stage.canvas);
    stage.resize();
    const size = new ResizeObserver(() => stage.resize());
    size.observe(host);
    return () => { size.disconnect(); stage.leave(); stage.canvas.remove(); };
  }, [stage]);
  useEffect(() => { setStill(calmly()); stage?.show(view, calmly()); }, [stage, JSON.stringify(view)]);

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

/** Standbild für Geräte ohne 3D. */
export const Still = ({ scene }: { scene: Scene }) => <img class="snap" src={STILLS[`../assets/steps/${scene}-still.webp`]} alt="" />;

/** Hier ist etwas zu tun, das sonst nirgends steht. Bei den übrigen Bildern sagen es Schrittname und Hinweise. */
const SAID = new Set<Scene>(['lid-on', 'basket', 'steamer', 'whisk']);

/** Ein Handgriff am Gerät, groß. */
export function Handgrip({ scene, program }: { scene: Scene; program?: Extract<View, { kind: 'scene' }>['program'] }) {
  const text = store.t(`scene.${scene}`);
  return (
    <figure class="hand">
      <Stage view={{ kind: 'scene', scene, program }} label={text} instead={<Still scene={scene} />} />
      {SAID.has(scene) && <figcaption>{text}</figcaption>}
    </figure>
  );
}
