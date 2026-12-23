import { describe, expect, it } from 'vitest';
import type { Recipe, Step } from '@pentolino/recipe';
import { estimateMinutes } from '../src/recipeInfo';

const recipe = (...steps: Step[]): Recipe => ({ schema: 'mc-compact-recipe/1', title: 'T', servings: 2, ingredients: [], steps });

describe('Geschätzte Dauer', () => {
  it('rechnet beim Dampfgaren das Aufheizen dazu, sonst nicht', () => {
    expect(estimateMinutes(recipe({ type: 'steam', time_s: 1500 }))).toBe(35);
    expect(estimateMinutes(recipe({ type: 'cook', time_s: 1500, temp_c: 100, speed: 1 }))).toBe(25);
  });
});
