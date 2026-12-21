import { describe, expect, it } from 'vitest';
import { maxServings, validateRecipe, type Recipe, type Step } from '../src/index';

const recipe = (steps: Step[]): Recipe => ({
  schema: 'mc-compact-recipe/1', title: 'Test', servings: 1,
  ingredients: [{ id: 'wasser', name: 'Wasser', amount: 1000, unit: 'g' }, { id: 'gemuese', name: 'Gemüse', amount: 800, unit: 'g' }], steps,
});
const water: Step = { type: 'weigh', ingredient: 'wasser' };
const veg: Step = { type: 'weigh', ingredient: 'gemuese' };
const codes = (r: unknown) => validateRecipe(r).errors.map((e) => e.code);

describe('Füllmenge im Verlauf', () => {
  it('zählt alles, was zugleich im Topf liegt', () => expect(codes(recipe([water, veg]))).toEqual(['fill.exceeded']));
  it('zählt den Kocheinsatz mit, den Dampfgaraufsatz nicht', () => {
    expect(codes(recipe([water, { ...veg, where: 'basket' }]))).toEqual(['fill.exceeded']);
    expect(codes(recipe([water, { ...veg, where: 'steamer' }]))).toEqual([]);
  });
  it('beginnt nach dem Leeren wieder bei null', () => {
    const r = recipe([water, { type: 'manual', text: 'Topf leeren.', empties: true }, veg]);
    expect(codes(r)).toEqual([]);
    expect(maxServings(r)).toBe(1);
  });
  it('zählt Teilmengen und vergessene Zutaten', () => {
    expect(codes(recipe([water, { ...veg, amount: 400 }]))).toEqual([]);
    expect(codes(recipe([water]))).toEqual(['fill.exceeded']);
  });
  it('meldet ungültige Teilmengen und Orte', () => {
    expect(codes(recipe([{ ...water, amount: 0, where: 'dach' } as unknown as Step]))).toEqual(expect.arrayContaining(['step.amount.invalid', 'step.where.invalid']));
  });
});
