import { useState } from 'preact/hooks';
import type { Picture } from '../scene';
import { store } from '../store';

const FILES = import.meta.glob<string>('../assets/steps/*.webp', { eager: true, query: '?url', import: 'default' });
const src = (name: string) => FILES[`../assets/steps/${name}.webp`];

/** Zeigt den Handgriff als bewegtes 3D-Bild. Antippen hält es an, und wer am Gerät „weniger Bewegung“ eingestellt hat, sieht das Standbild. */
export function StepPicture({ picture: { scene, small } }: { picture: Picture }) {
  const t = store.t;
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion:reduce)').matches);
  const text = t(`scene.${scene}`);
  return (
    <button type="button" class={`scene${small ? ' small' : ''}`} aria-pressed={still} aria-label={`${text}. ${t('scene.still')}`} title={t('scene.still')} onClick={() => setStill(!still)}>
      <img src={src(still ? `${scene}-still` : scene)} alt="" />
      {(small || scene === 'lid-on' || scene === 'whisk') && <span>{text}</span>}
    </button>
  );
}
