import type { Recipe } from './types';

/** Dampfgaraufsatz in den Sprachen der App. Der Kocheinsatz („steaming basket“, „panier“, „cestello“) liegt dem Gerät bei und zählt nicht. */
const STEAMER = new RegExp([
  'dampfgar(?:er|auf|ein)?-?s[aä]tze?', 'varoma',
  'steam(?:er|ing) (?:attachment|tray|tower|dish)',
  'accessoire (?:de cuisson )?(?:à la )?vapeur', 'cuit-vapeur', 'plateau vapeur',
  'accessorio (?:per (?:il|la cottura a) |a )?vapore', 'vaporiera',
  'accesorio (?:de|para (?:el|cocer al)|al) vapor', 'vaporera', 'bandeja de vapor',
].join('|'), 'i');

/** Braucht das Rezept den Dampfgaraufsatz? Den gibt es nur einzeln zu kaufen. */
export const needsSteamer = (r: Recipe): boolean =>
  r.steps.some((s) => (s.type === 'weigh' && s.where === 'steamer') || ('text' in s && !!s.text && STEAMER.test(s.text)));
