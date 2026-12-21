import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { adaptFactor, fillMass, maxServings, scaleIngredients, seasonGrams, weighWindow, type Recipe } from '../src/index';

const recipe: Recipe = JSON.parse(readFileSync(new URL('../../../examples/kuerbis-ingwer-suppe.json', import.meta.url), 'utf8'));

describe('Umrechnen', () => {
  it('rechnet Portionen um', () => {
    const m = scaleIngredients(recipe, 2);
    expect(m.get('kuerbis')?.scaled).toBe(250);
    expect(m.get('bruehe')?.scaled).toBe(300);
  });
  it('passt die übrigen Zutaten an, wenn zu viel Hauptzutat im Topf liegt', () => {
    const f = adaptFactor(500, 540);
    expect(f).toBeCloseTo(1.08);
    const m = scaleIngredients(recipe, 4, f);
    expect(m.get('kuerbis')?.scaled).toBe(500);
    expect(m.get('bruehe')?.scaled).toBe(648);
    expect(m.get('kokos')?.scaled).toBe(162);
  });
  it('ignoriert kleine Abweichungen bis 5 %', () => {
    expect(adaptFactor(500, 520)).toBe(1);
  });
  it('deckelt die Portionen bei der Füllmenge', () => {
    expect(fillMass(recipe)).toBe(1375);
    expect(maxServings(recipe)).toBe(4);
  });
  it('würzt nach Gewicht und Profil', () => {
    expect(seasonGrams(1250, 0.9)).toBe(11);
    expect(seasonGrams(1250, 0.9, -0.1)).toBe(10);
  });
});

describe('Wiegefenster', () => {
  it('rechnet die Toleranz in Prozent, mit mindestens 2 g', () => {
    expect(weighWindow(50)).toEqual({ min: 48, max: 55 });
    expect(weighWindow(1000, 3)).toEqual({ min: 980, max: 1030 });
    expect(weighWindow(5).max).toBe(7);
  });
  it('verlangt auch bei 1 g, dass etwas im Topf landet', () => expect(weighWindow(1).min).toBeGreaterThan(0));
});
