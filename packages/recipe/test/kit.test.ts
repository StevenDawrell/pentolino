import { describe, expect, it } from 'vitest';
import { needsSteamer, type Recipe, type Step } from '../src';

const recipe = (...steps: Step[]) => ({ schema: 'mc-compact-recipe/1', title: 'T', servings: 2, ingredients: [{ id: 'a', name: 'A', amount: 100, unit: 'g' }], steps }) as Recipe;
const manual = (text: string) => recipe({ type: 'manual', text });

describe('Dampfgaraufsatz', () => {
  it('erkennt ihn am Platz der Zutat', () => {
    expect(needsSteamer(recipe({ type: 'weigh', ingredient: 'a', where: 'steamer' }))).toBe(true);
    expect(needsSteamer(recipe({ type: 'weigh', ingredient: 'a', where: 'basket' }, { type: 'steam', time_s: 600 }))).toBe(false);
  });

  it('erkennt ihn im Text, in jeder Sprache der App', () => {
    for (const t of ['Den tiefen Dampfgaraufsatz aufsetzen.', 'Dampfgaraufsätze stapeln.', 'Varoma aufsetzen.', 'Put the steamer attachment on.', 'Pose l’accessoire vapeur.', 'Metti l’accessorio per il vapore.', 'Coloca el accesorio de vapor.']) {
      expect(needsSteamer(manual(t)), t).toBe(true);
    }
  });

  it('verwechselt ihn nicht mit dem Kocheinsatz', () => {
    for (const t of ['Kocheinsatz herausheben.', 'Dampfgaren vorbereiten.', 'Remove the steaming basket.', 'Retire le panier de cuisson.', 'Togli il cestello di cottura.', 'Saca el cestillo.', 'Vorsicht, heißer Dampf.']) {
      expect(needsSteamer(manual(t)), t).toBe(false);
    }
  });
});
