import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { adaptFactor, fillMass, maxServings, scaleIngredients, seasonGrams, type Recipe } from '../src/index';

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
