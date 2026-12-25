import { beforeEach, describe, expect, it, vi } from 'vitest';
import { blankRecipe, toEditable } from '@pentolino/recipe';
import { isDirty, newDraft, readDraft, writeDraft } from '../src/draft';
import { NO_DIET, readDiet, writeDiet } from '../src/diet';

const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  });
});

const soup = () => toEditable({
  schema: 'mc-compact-recipe/1', lang: 'de', title: 'Testsuppe', servings: 2,
  ingredients: [{ id: 'a', name: 'Wasser', amount: 300, unit: 'ml' }], steps: [{ type: 'weigh', ingredient: 'a' }],
})!;

describe('Entwurf im Editor', () => {
  it('liegt nur im Speicher, solange etwas geändert ist', () => {
    const d = newDraft('r1', soup(), true);
    expect(isDirty(d)).toBe(false);
    writeDraft(d);
    expect(memory.size).toBe(0);
    const changed = { ...d, recipe: { ...d.recipe, title: 'Andere Suppe' } };
    writeDraft(changed);
    expect(readDraft()).toEqual(changed);
    writeDraft(null);
    expect(memory.size).toBe(0);
  });

  it('ist bei einem eingelesenen Rezept von Anfang an ungespeichert', () => {
    expect(isDirty(newDraft(null, soup(), false))).toBe(true);
    expect(isDirty(newDraft(null, blankRecipe('de'), true))).toBe(false);
  });

  it('halb geschriebene Stände stören den Start nicht', () => {
    for (const bad of ['{', 'null', '7', '{"id":1}', '{"recipe":{"title":"x"}}', '{"recipe":{"ingredients":[],"steps":3}}']) {
      memory.set('pentolino.draft', bad);
      expect(readDraft()).toBeNull();
    }
  });

  it('meldet einen vollen Speicher, statt abzubrechen', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {}, getItem: () => null });
    expect(writeDraft(newDraft(null, soup(), false))).toBe(false);
    expect(writeDiet({ allergies: ['milk'], diets: [] })).toBe(false);
  });
});

describe('Allergien und Ernährung', () => {
  it('ohne Eintrag wird nichts gespeichert, nach dem Löschen bleibt nichts liegen', () => {
    writeDiet(NO_DIET);
    expect(memory.size).toBe(0);
    writeDiet({ allergies: ['milk', 'Kiwi'], diets: ['vegan'] });
    expect(readDiet()).toEqual({ allergies: ['milk', 'Kiwi'], diets: ['vegan'] });
    writeDiet(NO_DIET);
    expect(memory.size).toBe(0);
  });

  it('liest nur Texte', () => {
    memory.set('pentolino.diet', '{"allergies":["egg",5,null," "],"diets":"vegan"}');
    expect(readDiet()).toEqual({ allergies: ['egg'], diets: [] });
    memory.set('pentolino.diet', '[1,2');
    expect(readDiet()).toEqual(NO_DIET);
  });
});
