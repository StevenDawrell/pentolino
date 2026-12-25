import type { AnimationAction, AnimationClip, AnimationMixer, Group, Object3D } from 'three'

export interface Anzeige { an?: boolean; temperatur?: number; zeit?: string; tempo?: number | string; gewicht?: number; zielgewicht?: number; zeichen?: string[] }
export interface Compact {
  mixer: AnimationMixer
  clips: Record<string, AnimationClip>
  knoten(name: string): Object3D | undefined
  spiele(name: string, o?: { tempo?: number; neu?: boolean }): AnimationAction
  zeige(name: string, sek: number): void
  ruhelage(): void
  leuchte(name: string, staerke?: number, farbe?: number): void
  durchsicht(deckkraft?: number): void
  anzeige(zustand: Anzeige): void
  fuellstand(liter: number): void
  sichtbar(name: string, an: boolean): void
  ein(an: boolean): void
  update(dt: number): void
}
export const TASTEN: string[]
export function starteCompact(gltf: { scene: Group; animations: AnimationClip[] }, o?: { canvas?: HTMLCanvasElement; dampf?: number }): Compact
