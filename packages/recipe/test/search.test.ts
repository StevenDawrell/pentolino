import { describe, expect, it } from 'vitest';
import { findRecipes, fold, type Findable, type Recipe, type RecipeFilter } from '../src/index';

const entry = (title: string, ingredients: string[], more: Partial<Findable> & { min?: number } = {}): Findable => ({
  favorite: more.favorite, cookedAt: more.cookedAt,
  recipe: {
    schema: 'mc-compact-recipe/1', title, servings: more.min ?? 20,
    ingredients: ingredients.map((name, i) => ({ id: `i${i}`, name, amount: 1, unit: 'pc' })), steps: [],
  } as Recipe,
});
const all = [
  entry('Kürbissuppe', ['Hokkaido in Stücken', 'Zwiebel', 'Ingwer'], { min: 45, favorite: true, cookedAt: 100 }),
  entry('Linseneintopf', ['Rote Linsen', 'Möhren', 'Zwiebeln, halbiert'], { min: 35, cookedAt: 300 }),
  entry('Soße für Nudeln', ['Tomaten', 'Olivenöl', 'Knoblauchzehen'], { min: 20 }),
  entry('Crème mit Beeren', ['Sahne', 'Himbeeren', 'Ei'], { min: 10, favorite: true }),
  entry('Bitterschokolade-Aufstrich', ['Haselnüsse', 'Bitterschokolade'], { min: 15, cookedAt: 200 }),
  entry('Fleischbrühe', ['Suppenfleisch', 'Lauch', 'Wasser'], { min: 90 }),
];
const find = (query: string, f: RecipeFilter = {}) => findRecipes(all, { query, ...f }, (r) => r.servings);
const titles = (query: string, f?: RecipeFilter) => find(query, f).list.map((e) => e.recipe.title);

describe('Suche in der Bibliothek', () => {
  it('kennt Umlaute in jeder Schreibweise', () => {
    for (const q of ['Kürbis', 'kuerbis', 'KURBIS']) expect(titles(q)).toEqual(['Kürbissuppe']);
    for (const q of ['Soße', 'sosse']) expect(titles(q)).toEqual(['Soße für Nudeln']);
    for (const q of ['creme', 'Crème']) expect(titles(q)).toEqual(['Crème mit Beeren']);
    expect(titles('Olivenoel')).toEqual(['Soße für Nudeln']);
    expect(fold('Œufs')).toBe(fold('oeufs'));
  });

  it('sucht auch in den Zutaten, der Titel steht vorn', () => {
    expect(titles('linsen')).toEqual(['Linseneintopf']);
    expect(titles('ingwer')).toEqual(['Kürbissuppe']);
    expect(titles('suppe')).toEqual(['Kürbissuppe', 'Fleischbrühe']);
  });

  it('findet Einzahl und Mehrzahl', () => {
    expect(titles('Zwiebeln')).toEqual(['Kürbissuppe', 'Linseneintopf']);
    expect(titles('Zwiebel')).toEqual(['Kürbissuppe', 'Linseneintopf']);
    expect(titles('Tomate')).toEqual(['Soße für Nudeln']);
    expect(titles('Eier')).toEqual(['Crème mit Beeren']); // nicht „Fleisch“
  });

  it('verzeiht Tippfehler und sagt, dass es nur ähnlich ist', () => {
    for (const [q, title] of [['Kürbsi', 'Kürbissuppe'], ['Lisnen', 'Linseneintopf'], ['Tomatten', 'Soße für Nudeln'], ['Knoblauhc', 'Soße für Nudeln'], ['Hasselnuss', 'Bitterschokolade-Aufstrich']] as const) {
      expect(find(q), q).toMatchObject({ similar: true });
      expect(titles(q)[0], q).toBe(title);
    }
    expect(find('Linsen').similar).toBe(false);
  });

  it('zeigt Ähnliches nur, wenn nichts genau passt', () => {
    const more = [...all, entry('Kekse', ['Butter'])];
    const run = (query: string) => findRecipes(more, { query }, () => 1);
    expect(run('Butter').list.map((e) => e.recipe.title)).toEqual(['Kekse']);
    expect(run('Bütter').similar).toBe(false);
  });

  it('verlangt alle Suchwörter und erfindet keine Treffer', () => {
    expect(titles('linsen zwiebel')).toEqual(['Linseneintopf']);
    expect(titles('linsn mören')).toEqual(['Linseneintopf']);
    expect(titles('linsen ingwer')).toEqual([]);
    expect(titles('xyzabc')).toEqual([]);
    expect(titles('  !? ')).toHaveLength(all.length);
  });

  it('filtert nach Dauer, Stern und zuletzt Gekochtem', () => {
    expect(titles('', { maxMinutes: 20 })).toEqual(['Soße für Nudeln', 'Crème mit Beeren', 'Bitterschokolade-Aufstrich']);
    expect(titles('', { favorites: true })).toEqual(['Kürbissuppe', 'Crème mit Beeren']);
    expect(titles('', { favorites: true, maxMinutes: 30 })).toEqual(['Crème mit Beeren']);
    expect(titles('', { cooked: true })).toEqual(['Linseneintopf', 'Bitterschokolade-Aufstrich', 'Kürbissuppe']);
    expect(titles('suppe', { cooked: true })).toEqual(['Kürbissuppe']);
  });

  it('bleibt auch bei vielen Rezepten schnell', () => {
    const many = Array.from({ length: 1000 }, (_, i) => all[i % all.length]!);
    const from = performance.now();
    findRecipes(many, { query: 'Kartofelsupe mit Zwibeln' }, () => 1);
    expect(performance.now() - from).toBeLessThan(500);
  });
});
