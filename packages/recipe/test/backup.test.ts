import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isBackup, mergeLibrary, readBackup, shoppingList, writeBackup, type BackupEntry, type Recipe } from '../src/index';

const base = JSON.parse(readFileSync(new URL('../../../examples/kuerbis-ingwer-suppe.json', import.meta.url), 'utf8')) as Recipe;
const entry = (id: string, title: string, addedAt = 1, o: Partial<Recipe> = {}): BackupEntry => ({ id, addedAt, recipe: { ...base, title, ...o } });
const file = (recipes: BackupEntry[], more = {}) => writeBackup({ createdAt: '2026-12-22T10:00:00Z', recipes, ...more });

describe('Sicherung', () => {
  it('kommt unverändert zurück', () => {
    const recipes = [{ ...entry('a', 'Eins'), rating: { taste: 'perfect' } }, entry('b', 'Zwei')];
    const basket = { recipes: [{ id: 'a', servings: 3 }], done: ['zwiebel'] };
    const text = file(recipes, { basket, settings: { saltAdj: 0.1 } });
    expect(isBackup(text)).toBe(true);
    expect(readBackup(text)).toEqual({ skipped: 0, backup: expect.objectContaining({ recipes, basket, settings: { saltAdj: 0.1 } }) });
  });

  it('lässt kaputte Rezepte aus und lehnt fremde Dateien ab', () => {
    const broken = { id: 'x', addedAt: 1, recipe: { title: 'Kaputt' } } as unknown as BackupEntry;
    expect(readBackup(file([entry('a', 'Eins'), broken]))).toMatchObject({ skipped: 1, backup: { recipes: [{ id: 'a' }] } });
    for (const t of ['', 'null', '[]', '{}', '{"schema":"pentolino-backup/9","recipes":[]}', file([entry('a', 'Eins')]).slice(0, -20)]) expect(readBackup(t)).toBeNull();
    expect(isBackup(JSON.stringify(base))).toBe(false);
  });

  it('löscht nie, ergänzt Neues und nimmt die neuere Fassung', () => {
    const own = [entry('a', 'Eins', 5), entry('b', 'Zwei', 5)];
    const r = mergeLibrary(own, [entry('a', 'Eins', 9, { servings: 2 }), entry('b', 'Zwei', 1, { servings: 2 }), entry('c', 'Drei')]);
    expect(r).toMatchObject({ added: 1, updated: 1 });
    expect(r.library.map((e) => [e.id, e.recipe.servings])).toEqual([['c', base.servings], ['a', 2], ['b', base.servings]]);
  });

  it('zweimal einspielen ändert nichts', () => {
    const list = [entry('a', 'Eins'), entry('b', 'Zwei')];
    const once = mergeLibrary([], list);
    expect(mergeLibrary(once.library, list)).toMatchObject({ added: 0, updated: 0, library: once.library });
  });

  it('erkennt dasselbe Rezept am Link, auch mit anderer Kennung', () => {
    const source = 'https://example.com/suppe';
    const r = mergeLibrary([entry('hier', 'Suppe', 1, { source })], [entry('dort', 'Suppe neu', 2, { source })]);
    expect(r.library).toHaveLength(1);
    expect(r.library[0]).toMatchObject({ id: 'hier', recipe: { title: 'Suppe neu' } });
    expect(r.ids.get('dort')).toBe('hier');
  });

  it('gleiche Kennung, anderes Rezept: beide bleiben', () => {
    const r = mergeLibrary([entry('a', 'Eins')], [entry('a', 'Etwas anderes')]);
    expect(r.library.map((e) => e.id).sort()).toEqual(['a', 'a-2']);
  });
});

describe('Einkaufsliste', () => {
  const r = (title: string, list: [string, number, Recipe['ingredients'][number]['unit']][]): Recipe =>
    ({ ...base, title, servings: 2, ingredients: list.map(([name, amount, unit], i) => ({ id: `i${i}`, name, amount, unit })) });

  it('zählt gleiche Zutaten zusammen und rechnet Portionen um', () => {
    const l = shoppingList([
      { recipe: r('A', [['Zwiebeln, halbiert', 100, 'g'], ['Olivenöl', 30, 'g'], ['Wasser, warm', 500, 'g']]), servings: 4 },
      { recipe: r('B', [['Zwiebel', 80, 'g'], ['Olivenöl', 2, 'tbsp'], ['Pfeffer', 1, 'taste']]), servings: 2 },
    ]);
    expect(l).toEqual([
      { key: 'olivenöl', name: 'Olivenöl', amounts: [{ unit: 'g', amount: 60 }, { unit: 'tbsp', amount: 2 }], from: ['A', 'B'] },
      { key: 'pfeffer', name: 'Pfeffer', amounts: [], from: ['B'] },
      { key: 'zwiebel', name: 'Zwiebeln', amounts: [{ unit: 'g', amount: 280 }], from: ['A', 'B'] },
    ]);
  });

  it('hält verschiedene Sorten auseinander', () => {
    expect(shoppingList([{ recipe: r('A', [['Paprikapulver, edelsüß', 1, 'tsp'], ['Paprikapulver, geräuchert', 1, 'tsp']]), servings: 2 }])).toHaveLength(2);
  });
});
